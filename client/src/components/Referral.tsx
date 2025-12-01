import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Users, 
  Gift, 
  Copy, 
  Share2, 
  CheckCircle2, 
  Coins,
  Sparkles
} from "lucide-react";
import { REFERRAL_BONUS_PERCENT, REFERRAL_SIGNUP_BONUS } from "@shared/schema";
import { CopilotMessages } from "@/lib/copilot";

interface ReferralStats {
  totalReferrals: number;
  activeReferrals: number;
  totalBonusEarned: number;
  referralEarnings: number;
  referralCode: string | null;
  referrals: Array<{
    id: number;
    bonusPoints: number;
    status: string;
    createdAt: string;
  }>;
}

interface ApplyReferralResponse {
  success: boolean;
  message: string;
  bonusPoints: number;
}

export function Referral() {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [referralInput, setReferralInput] = useState("");

  const { data: referralCode, isLoading: codeLoading } = useQuery<{ referralCode: string }>({
    queryKey: ['/api/referral/code'],
  });

  const { data: stats, isLoading: statsLoading } = useQuery<ReferralStats>({
    queryKey: ['/api/referral/stats'],
  });

  const applyReferralMutation = useMutation({
    mutationFn: async (code: string) => {
      const response = await apiRequest('POST', '/api/referral/apply', { referralCode: code });
      return response as unknown as ApplyReferralResponse;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/me'] });
      queryClient.invalidateQueries({ queryKey: ['/api/referral/stats'] });
      toast({
        title: "Referral Applied!",
        description: data.message,
      });
      setReferralInput("");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to apply referral code",
        variant: "destructive",
      });
    },
  });

  const handleCopyCode = async () => {
    if (!referralCode?.referralCode) return;
    
    try {
      await navigator.clipboard.writeText(referralCode.referralCode);
      setCopied(true);
      toast({
        title: "Copied!",
        description: "Referral code copied to clipboard",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Copy Failed",
        description: "Could not copy to clipboard",
        variant: "destructive",
      });
    }
  };

  const handleShare = async () => {
    if (!referralCode?.referralCode) return;
    
    const shareText = `Join VaultBanks and earn money! Use my referral code: ${referralCode.referralCode} to get ${REFERRAL_SIGNUP_BONUS} bonus points!`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: "VaultBanks Referral",
          text: shareText,
        });
      } catch {
        handleCopyCode();
      }
    } else {
      handleCopyCode();
    }
  };

  const handleApplyReferral = () => {
    if (!referralInput.trim()) {
      toast({
        title: "Enter Code",
        description: "Please enter a referral code",
        variant: "destructive",
      });
      return;
    }
    applyReferralMutation.mutate(referralInput.trim());
  };

  const isLoading = codeLoading || statsLoading;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  const hasReferrals = (stats?.totalReferrals || 0) > 0;

  return (
    <div className="space-y-4">
      {/* Copilot Header */}
      <div className="flex items-center gap-3 p-4 rounded-xl bg-purple-500/10 border border-purple-500/20">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div>
          <span className="text-purple-400 text-xs font-medium uppercase tracking-wider">Copilot</span>
          <p className="text-gray-300 text-sm" data-testid="text-copilot-referral">
            "{hasReferrals ? CopilotMessages.referral.earning : CopilotMessages.referral.share}"
          </p>
        </div>
      </div>

      <Card className="vault-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Share2 className="w-5 h-5 text-purple-400" />
            Your Referral Code
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <div 
              className="flex-1 bg-muted/50 rounded-lg px-4 py-3 font-mono text-lg text-center tracking-wider neon-text-gradient"
              data-testid="text-referral-code"
            >
              {referralCode?.referralCode || "Loading..."}
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={handleCopyCode}
              data-testid="button-copy-referral"
            >
              {copied ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </Button>
          </div>
          
          <Button 
            onClick={handleShare} 
            className="w-full neon-gradient-purple"
            data-testid="button-share-referral"
          >
            <Share2 className="w-4 h-4 mr-2" />
            Share with Friends
          </Button>

          <div className="text-sm text-muted-foreground text-center space-y-1">
            <p>When friends sign up with your code:</p>
            <div className="flex items-center justify-center gap-4 flex-wrap">
              <Badge variant="secondary" className="gap-1 bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                <Gift className="w-3 h-3" />
                You get {REFERRAL_SIGNUP_BONUS} pts
              </Badge>
              <Badge variant="secondary" className="gap-1 bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                <Gift className="w-3 h-3" />
                They get {REFERRAL_SIGNUP_BONUS} pts
              </Badge>
            </div>
            <p className="mt-2">
              Plus earn <span className="text-purple-400 font-semibold">{REFERRAL_BONUS_PERCENT}%</span> of their lead earnings forever!
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="vault-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Coins className="w-5 h-5 text-purple-400" />
            Referral Earnings
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <Card className="p-4 text-center">
              <Users className="w-6 h-6 mx-auto mb-2 text-blue-400" />
              <p className="text-2xl font-bold" data-testid="text-total-referrals">
                {stats?.totalReferrals || 0}
              </p>
              <p className="text-xs text-muted-foreground">Total Referrals</p>
            </Card>
            <Card className="p-4 text-center">
              <Coins className="w-6 h-6 mx-auto mb-2 text-emerald-400" />
              <p className="text-2xl font-bold neon-text-gradient" data-testid="text-referral-earnings">
                {(stats?.referralEarnings || 0).toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground">Points Earned</p>
            </Card>
          </div>
          
          {stats?.referrals && stats.referrals.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-medium">Recent Referrals</p>
              {stats.referrals.slice(0, 5).map((ref) => (
                <div 
                  key={ref.id} 
                  className="flex items-center justify-between py-2 border-b border-border/50 last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <Badge 
                      variant={ref.status === 'active' ? 'default' : 'secondary'}
                      className={`text-xs ${ref.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : ''}`}
                    >
                      {ref.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(ref.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <span className="text-sm font-medium text-emerald-400">
                    +{ref.bonusPoints} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="vault-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Gift className="w-5 h-5 text-purple-400" />
            Have a Referral Code?
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="referral-code">Enter Code</Label>
            <div className="flex gap-2">
              <Input
                id="referral-code"
                placeholder="Enter referral code"
                value={referralInput}
                onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                className="font-mono tracking-wider"
                data-testid="input-referral-code"
              />
              <Button
                onClick={handleApplyReferral}
                disabled={applyReferralMutation.isPending || !referralInput.trim()}
                data-testid="button-apply-referral"
              >
                {applyReferralMutation.isPending ? "..." : "Apply"}
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Apply a friend's referral code to get {REFERRAL_SIGNUP_BONUS} bonus points!
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
