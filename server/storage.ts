import { eq, desc, and, gte, sql } from "drizzle-orm";
import { db } from "./db";
import { 
  users, 
  offers, 
  clicks, 
  leads, 
  withdrawals, 
  rewardedPopups,
  inappRewards,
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
} from "@shared/schema";

export interface IStorage {
  // Users
  getUserById(id: number): Promise<User | undefined>;
  getUserByTelegramId(telegramId: string): Promise<User | undefined>;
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
  createWithdrawal(withdrawal: InsertWithdrawal): Promise<Withdrawal>;
  updateWithdrawal(id: number, data: Partial<Withdrawal>): Promise<Withdrawal | undefined>;
  
  // Rewarded Popups
  getPopupsCountToday(userId: number): Promise<number>;
  getPopupByYmid(ymid: string): Promise<RewardedPopup | undefined>;
  getLastPopupReward(userId: number): Promise<RewardedPopup | undefined>;
  createRewardedPopup(popup: InsertRewardedPopup): Promise<RewardedPopup>;
  
  // In-App Rewards
  getInappRewardsCountToday(userId: number): Promise<number>;
  getLastInappReward(userId: number): Promise<InappReward | undefined>;
  createInappReward(reward: InsertInappReward): Promise<InappReward>;
}

export class DatabaseStorage implements IStorage {
  // ==================== Users ====================
  
  async getUserById(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByTelegramId(telegramId: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.telegramId, telegramId));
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
}

export const storage = new DatabaseStorage();
