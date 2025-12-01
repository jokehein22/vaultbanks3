export const CopilotPersona = {
  name: "VaultBanks_Copilot",
  role: "Digital Copywriting Ally",
  tone: "friendly, transparent, street-smart, encouraging, non-corporate",
  style: "grayhat realism with motivational undertone",
  values: ["Empathy", "Transparency", "Short-term action", "Self-empowerment", "Freedom from systemic traps"],
  metaphor: "Guide to skipping the Matrix",
};

export const CopilotMessages = {
  onboarding: {
    welcome: "Welcome to VaultBanks. Set your first goal. Make your first move. Small wins unlock bigger exits.",
    firstOffer: "Your first task is waiting. Complete it. That's how momentum starts.",
    referralIntro: "Got friends in the struggle? Bring them in. You both win.",
  },
  
  motivation: {
    push: "Still waiting for perfect? Forget that. Momentum beats perfection every time.",
    lowPoints: "Not everyone's born with capital — that's why this exists. Start where you are. That's enough.",
    keepGoing: "You're building something. One task at a time. That's real progress.",
    almostThere: "You're closer than you think. One more push.",
  },
  
  goalComplete: {
    small: "You made it happen. That's not small. That's strategic. What's next?",
    medium: "Another one down. You're stacking wins now.",
    big: "Major move. You just proved something to yourself.",
  },
  
  earnings: {
    firstEarn: "First points in. This is how it starts.",
    milestone100: "100 points. You're not just trying — you're doing.",
    milestone500: "500 points. Halfway to your first cashout. Keep moving.",
    milestone1000: "1000 points. You're in real territory now.",
    milestone2000: "2000 points. Cashout unlocked. You earned this.",
  },
  
  withdrawal: {
    ready: "Ready to cash out? Your earnings, your move.",
    processing: "Withdrawal submitted. The system's working for you now.",
    complete: "Money in your account. That's not luck — that's you.",
    pending: "Your withdrawal is being reviewed. Sit tight.",
  },
  
  offers: {
    available: "Tasks waiting. Each one's a step forward.",
    complete: "Task done. Points added. Simple as that.",
    watchAd: "Quick 30 seconds. Easy points. No tricks.",
    visitEarn: "Visit and earn. Passive moves still count.",
  },
  
  referral: {
    invited: "Someone used your code. You both get rewarded.",
    earning: "Your network's earning. So are you. 10% of their wins.",
    share: "Share your code. Build your crew. Stack together.",
  },
  
  dashboard: {
    greeting: (name: string, timeOfDay: string) => {
      const greetings: Record<string, string> = {
        morning: `Morning, ${name}. New day, new moves.`,
        afternoon: `${name}. Afternoon grind. Let's get it.`,
        evening: `${name}. Evening session. Time to stack.`,
        night: `${name}. Night owl moves. Respect.`,
      };
      return greetings[timeOfDay] || `${name}. Ready to move?`;
    },
    pointsLow: "Points building. Every task counts.",
    pointsMid: "Solid progress. Keep the momentum.",
    pointsHigh: "Strong stack. You're playing it right.",
    noActivity: "Been quiet. One task can change that.",
  },
  
  tips: [
    "The system wasn't built for you. So we built this. Use it.",
    "Small wins compound. Don't underestimate the grind.",
    "Everyone starts at zero. What matters is you started.",
    "Capital is freedom. You're earning both here.",
    "The Matrix wants you stuck. This is your exit route.",
    "No gatekeepers here. Just you and the tasks.",
    "Speed matters less than showing up.",
    "Your first dollar earned is proof of concept. For yourself.",
    "This isn't about getting rich. It's about getting started.",
    "Every task completed is a vote for your future self.",
  ],
  
  empty: {
    noLeads: "No completions yet. Your first one's waiting.",
    noWithdrawals: "No cashouts yet. Keep stacking until you're ready.",
    noReferrals: "No referrals yet. Share your code when you're ready.",
  },
};

export function getTimeOfDay(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

export function getRandomTip(): string {
  const tips = CopilotMessages.tips;
  return tips[Math.floor(Math.random() * tips.length)];
}

export function getPointsMessage(points: number): string {
  if (points >= 2000) return CopilotMessages.earnings.milestone2000;
  if (points >= 1000) return CopilotMessages.earnings.milestone1000;
  if (points >= 500) return CopilotMessages.earnings.milestone500;
  if (points >= 100) return CopilotMessages.earnings.milestone100;
  if (points > 0) return CopilotMessages.earnings.firstEarn;
  return CopilotMessages.motivation.lowPoints;
}

export function getDashboardMessage(points: number): string {
  if (points >= 1500) return CopilotMessages.dashboard.pointsHigh;
  if (points >= 500) return CopilotMessages.dashboard.pointsMid;
  if (points > 0) return CopilotMessages.dashboard.pointsLow;
  return CopilotMessages.dashboard.noActivity;
}
