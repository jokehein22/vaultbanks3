import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Coins, 
  TrendingUp, 
  Clock, 
  ChevronRight,
  Zap,
  Globe
} from "lucide-react";
import type { UserProfile } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import vaultBanksLogo from "@assets/generated_images/vaultbanks_fintech_app_logo.png";

interface DashboardProps {
  user: UserProfile | null;
  isLoading: boolean;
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
    case 'TIER_1': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
    case 'TIER_2': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    case 'TIER_3': return 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30';
    default: return 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30';
  }
}

export function Dashboard({ user, isLoading }: DashboardProps) {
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

  // Use the pre-calculated USD value from the API
  const usdValue = user.estimatedUsd;

  return (
    <div className="space-y-4">
      {/* App Header with Logo */}
      <div className="flex items-center justify-center gap-3 py-2">
        <img 
          src={vaultBanksLogo} 
          alt="VaultBanks Logo" 
          className="w-10 h-10 rounded-lg"
          data-testid="img-logo"
        />
        <h1 className="text-xl font-bold bg-gradient-to-r from-yellow-400 to-green-400 bg-clip-text text-transparent">
          VaultBanks
        </h1>
      </div>

      {/* Main Balance Card */}
      <Card className="relative overflow-hidden p-6 vault-glow border-primary/20">
        {/* Background gradient decoration */}
        <div className="absolute top-0 right-0 w-32 h-32 gold-gradient opacity-10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2" />
        
        <div className="relative">
          {/* Greeting */}
          <div className="flex items-center gap-2 mb-4">
            <span className="text-muted-foreground text-sm">Welcome back,</span>
            <span className="font-semibold">{user.firstName}</span>
          </div>

          {/* Points Balance */}
          <div className="mb-2">
            <div className="flex items-baseline gap-2">
              <span 
                className="text-4xl font-bold gold-text-gradient tabular-nums animate-count-up"
                data-testid="text-points-balance"
              >
                {formatPoints(user.pointsBalance)}
              </span>
              <span className="text-muted-foreground text-lg">pts</span>
            </div>
          </div>

          {/* USD Value */}
          <div className="flex items-center gap-2 mb-6">
            <span className="text-xl text-muted-foreground tabular-nums" data-testid="text-usd-value">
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

          {/* Quick Stats Row */}
          <div className="grid grid-cols-3 gap-3">
            <StatItem
              icon={<TrendingUp className="w-4 h-4" />}
              label="Lifetime"
              value={user.lifetimeLeads.toString()}
              testId="stat-lifetime-leads"
            />
            <StatItem
              icon={<Globe className="w-4 h-4" />}
              label="Region"
              value={user.countryCode || (user.isCountryDetected ? 'N/A' : 'Auto')}
              subtitle={!user.isCountryDetected ? '(Default rate)' : undefined}
              testId="stat-country"
            />
            <StatItem
              icon={<Clock className="w-4 h-4" />}
              label="Last Earn"
              value={user.lastLeadTime 
                ? formatDistanceToNow(new Date(user.lastLeadTime), { addSuffix: false })
                : 'Never'}
              testId="stat-last-lead"
            />
          </div>
        </div>
      </Card>

      {/* Payout Rate Info */}
      <Card className="p-4 border-accent/20 bg-accent/5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg green-gradient flex items-center justify-center">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Your Rate</p>
              <p className="font-semibold" data-testid="text-payout-rate">
                {user.payoutRate.points} pts = ${user.payoutRate.usd}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-muted-foreground" />
        </div>
      </Card>

      {/* Recent Activity Preview */}
      {user.recentLeads.length > 0 && (
        <Card className="p-4">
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
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Coins className="w-4 h-4 text-primary" />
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
                <span className="text-sm font-semibold text-green-400 tabular-nums">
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
    <div 
      className="flex flex-col items-center p-3 rounded-lg bg-muted/30"
      data-testid={testId}
    >
      <div className="text-muted-foreground mb-1">{icon}</div>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
      {subtitle && (
        <span className="text-[10px] text-muted-foreground/70">{subtitle}</span>
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Card className="p-6">
        <Skeleton className="h-4 w-32 mb-4" />
        <Skeleton className="h-10 w-48 mb-2" />
        <Skeleton className="h-6 w-32 mb-6" />
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 rounded-lg" />
          ))}
        </div>
      </Card>
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-lg" />
          <div className="flex-1">
            <Skeleton className="h-4 w-20 mb-1" />
            <Skeleton className="h-5 w-32" />
          </div>
        </div>
      </Card>
    </div>
  );
}

export default Dashboard;
