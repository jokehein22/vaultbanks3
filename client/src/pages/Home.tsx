import { useState, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Dashboard } from "@/components/Dashboard";
import { OfferWall } from "@/components/OfferWall";
import { StepsProgress } from "@/components/StepsProgress";
import { WithdrawForm } from "@/components/WithdrawForm";
import { History } from "@/components/History";
import { Referral } from "@/components/Referral";
import { HelpFAQ } from "@/components/HelpFAQ";
import { Navigation, type TabType } from "@/components/Navigation";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { useLocation } from "wouter";
import type { 
  UserProfile, 
  Offer, 
  Lead, 
  Withdrawal,
  ClickResponse,
  WithdrawResponse
} from "@shared/schema";

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [adLoading, setAdLoading] = useState(false);
  const [popupLoading, setPopupLoading] = useState(false);
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  // Fetch user profile
  const { data: user, isLoading: userLoading } = useQuery<UserProfile>({
    queryKey: ['/api/me'],
  });

  // Fetch offers
  const { data: offers = [], isLoading: offersLoading } = useQuery<Offer[]>({
    queryKey: ['/api/offers'],
  });

  // Fetch leads history
  const { data: leads = [], isLoading: leadsLoading } = useQuery<Lead[]>({
    queryKey: ['/api/leads'],
  });

  // Fetch withdrawals history
  const { data: withdrawals = [], isLoading: withdrawalsLoading } = useQuery<Withdrawal[]>({
    queryKey: ['/api/withdrawals'],
  });

  // Logout mutation
  const logoutMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/auth/logout', {});
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/auth/session'] });
      queryClient.invalidateQueries({ queryKey: ['/api/me'] });
      toast({
        title: "Logged Out",
        description: "See you next time!",
      });
      setLocation('/login');
    },
  });

  // Start offer mutation
  const startOfferMutation = useMutation({
    mutationFn: async (offerId: number) => {
      const response = await apiRequest('POST', '/api/click', { offerId });
      return await response.json() as ClickResponse;
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to start offer",
        variant: "destructive",
      });
    },
  });

  // Withdrawal mutation
  const withdrawMutation = useMutation({
    mutationFn: async (data: { pointsToWithdraw: number; bankInfoSummary: string }) => {
      const response = await apiRequest('POST', '/api/withdraw', data);
      return await response.json() as WithdrawResponse;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/me'] });
      queryClient.invalidateQueries({ queryKey: ['/api/withdrawals'] });
      toast({
        title: "Withdrawal Submitted",
        description: "Your withdrawal request has been submitted successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Withdrawal Failed",
        description: error.message || "Failed to process withdrawal",
        variant: "destructive",
      });
    },
  });

  // Rewarded popup mutation
  const rewardedPopupMutation = useMutation({
    mutationFn: async (ymid: string) => {
      const response = await apiRequest('POST', '/api/rewarded-popup', { ymid });
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/me'] });
      toast({
        title: "+30 Points!",
        description: "Popup reward credited to your account.",
      });
    },
  });

  // In-app reward mutation
  const inappRewardMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/inapp-reward', {});
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/me'] });
    },
  });

  // Handle start offer
  const handleStartOffer = useCallback(async (offerId: number): Promise<{ clickId: string; offerUrl: string } | null> => {
    try {
      const result = await startOfferMutation.mutateAsync(offerId);
      return { clickId: result.clickId, offerUrl: result.offerUrl };
    } catch {
      return null;
    }
  }, [startOfferMutation]);

  // Handle watch ad (rewarded)
  const handleWatchAd = useCallback(async () => {
    setAdLoading(true);
    try {
      if (!user) return;
      
      // For web app, directly call the API
      await inappRewardMutation.mutateAsync();
      toast({
        title: "+20 Points!",
        description: "Reward credited to your account.",
      });
    } catch (error) {
      toast({
        title: "Reward Failed",
        description: "Could not process reward. Please try again.",
        variant: "destructive",
      });
    } finally {
      setAdLoading(false);
    }
  }, [inappRewardMutation, toast, user]);

  // Handle visit & earn (popup)
  const handleVisitEarn = useCallback(async () => {
    setPopupLoading(true);
    try {
      if (!user) return;
      
      const ymid = `${user.id}-popup-${Date.now()}`;
      await rewardedPopupMutation.mutateAsync(ymid);
    } catch (error) {
      toast({
        title: "Reward Failed",
        description: "Could not process reward. Please try again.",
        variant: "destructive",
      });
    } finally {
      setPopupLoading(false);
    }
  }, [rewardedPopupMutation, toast, user]);

  // Handle withdrawal
  const handleWithdraw = useCallback(async (data: { pointsToWithdraw: number; bankInfoSummary: string }): Promise<WithdrawResponse | null> => {
    try {
      const result = await withdrawMutation.mutateAsync(data);
      return result;
    } catch {
      return null;
    }
  }, [withdrawMutation]);

  // Handle start offer from dashboard
  const handleDashboardStartOffer = useCallback(() => {
    setActiveTab('offers');
  }, []);

  // Render content based on active tab
  const renderContent = () => {
    switch (activeTab) {
      case 'home':
        return (
          <div className="space-y-6">
            <Dashboard 
              user={user || null} 
              isLoading={userLoading}
              onStartOffer={handleDashboardStartOffer}
            />
            <HelpFAQ />
          </div>
        );
      case 'steps':
        return <StepsProgress />;
      case 'offers':
        return (
          <OfferWall 
            offers={offers} 
            isLoading={offersLoading}
            onStartOffer={handleStartOffer}
            onWatchAd={handleWatchAd}
            onVisitEarn={handleVisitEarn}
            adLoading={adLoading}
            popupLoading={popupLoading}
          />
        );
      case 'referrals':
        return <Referral />;
      case 'history':
        return (
          <History 
            leads={leads}
            withdrawals={withdrawals}
            isLoading={leadsLoading || withdrawalsLoading}
          />
        );
      case 'withdraw':
        return (
          <WithdrawForm 
            user={user || null}
            onWithdraw={handleWithdraw}
            isPending={withdrawMutation.isPending}
          />
        );
      default:
        return null;
    }
  };

  // Get page title
  const getPageTitle = () => {
    switch (activeTab) {
      case 'home': return 'Dashboard';
      case 'steps': return 'Daily Steps';
      case 'offers': return 'Offer Wall';
      case 'referrals': return 'Invite Friends';
      case 'history': return 'History';
      case 'withdraw': return 'Wallet';
      default: return 'VaultBanks';
    }
  };

  return (
    <div className="flex flex-col h-screen vault-bg-animated">
      {/* Header */}
      <header className="border-b border-border/50 bg-background/80 backdrop-blur-md sticky top-0 z-40">
        <div className="flex items-center justify-between px-4 md:px-8 py-3 max-w-6xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full vb-logo flex items-center justify-center">
              <span className="text-white font-bold text-sm">VB</span>
            </div>
            <div>
              <h1 className="text-lg md:text-xl font-semibold" data-testid="text-page-title">
                {getPageTitle()}
              </h1>
              <p className="text-xs text-muted-foreground hidden md:block">Freedom Isn't Given. It's Taken.</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {user && (
              <div className="flex items-center gap-2 text-sm md:text-base bg-purple-500/10 px-3 py-1.5 rounded-lg border border-purple-500/20">
                <span className="neon-text-gradient font-semibold tabular-nums">
                  {user.pointsBalance.toLocaleString()}
                </span>
                <span className="text-muted-foreground">pts</span>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <ScrollArea className="flex-1 pb-20">
        <main className="px-4 md:px-8 py-6 max-w-6xl mx-auto">
          {renderContent()}
        </main>
      </ScrollArea>

      {/* Bottom Navigation */}
      <Navigation 
        activeTab={activeTab} 
        onTabChange={setActiveTab} 
      />
    </div>
  );
}
