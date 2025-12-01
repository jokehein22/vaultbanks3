import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Dashboard } from "@/components/Dashboard";
import { OfferWall } from "@/components/OfferWall";
import { WithdrawForm } from "@/components/WithdrawForm";
import { History } from "@/components/History";
import { Referral } from "@/components/Referral";
import { HelpFAQ } from "@/components/HelpFAQ";
import { Navigation, type TabType } from "@/components/Navigation";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  initTelegramApp, 
  getInitData, 
  getCurrentUser,
  hapticFeedback
} from "@/lib/telegram";
import type { 
  UserProfile, 
  Offer, 
  Lead, 
  Withdrawal,
  ClickResponse,
  WithdrawResponse
} from "@shared/schema";

declare global {
  interface Window {
    show_3130840?: (options: { type?: string; ymid?: string; inAppSettings?: object }) => Promise<void>;
  }
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [adLoading, setAdLoading] = useState(false);
  const [popupLoading, setPopupLoading] = useState(false);
  const { toast } = useToast();

  // Initialize Telegram WebApp
  useEffect(() => {
    initTelegramApp();
  }, []);

  // Fetch user profile
  const { data: user, isLoading: userLoading, refetch: refetchUser } = useQuery<UserProfile>({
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

  // Start offer mutation
  const startOfferMutation = useMutation({
    mutationFn: async (offerId: number) => {
      const response = await apiRequest('POST', '/api/click', { offerId });
      return response as unknown as ClickResponse;
    },
    onSuccess: () => {
      hapticFeedback('success');
    },
    onError: (error: Error) => {
      hapticFeedback('error');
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
      return response as unknown as WithdrawResponse;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/me'] });
      queryClient.invalidateQueries({ queryKey: ['/api/withdrawals'] });
      hapticFeedback('success');
      toast({
        title: "Withdrawal Submitted",
        description: "Your withdrawal request has been submitted successfully.",
      });
    },
    onError: (error: Error) => {
      hapticFeedback('error');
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
      hapticFeedback('success');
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

  // Handle watch ad (rewarded interstitial)
  const handleWatchAd = useCallback(async () => {
    setAdLoading(true);
    try {
      const telegramUser = getCurrentUser();
      const ymid = `${telegramUser.id}-ad-${Date.now()}`;
      
      if (window.show_3130840) {
        await window.show_3130840({ ymid });
        // Ad completed - credit points via API
        await inappRewardMutation.mutateAsync();
        toast({
          title: "+20 Points!",
          description: "Ad reward credited to your account.",
        });
      } else {
        // Fallback for development
        await inappRewardMutation.mutateAsync();
        toast({
          title: "+20 Points!",
          description: "Ad reward credited (dev mode).",
        });
      }
    } catch (error) {
      toast({
        title: "Ad Failed",
        description: "Could not load the ad. Please try again.",
        variant: "destructive",
      });
    } finally {
      setAdLoading(false);
    }
  }, [inappRewardMutation, toast]);

  // Handle visit & earn (popup)
  const handleVisitEarn = useCallback(async () => {
    setPopupLoading(true);
    try {
      const telegramUser = getCurrentUser();
      const ymid = `${telegramUser.id}-popup-${Date.now()}`;
      
      if (window.show_3130840) {
        await window.show_3130840({ type: 'pop', ymid });
        // Popup completed - credit points via API
        await rewardedPopupMutation.mutateAsync(ymid);
      } else {
        // Fallback for development
        await rewardedPopupMutation.mutateAsync(ymid);
      }
    } catch (error) {
      toast({
        title: "Popup Failed",
        description: "Could not load the popup. Please try again.",
        variant: "destructive",
      });
    } finally {
      setPopupLoading(false);
    }
  }, [rewardedPopupMutation, toast]);

  // Handle withdrawal
  const handleWithdraw = useCallback(async (data: { pointsToWithdraw: number; bankInfoSummary: string }): Promise<WithdrawResponse | null> => {
    try {
      const result = await withdrawMutation.mutateAsync(data);
      return result;
    } catch {
      return null;
    }
  }, [withdrawMutation]);


  // Handle start offer from dashboard - navigate to offers tab and start first offer
  const handleDashboardStartOffer = useCallback(() => {
    hapticFeedback('medium');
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
      <header className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-background/80 backdrop-blur-md sticky top-0 z-40 safe-top">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full vb-logo flex items-center justify-center">
            <span className="text-white font-bold text-xs">VB</span>
          </div>
          <h1 className="text-lg font-semibold" data-testid="text-page-title">
            {getPageTitle()}
          </h1>
        </div>
        {user && (
          <div className="flex items-center gap-2 text-sm">
            <span className="neon-text-gradient font-semibold tabular-nums">
              {user.pointsBalance.toLocaleString()}
            </span>
            <span className="text-muted-foreground">pts</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <ScrollArea className="flex-1 pb-20">
        <main className="px-4 py-4 max-w-lg mx-auto">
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
