import { Button } from "@/components/ui/button";
import { 
  Home, 
  Gift, 
  History, 
  Wallet,
  Users,
  Zap
} from "lucide-react";

export type TabType = 'home' | 'steps' | 'offers' | 'referrals' | 'history' | 'withdraw';

interface NavigationProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

const NAV_ITEMS: Array<{ id: TabType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'steps', label: 'Steps', icon: Zap },
  { id: 'offers', label: 'Offers', icon: Gift },
  { id: 'referrals', label: 'Invite', icon: Users },
  { id: 'history', label: 'History', icon: History },
  { id: 'withdraw', label: 'Wallet', icon: Wallet },
];

export function Navigation({ activeTab, onTabChange }: NavigationProps) {
  const handleTabClick = (tab: TabType) => {
    onTabChange(tab);
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-xl border-t border-border/50 safe-bottom">
      <div className="flex items-center justify-center gap-2 md:gap-4 h-16 max-w-6xl mx-auto px-4">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <Button
              key={id}
              variant="ghost"
              className={`
                flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 h-14 px-4 md:px-6 rounded-xl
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
              <span className={`text-xs md:text-sm font-medium ${isActive ? 'text-purple-400' : ''}`}>
                {label}
              </span>
              {isActive && (
                <div className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-purple-400 md:hidden" />
              )}
            </Button>
          );
        })}
      </div>
    </nav>
  );
}

export default Navigation;
