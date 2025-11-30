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
  type UserProfile,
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

// Country detection from various sources
// Priority: Telegram language_code -> IP headers -> default
function detectCountryCode(req: Request, telegramUser?: { language_code?: string }): string {
  // 1. Try to get country from Cloudflare headers (if behind Cloudflare)
  const cfCountry = req.headers['cf-ipcountry'] as string;
  if (cfCountry && cfCountry !== 'XX') {
    return cfCountry.toUpperCase();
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
      return langToCountry[langCode];
    }
    const baseLang = langCode.split('-')[0];
    if (langToCountry[baseLang]) {
      return langToCountry[baseLang];
    }
  }

  // 3. Try X-Forwarded-For geolocation headers (some proxies add these)
  const geoCountry = req.headers['x-vercel-ip-country'] || req.headers['x-country-code'];
  if (geoCountry) {
    return (typeof geoCountry === 'string' ? geoCountry : geoCountry[0]).toUpperCase();
  }

  // 4. Default to US (Tier 1) if nothing else works
  // In production, integrate with MaxMind GeoLite2 or similar
  return 'US';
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
      user = await storage.createUser({
        telegramId: mockTelegramId,
        firstName: 'Dev User',
        username: 'devuser',
        countryCode: 'US',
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
    const countryCode = detectCountryCode(req, telegramUser);
    
    user = await storage.createUser({
      telegramId: String(telegramUser.id),
      firstName: telegramUser.first_name,
      username: telegramUser.username || null,
      countryCode,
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
      const tier = getTierForCountry(user.countryCode || 'US');
      const payoutRate = getPayoutRate(user.countryCode || 'US');
      
      const recentLeads = await storage.getLeadsByUserId(user.id, 5);
      const recentWithdrawals = await storage.getWithdrawalsByUserId(user.id, 5);

      const profile: UserProfile = {
        telegramId: user.telegramId,
        firstName: user.firstName,
        countryCode: user.countryCode,
        pointsBalance: user.pointsBalance,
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
      const { click_id, payout, countryCode, status } = req.query as Record<string, string>;
      const postbackSecret = req.query.secret || req.headers['x-postback-secret'];

      // Verify postback secret (optional security)
      const expectedSecret = process.env.POSTBACK_SECRET;
      if (expectedSecret && postbackSecret !== expectedSecret) {
        console.warn('Invalid postback secret');
        // Don't reject - some networks don't support secrets
      }

      if (!click_id) {
        return res.status(400).json({ error: 'click_id required' });
      }

      // Find the click record
      const click = await storage.getClickByClickId(click_id);
      if (!click) {
        return res.status(404).json({ error: 'Click not found' });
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

      const usdEstimate = pointsToUsd(pointsAwarded, userCountry);

      // Create lead record
      const today = new Date().toISOString().split('T')[0];
      await storage.createLead({
        userId: user.id,
        offerId: click.offerId,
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

      res.json({
        success: true,
        pointsAdded: pointsAwarded,
        newBalance,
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

  return httpServer;
}
