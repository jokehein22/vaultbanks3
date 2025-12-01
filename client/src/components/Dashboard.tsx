import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Coins, 
  TrendingUp, 
  Clock, 
  Globe,
  Zap,
  Sparkles
} from "lucide-react";
import type { UserProfile } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { CopilotMessages, getTimeOfDay, getDashboardMessage, getRandomTip } from "@/lib/copilot";
import { useState, useEffect } from "react";

interface DashboardProps {
  user: UserProfile | null;
  isLoading: boolean;
  onStartOffer: () => void;
}

function formatPoints(points: number): string {
  if (points >= 1000000) {
    return (points / 1000000).toFixed(1) + 'M';
  }
  if (points >= 1000) {
    return (points / 1000).toFixed(1) + 'K';
  }
  return points.toLocaleString();
}

function getTierLabel(tier: string): string {
  switch (tier) {
    case 'TIER_1': return 'Premium';
    case 'TIER_2': return 'Standard';
    case 'TIER_3': return 'Basic';
    default: return 'Basic';
  }
}

function getTierColor(tier: string): string {
  switch (tier) {
    case 'TIER_1': return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
    case 'TIER_2': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    case 'TIER_3': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
    default: return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
  }
}

function getLastEarnText(lastLeadTime: string | null): string {
  if (!lastLeadTime) return 'Never';
  const date = new Date(lastLeadTime);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  
  return formatDistanceToNow(date, { addSuffix: true });
}

export function Dashboard({ user, isLoading, onStartOffer }: DashboardProps) {
  const [copilotTip, setCopilotTip] = useState("");
  
  useEffect(() => {
    setCopilotTip(getRandomTip());
  }, []);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
          <Coins className="w-8 h-8 text-muted-foreground" />
        </div>
        <p className="text-muted-foreground text-center">
          Unable to load your profile. Please try again.
        </p>
      </div>
    );
  }

  const usdValue = user.estimatedUsd;
  const greeting = CopilotMessages.dashboard.greeting(user.firstName, getTimeOfDay());
  const statusMessage = getDashboardMessage(user.pointsBalance);

  const handleStartOffer = () => {
    onStartOffer();
  };

  return (
    <div className="space-y-5">
      {/* App Header with VB Logo Badge */}
      <div className="flex flex-col items-center py-4">
        <div 
          className="w-16 h-16 rounded-full vb-logo flex items-center justify-center mb-3"
          data-testid="img-logo"
        >
          <span className="text-2xl font-bold text-white">VB</span>
        </div>
        <span className="text-xs text-muted-foreground tracking-wider uppercase">vaultbanks</span>
      </div>

      {/* Copilot Tip Banner */}
      {copilotTip && (
        <div className="copilot-tip-banner rounded-xl p-4 bg-purple-500/10 border border-purple-500/20">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="flex-1">
              <span className="text-purple-400 text-xs font-medium uppercase tracking-wider">
                Copilot
              </span>
              <p className="text-gray-300 text-sm leading-relaxed mt-1" data-testid="text-copilot-tip">
                "{copilotTip}"
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Greeting Card */}
      <Card className="relative overflow-hidden p-6 vault-card border-primary/20">
        <div className="absolute top-0 right-0 w-40 h-40 neon-gradient-purple opacity-10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2" />
        
        <div className="relative">
          {/* Copilot Greeting */}
          <div className="mb-5">
            <h2 className="text-lg font-medium text-foreground" data-testid="text-copilot-greeting">
              {greeting}
            </h2>
            <p className="text-sm text-muted-foreground mt-1" data-testid="text-copilot-status">
              {statusMessage}
            </p>
          </div>

          {/* Points Balance */}
          <div className="mb-2">
            <div className="flex items-baseline gap-2">
              <span 
                className="text-4xl font-bold neon-text-gradient tabular-nums"
                data-testid="text-points-balance"
              >
                {formatPoints(user.pointsBalance)}
              </span>
              <span className="text-muted-foreground text-lg">points</span>
            </div>
          </div>

          {/* USD Value */}
          <div className="flex items-center gap-2 mb-4">
            <span className="text-xl text-emerald-400 tabular-nums font-medium" data-testid="text-usd-value">
              ${usdValue.toFixed(2)} USD
            </span>
            <Badge 
              variant="outline" 
              className={`text-xs ${getTierColor(user.tier)}`}
              data-testid="badge-tier"
            >
              {getTierLabel(user.tier)}
            </Badge>
          </div>

          {/* Country Payout Info */}
          <div className="bg-muted/30 rounded-lg p-3 mb-6 border border-border/50">
            <div className="flex items-center gap-2 text-sm">
              <Globe className="w-4 h-4 text-blue-400" />
              <span className="text-muted-foreground">
                {user.isCountryDetected ? (
                  <>In your country ({user.countryCode}), </>
                ) : (
                  <>Based on your region, </>
                )}
                <span className="text-foreground font-medium">
                  {user.payoutRate.points} points = ${user.payoutRate.usd}
                </span>
              </span>
            </div>
          </div>

          {/* Start Offer CTA */}
          <Button 
            onClick={handleStartOffer}
            className="w-full h-12 text-base font-semibold neon-gradient-purple hover:opacity-90 transition-opacity"
            data-testid="button-start-offer"
          >
            <Zap className="w-5 h-5 mr-2" />
            Start Offer
          </Button>

          <p className="text-xs text-muted-foreground text-center mt-3">
            Complete the offer, wait for approval, and watch your balance grow.
          </p>
        </div>
      </Card>

      {/* Copilot Motivation Card */}
      <Card className="p-4 vault-card border-purple-500/20 bg-purple-500/5">
        <div className="flex gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-sm">The Move</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {CopilotMessages.offers.available} Complete offers fully. 60-second cooldown between rewards.
              Points appear automatically after approval.
            </p>
          </div>
        </div>
      </Card>

      {/* Quick Stats Row */}
      <div className="grid grid-cols-3 gap-3">
        <StatItem
          icon={<TrendingUp className="w-4 h-4" />}
          label="Lifetime Leads"
          value={user.lifetimeLeads.toString()}
          testId="stat-lifetime-leads"
        />
        <StatItem
          icon={<Globe className="w-4 h-4" />}
          label="Region"
          value={user.countryCode || (user.isCountryDetected ? 'N/A' : 'Auto')}
          subtitle={!user.isCountryDetected ? 'Default rate' : undefined}
          testId="stat-country"
        />
        <StatItem
          icon={<Clock className="w-4 h-4" />}
          label="Last Earn"
          value={getLastEarnText(user.lastLeadTime)}
          testId="stat-last-lead"
        />
      </div>

      {/* Recent Activity Preview */}
      {user.recentLeads.length > 0 && (
        <Card className="p-4 vault-card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm">Recent Earnings</h3>
            <Badge variant="secondary" className="text-xs">
              {user.recentLeads.length} leads
            </Badge>
          </div>
          <div className="space-y-2">
            {user.recentLeads.slice(0, 3).map((lead, index) => (
              <div 
                key={lead.id || index}
                className="flex items-center justify-between py-2 border-b border-border/50 last:border-0"
                data-testid={`lead-item-${index}`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <Coins className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Offer Completed</p>
                    <p className="text-xs text-muted-foreground">
                      {lead.createdAt 
                        ? formatDistanceToNow(new Date(lead.createdAt), { addSuffix: true })
                        : 'Recently'}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-emerald-400 tabular-nums">
                  +{lead.pointsAwarded} pts
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function StatItem({ 
  icon, 
  label, 
  value, 
  subtitle,
  testId 
}: { 
  icon: React.ReactNode; 
  label: string; 
  value: string;
  subtitle?: string;
  testId: string;
}) {
  return (
    <Card 
      className="flex flex-col items-center p-3 vault-card"
      data-testid={testId}
    >
      <div className="text-blue-400 mb-1">{icon}</div>
      <span className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</span>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
      {subtitle && (
        <span className="text-[9px] text-muted-foreground/70">{subtitle}</span>
      )}
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      {/* Logo skeleton */}
      <div className="flex flex-col items-center py-4">
        <Skeleton className="w-16 h-16 rounded-full mb-3" />
        <Skeleton className="h-3 w-20" />
      </div>
      
      <Card className="p-6">
        <Skeleton className="h-6 w-48 mb-5" />
        <Skeleton className="h-10 w-32 mb-2" />
        <Skeleton className="h-6 w-24 mb-4" />
        <Skeleton className="h-10 w-full rounded-lg mb-6" />
        <Skeleton className="h-12 w-full rounded-lg" />
      </Card>
      
      <Card className="p-4">
        <div className="flex gap-3">
          <Skeleton className="w-10 h-10 rounded-lg" />
          <div className="flex-1">
            <Skeleton className="h-4 w-24 mb-2" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      </Card>
      
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default Dashboard;
