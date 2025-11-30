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
  Wallet
} from "lucide-react";
import type { Lead, Withdrawal } from "@shared/schema";
import { formatDistanceToNow, format } from "date-fns";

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
    case 'processing':
      return (
        <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/30">
          <Loader2 className="w-3 h-3 mr-1 animate-spin" />
          Processing
        </Badge>
      );
    case 'paid':
    case 'approved':
      return (
        <Badge variant="outline" className="bg-green-500/10 text-green-400 border-green-500/30">
          <CheckCircle2 className="w-3 h-3 mr-1" />
          {status === 'paid' ? 'Paid' : 'Approved'}
        </Badge>
      );
    case 'rejected':
      return (
        <Badge variant="outline" className="bg-red-500/10 text-red-400 border-red-500/30">
          <XCircle className="w-3 h-3 mr-1" />
          Rejected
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

  return (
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
  );
}

function EarningsHistory({ leads }: { leads: Lead[] }) {
  if (leads.length === 0) {
    return (
      <Card className="p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
          <HistoryIcon className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="font-semibold mb-1">No Earnings Yet</h3>
        <p className="text-sm text-muted-foreground">
          Complete offers to start earning points!
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {leads.map((lead, index) => (
        <Card 
          key={lead.id || index} 
          className="p-4"
          data-testid={`earnings-item-${lead.id || index}`}
        >
          <div className="flex items-center gap-3">
            {/* Icon */}
            <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center flex-shrink-0">
              <Coins className="w-5 h-5 text-green-400" />
            </div>

            {/* Details */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-medium text-sm truncate">
                  Offer Completed
                </h4>
                <span className="text-green-400 font-semibold tabular-nums text-sm flex-shrink-0">
                  +{lead.pointsAwarded} pts
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-xs text-muted-foreground">
                  {lead.createdAt 
                    ? format(new Date(lead.createdAt), 'MMM d, yyyy HH:mm')
                    : 'Recently'}
                </span>
                {lead.usdEstimateAtAward && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    ~${lead.usdEstimateAtAward.toFixed(2)}
                  </span>
                )}
              </div>
              {lead.countryCode && (
                <Badge variant="secondary" className="mt-2 text-xs">
                  {lead.countryCode}
                </Badge>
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
      <Card className="p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
          <Wallet className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="font-semibold mb-1">No Withdrawals Yet</h3>
        <p className="text-sm text-muted-foreground">
          Earn 2,000+ points to make your first withdrawal.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {withdrawals.map((withdrawal, index) => (
        <Card 
          key={withdrawal.id || index} 
          className="p-4"
          data-testid={`withdrawal-item-${withdrawal.id || index}`}
        >
          <div className="flex items-center gap-3">
            {/* Icon */}
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
              <ArrowDownRight className="w-5 h-5 text-primary" />
            </div>

            {/* Details */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-medium text-sm truncate">
                  Withdrawal
                </h4>
                <span className="font-semibold tabular-nums text-sm flex-shrink-0">
                  ${withdrawal.usdAmount.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-xs text-muted-foreground">
                  {withdrawal.createdAt 
                    ? format(new Date(withdrawal.createdAt), 'MMM d, yyyy')
                    : 'Recently'}
                </span>
                {getStatusBadge(withdrawal.status)}
              </div>
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <span className="tabular-nums">-{withdrawal.pointsAmount} pts</span>
                {withdrawal.bankInfoSummary && (
                  <>
                    <span>|</span>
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
