import { Button } from "@/components/ui/button";
import { 
  Home, 
  Gift, 
  History, 
  Wallet,
  Users
} from "lucide-react";
import { hapticFeedback } from "@/lib/telegram";

export type TabType = 'home' | 'offers' | 'referrals' | 'history' | 'withdraw';

interface NavigationProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

const NAV_ITEMS: Array<{ id: TabType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'offers', label: 'Offers', icon: Gift },
  { id: 'referrals', label: 'Invite', icon: Users },
  { id: 'history', label: 'History', icon: History },
  { id: 'withdraw', label: 'Wallet', icon: Wallet },
];

export function Navigation({ activeTab, onTabChange }: NavigationProps) {
  const handleTabClick = (tab: TabType) => {
    hapticFeedback('selection');
    onTabChange(tab);
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-xl border-t border-border/50 safe-bottom">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <Button
              key={id}
              variant="ghost"
              className={`
                flex flex-col items-center justify-center gap-1 h-14 flex-1 rounded-xl
                transition-all duration-200
                ${isActive 
                  ? 'text-purple-400 bg-purple-500/10' 
                  : 'text-muted-foreground hover:text-foreground'
                }
              `}
              onClick={() => handleTabClick(id)}
              data-testid={`nav-${id}`}
            >
              <Icon 
                className={`w-5 h-5 transition-transform duration-200 ${
                  isActive ? 'scale-110' : ''
                }`} 
              />
              <span className={`text-xs font-medium ${isActive ? 'text-purple-400' : ''}`}>
                {label}
              </span>
              {isActive && (
                <div className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-purple-400" />
              )}
            </Button>
          );
        })}
      </div>
    </nav>
  );
}

export default Navigation;
