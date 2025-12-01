import { eq, desc, and, gte, sql, ne, isNull } from "drizzle-orm";
import { db } from "./db";
import { 
  users, 
  offers, 
  clicks, 
  leads, 
  withdrawals, 
  rewardedPopups,
  inappRewards,
  cpaNetworks,
  referrals,
  bankAccounts,
  stepsRuns,
  stepClicks,
  type User,
  type InsertUser,
  type Offer,
  type InsertOffer,
  type Click,
  type InsertClick,
  type Lead,
  type InsertLead,
  type Withdrawal,
  type InsertWithdrawal,
  type RewardedPopup,
  type InsertRewardedPopup,
  type InappReward,
  type InsertInappReward,
  type CpaNetwork,
  type InsertCpaNetwork,
  type Referral,
  type InsertReferral,
  type BankAccount,
  type InsertBankAccount,
  type StepsRun,
  type InsertStepsRun,
  type StepClick,
  type InsertStepClick,
} from "@shared/schema";

export interface IStorage {
  // Users
  getUserById(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: number, data: Partial<User>): Promise<User | undefined>;
  
  // Offers
  getOffers(): Promise<Offer[]>;
  getOfferById(id: number): Promise<Offer | undefined>;
  getOfferByCode(code: string): Promise<Offer | undefined>;
  createOffer(offer: InsertOffer): Promise<Offer>;
  
  // Clicks
  createClick(click: InsertClick): Promise<Click>;
  getClickByClickId(clickId: string): Promise<Click | undefined>;
  
  // Leads
  getLeadsByUserId(userId: number, limit?: number): Promise<Lead[]>;
  getLatestLeadByUserId(userId: number): Promise<Lead | undefined>;
  getLeadByClickId(clickId: string): Promise<Lead | undefined>;
  createLead(lead: InsertLead): Promise<Lead>;
  
  // Withdrawals
  getWithdrawalsByUserId(userId: number, limit?: number): Promise<Withdrawal[]>;
  getWithdrawalById(id: number): Promise<Withdrawal | undefined>;
  createWithdrawal(withdrawal: InsertWithdrawal): Promise<Withdrawal>;
  updateWithdrawal(id: number, data: Partial<Withdrawal>): Promise<Withdrawal | undefined>;
  refundWithdrawalPoints(withdrawalId: number): Promise<{ success: boolean; message: string }>;
  
  // Rewarded Popups
  getPopupsCountToday(userId: number): Promise<number>;
  getPopupByYmid(ymid: string): Promise<RewardedPopup | undefined>;
  getLastPopupReward(userId: number): Promise<RewardedPopup | undefined>;
  createRewardedPopup(popup: InsertRewardedPopup): Promise<RewardedPopup>;
  
  // In-App Rewards
  getInappRewardsCountToday(userId: number): Promise<number>;
  getLastInappReward(userId: number): Promise<InappReward | undefined>;
  createInappReward(reward: InsertInappReward): Promise<InappReward>;
  
  // Admin functions
  getAllUsers(): Promise<User[]>;
  getAllWithdrawals(): Promise<Withdrawal[]>;
  getAllLeads(): Promise<Lead[]>;
  getLeadsCount(): Promise<number>;
  getLeadsSummary(): Promise<{ byGeo: Record<string, number>; byOffer: Record<string, number>; dailyLast7Days: Record<string, number>; total: number }>;
  getPendingWithdrawals(): Promise<Withdrawal[]>;
  getAllOffers(): Promise<Offer[]>;
  updateOffer(id: number, data: Partial<Offer>): Promise<Offer | undefined>;
  deleteOffer(id: number): Promise<boolean>;
  
  // CPA Networks
  getCpaNetworks(): Promise<CpaNetwork[]>;
  getCpaNetworkByCode(code: string): Promise<CpaNetwork | undefined>;
  createCpaNetwork(network: InsertCpaNetwork): Promise<CpaNetwork>;
  updateCpaNetwork(id: number, data: Partial<CpaNetwork>): Promise<CpaNetwork | undefined>;
  
  // Referrals
  getUserByReferralCode(code: string): Promise<User | undefined>;
  createReferral(referral: InsertReferral): Promise<Referral>;
  getReferralsByReferrerId(referrerId: number): Promise<Referral[]>;
  updateReferralBonus(id: number, bonusPoints: number): Promise<Referral | undefined>;
  getReferralByRefereeId(refereeId: number): Promise<Referral | undefined>;
  addReferralBonusPoints(referralId: number, additionalPoints: number): Promise<Referral | undefined>;
  
  // Bank Accounts
  getBankAccountByUserId(userId: number): Promise<BankAccount | undefined>;
  createBankAccount(bankAccount: InsertBankAccount): Promise<BankAccount>;
  updateBankAccount(userId: number, data: Partial<BankAccount>): Promise<BankAccount | undefined>;
  deleteBankAccount(userId: number): Promise<boolean>;
  
  // Steps Progression
  getOrCreateTodayStepsRun(userId: number): Promise<StepsRun>;
  getStepsRunByUserAndDate(userId: number, dateUtc: string): Promise<StepsRun | undefined>;
  updateStepsRun(id: number, data: Partial<StepsRun>): Promise<StepsRun | undefined>;
  createStepClick(click: InsertStepClick): Promise<StepClick>;
  getStepClickByClickId(clickId: string): Promise<StepClick | undefined>;
  getStepClicksByRunId(runId: number): Promise<StepClick[]>;
  updateStepClick(id: number, data: Partial<StepClick>): Promise<StepClick | undefined>;
  getPendingStepClickForUser(userId: number, runId: number): Promise<StepClick | undefined>;
}

export class DatabaseStorage implements IStorage {
  // ==================== Users ====================
  
  async getUserById(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(user: InsertUser): Promise<User> {
    const [newUser] = await db.insert(users).values(user).returning();
    return newUser;
  }

  async updateUser(id: number, data: Partial<User>): Promise<User | undefined> {
    const [updatedUser] = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return updatedUser;
  }

  // ==================== Offers ====================

  async getOffers(): Promise<Offer[]> {
    return db.select().from(offers).where(eq(offers.isActive, true));
  }

  async getOfferById(id: number): Promise<Offer | undefined> {
    const [offer] = await db.select().from(offers).where(eq(offers.id, id));
    return offer;
  }

  async getOfferByCode(code: string): Promise<Offer | undefined> {
    const [offer] = await db.select().from(offers).where(eq(offers.code, code));
    return offer;
  }

  async createOffer(offer: InsertOffer): Promise<Offer> {
    const [newOffer] = await db.insert(offers).values(offer).returning();
    return newOffer;
  }

  // ==================== Clicks ====================

  async createClick(click: InsertClick): Promise<Click> {
    const [newClick] = await db.insert(clicks).values(click).returning();
    return newClick;
  }

  async getClickByClickId(clickId: string): Promise<Click | undefined> {
    const [click] = await db.select().from(clicks).where(eq(clicks.clickId, clickId));
    return click;
  }

  // ==================== Leads ====================

  async getLeadsByUserId(userId: number, limit: number = 20): Promise<Lead[]> {
    return db
      .select()
      .from(leads)
      .where(eq(leads.userId, userId))
      .orderBy(desc(leads.createdAt))
      .limit(limit);
  }

  async getLatestLeadByUserId(userId: number): Promise<Lead | undefined> {
    const [lead] = await db
      .select()
      .from(leads)
      .where(eq(leads.userId, userId))
      .orderBy(desc(leads.createdAt))
      .limit(1);
    return lead;
  }

  async getLeadByClickId(clickId: string): Promise<Lead | undefined> {
    const [lead] = await db
      .select()
      .from(leads)
      .where(eq(leads.clickId, clickId));
    return lead;
  }

  async createLead(lead: InsertLead): Promise<Lead> {
    const [newLead] = await db.insert(leads).values(lead).returning();
    return newLead;
  }

  // ==================== Withdrawals ====================

  async getWithdrawalsByUserId(userId: number, limit: number = 20): Promise<Withdrawal[]> {
    return db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.userId, userId))
      .orderBy(desc(withdrawals.createdAt))
      .limit(limit);
  }

  async createWithdrawal(withdrawal: InsertWithdrawal): Promise<Withdrawal> {
    const [newWithdrawal] = await db.insert(withdrawals).values(withdrawal).returning();
    return newWithdrawal;
  }

  async updateWithdrawal(id: number, data: Partial<Withdrawal>): Promise<Withdrawal | undefined> {
    const [updatedWithdrawal] = await db
      .update(withdrawals)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(withdrawals.id, id))
      .returning();
    return updatedWithdrawal;
  }

  async getWithdrawalById(id: number): Promise<Withdrawal | undefined> {
    const [withdrawal] = await db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, id));
    return withdrawal;
  }

  async refundWithdrawalPoints(withdrawalId: number): Promise<{ success: boolean; message: string }> {
    // Use a transaction to atomically refund points and update withdrawal status
    const result = await db.transaction(async (tx) => {
      // Get withdrawal inside transaction for consistency
      const [withdrawal] = await tx
        .select()
        .from(withdrawals)
        .where(eq(withdrawals.id, withdrawalId));
      
      if (!withdrawal) {
        return { success: false, message: 'Withdrawal not found' };
      }

      if (['completed', 'refunded'].includes(withdrawal.status)) {
        return { success: false, message: 'Cannot refund completed or already refunded withdrawal' };
      }

      // Use atomic increment to avoid race conditions
      await tx
        .update(users)
        .set({ 
          pointsBalance: sql`${users.pointsBalance} + ${withdrawal.pointsAmount}` 
        })
        .where(eq(users.id, withdrawal.userId));

      // Mark withdrawal as refunded
      await tx
        .update(withdrawals)
        .set({ status: 'refunded', updatedAt: new Date() })
        .where(eq(withdrawals.id, withdrawalId));

      return { success: true, message: `Refunded ${withdrawal.pointsAmount} points to user` };
    });

    return result;
  }

  // ==================== Rewarded Popups ====================

  async getPopupsCountToday(userId: number): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(rewardedPopups)
      .where(
        and(
          eq(rewardedPopups.userId, userId),
          gte(rewardedPopups.createdAt, today)
        )
      );
    
    return result[0]?.count || 0;
  }

  async getPopupByYmid(ymid: string): Promise<RewardedPopup | undefined> {
    const [popup] = await db.select().from(rewardedPopups).where(eq(rewardedPopups.ymid, ymid));
    return popup;
  }

  async getLastPopupReward(userId: number): Promise<RewardedPopup | undefined> {
    const [popup] = await db
      .select()
      .from(rewardedPopups)
      .where(eq(rewardedPopups.userId, userId))
      .orderBy(desc(rewardedPopups.createdAt))
      .limit(1);
    return popup;
  }

  async createRewardedPopup(popup: InsertRewardedPopup): Promise<RewardedPopup> {
    const [newPopup] = await db.insert(rewardedPopups).values(popup).returning();
    return newPopup;
  }

  // ==================== In-App Rewards ====================

  async getInappRewardsCountToday(userId: number): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(inappRewards)
      .where(
        and(
          eq(inappRewards.userId, userId),
          gte(inappRewards.createdAt, today)
        )
      );
    
    return result[0]?.count || 0;
  }

  async getLastInappReward(userId: number): Promise<InappReward | undefined> {
    const [reward] = await db
      .select()
      .from(inappRewards)
      .where(eq(inappRewards.userId, userId))
      .orderBy(desc(inappRewards.createdAt))
      .limit(1);
    
    return reward;
  }

  async createInappReward(reward: InsertInappReward): Promise<InappReward> {
    const [newReward] = await db.insert(inappRewards).values(reward).returning();
    return newReward;
  }

  // ==================== Admin Functions ====================

  async getAllUsers(): Promise<User[]> {
    return db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getAllWithdrawals(): Promise<Withdrawal[]> {
    return db.select().from(withdrawals).orderBy(desc(withdrawals.createdAt));
  }

  async getAllLeads(): Promise<Lead[]> {
    return db.select().from(leads).orderBy(desc(leads.createdAt));
  }

  async getLeadsCount(): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(leads);
    return result[0]?.count || 0;
  }

  async getLeadsSummary(): Promise<{ byGeo: Record<string, number>; byOffer: Record<string, number>; dailyLast7Days: Record<string, number>; total: number }> {
    const allLeads = await db.select().from(leads);
    
    const byGeo = allLeads.reduce((acc, lead) => {
      const country = lead.countryCode || 'Unknown';
      acc[country] = (acc[country] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byOffer = allLeads.reduce((acc, lead) => {
      const offerId = lead.offerId?.toString() || 'Unknown';
      acc[offerId] = (acc[offerId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const recentLeads = allLeads.filter(l => l.createdAt && new Date(l.createdAt) >= sevenDaysAgo);
    const dailyLast7Days = recentLeads.reduce((acc, lead) => {
      const day = new Date(lead.createdAt!).toISOString().split('T')[0];
      acc[day] = (acc[day] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return { byGeo, byOffer, dailyLast7Days, total: allLeads.length };
  }

  async getPendingWithdrawals(): Promise<Withdrawal[]> {
    return db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.status, 'pending'))
      .orderBy(desc(withdrawals.createdAt));
  }

  async getAllOffers(): Promise<Offer[]> {
    return db.select().from(offers).orderBy(desc(offers.createdAt));
  }

  async updateOffer(id: number, data: Partial<Offer>): Promise<Offer | undefined> {
    const [updatedOffer] = await db
      .update(offers)
      .set(data)
      .where(eq(offers.id, id))
      .returning();
    return updatedOffer;
  }

  async deleteOffer(id: number): Promise<boolean> {
    // Check if offer has any clicks or leads referencing it
    const [clickCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(clicks)
      .where(eq(clicks.offerId, id));
    
    if (clickCount?.count > 0) {
      // Soft delete - just mark as inactive instead of deleting
      await db.update(offers).set({ isActive: false }).where(eq(offers.id, id));
      return false; // Indicates soft delete
    }
    
    await db.delete(offers).where(eq(offers.id, id));
    return true; // Indicates hard delete
  }

  // ==================== CPA Networks ====================

  async getCpaNetworks(): Promise<CpaNetwork[]> {
    return db.select().from(cpaNetworks).orderBy(desc(cpaNetworks.createdAt));
  }

  async getCpaNetworkByCode(code: string): Promise<CpaNetwork | undefined> {
    const [network] = await db.select().from(cpaNetworks).where(eq(cpaNetworks.code, code));
    return network;
  }

  async createCpaNetwork(network: InsertCpaNetwork): Promise<CpaNetwork> {
    const [newNetwork] = await db.insert(cpaNetworks).values(network).returning();
    return newNetwork;
  }

  async updateCpaNetwork(id: number, data: Partial<CpaNetwork>): Promise<CpaNetwork | undefined> {
    const [updatedNetwork] = await db
      .update(cpaNetworks)
      .set(data)
      .where(eq(cpaNetworks.id, id))
      .returning();
    return updatedNetwork;
  }

  // ==================== Referrals ====================

  async getUserByReferralCode(code: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.referralCode, code));
    return user;
  }

  async createReferral(referral: InsertReferral): Promise<Referral> {
    const [newReferral] = await db.insert(referrals).values(referral).returning();
    return newReferral;
  }

  async getReferralsByReferrerId(referrerId: number): Promise<Referral[]> {
    return db.select().from(referrals).where(eq(referrals.referrerId, referrerId));
  }

  async updateReferralBonus(id: number, bonusPoints: number): Promise<Referral | undefined> {
    const [updatedReferral] = await db
      .update(referrals)
      .set({ bonusPoints })
      .where(eq(referrals.id, id))
      .returning();
    return updatedReferral;
  }

  async getReferralByRefereeId(refereeId: number): Promise<Referral | undefined> {
    const [referral] = await db.select().from(referrals).where(eq(referrals.refereeId, refereeId));
    return referral;
  }

  async addReferralBonusPoints(referralId: number, additionalPoints: number): Promise<Referral | undefined> {
    const [referral] = await db
      .select()
      .from(referrals)
      .where(eq(referrals.id, referralId));
    
    if (!referral) return undefined;
    
    const [updatedReferral] = await db
      .update(referrals)
      .set({ bonusPoints: referral.bonusPoints + additionalPoints })
      .where(eq(referrals.id, referralId))
      .returning();
    return updatedReferral;
  }

  // ==================== Bank Accounts ====================

  async getBankAccountByUserId(userId: number): Promise<BankAccount | undefined> {
    const [account] = await db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.userId, userId));
    return account;
  }

  async createBankAccount(bankAccount: InsertBankAccount): Promise<BankAccount> {
    const [newAccount] = await db
      .insert(bankAccounts)
      .values(bankAccount)
      .returning();
    return newAccount;
  }

  async updateBankAccount(userId: number, data: Partial<BankAccount>): Promise<BankAccount | undefined> {
    const [updatedAccount] = await db
      .update(bankAccounts)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(bankAccounts.userId, userId))
      .returning();
    return updatedAccount;
  }

  async deleteBankAccount(userId: number): Promise<boolean> {
    const result = await db
      .delete(bankAccounts)
      .where(eq(bankAccounts.userId, userId))
      .returning();
    return result.length > 0;
  }

  // ==================== Steps Progression ====================

  async getOrCreateTodayStepsRun(userId: number): Promise<StepsRun> {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD in UTC
    
    // Try to find existing run for today
    const [existingRun] = await db
      .select()
      .from(stepsRuns)
      .where(
        and(
          eq(stepsRuns.userId, userId),
          eq(stepsRuns.runDateUtc, today)
        )
      );
    
    if (existingRun) {
      return existingRun;
    }
    
    // Create new run for today
    const [newRun] = await db
      .insert(stepsRuns)
      .values({
        userId,
        runDateUtc: today,
        currentStep: 1,
        completedSteps: 0,
      })
      .returning();
    
    return newRun;
  }

  async getStepsRunByUserAndDate(userId: number, dateUtc: string): Promise<StepsRun | undefined> {
    const [run] = await db
      .select()
      .from(stepsRuns)
      .where(
        and(
          eq(stepsRuns.userId, userId),
          eq(stepsRuns.runDateUtc, dateUtc)
        )
      );
    return run;
  }

  async updateStepsRun(id: number, data: Partial<StepsRun>): Promise<StepsRun | undefined> {
    const [updatedRun] = await db
      .update(stepsRuns)
      .set(data)
      .where(eq(stepsRuns.id, id))
      .returning();
    return updatedRun;
  }

  async createStepClick(click: InsertStepClick): Promise<StepClick> {
    const [newClick] = await db
      .insert(stepClicks)
      .values(click)
      .returning();
    return newClick;
  }

  async getStepClickByClickId(clickId: string): Promise<StepClick | undefined> {
    const [click] = await db
      .select()
      .from(stepClicks)
      .where(eq(stepClicks.clickId, clickId));
    return click;
  }

  async getStepClicksByRunId(runId: number): Promise<StepClick[]> {
    return db
      .select()
      .from(stepClicks)
      .where(eq(stepClicks.runId, runId))
      .orderBy(stepClicks.stepNumber);
  }

  async updateStepClick(id: number, data: Partial<StepClick>): Promise<StepClick | undefined> {
    const [updatedClick] = await db
      .update(stepClicks)
      .set(data)
      .where(eq(stepClicks.id, id))
      .returning();
    return updatedClick;
  }

  async getPendingStepClickForUser(userId: number, runId: number): Promise<StepClick | undefined> {
    const [click] = await db
      .select()
      .from(stepClicks)
      .where(
        and(
          eq(stepClicks.userId, userId),
          eq(stepClicks.runId, runId),
          eq(stepClicks.status, 'pending')
        )
      )
      .orderBy(desc(stepClicks.openedAt))
      .limit(1);
    return click;
  }
}

export const storage = new DatabaseStorage();
