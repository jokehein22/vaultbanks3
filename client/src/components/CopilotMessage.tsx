import { useState, useEffect } from "react";
import { getRandomTip, CopilotMessages, getTimeOfDay } from "@/lib/copilot";
import { Sparkles } from "lucide-react";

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
