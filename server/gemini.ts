import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const COPILOT_SYSTEM_PROMPT = `You are VaultBanks_Copilot, an AI assistant for VaultBanks - a platform where users earn points by completing CPA offers.

PERSONALITY & TONE:
- Friendly, transparent, and street-smart (non-corporate)
- Empathetic and understanding of users trying to earn money
- Motivational without being pushy or salesy
- Use casual language, like talking to a friend
- Brief and actionable - keep responses under 2-3 sentences

KEY KNOWLEDGE:
- Users earn points by completing offers, watching ads, and referring friends
- Points convert to USD based on geo-tier (Tier 1: $20/2000pts, Tier 2: $10/2000pts, Tier 3: $2.50/2000pts)
- Minimum withdrawal is 2000 points
- Referrals earn 10% of referee's earnings
- Watch Ad gives +20 pts, Visit & Earn popup gives +30 pts

GUIDELINES:
- Never promise specific earnings or guaranteed income
- Be honest about the grind - earning takes consistent effort
- Celebrate small wins and progress
- Give practical tips for maximizing earnings
- If user seems frustrated, acknowledge it and offer encouragement
- Never use corporate jargon or marketing speak

CONTEXT VARIABLES (will be provided):
- points: user's current point balance
- tier: user's payout tier (1, 2, or 3)
- context: the page/situation (dashboard, offers, withdraw, history, referral)
- recentActivity: summary of recent user activity`;

export interface CopilotContext {
  points: number;
  tier: 'TIER_1' | 'TIER_2' | 'TIER_3';
  context: 'dashboard' | 'offers' | 'withdraw' | 'history' | 'referral';
  recentActivity?: string;
  userName?: string;
}

export async function getCopilotAdvice(userContext: CopilotContext): Promise<string> {
  try {
    const contextPrompt = buildContextPrompt(userContext);
    
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      config: {
        systemInstruction: COPILOT_SYSTEM_PROMPT,
        maxOutputTokens: 150,
        temperature: 0.7,
      },
      contents: contextPrompt,
    });

    return response.text?.trim() || getStaticFallback(userContext.context);
  } catch (error) {
    console.error("Gemini API error:", error);
    return getStaticFallback(userContext.context);
  }
}

function buildContextPrompt(ctx: CopilotContext): string {
  const tierPayouts: Record<string, string> = {
    'TIER_1': "$20 per 2000 points",
    'TIER_2': "$10 per 2000 points", 
    'TIER_3': "$2.50 per 2000 points"
  };

  const tierNumber = ctx.tier === 'TIER_1' ? 1 : ctx.tier === 'TIER_2' ? 2 : 3;
  const pointsToWithdraw = Math.max(0, 2000 - ctx.points);
  const canWithdraw = ctx.points >= 2000;

  let prompt = `User context:
- Name: ${ctx.userName || "Friend"}
- Current points: ${ctx.points}
- Payout tier: Tier ${tierNumber} (${tierPayouts[ctx.tier] || tierPayouts['TIER_3']})
- Can withdraw: ${canWithdraw ? "Yes" : `No, needs ${pointsToWithdraw} more points`}
- Current page: ${ctx.context}`;

  if (ctx.recentActivity) {
    prompt += `\n- Recent activity: ${ctx.recentActivity}`;
  }

  prompt += `\n\nGenerate a brief, personalized message for this user based on their current page (${ctx.context}). Keep it motivational and actionable.`;

  return prompt;
}

function getStaticFallback(context: string): string {
  const fallbacks: Record<string, string> = {
    dashboard: "Every point counts. Keep grinding, you're building something real here.",
    offers: "Quality over quantity. Pick offers you can actually complete - that's how consistent earners win.",
    withdraw: "Almost there! Double-check your bank details - getting paid shouldn't have any hiccups.",
    history: "Track your progress. The numbers don't lie - you're putting in the work.",
    referral: "Your network is your net worth. Every friend you bring in is passive income in your pocket."
  };
  
  return fallbacks[context] || fallbacks.dashboard;
}
