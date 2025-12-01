import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRandomTip, CopilotMessages, getTimeOfDay } from "@/lib/copilot";
import { Sparkles, RefreshCw } from "lucide-react";

interface CopilotMessageProps {
  type: "tip" | "greeting" | "motivation" | "custom";
  userName?: string;
  customMessage?: string;
  className?: string;
  showIcon?: boolean;
}

export function CopilotMessage({ 
  type, 
  userName = "friend", 
  customMessage,
  className = "",
  showIcon = true 
}: CopilotMessageProps) {
  const [message, setMessage] = useState("");

  useEffect(() => {
    switch (type) {
      case "tip":
        setMessage(getRandomTip());
        break;
      case "greeting":
        setMessage(CopilotMessages.dashboard.greeting(userName, getTimeOfDay()));
        break;
      case "motivation":
        setMessage(CopilotMessages.motivation.push);
        break;
      case "custom":
        setMessage(customMessage || "");
        break;
    }
  }, [type, userName, customMessage]);

  if (!message) return null;

  return (
    <div className={`copilot-message flex items-start gap-3 ${className}`}>
      {showIcon && (
        <div className="copilot-icon w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-4 h-4 text-purple-400" />
        </div>
      )}
      <p className="text-gray-300 text-sm leading-relaxed italic">
        "{message}"
      </p>
    </div>
  );
}

interface CopilotTipBannerProps {
  className?: string;
}

export function CopilotTipBanner({ className = "" }: CopilotTipBannerProps) {
  const [tip, setTip] = useState(getRandomTip());
  const [isVisible, setIsVisible] = useState(true);

  const refreshTip = () => {
    setTip(getRandomTip());
  };

  if (!isVisible) return null;

  return (
    <div className={`copilot-tip-banner rounded-xl p-4 ${className}`}>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-purple-400 text-xs font-medium uppercase tracking-wider">
              Copilot Tip
            </span>
            <button 
              onClick={() => setIsVisible(false)}
              className="text-gray-500 hover:text-gray-400 text-xs"
              data-testid="button-dismiss-tip"
            >
              Dismiss
            </button>
          </div>
          <p className="text-gray-300 text-sm leading-relaxed">
            {tip}
          </p>
          <button 
            onClick={refreshTip}
            className="text-purple-400 hover:text-purple-300 text-xs mt-2 flex items-center gap-1"
            data-testid="button-new-tip"
          >
            <Sparkles className="w-3 h-3" />
            New tip
          </button>
        </div>
      </div>
    </div>
  );
}

type CopilotContext = 'dashboard' | 'offers' | 'withdraw' | 'history' | 'referral';

interface AICopilotMessageProps {
  context: CopilotContext;
  className?: string;
  showRefresh?: boolean;
}

const staticFallbacks: Record<CopilotContext, string> = {
  dashboard: "Every point counts. Keep grinding, you're building something real here.",
  offers: "Quality over quantity. Pick offers you can actually complete - that's how consistent earners win.",
  withdraw: "Almost there! Double-check your bank details - getting paid shouldn't have any hiccups.",
  history: "Track your progress. The numbers don't lie - you're putting in the work.",
  referral: "Your network is your net worth. Every friend you bring in is passive income in your pocket."
};

export function AICopilotMessage({ 
  context, 
  className = "",
  showRefresh = true 
}: AICopilotMessageProps) {
  const [refreshKey, setRefreshKey] = useState(0);
  
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['/api/copilot/advice', context, refreshKey],
    queryFn: async () => {
      const response = await fetch('/api/copilot/advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ context }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to get AI advice');
      }
      
      return response.json();
    },
    staleTime: 30000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const message = data?.message || staticFallbacks[context];
  const isAIGenerated = data?.message && !isError;

  const handleRefresh = () => {
    setRefreshKey(prev => prev + 1);
  };

  return (
    <div className={`ai-copilot-message rounded-xl p-4 bg-gradient-to-r from-purple-900/30 to-purple-800/20 border border-purple-500/20 ${className}`}>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0 relative">
          <Sparkles className="w-5 h-5 text-white" />
          {isAIGenerated && (
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-gray-900" title="AI Generated" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-purple-400 text-xs font-medium uppercase tracking-wider flex items-center gap-2">
              VaultBanks Copilot
              {isAIGenerated && (
                <span className="text-green-400 text-[10px] px-1.5 py-0.5 bg-green-500/10 rounded">AI</span>
              )}
            </span>
            {showRefresh && (
              <button 
                onClick={handleRefresh}
                disabled={isFetching}
                className="text-purple-400 hover:text-purple-300 disabled:opacity-50 disabled:cursor-not-allowed"
                data-testid="button-refresh-copilot"
                title="Get new advice"
              >
                <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
          {isLoading ? (
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse" />
              <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse delay-75" />
              <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse delay-150" />
            </div>
          ) : (
            <p className="text-gray-300 text-sm leading-relaxed">
              {message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
