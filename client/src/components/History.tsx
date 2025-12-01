import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Coins, 
  ArrowDownRight, 
  CheckCircle2, 
  Clock, 
  XCircle,
  Loader2,
  History as HistoryIcon,
  Wallet,
  RefreshCw,
  Sparkles
} from "lucide-react";
import type { Lead, Withdrawal } from "@shared/schema";
import { formatDistanceToNow, format } from "date-fns";
import { CopilotMessages } from "@/lib/copilot";

function getFriendlyTimeAgo(dateValue: string | Date | null | undefined): string {
  if (!dateValue) return 'Recently';
  
  const date = typeof dateValue === 'string' ? new Date(dateValue) : dateValue;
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
  
  return format(date, 'MMM d, yyyy');
}

interface HistoryProps {
  leads: Lead[];
  withdrawals: Withdrawal[];
  isLoading: boolean;
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'pending':
      return (
        <Badge variant="outline" className="bg-yellow-500/10 text-yellow-400 border-yellow-500/30">
          <Clock className="w-3 h-3 mr-1" />
          Pending
        </Badge>
      );
    case 'approved':
      return (
        <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/30">
          <CheckCircle2 className="w-3 h-3 mr-1" />
          Approved
        </Badge>
      );
    case 'processing':
    case 'wise_pending':
      return (
        <Badge variant="outline" className="bg-purple-500/10 text-purple-400 border-purple-500/30">
          <Loader2 className="w-3 h-3 mr-1 animate-spin" />
          Processing
        </Badge>
      );
    case 'completed':
    case 'paid':
      return (
        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
          <CheckCircle2 className="w-3 h-3 mr-1" />
          Paid
        </Badge>
      );
    case 'rejected':
    case 'wise_failed':
      return (
        <Badge variant="outline" className="bg-red-500/10 text-red-400 border-red-500/30">
          <XCircle className="w-3 h-3 mr-1" />
          {status === 'wise_failed' ? 'Failed' : 'Rejected'}
        </Badge>
      );
    case 'refunded':
      return (
        <Badge variant="outline" className="bg-orange-500/10 text-orange-400 border-orange-500/30">
          <RefreshCw className="w-3 h-3 mr-1" />
          Refunded
        </Badge>
      );
    default:
      return (
        <Badge variant="outline">
          {status}
        </Badge>
      );
  }
}

export function History({ leads, withdrawals, isLoading }: HistoryProps) {
  if (isLoading) {
    return <HistorySkeleton />;
  }

  const hasSomeHistory = leads.length > 0 || withdrawals.length > 0;
  const copilotMessage = hasSomeHistory 
    ? "You're building something. One task at a time. That's real progress."
    : "No completions yet. Your first one's waiting.";

  return (
    <div className="space-y-4">
      {/* Copilot Header */}
      <div className="flex items-center gap-3 p-4 rounded-xl bg-purple-500/10 border border-purple-500/20">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div>
          <span className="text-purple-400 text-xs font-medium uppercase tracking-wider">Copilot</span>
          <p className="text-gray-300 text-sm" data-testid="text-copilot-history">
            "{copilotMessage}"
          </p>
        </div>
      </div>

      <Tabs defaultValue="earnings" className="w-full">
        <TabsList className="grid w-full grid-cols-2 mb-4">
          <TabsTrigger value="earnings" className="flex items-center gap-2" data-testid="tab-earnings">
            <Coins className="w-4 h-4" />
            Earnings
          </TabsTrigger>
          <TabsTrigger value="withdrawals" className="flex items-center gap-2" data-testid="tab-withdrawals">
            <Wallet className="w-4 h-4" />
            Withdrawals
          </TabsTrigger>
        </TabsList>

        <TabsContent value="earnings" className="mt-0">
          <EarningsHistory leads={leads} />
        </TabsContent>

        <TabsContent value="withdrawals" className="mt-0">
          <WithdrawalsHistory withdrawals={withdrawals} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EarningsHistory({ leads }: { leads: Lead[] }) {
  if (leads.length === 0) {
    return (
      <Card className="p-8 text-center vault-card">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
          <HistoryIcon className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="font-semibold mb-1">{CopilotMessages.empty.noLeads}</h3>
        <p className="text-sm text-muted-foreground">
          {CopilotMessages.onboarding.firstOffer}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {leads.map((lead, index) => (
        <Card 
          key={lead.id || index} 
          className="p-4 vault-card"
          data-testid={`earnings-item-${lead.id || index}`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
              <Coins className="w-5 h-5 text-emerald-400" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-medium text-sm truncate">
                  Offer Completed
                </h4>
                <span className="text-emerald-400 font-semibold tabular-nums text-sm flex-shrink-0">
                  +{lead.pointsAwarded} pts
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-xs text-muted-foreground">
                  {getFriendlyTimeAgo(lead.createdAt)}
                </span>
                {lead.usdEstimateAtAward && (
                  <span className="text-xs text-emerald-400/70 tabular-nums">
                    ~${lead.usdEstimateAtAward.toFixed(2)}
                  </span>
                )}
              </div>
              {lead.countryCode && (
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="secondary" className="text-[10px]">
                    {lead.countryCode}
                  </Badge>
                </div>
              )}
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function WithdrawalsHistory({ withdrawals }: { withdrawals: Withdrawal[] }) {
  if (withdrawals.length === 0) {
    return (
      <Card className="p-8 text-center vault-card">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
          <Wallet className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="font-semibold mb-1">{CopilotMessages.empty.noWithdrawals}</h3>
        <p className="text-sm text-muted-foreground">
          2,000 points unlocks your first cashout.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {withdrawals.map((withdrawal, index) => (
        <Card 
          key={withdrawal.id || index} 
          className="p-4 vault-card"
          data-testid={`withdrawal-item-${withdrawal.id || index}`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center flex-shrink-0">
              <ArrowDownRight className="w-5 h-5 text-purple-400" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-medium text-sm truncate">
                  Withdrawal
                </h4>
                <span className="font-semibold tabular-nums text-sm flex-shrink-0 text-purple-400">
                  ${withdrawal.usdAmount.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-xs text-muted-foreground">
                  {getFriendlyTimeAgo(withdrawal.createdAt)}
                </span>
                {getStatusBadge(withdrawal.status)}
              </div>
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <span className="tabular-nums">-{withdrawal.pointsAmount} pts</span>
                {withdrawal.bankInfoSummary && (
                  <>
                    <span className="text-border">|</span>
                    <span className="truncate">{withdrawal.bankInfoSummary}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Skeleton className="h-10 flex-1" />
        <Skeleton className="h-10 flex-1" />
      </div>
      {[1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

export default History;
