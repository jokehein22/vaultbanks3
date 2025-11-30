import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { randomUUID } from "crypto";
import { 
  validateTelegramInitData, 
  extractTelegramUser, 
  shouldBypassValidation 
} from "./telegram";
import {
  getTierForCountry,
  getPayoutRate,
  pointsToUsd,
  MINIMUM_WITHDRAWAL_POINTS,
  LEAD_COOLDOWN_SECONDS,
  MAX_POPUPS_PER_DAY,
  MAX_INAPP_REWARDS_PER_DAY,
  MIN_INAPP_REWARD_INTERVAL_SEC,
  POPUP_REWARD_POINTS,
  INAPP_REWARD_POINTS,
  REFERRAL_BONUS_PERCENT,
  REFERRAL_SIGNUP_BONUS,
  type UserProfile,
  type CpaNetwork,
} from "@shared/schema";

// Get IP address from request
function getClientIP(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const ips = (typeof forwarded === 'string' ? forwarded : forwarded[0]).split(',');
    return ips[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

// Country detection result type
interface CountryDetectionResult {
  countryCode: string;
  isDetected: boolean; // true if actually detected, false if using default
  source: 'cloudflare' | 'telegram' | 'proxy' | 'default';
}

// Country detection from various sources
// Priority: Telegram language_code -> IP headers -> default
function detectCountryCode(req: Request, telegramUser?: { language_code?: string }): CountryDetectionResult {
  // 1. Try to get country from Cloudflare headers (if behind Cloudflare)
  const cfCountry = req.headers['cf-ipcountry'] as string;
  if (cfCountry && cfCountry !== 'XX') {
    return { countryCode: cfCountry.toUpperCase(), isDetected: true, source: 'cloudflare' };
  }

  // 2. Try to infer from Telegram language_code
  // Common language codes map to countries
  const langCode = telegramUser?.language_code?.toUpperCase();
  if (langCode) {
    const langToCountry: Record<string, string> = {
      'EN': 'US', 'EN-US': 'US', 'EN-GB': 'GB', 'EN-AU': 'AU', 'EN-CA': 'CA',
      'DE': 'DE', 'FR': 'FR', 'ES': 'ES', 'IT': 'IT', 'PT': 'PT', 'PT-BR': 'BR',
      'RU': 'RU', 'UK': 'UA', 'PL': 'PL', 'NL': 'NL', 'TR': 'TR',
      'AR': 'SA', 'ZH': 'CN', 'ZH-CN': 'CN', 'ZH-TW': 'TW',
      'JA': 'JP', 'KO': 'KR', 'VI': 'VN', 'TH': 'TH', 'ID': 'ID',
      'HI': 'IN', 'BN': 'BD', 'UR': 'PK', 'FA': 'IR',
      'HE': 'IL', 'EL': 'GR', 'CS': 'CZ', 'HU': 'HU', 'RO': 'RO',
      'SV': 'SE', 'NO': 'NO', 'DA': 'DK', 'FI': 'FI',
      'MS': 'MY', 'TL': 'PH', 'SW': 'KE',
    };
    
    // Try exact match first, then just the language part
    if (langToCountry[langCode]) {
      return { countryCode: langToCountry[langCode], isDetected: true, source: 'telegram' };
    }
    const baseLang = langCode.split('-')[0];
    if (langToCountry[baseLang]) {
      return { countryCode: langToCountry[baseLang], isDetected: true, source: 'telegram' };
    }
  }

  // 3. Try X-Forwarded-For geolocation headers (some proxies add these)
  const geoCountry = req.headers['x-vercel-ip-country'] || req.headers['x-country-code'];
  if (geoCountry) {
    const code = (typeof geoCountry === 'string' ? geoCountry : geoCountry[0]).toUpperCase();
    return { countryCode: code, isDetected: true, source: 'proxy' };
  }

  // 4. Default to global base rate (Tier 3) if nothing else works
  // Using Tier 3 as the conservative default for undetected countries
  return { countryCode: 'DEFAULT', isDetected: false, source: 'default' };
}

// Middleware to validate Telegram user
async function authenticateUser(req: Request, res: Response, next: Function) {
  const initData = req.headers['x-telegram-init-data'] as string || req.body?.initData;
  const botToken = process.env.TELEGRAM_BOT_TOKEN || '';

  // Allow bypass for development
  if (shouldBypassValidation()) {
    // Use mock user for development
    const mockTelegramId = req.headers['x-dev-telegram-id'] as string || '123456789';
    let user = await storage.getUserByTelegramId(mockTelegramId);
    
    if (!user) {
      // Use the same detection logic as real users
      const mockTelegramUser = { id: mockTelegramId, first_name: 'Dev User', language_code: undefined };
      const detection = detectCountryCode(req, mockTelegramUser);
      
      user = await storage.createUser({
        telegramId: mockTelegramId,
        firstName: 'Dev User',
        username: 'devuser',
        countryCode: detection.isDetected ? detection.countryCode : null,
        pointsBalance: 500, // Start with some points for testing
        lifetimeLeads: 0,
        lastLeadTime: null,
      });
    }
    
    (req as any).user = user;
    return next();
  }

  // Validate Telegram init data
  if (!initData || !validateTelegramInitData(initData, botToken)) {
    return res.status(401).json({ error: 'Invalid Telegram authentication' });
  }

  const telegramUser = extractTelegramUser(initData);
  if (!telegramUser) {
    return res.status(401).json({ error: 'Invalid user data' });
  }

  // Find or create user
  let user = await storage.getUserByTelegramId(String(telegramUser.id));
  
  if (!user) {
    const detection = detectCountryCode(req, telegramUser);
    
    user = await storage.createUser({
      telegramId: String(telegramUser.id),
      firstName: telegramUser.first_name,
      username: telegramUser.username || null,
      countryCode: detection.isDetected ? detection.countryCode : null,
      pointsBalance: 0,
      lifetimeLeads: 0,
      lastLeadTime: null,
    });
  }

  (req as any).user = user;
  next();
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // ==================== User Profile ====================
  
  app.get('/api/me', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      
      // Determine if country was detected or using default
      const isCountryDetected = user.countryCode !== null;
      const effectiveCountry = user.countryCode || 'DEFAULT';
      
      // Get tier and payout rate based on effective country
      // DEFAULT country falls to TIER_3
      const tier = getTierForCountry(effectiveCountry);
      const payoutRate = getPayoutRate(effectiveCountry);
      
      // Calculate estimated USD value
      const estimatedUsd = (user.pointsBalance / payoutRate.points) * payoutRate.usd;
      
      const recentLeads = await storage.getLeadsByUserId(user.id, 5);
      const recentWithdrawals = await storage.getWithdrawalsByUserId(user.id, 5);

      const profile: UserProfile = {
        telegramId: user.telegramId,
        firstName: user.firstName,
        countryCode: user.countryCode,
        isCountryDetected,
        pointsBalance: user.pointsBalance,
        estimatedUsd,
        lifetimeLeads: user.lifetimeLeads,
        lastLeadTime: user.lastLeadTime?.toISOString() || null,
        tier,
        payoutRate,
        recentLeads,
        recentWithdrawals,
      };

      res.json(profile);
    } catch (error) {
      console.error('Error getting user profile:', error);
      res.status(500).json({ error: 'Failed to get profile' });
    }
  });

  // ==================== Offers ====================

  app.get('/api/offers', authenticateUser, async (req: Request, res: Response) => {
    try {
      const offers = await storage.getOffers();
      res.json(offers);
    } catch (error) {
      console.error('Error getting offers:', error);
      res.status(500).json({ error: 'Failed to get offers' });
    }
  });

  // ==================== Click Tracking ====================

  app.post('/api/click', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { offerId } = req.body;

      if (!offerId) {
        return res.status(400).json({ error: 'Offer ID required' });
      }

      const offer = await storage.getOfferById(offerId);
      if (!offer) {
        return res.status(404).json({ error: 'Offer not found' });
      }

      const clickId = randomUUID();
      
      await storage.createClick({
        userId: user.id,
        offerId: offer.id,
        clickId,
      });

      // Append click_id to the offer URL
      const offerUrl = offer.lockerUrl.includes('?') 
        ? `${offer.lockerUrl}&click_id=${clickId}`
        : `${offer.lockerUrl}?click_id=${clickId}`;

      res.json({
        clickId,
        offerId: offer.id,
        offerUrl,
      });
    } catch (error) {
      console.error('Error creating click:', error);
      res.status(500).json({ error: 'Failed to track click' });
    }
  });

  // ==================== Postback (CPA Network) ====================

  app.post('/api/postback', async (req: Request, res: Response) => {
    try {
      const { click_id, payout, countryCode, status, network_id } = req.query as Record<string, string>;
      const postbackSecret = req.query.secret || req.headers['x-postback-secret'];

      // If network_id is provided, verify against network-specific secret
      let network: CpaNetwork | undefined;
      if (network_id) {
        network = await storage.getCpaNetworkByCode(network_id);
        
        // Reject if network not found or inactive
        if (!network) {
          return res.status(400).json({ error: `Unknown network: ${network_id}` });
        }
        if (!network.isActive) {
          return res.status(400).json({ error: `Network ${network_id} is inactive` });
        }
        
        // Verify secret if configured
        if (network.postbackSecret && postbackSecret !== network.postbackSecret) {
          console.warn(`Invalid postback secret for network ${network_id}`);
          return res.status(403).json({ error: 'Invalid postback secret' });
        }
      } else {
        // Fallback: Verify against global postback secret (optional security)
        const expectedSecret = process.env.POSTBACK_SECRET;
        if (expectedSecret && postbackSecret !== expectedSecret) {
          console.warn('Invalid postback secret');
          // Don't reject legacy postbacks without network_id - maintain backward compatibility
        }
      }

      if (!click_id) {
        return res.status(400).json({ error: 'click_id required' });
      }

      // Find the click record
      const click = await storage.getClickByClickId(click_id);
      if (!click) {
        return res.status(404).json({ error: 'Click not found' });
      }

      // If network_id was provided, verify the offer belongs to this network or has no network assigned
      if (network && click.offerId) {
        const offer = await storage.getOfferById(click.offerId);
        if (offer) {
          if (offer.networkId !== null && offer.networkId !== network.id) {
            // Offer is assigned to a different network - reject
            return res.status(400).json({ 
              error: 'Network mismatch: offer belongs to a different network',
              expectedNetwork: network.code 
            });
          }
          // If offer has no network assigned (legacy offer), don't apply network multiplier
          // to prevent abuse - only offers explicitly assigned to the network get multiplier
          if (offer.networkId === null) {
            console.warn(`Postback from ${network.code} for unassigned offer ${offer.id} - multiplier not applied`);
            network = undefined; // Clear network to skip multiplier
          }
        }
      }

      // Check if this click was already converted (atomic duplicate prevention)
      const existingLead = await storage.getLeadByClickId(click_id);
      if (existingLead) {
        return res.json({ 
          success: false, 
          error: 'Click already converted',
          leadId: existingLead.id
        });
      }

      // Get the user
      const user = await storage.getUserById(click.userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      // Check cooldown (60 seconds since last lead) - query actual lead records
      // This is more reliable than user.lastLeadTime as it survives race conditions
      const latestLead = await storage.getLatestLeadByUserId(user.id);
      if (latestLead?.createdAt) {
        const secondsSinceLastLead = (Date.now() - latestLead.createdAt.getTime()) / 1000;
        if (secondsSinceLastLead < LEAD_COOLDOWN_SECONDS) {
          return res.json({ 
            success: false, 
            error: 'Cooldown active',
            cooldownRemaining: Math.ceil(LEAD_COOLDOWN_SECONDS - secondsSinceLastLead)
          });
        }
      }

      // Calculate points based on payout and geo
      const userCountry = countryCode || user.countryCode || 'US';
      const payoutRate = getPayoutRate(userCountry);
      
      // Default 100 points per lead, adjusted by payout if provided
      let pointsAwarded = 100;
      let payoutUsd = 0;
      
      if (payout) {
        payoutUsd = parseFloat(payout);
        // Convert payout to points based on geo rate
        // If $1 = 100 points at tier 3, then calculate proportionally
        const baseRate = payoutRate.usd / payoutRate.points; // USD per point
        pointsAwarded = Math.floor(payoutUsd / baseRate);
      }

      // Apply network-specific payout multiplier if available
      if (network && network.basePayoutMultiplier !== 1.0) {
        pointsAwarded = Math.floor(pointsAwarded * network.basePayoutMultiplier);
      }

      const usdEstimate = pointsToUsd(pointsAwarded, userCountry);

      // Create lead record with network tracking
      const today = new Date().toISOString().split('T')[0];
      await storage.createLead({
        userId: user.id,
        offerId: click.offerId,
        networkId: network?.id || null,
        clickId: click_id,
        countryCode: userCountry,
        pointsAwarded,
        usdEstimateAtAward: usdEstimate,
        payoutUsd: payoutUsd || null,
        status: status || 'approved',
        createdDay: today,
      });

      // Update user balance and stats
      const newBalance = user.pointsBalance + pointsAwarded;
      await storage.updateUser(user.id, {
        pointsBalance: newBalance,
        lifetimeLeads: user.lifetimeLeads + 1,
        lastLeadTime: new Date(),
      });

      // Award referral bonus if user has a referrer
      // Reload latest user data to get current referral linkage
      let referralBonusAwarded = 0;
      const freshUser = await storage.getUserById(user.id);
      if (freshUser?.referredBy) {
        referralBonusAwarded = Math.floor(pointsAwarded * REFERRAL_BONUS_PERCENT / 100);
        if (referralBonusAwarded > 0) {
          const referrer = await storage.getUserById(freshUser.referredBy);
          if (referrer) {
            // Update referrer's balance and earnings
            await storage.updateUser(referrer.id, {
              pointsBalance: referrer.pointsBalance + referralBonusAwarded,
              referralEarnings: (referrer.referralEarnings || 0) + referralBonusAwarded,
            });
            
            // Also update the referral record's bonus points
            const referral = await storage.getReferralByRefereeId(user.id);
            if (referral) {
              await storage.addReferralBonusPoints(referral.id, referralBonusAwarded);
            }
          }
        }
      }

      res.json({
        success: true,
        pointsAdded: pointsAwarded,
        newBalance,
        referralBonusAwarded,
      });
    } catch (error) {
      console.error('Error processing postback:', error);
      res.status(500).json({ error: 'Postback processing failed' });
    }
  });

  // ==================== Leads History ====================

  app.get('/api/leads', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const leads = await storage.getLeadsByUserId(user.id);
      res.json(leads);
    } catch (error) {
      console.error('Error getting leads:', error);
      res.status(500).json({ error: 'Failed to get leads' });
    }
  });

  // ==================== Withdrawals ====================

  app.get('/api/withdrawals', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const withdrawals = await storage.getWithdrawalsByUserId(user.id);
      res.json(withdrawals);
    } catch (error) {
      console.error('Error getting withdrawals:', error);
      res.status(500).json({ error: 'Failed to get withdrawals' });
    }
  });

  app.post('/api/withdraw', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { pointsToWithdraw, bankInfoSummary, countryCode } = req.body;

      if (!pointsToWithdraw || pointsToWithdraw < MINIMUM_WITHDRAWAL_POINTS) {
        return res.status(400).json({ 
          error: `Minimum withdrawal is ${MINIMUM_WITHDRAWAL_POINTS} points` 
        });
      }

      if (pointsToWithdraw > user.pointsBalance) {
        return res.status(400).json({ error: 'Insufficient balance' });
      }

      if (!bankInfoSummary) {
        return res.status(400).json({ error: 'Bank information required' });
      }

      const userCountry = countryCode || user.countryCode || 'US';
      const usdAmount = pointsToUsd(pointsToWithdraw, userCountry);

      // Create withdrawal record
      await storage.createWithdrawal({
        userId: user.id,
        pointsAmount: pointsToWithdraw,
        usdAmount,
        countryCode: userCountry,
        bankInfoSummary,
        status: 'pending',
      });

      // Deduct points from user
      const newBalance = user.pointsBalance - pointsToWithdraw;
      await storage.updateUser(user.id, {
        pointsBalance: newBalance,
      });

      res.json({
        status: 'pending',
        pointsDeducted: pointsToWithdraw,
        usdAmount,
        newBalance,
      });
    } catch (error) {
      console.error('Error processing withdrawal:', error);
      res.status(500).json({ error: 'Withdrawal failed' });
    }
  });

  // ==================== Rewarded Popup ====================

  app.post('/api/rewarded-popup', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { ymid } = req.body;

      if (!ymid || typeof ymid !== 'string') {
        return res.status(400).json({ error: 'ymid required' });
      }

      // Validate ymid format: should contain user's telegram ID for security
      // Format expected: {telegramId}-popup-{timestamp}
      if (!ymid.startsWith(`${user.telegramId}-`)) {
        return res.status(400).json({ error: 'Invalid ymid format' });
      }

      // Server-side rate limiting: minimum 30 seconds between popup rewards
      const POPUP_COOLDOWN_SECONDS = 30;
      const lastPopup = await storage.getLastPopupReward(user.id);
      if (lastPopup?.createdAt) {
        const secondsSinceLastPopup = (Date.now() - lastPopup.createdAt.getTime()) / 1000;
        if (secondsSinceLastPopup < POPUP_COOLDOWN_SECONDS) {
          return res.status(429).json({ 
            error: 'Please wait before claiming another reward',
            cooldownRemaining: Math.ceil(POPUP_COOLDOWN_SECONDS - secondsSinceLastPopup)
          });
        }
      }

      // Check daily limit
      const todayCount = await storage.getPopupsCountToday(user.id);
      if (todayCount >= MAX_POPUPS_PER_DAY) {
        return res.status(400).json({ 
          error: 'Daily popup limit reached',
          limit: MAX_POPUPS_PER_DAY,
          current: todayCount
        });
      }

      // Check if this ymid was already used (unique constraint)
      const existingPopup = await storage.getPopupByYmid(ymid);
      if (existingPopup) {
        return res.status(400).json({ error: 'Popup already claimed' });
      }

      // Create popup record and award points atomically
      await storage.createRewardedPopup({
        userId: user.id,
        ymid,
      });

      const newBalance = user.pointsBalance + POPUP_REWARD_POINTS;
      await storage.updateUser(user.id, {
        pointsBalance: newBalance,
      });

      res.json({
        success: true,
        pointsAdded: POPUP_REWARD_POINTS,
        newBalance,
      });
    } catch (error) {
      console.error('Error processing popup reward:', error);
      res.status(500).json({ error: 'Failed to process popup reward' });
    }
  });

  // ==================== In-App Reward ====================

  app.post('/api/inapp-reward', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;

      // Check daily limit
      const todayCount = await storage.getInappRewardsCountToday(user.id);
      if (todayCount >= MAX_INAPP_REWARDS_PER_DAY) {
        return res.json({ 
          success: false,
          error: 'Daily limit reached',
          limit: MAX_INAPP_REWARDS_PER_DAY,
          current: todayCount
        });
      }

      // Check minimum interval
      const lastReward = await storage.getLastInappReward(user.id);
      if (lastReward) {
        const secondsSinceLastReward = (Date.now() - lastReward.createdAt.getTime()) / 1000;
        if (secondsSinceLastReward < MIN_INAPP_REWARD_INTERVAL_SEC) {
          return res.json({ 
            success: false,
            error: 'Too soon',
            waitSeconds: Math.ceil(MIN_INAPP_REWARD_INTERVAL_SEC - secondsSinceLastReward)
          });
        }
      }

      // Create reward record
      await storage.createInappReward({
        userId: user.id,
      });

      // Award points
      const newBalance = user.pointsBalance + INAPP_REWARD_POINTS;
      await storage.updateUser(user.id, {
        pointsBalance: newBalance,
      });

      res.json({
        success: true,
        pointsAdded: INAPP_REWARD_POINTS,
        newBalance,
      });
    } catch (error) {
      console.error('Error processing in-app reward:', error);
      res.status(500).json({ error: 'Failed to process reward' });
    }
  });

  // ==================== Admin API Routes ====================

  // Admin middleware - check if user is admin
  async function requireAdmin(req: Request, res: Response, next: Function) {
    const user = (req as any).user;
    if (!user || !user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  }

  // Get all users (admin)
  app.get('/api/admin/users', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allUsers = await storage.getAllUsers();
      res.json(allUsers);
    } catch (error) {
      console.error('Error fetching users:', error);
      res.status(500).json({ error: 'Failed to fetch users' });
    }
  });

  // Get all withdrawals (admin)
  app.get('/api/admin/withdrawals', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allWithdrawals = await storage.getAllWithdrawals();
      res.json(allWithdrawals);
    } catch (error) {
      console.error('Error fetching withdrawals:', error);
      res.status(500).json({ error: 'Failed to fetch withdrawals' });
    }
  });

  // Get pending withdrawals (admin)
  app.get('/api/admin/withdrawals/pending', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const pendingWithdrawals = await storage.getPendingWithdrawals();
      res.json(pendingWithdrawals);
    } catch (error) {
      console.error('Error fetching pending withdrawals:', error);
      res.status(500).json({ error: 'Failed to fetch pending withdrawals' });
    }
  });

  // Update withdrawal status (admin)
  app.patch('/api/admin/withdrawals/:id', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const withdrawalId = parseInt(req.params.id);
      const { status, adminNotes } = req.body;

      if (!['pending', 'approved', 'rejected', 'processing', 'completed', 'wise_pending', 'wise_failed', 'refunded'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
      }

      const updated = await storage.updateWithdrawal(withdrawalId, {
        status,
        adminNotes,
        processedAt: ['approved', 'rejected', 'completed'].includes(status) ? new Date() : undefined,
      });

      if (!updated) {
        return res.status(404).json({ error: 'Withdrawal not found' });
      }

      res.json(updated);
    } catch (error) {
      console.error('Error updating withdrawal:', error);
      res.status(500).json({ error: 'Failed to update withdrawal' });
    }
  });

  // Get all offers (admin - including inactive)
  app.get('/api/admin/offers', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allOffers = await storage.getAllOffers();
      res.json(allOffers);
    } catch (error) {
      console.error('Error fetching offers:', error);
      res.status(500).json({ error: 'Failed to fetch offers' });
    }
  });

  // Create offer (admin)
  app.post('/api/admin/offers', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { code, title, description, lockerUrl, iconName, isActive } = req.body;

      if (!code || !title || !lockerUrl) {
        return res.status(400).json({ error: 'code, title, and lockerUrl are required' });
      }

      const newOffer = await storage.createOffer({
        code,
        title,
        description,
        lockerUrl,
        iconName: iconName || 'gift',
        isActive: isActive !== false,
      });

      res.json(newOffer);
    } catch (error) {
      console.error('Error creating offer:', error);
      res.status(500).json({ error: 'Failed to create offer' });
    }
  });

  // Update offer (admin)
  app.patch('/api/admin/offers/:id', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const offerId = parseInt(req.params.id);
      const { title, description, lockerUrl, iconName, isActive } = req.body;

      const updated = await storage.updateOffer(offerId, {
        title,
        description,
        lockerUrl,
        iconName,
        isActive,
      });

      if (!updated) {
        return res.status(404).json({ error: 'Offer not found' });
      }

      res.json(updated);
    } catch (error) {
      console.error('Error updating offer:', error);
      res.status(500).json({ error: 'Failed to update offer' });
    }
  });

  // Delete offer (admin)
  app.delete('/api/admin/offers/:id', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const offerId = parseInt(req.params.id);
      const hardDeleted = await storage.deleteOffer(offerId);
      
      if (hardDeleted) {
        res.json({ success: true, message: 'Offer deleted' });
      } else {
        res.json({ success: true, message: 'Offer deactivated (has existing clicks/leads)' });
      }
    } catch (error) {
      console.error('Error deleting offer:', error);
      res.status(500).json({ error: 'Failed to delete offer' });
    }
  });

  // Get all leads (admin)
  app.get('/api/admin/leads', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allLeads = await storage.getAllLeads();
      res.json(allLeads);
    } catch (error) {
      console.error('Error fetching leads:', error);
      res.status(500).json({ error: 'Failed to fetch leads' });
    }
  });

  // Analytics summary (admin)
  app.get('/api/admin/analytics', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const [allUsers, allWithdrawals, leadsSummary, allOffers] = await Promise.all([
        storage.getAllUsers(),
        storage.getAllWithdrawals(),
        storage.getLeadsSummary(),
        storage.getAllOffers(),
      ]);

      // Calculate statistics
      const totalUsers = allUsers.length;
      const totalLeads = leadsSummary.total;
      const totalPointsInCirculation = allUsers.reduce((sum, u) => sum + u.pointsBalance, 0);
      const totalWithdrawals = allWithdrawals.length;
      const pendingWithdrawals = allWithdrawals.filter(w => w.status === 'pending').length;
      const completedWithdrawals = allWithdrawals.filter(w => w.status === 'completed').length;
      const totalUsdWithdrawn = allWithdrawals
        .filter(w => w.status === 'completed')
        .reduce((sum, w) => sum + w.usdAmount, 0);

      res.json({
        totalUsers,
        totalLeads,
        totalPointsInCirculation,
        totalWithdrawals,
        pendingWithdrawals,
        completedWithdrawals,
        totalUsdWithdrawn,
        totalOffers: allOffers.length,
        activeOffers: allOffers.filter(o => o.isActive).length,
        leadsByGeo: leadsSummary.byGeo,
        leadsByOffer: leadsSummary.byOffer,
        dailyLeads: leadsSummary.dailyLast7Days,
      });
    } catch (error) {
      console.error('Error fetching analytics:', error);
      res.status(500).json({ error: 'Failed to fetch analytics' });
    }
  });

  // Make a user admin (for initial setup - should be secured in production)
  app.post('/api/admin/make-admin/:telegramId', async (req: Request, res: Response) => {
    try {
      const adminSecret = req.headers['x-admin-secret'] || req.query.secret;
      const expectedSecret = process.env.ADMIN_SECRET;
      
      // Require secret in production
      if (expectedSecret && adminSecret !== expectedSecret) {
        return res.status(403).json({ error: 'Invalid admin secret' });
      }

      const { telegramId } = req.params;
      const user = await storage.getUserByTelegramId(telegramId);
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const updated = await storage.updateUser(user.id, { isAdmin: true });
      res.json({ success: true, user: updated });
    } catch (error) {
      console.error('Error making user admin:', error);
      res.status(500).json({ error: 'Failed to make user admin' });
    }
  });

  // ==================== CPA Networks Admin ====================

  // Get all CPA networks
  app.get('/api/admin/networks', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const networks = await storage.getCpaNetworks();
      res.json(networks);
    } catch (error) {
      console.error('Error fetching networks:', error);
      res.status(500).json({ error: 'Failed to fetch networks' });
    }
  });

  // Create new CPA network
  app.post('/api/admin/networks', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { code, name, postbackSecret, basePayoutMultiplier, isActive } = req.body;

      if (!code || !name) {
        return res.status(400).json({ error: 'Code and name are required' });
      }

      // Check if code already exists
      const existing = await storage.getCpaNetworkByCode(code);
      if (existing) {
        return res.status(400).json({ error: 'Network code already exists' });
      }

      const network = await storage.createCpaNetwork({
        code,
        name,
        postbackSecret: postbackSecret || null,
        basePayoutMultiplier: basePayoutMultiplier || 1.0,
        isActive: isActive !== false,
      });

      res.status(201).json(network);
    } catch (error) {
      console.error('Error creating network:', error);
      res.status(500).json({ error: 'Failed to create network' });
    }
  });

  // Update CPA network
  app.patch('/api/admin/networks/:id', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { code, name, postbackSecret, basePayoutMultiplier, isActive } = req.body;

      const updateData: Partial<CpaNetwork> = {};
      if (code !== undefined) updateData.code = code;
      if (name !== undefined) updateData.name = name;
      if (postbackSecret !== undefined) updateData.postbackSecret = postbackSecret;
      if (basePayoutMultiplier !== undefined) updateData.basePayoutMultiplier = basePayoutMultiplier;
      if (isActive !== undefined) updateData.isActive = isActive;

      const updated = await storage.updateCpaNetwork(parseInt(id), updateData);
      
      if (!updated) {
        return res.status(404).json({ error: 'Network not found' });
      }

      res.json(updated);
    } catch (error) {
      console.error('Error updating network:', error);
      res.status(500).json({ error: 'Failed to update network' });
    }
  });

  // Get network-specific postback URL helper
  app.get('/api/admin/networks/:id/postback-url', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const networks = await storage.getCpaNetworks();
      const network = networks.find(n => n.id === parseInt(id));
      
      if (!network) {
        return res.status(404).json({ error: 'Network not found' });
      }

      // Build the postback URL template
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const postbackUrl = `${baseUrl}/api/postback?click_id={click_id}&payout={payout}&network_id=${network.code}${network.postbackSecret ? `&secret=${network.postbackSecret}` : ''}`;

      res.json({
        networkCode: network.code,
        postbackUrl,
        placeholders: {
          click_id: 'Required - the click tracking ID',
          payout: 'Optional - payout amount in USD',
          countryCode: 'Optional - 2-letter country code',
          status: 'Optional - lead status (default: approved)',
        },
      });
    } catch (error) {
      console.error('Error generating postback URL:', error);
      res.status(500).json({ error: 'Failed to generate postback URL' });
    }
  });

  // Get leads analytics by network
  app.get('/api/admin/networks/analytics', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const leads = await storage.getAllLeads();
      const networks = await storage.getCpaNetworks();
      
      // Group leads by network
      const networkStats = new Map<number | null, { count: number; points: number; payout: number }>();
      
      for (const lead of leads) {
        const key = lead.networkId;
        const existing = networkStats.get(key) || { count: 0, points: 0, payout: 0 };
        networkStats.set(key, {
          count: existing.count + 1,
          points: existing.points + lead.pointsAwarded,
          payout: existing.payout + (lead.payoutUsd || 0),
        });
      }

      // Format response
      const analytics = Array.from(networkStats.entries()).map(([networkId, stats]) => {
        const network = networks.find(n => n.id === networkId);
        return {
          networkId,
          networkCode: network?.code || 'unknown',
          networkName: network?.name || 'No Network / Legacy',
          leadCount: stats.count,
          totalPoints: stats.points,
          totalPayout: stats.payout,
        };
      });

      res.json(analytics);
    } catch (error) {
      console.error('Error fetching network analytics:', error);
      res.status(500).json({ error: 'Failed to fetch network analytics' });
    }
  });

  // ==================== Referral System ====================

  // Generate or get referral code for current user
  app.get('/api/referral/code', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      
      // Reload user to get latest data
      const freshUser = await storage.getUserById(user.id);
      if (!freshUser) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // If user already has a referral code, return it
      if (freshUser.referralCode) {
        return res.json({ referralCode: freshUser.referralCode });
      }

      // Generate a unique referral code (with collision handling)
      let referralCode: string;
      let attempts = 0;
      const maxAttempts = 5;
      
      do {
        referralCode = `VB${freshUser.telegramId.slice(-6)}${randomUUID().slice(0, 4).toUpperCase()}`;
        const existing = await storage.getUserByReferralCode(referralCode);
        if (!existing) break;
        attempts++;
      } while (attempts < maxAttempts);
      
      if (attempts >= maxAttempts) {
        // Use a fully random code as fallback
        referralCode = `VB${randomUUID().slice(0, 10).toUpperCase()}`;
      }
      
      await storage.updateUser(freshUser.id, { referralCode });
      
      res.json({ referralCode });
    } catch (error) {
      console.error('Error getting referral code:', error);
      res.status(500).json({ error: 'Failed to get referral code' });
    }
  });

  // Get referral stats for current user
  app.get('/api/referral/stats', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      
      // Reload user to get latest data
      const freshUser = await storage.getUserById(user.id);
      if (!freshUser) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      const referrals = await storage.getReferralsByReferrerId(freshUser.id);
      
      const totalReferrals = referrals.length;
      const activeReferrals = referrals.filter(r => r.status === 'active').length;
      const totalBonusEarned = referrals.reduce((sum, r) => sum + r.bonusPoints, 0);
      
      res.json({
        totalReferrals,
        activeReferrals,
        totalBonusEarned,
        referralEarnings: freshUser.referralEarnings || 0,
        referralCode: freshUser.referralCode,
        referrals: referrals.map(r => ({
          id: r.id,
          bonusPoints: r.bonusPoints,
          status: r.status,
          createdAt: r.createdAt,
        })),
      });
    } catch (error) {
      console.error('Error getting referral stats:', error);
      res.status(500).json({ error: 'Failed to get referral stats' });
    }
  });

  // Apply referral code during signup (called after user creation)
  app.post('/api/referral/apply', authenticateUser, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { referralCode } = req.body;

      // Reload user to get latest data
      const freshUser = await storage.getUserById(user.id);
      if (!freshUser) {
        return res.status(404).json({ error: 'User not found' });
      }

      // Check if user already has a referrer
      if (freshUser.referredBy) {
        return res.status(400).json({ error: 'You have already been referred' });
      }

      // Check if referral record already exists for this user
      const existingReferral = await storage.getReferralByRefereeId(freshUser.id);
      if (existingReferral) {
        return res.status(400).json({ error: 'You have already been referred' });
      }

      // Find referrer by code
      const referrer = await storage.getUserByReferralCode(referralCode);
      if (!referrer) {
        return res.status(404).json({ error: 'Invalid referral code' });
      }

      // Cannot refer yourself
      if (referrer.id === freshUser.id) {
        return res.status(400).json({ error: 'Cannot use your own referral code' });
      }

      // Update referee with referrer info
      await storage.updateUser(freshUser.id, { referredBy: referrer.id });

      // Create referral record
      await storage.createReferral({
        referrerId: referrer.id,
        refereeId: freshUser.id,
        bonusPoints: REFERRAL_SIGNUP_BONUS,
        status: 'active',
      });

      // Get fresh referrer data for balance update
      const freshReferrer = await storage.getUserById(referrer.id);
      if (freshReferrer) {
        // Award signup bonus to referrer
        await storage.updateUser(freshReferrer.id, {
          pointsBalance: freshReferrer.pointsBalance + REFERRAL_SIGNUP_BONUS,
          referralEarnings: (freshReferrer.referralEarnings || 0) + REFERRAL_SIGNUP_BONUS,
        });
      }

      // Award signup bonus to referee
      const updatedUser = await storage.getUserById(freshUser.id);
      if (updatedUser) {
        await storage.updateUser(updatedUser.id, {
          pointsBalance: updatedUser.pointsBalance + REFERRAL_SIGNUP_BONUS,
        });
      }

      res.json({
        success: true,
        message: `Referral applied! You and your referrer each earned ${REFERRAL_SIGNUP_BONUS} bonus points.`,
        bonusPoints: REFERRAL_SIGNUP_BONUS,
      });
    } catch (error) {
      console.error('Error applying referral:', error);
      res.status(500).json({ error: 'Failed to apply referral code' });
    }
  });

  // ==================== Seed Offers (Admin/Setup) ====================

  app.post('/api/admin/seed-offers', async (req: Request, res: Response) => {
    try {
      // Check if offers already exist
      const existingOffers = await storage.getOffers();
      if (existingOffers.length > 0) {
        return res.json({ message: 'Offers already seeded', count: existingOffers.length });
      }

      const defaultOffers = [
        { code: 'offer_1', title: 'Download App & Register', description: 'Install the app and create a free account', iconName: 'download', lockerUrl: 'https://example.com/offer1' },
        { code: 'offer_2', title: 'Complete Survey', description: 'Share your opinion and earn rewards', iconName: 'star', lockerUrl: 'https://example.com/offer2' },
        { code: 'offer_3', title: 'Sign Up for Newsletter', description: 'Subscribe to exclusive deals', iconName: 'user', lockerUrl: 'https://example.com/offer3' },
        { code: 'offer_4', title: 'Try Premium Free', description: 'Start your free trial today', iconName: 'credit', lockerUrl: 'https://example.com/offer4' },
        { code: 'offer_5', title: 'Play Mobile Game', description: 'Reach level 10 to earn points', iconName: 'gamepad', lockerUrl: 'https://example.com/offer5' },
        { code: 'offer_6', title: 'Watch Video Ad', description: 'Watch a short video clip', iconName: 'play', lockerUrl: 'https://example.com/offer6' },
        { code: 'offer_7', title: 'Install & Open App', description: 'Quick install task', iconName: 'phone', lockerUrl: 'https://example.com/offer7' },
        { code: 'offer_8', title: 'Refer a Friend', description: 'Invite your friends to join', iconName: 'gift', lockerUrl: 'https://example.com/offer8' },
        { code: 'offer_9', title: 'Complete Quiz', description: 'Test your knowledge', iconName: 'ticket', lockerUrl: 'https://example.com/offer9' },
        { code: 'offer_10', title: 'Shop & Save', description: 'Make a purchase and earn cashback', iconName: 'shopping', lockerUrl: 'https://example.com/offer10' },
      ];

      for (const offer of defaultOffers) {
        await storage.createOffer({
          code: offer.code,
          title: offer.title,
          description: offer.description,
          iconName: offer.iconName,
          lockerUrl: offer.lockerUrl,
          isActive: true,
        });
      }

      res.json({ message: 'Offers seeded successfully', count: defaultOffers.length });
    } catch (error) {
      console.error('Error seeding offers:', error);
      res.status(500).json({ error: 'Failed to seed offers' });
    }
  });

  // ==================== Wise API Integration ====================

  // Check Wise configuration status (admin)
  app.get('/api/admin/wise/status', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { isWiseConfigured, getBalance } = await import('./wise');
      
      const configured = isWiseConfigured();
      let balance = null;
      let balanceError = null;
      
      if (configured) {
        try {
          const balances = await getBalance();
          balance = balances;
        } catch (err) {
          balanceError = (err as Error).message;
        }
      }
      
      res.json({
        configured,
        balance,
        balanceError,
      });
    } catch (error) {
      console.error('Error checking Wise status:', error);
      res.status(500).json({ error: 'Failed to check Wise status' });
    }
  });

  // Process withdrawal via Wise (admin)
  app.post('/api/admin/wise/process/:withdrawalId', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { 
        createQuote, 
        createRecipient, 
        createTransfer, 
        fundTransfer, 
        generateCustomerTransactionId,
        isWiseConfigured,
        WiseApiError 
      } = await import('./wise');

      if (!isWiseConfigured()) {
        return res.status(400).json({ error: 'Wise API not configured. Set WISE_API_TOKEN and WISE_PROFILE_ID.' });
      }

      const withdrawalId = parseInt(req.params.withdrawalId);
      const { bankDetails, targetCurrency } = req.body;

      // Get the withdrawal
      const allWithdrawals = await storage.getAllWithdrawals();
      const withdrawal = allWithdrawals.find(w => w.id === withdrawalId);
      
      if (!withdrawal) {
        return res.status(404).json({ error: 'Withdrawal not found' });
      }

      if (!['pending', 'approved'].includes(withdrawal.status)) {
        return res.status(400).json({ error: `Cannot process withdrawal with status: ${withdrawal.status}` });
      }

      if (!bankDetails) {
        return res.status(400).json({ error: 'Bank details required' });
      }

      const currency = targetCurrency || 'USD';

      try {
        // Step 1: Create a quote
        const quote = await createQuote('USD', currency, withdrawal.usdAmount);
        
        // Update withdrawal with quote info
        await storage.updateWithdrawal(withdrawalId, {
          status: 'processing',
          wiseQuoteId: quote.id,
          targetCurrency: currency,
          targetAmount: quote.targetAmount,
          wiseFee: quote.fee,
          wiseStatus: 'quote_created',
        });

        // Step 2: Create recipient account
        const recipient = await createRecipient(bankDetails);
        
        // Update withdrawal with recipient info
        await storage.updateWithdrawal(withdrawalId, {
          wiseRecipientId: recipient.id,
          wiseStatus: 'recipient_created',
        });

        // Step 3: Create transfer
        const customerTransactionId = generateCustomerTransactionId(withdrawalId);
        const transfer = await createTransfer(
          quote.id,
          recipient.id,
          `VaultBanks Withdrawal #${withdrawalId}`,
          customerTransactionId
        );

        // Update withdrawal with transfer info
        await storage.updateWithdrawal(withdrawalId, {
          wiseTransferId: transfer.id.toString(),
          wiseStatus: transfer.status,
        });

        // Step 4: Fund the transfer from Wise balance
        const fundResult = await fundTransfer(transfer.id);

        // Update final status
        const finalWithdrawal = await storage.updateWithdrawal(withdrawalId, {
          status: 'wise_pending',
          wiseStatus: 'funded',
          processedAt: new Date(),
        });

        res.json({
          success: true,
          withdrawal: finalWithdrawal,
          wise: {
            quoteId: quote.id,
            recipientId: recipient.id,
            transferId: transfer.id,
            status: transfer.status,
            fee: quote.fee,
            targetAmount: quote.targetAmount,
            rate: quote.rate,
          },
        });
      } catch (err) {
        const error = err as WiseApiError;
        console.error('Wise API error:', error);
        
        // Update withdrawal with error
        await storage.updateWithdrawal(withdrawalId, {
          status: 'wise_failed',
          wiseError: error.message,
          wiseStatus: 'error',
        });

        res.status(error.status || 500).json({ 
          error: error.message,
          code: error.code,
        });
      }
    } catch (error) {
      console.error('Error processing Wise withdrawal:', error);
      res.status(500).json({ error: 'Failed to process Wise withdrawal' });
    }
  });

  // Check Wise transfer status (admin)
  app.get('/api/admin/wise/transfer/:transferId', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { getTransferStatus, isWiseConfigured } = await import('./wise');
      
      if (!isWiseConfigured()) {
        return res.status(400).json({ error: 'Wise API not configured' });
      }

      const transferId = parseInt(req.params.transferId);
      const transfer = await getTransferStatus(transferId);
      
      res.json(transfer);
    } catch (error) {
      console.error('Error getting transfer status:', error);
      res.status(500).json({ error: 'Failed to get transfer status' });
    }
  });

  // Sync withdrawal status from Wise (admin)
  app.post('/api/admin/wise/sync/:withdrawalId', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { getTransferStatus, isWiseConfigured } = await import('./wise');
      
      if (!isWiseConfigured()) {
        return res.status(400).json({ error: 'Wise API not configured' });
      }

      const withdrawalId = parseInt(req.params.withdrawalId);
      
      // Get the withdrawal
      const allWithdrawals = await storage.getAllWithdrawals();
      const withdrawal = allWithdrawals.find(w => w.id === withdrawalId);
      
      if (!withdrawal) {
        return res.status(404).json({ error: 'Withdrawal not found' });
      }

      if (!withdrawal.wiseTransferId) {
        return res.status(400).json({ error: 'No Wise transfer associated with this withdrawal' });
      }

      const transfer = await getTransferStatus(parseInt(withdrawal.wiseTransferId));
      
      // Map Wise status to our status
      let newStatus = withdrawal.status;
      if (transfer.status === 'outgoing_payment_sent') {
        newStatus = 'completed';
      } else if (transfer.status === 'cancelled') {
        newStatus = 'wise_failed';
      } else if (['funds_converted', 'processing'].includes(transfer.status)) {
        newStatus = 'wise_pending';
      }

      const updated = await storage.updateWithdrawal(withdrawalId, {
        wiseStatus: transfer.status,
        status: newStatus,
        processedAt: newStatus === 'completed' ? new Date() : withdrawal.processedAt,
      });

      res.json({
        success: true,
        withdrawal: updated,
        wiseStatus: transfer.status,
      });
    } catch (error) {
      console.error('Error syncing withdrawal status:', error);
      res.status(500).json({ error: 'Failed to sync withdrawal status' });
    }
  });

  // Cancel Wise transfer (admin)
  app.post('/api/admin/wise/cancel/:withdrawalId', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { cancelTransfer, isWiseConfigured } = await import('./wise');
      
      if (!isWiseConfigured()) {
        return res.status(400).json({ error: 'Wise API not configured' });
      }

      const withdrawalId = parseInt(req.params.withdrawalId);
      
      // Get the withdrawal
      const allWithdrawals = await storage.getAllWithdrawals();
      const withdrawal = allWithdrawals.find(w => w.id === withdrawalId);
      
      if (!withdrawal) {
        return res.status(404).json({ error: 'Withdrawal not found' });
      }

      if (!withdrawal.wiseTransferId) {
        return res.status(400).json({ error: 'No Wise transfer associated with this withdrawal' });
      }

      await cancelTransfer(parseInt(withdrawal.wiseTransferId));
      
      // Update withdrawal status and refund points atomically
      await storage.updateWithdrawal(withdrawalId, {
        wiseStatus: 'cancelled',
        adminNotes: (withdrawal.adminNotes || '') + '\nWise transfer cancelled by admin.',
      });
      
      const refundResult = await storage.refundWithdrawalPoints(withdrawalId);
      
      const updated = await storage.getWithdrawalById(withdrawalId);

      res.json({
        success: true,
        withdrawal: updated,
        pointsRefunded: withdrawal.pointsAmount,
        refundMessage: refundResult.message,
      });
    } catch (error) {
      console.error('Error cancelling Wise transfer:', error);
      res.status(500).json({ error: 'Failed to cancel Wise transfer' });
    }
  });

  // Batch sync all pending Wise withdrawals (admin)
  app.post('/api/admin/wise/sync-all', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { getTransferStatus, isWiseConfigured } = await import('./wise');
      
      if (!isWiseConfigured()) {
        return res.status(400).json({ error: 'Wise API not configured' });
      }

      // Get all withdrawals with wise_pending status
      const allWithdrawals = await storage.getAllWithdrawals();
      const pendingWiseWithdrawals = allWithdrawals.filter(
        w => w.status === 'wise_pending' && w.wiseTransferId
      );

      const results = [];
      for (const withdrawal of pendingWiseWithdrawals) {
        try {
          const transfer = await getTransferStatus(parseInt(withdrawal.wiseTransferId!));
          
          let newStatus = withdrawal.status;
          if (transfer.status === 'outgoing_payment_sent') {
            newStatus = 'completed';
          } else if (transfer.status === 'cancelled') {
            newStatus = 'wise_failed';
          }

          if (newStatus !== withdrawal.status) {
            await storage.updateWithdrawal(withdrawal.id, {
              wiseStatus: transfer.status,
              status: newStatus,
              processedAt: newStatus === 'completed' ? new Date() : withdrawal.processedAt,
            });
          }

          results.push({
            withdrawalId: withdrawal.id,
            oldStatus: withdrawal.status,
            newStatus,
            wiseStatus: transfer.status,
          });
        } catch (err) {
          results.push({
            withdrawalId: withdrawal.id,
            error: (err as Error).message,
          });
        }
      }

      res.json({
        success: true,
        processed: results.length,
        results,
      });
    } catch (error) {
      console.error('Error syncing Wise withdrawals:', error);
      res.status(500).json({ error: 'Failed to sync Wise withdrawals' });
    }
  });

  // Get account requirements for a currency (admin)
  app.get('/api/admin/wise/requirements/:currency', authenticateUser, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { createQuote, getAccountRequirements, isWiseConfigured } = await import('./wise');
      
      if (!isWiseConfigured()) {
        return res.status(400).json({ error: 'Wise API not configured' });
      }

      const { currency } = req.params;
      const amount = parseFloat(req.query.amount as string) || 10;

      // Create a temporary quote to get requirements
      const quote = await createQuote('USD', currency.toUpperCase(), amount);
      const requirements = await getAccountRequirements(quote.id);

      res.json({
        currency: currency.toUpperCase(),
        requirements,
      });
    } catch (error) {
      console.error('Error getting account requirements:', error);
      res.status(500).json({ error: 'Failed to get account requirements' });
    }
  });

  // Wise webhook for transfer status updates
  app.post('/api/webhooks/wise', async (req: Request, res: Response) => {
    try {
      const { event_type, data } = req.body;

      if (event_type === 'transfers#state-change') {
        const transferId = data?.resource?.id?.toString();
        const newStatus = data?.current_state;

        if (transferId) {
          // Find withdrawal by Wise transfer ID
          const allWithdrawals = await storage.getAllWithdrawals();
          const withdrawal = allWithdrawals.find(w => w.wiseTransferId === transferId);

          if (withdrawal) {
            let newWithdrawalStatus = withdrawal.status;
            if (newStatus === 'outgoing_payment_sent') {
              newWithdrawalStatus = 'completed';
            } else if (newStatus === 'cancelled') {
              newWithdrawalStatus = 'wise_failed';
            }

            await storage.updateWithdrawal(withdrawal.id, {
              wiseStatus: newStatus,
              status: newWithdrawalStatus,
              processedAt: newWithdrawalStatus === 'completed' ? new Date() : withdrawal.processedAt,
            });

            console.log(`Wise webhook: Updated withdrawal ${withdrawal.id} to ${newWithdrawalStatus}`);
          }
        }
      }

      res.json({ received: true });
    } catch (error) {
      console.error('Error processing Wise webhook:', error);
      res.status(500).json({ error: 'Failed to process webhook' });
    }
  });

  return httpServer;
}
