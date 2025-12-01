import { pgTable, text, varchar, integer, timestamp, real, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ==================== GEO PAYOUT CONFIGURATION ====================
export const GEO_TIERS = {
  TIER_1: [
    "US", "CA", "GB", "UK", "AU", "NZ", "DE", "FR", "NL", "SE", "NO", "DK", "FI", "CH", "AT", "IE", "BE", "LU",
    "SG", "HK", "AE"
  ],
  TIER_2: [
    "IT", "ES", "PT", "GR", "CZ", "PL", "HU", "RO", "BG", "HR", "SI", "SK", "LT", "LV", "EE",
    "IL", "SA", "QA", "KW", "BH", "OM",
    "JP", "KR", "TW",
    "RU", "UA", "TR",
    "BR", "MX", "AR", "CL", "CO", "PE", "UY", "CR",
    "ZA"
  ],
  TIER_3: [
    "CN", "IN", "PK", "BD", "PH", "NG", "KE", "GH", "TZ", "UG", "MA", "DZ", "TN", "EG",
    "TH", "VN", "MY", "ID", "LK", "NP", "MM", "KH", "LA",
    "VE", "EC", "BO", "PY", "GT", "HN", "NI", "DO", "SV",
    "IR", "IQ", "AF", "YE", "SD", "SY", "LY", "ET", "SN", "CM", "CI", "ML", "BF", "NE"
  ]
} as const;

// Points to USD conversion (2000 points base)
export const PAYOUT_RATES = {
  TIER_1: { points: 2000, usd: 20 },   // 2000 pts = $20
  TIER_2: { points: 2000, usd: 10 },   // 2000 pts = $10
  TIER_3: { points: 2000, usd: 2.5 },  // 2000 pts = $2.50
} as const;

export const MINIMUM_WITHDRAWAL_POINTS = 2000;
export const LEAD_COOLDOWN_SECONDS = 60;
export const MAX_POPUPS_PER_DAY = 40;
export const MAX_INAPP_REWARDS_PER_DAY = 20;
export const MIN_INAPP_REWARD_INTERVAL_SEC = 60;
export const POPUP_REWARD_POINTS = 30;
export const INAPP_REWARD_POINTS = 20;

// Steps progression system configuration
export const MAX_STEPS_PER_DAY = 10;
export const STEP_TIMER_MIN_SECONDS = 20;
export const STEP_TIMER_MAX_SECONDS = 40;
export const STEP_BASE_POINTS = 100; // Base points per step completion

// Referral system configuration
export const REFERRAL_BONUS_PERCENT = 10; // Referrer gets 10% of referee's lead earnings
export const REFERRAL_SIGNUP_BONUS = 100; // Bonus points for both referrer and referee on signup

// Helper functions for geo payout
export function getTierForCountry(countryCode: string): 'TIER_1' | 'TIER_2' | 'TIER_3' {
  const code = countryCode?.toUpperCase() || '';
  if (GEO_TIERS.TIER_1.includes(code as any)) return 'TIER_1';
  if (GEO_TIERS.TIER_2.includes(code as any)) return 'TIER_2';
  return 'TIER_3';
}

export function getPayoutRate(countryCode: string) {
  const tier = getTierForCountry(countryCode);
  return PAYOUT_RATES[tier];
}

export function pointsToUsd(points: number, countryCode: string): number {
  const rate = getPayoutRate(countryCode);
  return (points / rate.points) * rate.usd;
}

export function usdToPoints(usd: number, countryCode: string): number {
  const rate = getPayoutRate(countryCode);
  return (usd / rate.usd) * rate.points;
}

// ==================== DATABASE TABLES ====================

// CPA Networks for multi-network support (defined first to be referenced by offers)
export const cpaNetworks = pgTable("cpa_networks", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  code: text("code").notNull().unique(), // e.g., 'network1', 'cpalead', 'ogads'
  name: text("name").notNull(),
  postbackSecret: text("postback_secret"),
  basePayoutMultiplier: real("base_payout_multiplier").notNull().default(1.0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  firstName: text("first_name").notNull(),
  username: text("username"),
  countryCode: text("country_code"),
  pointsBalance: integer("points_balance").notNull().default(0),
  lifetimeLeads: integer("lifetime_leads").notNull().default(0),
  lastLeadTime: timestamp("last_lead_time"),
  isAdmin: boolean("is_admin").notNull().default(false),
  referralCode: text("referral_code").unique(),
  referredBy: integer("referred_by").references(() => users.id),
  referralEarnings: integer("referral_earnings").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const offers = pgTable("offers", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  lockerUrl: text("locker_url").notNull(),
  iconName: text("icon_name").notNull().default("gift"),
  networkId: integer("network_id").references(() => cpaNetworks.id),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const clicks = pgTable("clicks", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id),
  offerId: integer("offer_id").notNull().references(() => offers.id),
  clickId: text("click_id").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const leads = pgTable("leads", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id),
  offerId: integer("offer_id").references(() => offers.id),
  networkId: integer("network_id").references(() => cpaNetworks.id),
  clickId: text("click_id").notNull(),
  countryCode: text("country_code"),
  pointsAwarded: integer("points_awarded").notNull(),
  usdEstimateAtAward: real("usd_estimate_at_award"),
  payoutUsd: real("payout_usd"),
  status: text("status").notNull().default("approved"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  createdDay: text("created_day"),
});

export const withdrawals = pgTable("withdrawals", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id),
  pointsAmount: integer("points_amount").notNull(),
  usdAmount: real("usd_amount").notNull(),
  countryCode: text("country_code"),
  bankInfoSummary: text("bank_info_summary"),
  status: text("status").notNull().default("pending"), // pending, approved, rejected, processing, completed, wise_pending, wise_failed, refunded
  adminNotes: text("admin_notes"),
  wiseTransferId: text("wise_transfer_id"),
  wiseQuoteId: text("wise_quote_id"),
  wiseRecipientId: integer("wise_recipient_id"),
  wiseStatus: text("wise_status"), // incoming_payment_waiting, processing, funds_converted, outgoing_payment_sent, cancelled, etc.
  wiseError: text("wise_error"),
  targetCurrency: text("target_currency").default("USD"),
  targetAmount: real("target_amount"),
  wiseFee: real("wise_fee"),
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Referrals tracking
export const referrals = pgTable("referrals", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  referrerId: integer("referrer_id").notNull().references(() => users.id),
  refereeId: integer("referee_id").notNull().references(() => users.id).unique(),
  bonusPoints: integer("bonus_points").notNull().default(0),
  status: text("status").notNull().default("active"), // active, inactive
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const rewardedPopups = pgTable("rewarded_popups", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id),
  ymid: text("ymid").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const inappRewards = pgTable("inapp_rewards", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Bank accounts for secure payment information storage
export const bankAccounts = pgTable("bank_accounts", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id).unique(),
  fullName: text("full_name").notNull(),
  country: text("country").notNull(),
  bankName: text("bank_name").notNull(),
  accountNumber: text("account_number").notNull(),
  swiftBic: text("swift_bic"),
  isDefault: boolean("is_default").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Steps progression system - Daily runs tracking
export const stepsRuns = pgTable("steps_runs", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id),
  runDateUtc: text("run_date_utc").notNull(), // YYYY-MM-DD format for daily tracking
  currentStep: integer("current_step").notNull().default(1), // Next step to complete (1-10)
  completedSteps: integer("completed_steps").notNull().default(0), // Number completed today
  lastOpenedAt: timestamp("last_opened_at"),
  lastCompletedAt: timestamp("last_completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Steps progression system - Individual step clicks for postback reconciliation
export const stepClicks = pgTable("step_clicks", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  userId: integer("user_id").notNull().references(() => users.id),
  runId: integer("run_id").notNull().references(() => stepsRuns.id),
  stepNumber: integer("step_number").notNull(), // 1-10
  clickId: text("click_id").notNull().unique(), // Unique click ID for postback matching
  smartlinkUrl: text("smartlink_url").notNull(),
  status: text("status").notNull().default("pending"), // pending, timer_complete, rewarded
  pointsAwarded: integer("points_awarded"),
  openedAt: timestamp("opened_at").notNull().defaultNow(),
  timerEndAt: timestamp("timer_end_at"), // When the client-side timer ends
  rewardedAt: timestamp("rewarded_at"),
});

// ==================== INSERT SCHEMAS ====================

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertOfferSchema = createInsertSchema(offers).omit({
  id: true,
  createdAt: true,
});

export const insertClickSchema = createInsertSchema(clicks).omit({
  id: true,
  createdAt: true,
});

export const insertLeadSchema = createInsertSchema(leads).omit({
  id: true,
  createdAt: true,
});

export const insertWithdrawalSchema = createInsertSchema(withdrawals).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertRewardedPopupSchema = createInsertSchema(rewardedPopups).omit({
  id: true,
  createdAt: true,
});

export const insertInappRewardSchema = createInsertSchema(inappRewards).omit({
  id: true,
  createdAt: true,
});

export const insertCpaNetworkSchema = createInsertSchema(cpaNetworks).omit({
  id: true,
  createdAt: true,
});

export const insertReferralSchema = createInsertSchema(referrals).omit({
  id: true,
  createdAt: true,
});

export const insertBankAccountSchema = createInsertSchema(bankAccounts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertStepsRunSchema = createInsertSchema(stepsRuns).omit({
  id: true,
  createdAt: true,
});

export const insertStepClickSchema = createInsertSchema(stepClicks).omit({
  id: true,
  openedAt: true,
});

// ==================== TYPES ====================

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type Offer = typeof offers.$inferSelect;
export type InsertOffer = z.infer<typeof insertOfferSchema>;

export type Click = typeof clicks.$inferSelect;
export type InsertClick = z.infer<typeof insertClickSchema>;

export type Lead = typeof leads.$inferSelect;
export type InsertLead = z.infer<typeof insertLeadSchema>;

export type Withdrawal = typeof withdrawals.$inferSelect;
export type InsertWithdrawal = z.infer<typeof insertWithdrawalSchema>;

export type RewardedPopup = typeof rewardedPopups.$inferSelect;
export type InsertRewardedPopup = z.infer<typeof insertRewardedPopupSchema>;

export type InappReward = typeof inappRewards.$inferSelect;
export type InsertInappReward = z.infer<typeof insertInappRewardSchema>;

export type CpaNetwork = typeof cpaNetworks.$inferSelect;
export type InsertCpaNetwork = z.infer<typeof insertCpaNetworkSchema>;

export type Referral = typeof referrals.$inferSelect;
export type InsertReferral = z.infer<typeof insertReferralSchema>;

export type BankAccount = typeof bankAccounts.$inferSelect;
export type InsertBankAccount = z.infer<typeof insertBankAccountSchema>;

export type StepsRun = typeof stepsRuns.$inferSelect;
export type InsertStepsRun = z.infer<typeof insertStepsRunSchema>;

export type StepClick = typeof stepClicks.$inferSelect;
export type InsertStepClick = z.infer<typeof insertStepClickSchema>;

// ==================== API RESPONSE TYPES ====================

export interface UserProfile {
  id: number;
  email: string;
  firstName: string;
  countryCode: string | null;
  isCountryDetected: boolean;
  pointsBalance: number;
  estimatedUsd: number;
  lifetimeLeads: number;
  lastLeadTime: string | null;
  tier: 'TIER_1' | 'TIER_2' | 'TIER_3';
  payoutRate: { points: number; usd: number };
  recentLeads: Lead[];
  recentWithdrawals: Withdrawal[];
}

// Auth types
export interface AuthResponse {
  user: UserProfile;
  message: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  referralCode?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ClickResponse {
  clickId: string;
  offerId: number;
  offerUrl: string;
}

export interface PostbackResponse {
  success: boolean;
  pointsAdded?: number;
  newBalance?: number;
  error?: string;
}

export interface WithdrawRequest {
  pointsToWithdraw: number;
  countryCode?: string;
  bankInfoSummary: string;
}

export interface WithdrawResponse {
  status: string;
  pointsDeducted: number;
  usdAmount: number;
  newBalance: number;
}

// Steps progression API types
export interface StepInfo {
  stepNumber: number;
  status: 'locked' | 'available' | 'pending' | 'completed';
  timerSeconds?: number; // Remaining seconds if in pending state
  pointsAwarded?: number;
}

export interface StepsProgressResponse {
  runDate: string;
  currentStep: number;
  completedSteps: number;
  steps: StepInfo[];
  dailyLimitReached: boolean;
}

export interface OpenStepRequest {
  stepNumber: number;
}

export interface OpenStepResponse {
  success: boolean;
  clickId: string;
  smartlinkUrl: string;
  timerSeconds: number;
  error?: string;
}

export interface StepPostbackResponse {
  success: boolean;
  pointsAwarded?: number;
  stepNumber?: number;
  error?: string;
}
