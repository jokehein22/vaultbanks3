import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { randomUUID } from "crypto";
import { 
  hashPassword, 
  comparePasswords, 
  requireAuth, 
  requireAdmin,
  generateReferralCode
} from "./auth";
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
  MAX_STEPS_PER_DAY,
  STEP_TIMER_MIN_SECONDS,
  STEP_TIMER_MAX_SECONDS,
  STEP_BASE_POINTS,
  type UserProfile,
  type CpaNetwork,
  type StepInfo,
  type StepsProgressResponse,
} from "@shared/schema";
import { getCopilotAdvice, type CopilotContext } from "./gemini";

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
  isDetected: boolean;
  source: 'cloudflare' | 'browser' | 'proxy' | 'default';
}

// Country detection from various sources
function detectCountryCode(req: Request, browserLocale?: string): CountryDetectionResult {
  // 1. Try to get country from Cloudflare headers (if behind Cloudflare)
  const cfCountry = req.headers['cf-ipcountry'] as string;
  if (cfCountry && cfCountry !== 'XX') {
    return { countryCode: cfCountry.toUpperCase(), isDetected: true, source: 'cloudflare' };
  }

  // 2. Try browser locale if provided
  if (browserLocale) {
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
    
    const langCode = browserLocale.toUpperCase();
    if (langToCountry[langCode]) {
      return { countryCode: langToCountry[langCode], isDetected: true, source: 'browser' };
    }
    const baseLang = langCode.split('-')[0];
    if (langToCountry[baseLang]) {
      return { countryCode: langToCountry[baseLang], isDetected: true, source: 'browser' };
    }
  }

  // 3. Try X-Forwarded-For geolocation headers
  const geoCountry = req.headers['x-vercel-ip-country'] || req.headers['x-country-code'];
  if (geoCountry) {
    const code = (typeof geoCountry === 'string' ? geoCountry : geoCountry[0]).toUpperCase();
    return { countryCode: code, isDetected: true, source: 'proxy' };
  }

  // 4. Default to Tier 3
  return { countryCode: 'DEFAULT', isDetected: false, source: 'default' };
}

// Helper to build user profile response
async function buildUserProfile(user: any): Promise<UserProfile> {
  const isCountryDetected = user.countryCode !== null;
  const effectiveCountry = user.countryCode || 'DEFAULT';
  const tier = getTierForCountry(effectiveCountry);
  const payoutRate = getPayoutRate(effectiveCountry);
  const estimatedUsd = (user.pointsBalance / payoutRate.points) * payoutRate.usd;
  
  const recentLeads = await storage.getLeadsByUserId(user.id, 5);
  const recentWithdrawals = await storage.getWithdrawalsByUserId(user.id, 5);

  return {
    id: user.id,
    email: user.email,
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
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // ==================== Auth Routes ====================
  
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const { email, password, firstName, referralCode, browserLocale } = req.body;

      if (!email || !password || !firstName) {
        return res.status(400).json({ error: 'Email, password, and name are required' });
      }

      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters' });
      }

      // Check if user exists
      const existingUser = await storage.getUserByEmail(email.toLowerCase());
      if (existingUser) {
        return res.status(400).json({ error: 'Email already registered' });
      }

      // Detect country from request
      const detection = detectCountryCode(req, browserLocale);

      // Hash password
      const passwordHash = await hashPassword(password);

      // Generate unique referral code for new user
      const newReferralCode = generateReferralCode();

      // Create user
      const user = await storage.createUser({
        email: email.toLowerCase(),
        passwordHash,
        firstName,
        username: null,
        countryCode: detection.isDetected ? detection.countryCode : null,
        pointsBalance: 0,
        lifetimeLeads: 0,
        lastLeadTime: null,
        referralCode: newReferralCode,
        referredBy: null,
        referralEarnings: 0,
      });

      // Handle referral if code provided
      if (referralCode) {
        const referrer = await storage.getUserByReferralCode(referralCode.toUpperCase());
        if (referrer && referrer.id !== user.id) {
          // Link referral
          await storage.updateUser(user.id, { referredBy: referrer.id });
          
          // Award signup bonus to both
          await storage.updateUser(user.id, { 
            pointsBalance: user.pointsBalance + REFERRAL_SIGNUP_BONUS 
          });
          await storage.updateUser(referrer.id, { 
            pointsBalance: referrer.pointsBalance + REFERRAL_SIGNUP_BONUS,
            referralEarnings: (referrer.referralEarnings || 0) + REFERRAL_SIGNUP_BONUS
          });

          // Create referral record
          await storage.createReferral({
            referrerId: referrer.id,
            refereeId: user.id,
            bonusPoints: REFERRAL_SIGNUP_BONUS,
            status: 'active',
          });
        }
      }

      // Set session
      req.session.userId = user.id;

      // Refresh user data after potential referral bonus
      const refreshedUser = await storage.getUserById(user.id);
      const profile = await buildUserProfile(refreshedUser);

      res.json({ user: profile, message: 'Account created successfully' });
    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({ error: 'Registration failed' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const user = await storage.getUserByEmail(email.toLowerCase());
      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const isValidPassword = await comparePasswords(password, user.passwordHash);
      if (!isValidPassword) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      // Set session
      req.session.userId = user.id;

      const profile = await buildUserProfile(user);
      res.json({ user: profile, message: 'Login successful' });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Login failed' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: 'Logout failed' });
      }
      res.json({ message: 'Logged out successfully' });
    });
  });

  app.get('/api/auth/session', async (req: Request, res: Response) => {
    if (!req.session.userId) {
      return res.json({ authenticated: false });
    }

    const user = await storage.getUserById(req.session.userId);
    if (!user) {
      req.session.destroy(() => {});
      return res.json({ authenticated: false });
    }

    const profile = await buildUserProfile(user);
    res.json({ authenticated: true, user: profile });
  });

  // ==================== User Profile ====================
  
  app.get('/api/me', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const profile = await buildUserProfile(user);
      res.json(profile);
    } catch (error) {
      console.error('Error getting user profile:', error);
      res.status(500).json({ error: 'Failed to get profile' });
    }
  });

  // ==================== Offers ====================

  app.get('/api/offers', requireAuth, async (req: Request, res: Response) => {
    try {
      const offers = await storage.getOffers();
      res.json(offers);
    } catch (error) {
      console.error('Error getting offers:', error);
      res.status(500).json({ error: 'Failed to get offers' });
    }
  });

  // ==================== Click Tracking ====================

  app.post('/api/click', requireAuth, async (req: Request, res: Response) => {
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
        
        if (!network) {
          return res.status(400).json({ error: `Unknown network: ${network_id}` });
        }
        if (!network.isActive) {
          return res.status(400).json({ error: `Network ${network_id} is inactive` });
        }
        
        if (network.postbackSecret && postbackSecret !== network.postbackSecret) {
          console.warn(`Invalid postback secret for network ${network_id}`);
          return res.status(403).json({ error: 'Invalid postback secret' });
        }
      } else {
        const expectedSecret = process.env.POSTBACK_SECRET;
        if (expectedSecret && postbackSecret !== expectedSecret) {
          console.warn('Invalid postback secret');
        }
      }

      if (!click_id) {
        return res.status(400).json({ error: 'click_id required' });
      }

      // Check if this is a Steps progression postback
      if (click_id.startsWith('step_')) {
        // Handle step-based postback
        const stepClick = await storage.getStepClickByClickId(click_id);
        if (!stepClick) {
          return res.status(404).json({ error: 'Step click not found' });
        }

        // Check if already rewarded
        if (stepClick.status === 'rewarded') {
          return res.json({
            success: false,
            error: 'Step already rewarded',
            stepNumber: stepClick.stepNumber
          });
        }

        const user = await storage.getUserById(stepClick.userId);
        if (!user) {
          return res.status(404).json({ error: 'User not found' });
        }

        // Calculate points based on payout or use base points
        const userCountry = countryCode || user.countryCode || 'US';
        let pointsAwarded = STEP_BASE_POINTS;
        let payoutUsd = 0;

        if (payout) {
          payoutUsd = parseFloat(payout);
          const payoutRate = getPayoutRate(userCountry);
          const baseRate = payoutRate.usd / payoutRate.points;
          pointsAwarded = Math.floor(payoutUsd / baseRate);
        }

        // Apply network multiplier if provided
        if (network && network.basePayoutMultiplier !== 1.0) {
          pointsAwarded = Math.floor(pointsAwarded * network.basePayoutMultiplier);
        }

        // Update step click as rewarded
        await storage.updateStepClick(stepClick.id, {
          status: 'rewarded',
          pointsAwarded,
          rewardedAt: new Date(),
        });

        // Award points to user
        const newBalance = user.pointsBalance + pointsAwarded;
        await storage.updateUser(user.id, {
          pointsBalance: newBalance,
          lifetimeLeads: user.lifetimeLeads + 1,
          lastLeadTime: new Date(),
        });

        // Handle referral bonus
        let referralBonusAwarded = 0;
        if (user.referredBy) {
          referralBonusAwarded = Math.floor(pointsAwarded * REFERRAL_BONUS_PERCENT / 100);
          if (referralBonusAwarded > 0) {
            const referrer = await storage.getUserById(user.referredBy);
            if (referrer) {
              await storage.updateUser(referrer.id, {
                pointsBalance: referrer.pointsBalance + referralBonusAwarded,
                referralEarnings: (referrer.referralEarnings || 0) + referralBonusAwarded,
              });
              
              const referral = await storage.getReferralByRefereeId(user.id);
              if (referral) {
                await storage.addReferralBonusPoints(referral.id, referralBonusAwarded);
              }
            }
          }
        }

        // Create a lead record for tracking
        const today = new Date().toISOString().split('T')[0];
        const usdEstimate = pointsToUsd(pointsAwarded, userCountry);
        await storage.createLead({
          userId: user.id,
          offerId: null, // Steps don't have offer IDs
          networkId: network?.id || null,
          clickId: click_id,
          countryCode: userCountry,
          pointsAwarded,
          usdEstimateAtAward: usdEstimate,
          payoutUsd: payoutUsd || null,
          status: status || 'approved',
          createdDay: today,
        });

        return res.json({
          success: true,
          type: 'step',
          stepNumber: stepClick.stepNumber,
          pointsAdded: pointsAwarded,
          newBalance,
          referralBonusAwarded,
        });
      }

      // Standard offer click handling
      const click = await storage.getClickByClickId(click_id);
      if (!click) {
        return res.status(404).json({ error: 'Click not found' });
      }

      if (network && click.offerId) {
        const offer = await storage.getOfferById(click.offerId);
        if (offer) {
          if (offer.networkId !== null && offer.networkId !== network.id) {
            return res.status(400).json({ 
              error: 'Network mismatch: offer belongs to a different network',
              expectedNetwork: network.code 
            });
          }
          if (offer.networkId === null) {
            console.warn(`Postback from ${network.code} for unassigned offer ${offer.id} - multiplier not applied`);
            network = undefined;
          }
        }
      }

      const existingLead = await storage.getLeadByClickId(click_id);
      if (existingLead) {
        return res.json({ 
          success: false, 
          error: 'Click already converted',
          leadId: existingLead.id
        });
      }

      const user = await storage.getUserById(click.userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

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

      const userCountry = countryCode || user.countryCode || 'US';
      const payoutRate = getPayoutRate(userCountry);
      
      let pointsAwarded = 100;
      let payoutUsd = 0;
      
      if (payout) {
        payoutUsd = parseFloat(payout);
        const baseRate = payoutRate.usd / payoutRate.points;
        pointsAwarded = Math.floor(payoutUsd / baseRate);
      }

      if (network && network.basePayoutMultiplier !== 1.0) {
        pointsAwarded = Math.floor(pointsAwarded * network.basePayoutMultiplier);
      }

      const usdEstimate = pointsToUsd(pointsAwarded, userCountry);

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

      const newBalance = user.pointsBalance + pointsAwarded;
      await storage.updateUser(user.id, {
        pointsBalance: newBalance,
        lifetimeLeads: user.lifetimeLeads + 1,
        lastLeadTime: new Date(),
      });

      let referralBonusAwarded = 0;
      const freshUser = await storage.getUserById(user.id);
      if (freshUser?.referredBy) {
        referralBonusAwarded = Math.floor(pointsAwarded * REFERRAL_BONUS_PERCENT / 100);
        if (referralBonusAwarded > 0) {
          const referrer = await storage.getUserById(freshUser.referredBy);
          if (referrer) {
            await storage.updateUser(referrer.id, {
              pointsBalance: referrer.pointsBalance + referralBonusAwarded,
              referralEarnings: (referrer.referralEarnings || 0) + referralBonusAwarded,
            });
            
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

  app.get('/api/leads', requireAuth, async (req: Request, res: Response) => {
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

  app.get('/api/withdrawals', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const withdrawals = await storage.getWithdrawalsByUserId(user.id);
      res.json(withdrawals);
    } catch (error) {
      console.error('Error getting withdrawals:', error);
      res.status(500).json({ error: 'Failed to get withdrawals' });
    }
  });

  app.post('/api/withdraw', requireAuth, async (req: Request, res: Response) => {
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

      await storage.createWithdrawal({
        userId: user.id,
        pointsAmount: pointsToWithdraw,
        usdAmount,
        countryCode: userCountry,
        bankInfoSummary,
        status: 'pending',
      });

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

  // ==================== Bank Account ====================

  app.get('/api/bank-account', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const bankAccount = await storage.getBankAccountByUserId(user.id);
      
      if (!bankAccount) {
        return res.json({ saved: false });
      }

      res.json({
        saved: true,
        bankAccount: {
          id: bankAccount.id,
          fullName: bankAccount.fullName,
          country: bankAccount.country,
          bankName: bankAccount.bankName,
          accountNumberLast4: bankAccount.accountNumber.slice(-4),
          hasSwiftBic: !!bankAccount.swiftBic,
          createdAt: bankAccount.createdAt,
          updatedAt: bankAccount.updatedAt,
        }
      });
    } catch (error) {
      console.error('Error getting bank account:', error);
      res.status(500).json({ error: 'Failed to get bank account' });
    }
  });

  app.get('/api/bank-account/full', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const bankAccount = await storage.getBankAccountByUserId(user.id);
      
      if (!bankAccount) {
        return res.status(404).json({ error: 'No saved bank account found' });
      }

      res.json({
        id: bankAccount.id,
        fullName: bankAccount.fullName,
        country: bankAccount.country,
        bankName: bankAccount.bankName,
        accountNumber: bankAccount.accountNumber,
        swiftBic: bankAccount.swiftBic || '',
      });
    } catch (error) {
      console.error('Error getting full bank account:', error);
      res.status(500).json({ error: 'Failed to get bank account' });
    }
  });

  app.post('/api/bank-account', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { fullName, country, bankName, accountNumber, swiftBic } = req.body;

      if (!fullName || !country || !bankName || !accountNumber) {
        return res.status(400).json({ error: 'Missing required bank information' });
      }

      const existingAccount = await storage.getBankAccountByUserId(user.id);

      if (existingAccount) {
        const updatedAccount = await storage.updateBankAccount(user.id, {
          fullName,
          country,
          bankName,
          accountNumber,
          swiftBic: swiftBic || null,
        });

        return res.json({
          message: 'Bank account updated successfully',
          bankAccount: {
            id: updatedAccount!.id,
            fullName: updatedAccount!.fullName,
            country: updatedAccount!.country,
            bankName: updatedAccount!.bankName,
            accountNumberLast4: updatedAccount!.accountNumber.slice(-4),
            hasSwiftBic: !!updatedAccount!.swiftBic,
          }
        });
      }

      const newAccount = await storage.createBankAccount({
        userId: user.id,
        fullName,
        country,
        bankName,
        accountNumber,
        swiftBic: swiftBic || null,
      });

      res.json({
        message: 'Bank account saved successfully',
        bankAccount: {
          id: newAccount.id,
          fullName: newAccount.fullName,
          country: newAccount.country,
          bankName: newAccount.bankName,
          accountNumberLast4: newAccount.accountNumber.slice(-4),
          hasSwiftBic: !!newAccount.swiftBic,
        }
      });
    } catch (error) {
      console.error('Error saving bank account:', error);
      res.status(500).json({ error: 'Failed to save bank account' });
    }
  });

  app.delete('/api/bank-account', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const deleted = await storage.deleteBankAccount(user.id);

      if (!deleted) {
        return res.status(404).json({ error: 'No bank account found to delete' });
      }

      res.json({ message: 'Bank account deleted successfully' });
    } catch (error) {
      console.error('Error deleting bank account:', error);
      res.status(500).json({ error: 'Failed to delete bank account' });
    }
  });

  // ==================== Rewarded Popup ====================

  app.post('/api/rewarded-popup', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { ymid } = req.body;

      if (!ymid || typeof ymid !== 'string') {
        return res.status(400).json({ error: 'ymid required' });
      }

      // Validate ymid format: should contain user's ID for security
      if (!ymid.startsWith(`${user.id}-`)) {
        return res.status(400).json({ error: 'Invalid ymid format' });
      }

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

      const todayCount = await storage.getPopupsCountToday(user.id);
      if (todayCount >= MAX_POPUPS_PER_DAY) {
        return res.status(400).json({ 
          error: 'Daily popup limit reached',
          limit: MAX_POPUPS_PER_DAY,
          current: todayCount
        });
      }

      const existingPopup = await storage.getPopupByYmid(ymid);
      if (existingPopup) {
        return res.status(400).json({ error: 'Popup already claimed' });
      }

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

  app.post('/api/inapp-reward', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;

      const todayCount = await storage.getInappRewardsCountToday(user.id);
      if (todayCount >= MAX_INAPP_REWARDS_PER_DAY) {
        return res.json({ 
          success: false,
          error: 'Daily limit reached',
          limit: MAX_INAPP_REWARDS_PER_DAY,
          current: todayCount
        });
      }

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

      await storage.createInappReward({
        userId: user.id,
      });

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

  // ==================== AI Copilot Routes ====================
  
  // Rate limiting for Copilot API (1 request per 10 seconds per user)
  const copilotRateLimits = new Map<number, number>();
  const COPILOT_COOLDOWN_MS = 10000;

  const VALID_CONTEXTS = ['dashboard', 'offers', 'withdraw', 'history', 'referral'] as const;
  type ValidContext = typeof VALID_CONTEXTS[number];

  app.post('/api/copilot/advice', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { context } = req.body;

      // Validate context
      const validatedContext: ValidContext = VALID_CONTEXTS.includes(context) 
        ? context 
        : 'dashboard';

      // Rate limiting check
      const lastRequest = copilotRateLimits.get(user.id);
      const now = Date.now();
      
      if (lastRequest && (now - lastRequest) < COPILOT_COOLDOWN_MS) {
        return res.status(429).json({ 
          error: 'Too many requests',
          waitSeconds: Math.ceil((COPILOT_COOLDOWN_MS - (now - lastRequest)) / 1000)
        });
      }
      
      copilotRateLimits.set(user.id, now);

      // Build context for Gemini
      const effectiveCountry = user.countryCode || 'DEFAULT';
      const tier = getTierForCountry(effectiveCountry);
      
      // Get recent activity summary
      const recentLeads = await storage.getLeadsByUserId(user.id, 3);
      const recentActivity = recentLeads.length > 0 
        ? `Completed ${recentLeads.length} offers recently` 
        : 'No recent offer completions';

      const copilotContext: CopilotContext = {
        points: user.pointsBalance,
        tier,
        context: validatedContext,
        recentActivity,
        userName: user.firstName,
      };

      const advice = await getCopilotAdvice(copilotContext);
      
      res.json({ 
        message: advice,
        context: copilotContext.context,
      });
    } catch (error) {
      console.error('Copilot API error:', error);
      res.status(500).json({ error: 'Failed to get advice' });
    }
  });

  // ==================== Steps Progression Routes ====================

  // SmartLink URLs for each step (1-10)
  const STEP_SMARTLINKS: Record<number, string> = {
    1: 'https://smrturl.co/8df5fc0',
    2: 'https://smrturl.co/a2b57e1',
    3: 'https://smrturl.co/e469d32',
    4: 'https://smrturl.co/21d6fe2',
    5: 'https://smrturl.co/64033c6',
    6: 'https://smrturl.co/32ed72a',
    7: 'https://smrturl.co/b463ccd',
    8: 'https://smrturl.co/2c9b751',
    9: 'https://smrturl.co/454fb74',
    10: 'https://smrturl.co/775c2d0',
  };

  // Helper: Generate random timer between min and max seconds
  function getRandomTimer(): number {
    return Math.floor(Math.random() * (STEP_TIMER_MAX_SECONDS - STEP_TIMER_MIN_SECONDS + 1)) + STEP_TIMER_MIN_SECONDS;
  }

  // Get user's steps progress for today
  app.get('/api/steps/progress', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      
      // Get or create today's run
      const run = await storage.getOrCreateTodayStepsRun(user.id);
      const clicks = await storage.getStepClicksByRunId(run.id);
      
      // Build step info array
      const steps: StepInfo[] = [];
      const now = Date.now();
      
      for (let stepNum = 1; stepNum <= MAX_STEPS_PER_DAY; stepNum++) {
        const click = clicks.find(c => c.stepNumber === stepNum);
        
        let status: 'locked' | 'available' | 'pending' | 'completed';
        let timerSeconds: number | undefined;
        let pointsAwarded: number | undefined;
        
        if (click) {
          if (click.status === 'rewarded') {
            status = 'completed';
            pointsAwarded = click.pointsAwarded || STEP_BASE_POINTS;
          } else if (click.status === 'timer_complete') {
            status = 'completed';
            pointsAwarded = click.pointsAwarded;
          } else {
            // Pending - check timer
            status = 'pending';
            if (click.timerEndAt) {
              const timerEnd = new Date(click.timerEndAt).getTime();
              timerSeconds = Math.max(0, Math.ceil((timerEnd - now) / 1000));
              if (timerSeconds <= 0) {
                status = 'completed';
              }
            }
          }
        } else if (stepNum === run.currentStep) {
          status = 'available';
        } else if (stepNum < run.currentStep) {
          status = 'completed';
        } else {
          status = 'locked';
        }
        
        steps.push({
          stepNumber: stepNum,
          status,
          timerSeconds,
          pointsAwarded,
        });
      }
      
      const response: StepsProgressResponse = {
        runDate: run.runDateUtc,
        currentStep: run.currentStep,
        completedSteps: run.completedSteps,
        steps,
        dailyLimitReached: run.completedSteps >= MAX_STEPS_PER_DAY,
      };
      
      res.json(response);
    } catch (error) {
      console.error('Error getting steps progress:', error);
      res.status(500).json({ error: 'Failed to get steps progress' });
    }
  });

  // Open a step (starts the SmartLink flow)
  app.post('/api/open_step', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { stepNumber } = req.body;
      
      // Validate step number
      if (!stepNumber || stepNumber < 1 || stepNumber > MAX_STEPS_PER_DAY) {
        return res.status(400).json({ error: 'Invalid step number' });
      }
      
      // Get today's run
      const run = await storage.getOrCreateTodayStepsRun(user.id);
      
      // Check daily limit
      if (run.completedSteps >= MAX_STEPS_PER_DAY) {
        return res.status(400).json({ 
          error: 'Daily limit reached',
          message: 'You have completed all 10 steps for today. Come back tomorrow!'
        });
      }
      
      // Check if step is available (must be sequential)
      if (stepNumber !== run.currentStep) {
        return res.status(400).json({ 
          error: 'Step not available',
          message: stepNumber < run.currentStep 
            ? 'This step is already completed' 
            : 'Complete previous steps first'
        });
      }
      
      // Check if there's already a pending click for this step
      const existingPending = await storage.getPendingStepClickForUser(user.id, run.id);
      if (existingPending && existingPending.stepNumber === stepNumber) {
        // Return existing click info
        const timerEnd = existingPending.timerEndAt 
          ? new Date(existingPending.timerEndAt).getTime() 
          : Date.now() + getRandomTimer() * 1000;
        const timerSeconds = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
        
        return res.json({
          success: true,
          clickId: existingPending.clickId,
          smartlinkUrl: existingPending.smartlinkUrl,
          timerSeconds,
        });
      }
      
      // Generate unique click ID
      const clickId = `step_${user.id}_${stepNumber}_${Date.now()}_${randomUUID().slice(0, 8)}`;
      
      // Get the SmartLink URL for this step (with tracking parameters)
      const baseSmartlink = STEP_SMARTLINKS[stepNumber];
      if (!baseSmartlink) {
        return res.status(400).json({ error: 'Invalid step configuration' });
      }
      const smartlinkUrl = `${baseSmartlink}?subid=${user.id}&click_id=${clickId}`;
      
      // Set timer end time
      const timerSeconds = getRandomTimer();
      const timerEndAt = new Date(Date.now() + timerSeconds * 1000);
      
      // Create step click record
      await storage.createStepClick({
        userId: user.id,
        runId: run.id,
        stepNumber,
        clickId,
        smartlinkUrl,
        status: 'pending',
        timerEndAt,
      });
      
      // Update run's lastOpenedAt
      await storage.updateStepsRun(run.id, {
        lastOpenedAt: new Date(),
      });
      
      res.json({
        success: true,
        clickId,
        smartlinkUrl,
        timerSeconds,
      });
    } catch (error) {
      console.error('Error opening step:', error);
      res.status(500).json({ error: 'Failed to open step' });
    }
  });

  // Complete step timer (client-side timer ended, advance to next step)
  app.post('/api/steps/complete-timer', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { clickId } = req.body;
      
      if (!clickId) {
        return res.status(400).json({ error: 'Click ID required' });
      }
      
      // Find the step click
      const click = await storage.getStepClickByClickId(clickId);
      if (!click) {
        return res.status(404).json({ error: 'Click not found' });
      }
      
      // Verify ownership
      if (click.userId !== user.id) {
        return res.status(403).json({ error: 'Unauthorized' });
      }
      
      // Check if already processed
      if (click.status !== 'pending') {
        return res.json({ 
          success: true, 
          message: 'Step already processed',
          status: click.status
        });
      }
      
      // Verify timer has actually ended (with 5 second grace)
      if (click.timerEndAt) {
        const timerEnd = new Date(click.timerEndAt).getTime();
        const now = Date.now();
        if (now < timerEnd - 5000) {
          return res.status(400).json({ 
            error: 'Timer not complete',
            remainingSeconds: Math.ceil((timerEnd - now) / 1000)
          });
        }
      }
      
      // Mark step as timer complete (not rewarded - that comes from postback)
      await storage.updateStepClick(click.id, {
        status: 'timer_complete',
      });
      
      // Get the run and advance to next step
      const run = await storage.getStepsRunByUserAndDate(user.id, new Date().toISOString().split('T')[0]);
      if (run && click.stepNumber === run.currentStep) {
        await storage.updateStepsRun(run.id, {
          currentStep: Math.min(run.currentStep + 1, MAX_STEPS_PER_DAY + 1),
          completedSteps: run.completedSteps + 1,
          lastCompletedAt: new Date(),
        });
      }
      
      res.json({
        success: true,
        message: 'Timer complete, step unlocked',
        nextStep: click.stepNumber + 1,
      });
    } catch (error) {
      console.error('Error completing step timer:', error);
      res.status(500).json({ error: 'Failed to complete step timer' });
    }
  });

  // ==================== Referral Routes ====================

  app.get('/api/referral/stats', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      
      const referrals = await storage.getReferralsByReferrerId(user.id);
      
      // Get referred users info
      const referredUsers = await Promise.all(
        referrals.map(async (ref) => {
          const refUser = await storage.getUserById(ref.refereeId);
          return {
            id: ref.id,
            firstName: refUser?.firstName || 'User',
            bonusEarned: ref.bonusPoints,
            joinedAt: ref.createdAt,
          };
        })
      );

      res.json({
        referralCode: user.referralCode,
        totalReferrals: referrals.length,
        totalEarnings: user.referralEarnings || 0,
        referredUsers,
      });
    } catch (error) {
      console.error('Error getting referral stats:', error);
      res.status(500).json({ error: 'Failed to get referral stats' });
    }
  });

  app.post('/api/referral/apply', requireAuth, async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { referralCode } = req.body;

      if (!referralCode) {
        return res.status(400).json({ error: 'Referral code required' });
      }

      // Check if user already has a referrer
      if (user.referredBy) {
        return res.status(400).json({ error: 'You already have a referrer' });
      }

      const referrer = await storage.getUserByReferralCode(referralCode.toUpperCase());
      if (!referrer) {
        return res.status(404).json({ error: 'Invalid referral code' });
      }

      if (referrer.id === user.id) {
        return res.status(400).json({ error: 'You cannot refer yourself' });
      }

      // Link referral
      await storage.updateUser(user.id, { referredBy: referrer.id });
      
      // Award signup bonus to both
      await storage.updateUser(user.id, { 
        pointsBalance: user.pointsBalance + REFERRAL_SIGNUP_BONUS 
      });
      await storage.updateUser(referrer.id, { 
        pointsBalance: referrer.pointsBalance + REFERRAL_SIGNUP_BONUS,
        referralEarnings: (referrer.referralEarnings || 0) + REFERRAL_SIGNUP_BONUS
      });

      // Create referral record
      await storage.createReferral({
        referrerId: referrer.id,
        refereeId: user.id,
        bonusPoints: REFERRAL_SIGNUP_BONUS,
        status: 'active',
      });

      res.json({
        success: true,
        bonusAwarded: REFERRAL_SIGNUP_BONUS,
        message: 'Referral code applied successfully',
      });
    } catch (error) {
      console.error('Error applying referral:', error);
      res.status(500).json({ error: 'Failed to apply referral code' });
    }
  });

  // ==================== Admin API Routes ====================

  // Get all users (admin)
  app.get('/api/admin/users', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allUsers = await storage.getAllUsers();
      res.json(allUsers);
    } catch (error) {
      console.error('Error getting users:', error);
      res.status(500).json({ error: 'Failed to get users' });
    }
  });

  // Get all leads (admin)
  app.get('/api/admin/leads', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allLeads = await storage.getAllLeads();
      res.json(allLeads);
    } catch (error) {
      console.error('Error getting leads:', error);
      res.status(500).json({ error: 'Failed to get leads' });
    }
  });

  // Get leads summary (admin)
  app.get('/api/admin/leads/summary', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const summary = await storage.getLeadsSummary();
      res.json(summary);
    } catch (error) {
      console.error('Error getting leads summary:', error);
      res.status(500).json({ error: 'Failed to get leads summary' });
    }
  });

  // Get all withdrawals (admin)
  app.get('/api/admin/withdrawals', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allWithdrawals = await storage.getAllWithdrawals();
      res.json(allWithdrawals);
    } catch (error) {
      console.error('Error getting withdrawals:', error);
      res.status(500).json({ error: 'Failed to get withdrawals' });
    }
  });

  // Get pending withdrawals (admin)
  app.get('/api/admin/withdrawals/pending', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const pendingWithdrawals = await storage.getPendingWithdrawals();
      res.json(pendingWithdrawals);
    } catch (error) {
      console.error('Error getting pending withdrawals:', error);
      res.status(500).json({ error: 'Failed to get pending withdrawals' });
    }
  });

  // Update withdrawal status (admin)
  app.patch('/api/admin/withdrawals/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { status, adminNotes } = req.body;

      const withdrawal = await storage.getWithdrawalById(parseInt(id));
      if (!withdrawal) {
        return res.status(404).json({ error: 'Withdrawal not found' });
      }

      const updated = await storage.updateWithdrawal(parseInt(id), { 
        status, 
        adminNotes,
        processedAt: status === 'completed' ? new Date() : undefined
      });

      res.json(updated);
    } catch (error) {
      console.error('Error updating withdrawal:', error);
      res.status(500).json({ error: 'Failed to update withdrawal' });
    }
  });

  // Refund withdrawal (admin)
  app.post('/api/admin/withdrawals/:id/refund', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const result = await storage.refundWithdrawalPoints(parseInt(id));
      
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      
      res.json(result);
    } catch (error) {
      console.error('Error refunding withdrawal:', error);
      res.status(500).json({ error: 'Failed to refund withdrawal' });
    }
  });

  // Get all offers (admin)
  app.get('/api/admin/offers', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const allOffers = await storage.getAllOffers();
      res.json(allOffers);
    } catch (error) {
      console.error('Error getting offers:', error);
      res.status(500).json({ error: 'Failed to get offers' });
    }
  });

  // Create offer (admin)
  app.post('/api/admin/offers', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { code, title, description, lockerUrl, iconName, networkId, isActive } = req.body;

      if (!code || !title || !lockerUrl) {
        return res.status(400).json({ error: 'Code, title, and locker URL are required' });
      }

      const offer = await storage.createOffer({
        code,
        title,
        description: description || null,
        lockerUrl,
        iconName: iconName || 'gift',
        networkId: networkId || null,
        isActive: isActive !== false,
      });

      res.json(offer);
    } catch (error) {
      console.error('Error creating offer:', error);
      res.status(500).json({ error: 'Failed to create offer' });
    }
  });

  // Update offer (admin)
  app.patch('/api/admin/offers/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const updated = await storage.updateOffer(parseInt(id), req.body);
      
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
  app.delete('/api/admin/offers/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const hardDeleted = await storage.deleteOffer(parseInt(id));
      res.json({ 
        success: true, 
        hardDeleted,
        message: hardDeleted ? 'Offer deleted' : 'Offer deactivated (has existing data)'
      });
    } catch (error) {
      console.error('Error deleting offer:', error);
      res.status(500).json({ error: 'Failed to delete offer' });
    }
  });

  // Seed offers (admin) - creates 10 sample offers
  app.post('/api/admin/seed-offers', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const sampleOffers = [
        { code: 'offer_1', title: 'Download App & Register', description: 'Install the app and create a free account', lockerUrl: 'https://example.com/offer1', iconName: 'download' },
        { code: 'offer_2', title: 'Complete Survey', description: 'Share your opinion and earn rewards', lockerUrl: 'https://example.com/offer2', iconName: 'star' },
        { code: 'offer_3', title: 'Sign Up for Newsletter', description: 'Subscribe to exclusive deals', lockerUrl: 'https://example.com/offer3', iconName: 'user' },
        { code: 'offer_4', title: 'Try Premium Free', description: 'Start your free trial today', lockerUrl: 'https://example.com/offer4', iconName: 'credit' },
        { code: 'offer_5', title: 'Play Mobile Game', description: 'Reach level 10 to earn points', lockerUrl: 'https://example.com/offer5', iconName: 'gamepad' },
        { code: 'offer_6', title: 'Watch Video Ad', description: 'Watch a short video clip', lockerUrl: 'https://example.com/offer6', iconName: 'play' },
        { code: 'offer_7', title: 'Install & Open App', description: 'Quick install task', lockerUrl: 'https://example.com/offer7', iconName: 'phone' },
        { code: 'offer_8', title: 'Refer a Friend', description: 'Invite your friends to join', lockerUrl: 'https://example.com/offer8', iconName: 'gift' },
        { code: 'offer_9', title: 'Complete Quiz', description: 'Test your knowledge', lockerUrl: 'https://example.com/offer9', iconName: 'ticket' },
        { code: 'offer_10', title: 'Shop & Save', description: 'Make a purchase and earn cashback', lockerUrl: 'https://example.com/offer10', iconName: 'shopping' },
      ];

      const created = [];
      for (const offerData of sampleOffers) {
        const existing = await storage.getOfferByCode(offerData.code);
        if (!existing) {
          const offer = await storage.createOffer({
            ...offerData,
            networkId: null,
            isActive: true,
          });
          created.push(offer);
        }
      }

      res.json({ 
        message: `Created ${created.length} offers`,
        offers: created
      });
    } catch (error) {
      console.error('Error seeding offers:', error);
      res.status(500).json({ error: 'Failed to seed offers' });
    }
  });

  // Get CPA networks (admin)
  app.get('/api/admin/networks', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const networks = await storage.getCpaNetworks();
      res.json(networks);
    } catch (error) {
      console.error('Error getting networks:', error);
      res.status(500).json({ error: 'Failed to get networks' });
    }
  });

  // Create CPA network (admin)
  app.post('/api/admin/networks', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { code, name, postbackSecret, basePayoutMultiplier } = req.body;

      if (!code || !name) {
        return res.status(400).json({ error: 'Code and name are required' });
      }

      const network = await storage.createCpaNetwork({
        code,
        name,
        postbackSecret: postbackSecret || null,
        basePayoutMultiplier: basePayoutMultiplier || 1.0,
        isActive: true,
      });

      res.json(network);
    } catch (error) {
      console.error('Error creating network:', error);
      res.status(500).json({ error: 'Failed to create network' });
    }
  });

  // Update CPA network (admin)
  app.patch('/api/admin/networks/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const updated = await storage.updateCpaNetwork(parseInt(id), req.body);
      
      if (!updated) {
        return res.status(404).json({ error: 'Network not found' });
      }

      res.json(updated);
    } catch (error) {
      console.error('Error updating network:', error);
      res.status(500).json({ error: 'Failed to update network' });
    }
  });

  // Update user (admin)
  app.patch('/api/admin/users/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { pointsBalance, isAdmin } = req.body;

      const updateData: any = {};
      if (pointsBalance !== undefined) updateData.pointsBalance = pointsBalance;
      if (isAdmin !== undefined) updateData.isAdmin = isAdmin;

      const updated = await storage.updateUser(parseInt(id), updateData);
      
      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json(updated);
    } catch (error) {
      console.error('Error updating user:', error);
      res.status(500).json({ error: 'Failed to update user' });
    }
  });

  // Get postback URL info (admin)
  app.get('/api/admin/postback-info', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    try {
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const postbackUrl = `${baseUrl}/api/postback?click_id={click_id}&payout={payout}&status={status}`;
      
      res.json({
        postbackUrl,
        parameters: {
          click_id: 'Required - The click ID from the offer click',
          payout: 'Optional - USD payout amount',
          countryCode: 'Optional - 2-letter country code',
          status: 'Optional - Lead status (default: approved)',
          network_id: 'Optional - Network code for multi-network support',
          secret: 'Optional - Postback secret for verification'
        }
      });
    } catch (error) {
      console.error('Error getting postback info:', error);
      res.status(500).json({ error: 'Failed to get postback info' });
    }
  });

  return httpServer;
}
