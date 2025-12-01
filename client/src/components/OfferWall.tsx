import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Gift, 
  Gamepad2, 
  CreditCard, 
  Download, 
  UserPlus, 
  ShoppingBag,
  Play,
  Star,
  Smartphone,
  Ticket,
  ExternalLink,
  Loader2,
  Eye,
  Video,
  Sparkles
} from "lucide-react";
import type { Offer } from "@shared/schema";
import { CopilotMessages } from "@/lib/copilot";

interface OfferWallProps {
  offers: Offer[];
  isLoading: boolean;
  onStartOffer: (offerId: number) => Promise<{ clickId: string; offerUrl: string } | null>;
  onWatchAd: () => Promise<void>;
  onVisitEarn: () => Promise<void>;
  adLoading: boolean;
  popupLoading: boolean;
}

const OFFER_ICONS: Record<string, React.ReactNode> = {
  gift: <Gift className="w-6 h-6" />,
  gamepad: <Gamepad2 className="w-6 h-6" />,
  credit: <CreditCard className="w-6 h-6" />,
  download: <Download className="w-6 h-6" />,
  user: <UserPlus className="w-6 h-6" />,
  shopping: <ShoppingBag className="w-6 h-6" />,
  play: <Play className="w-6 h-6" />,
  star: <Star className="w-6 h-6" />,
  phone: <Smartphone className="w-6 h-6" />,
  ticket: <Ticket className="w-6 h-6" />,
};

const OFFER_COLORS = [
  'from-yellow-500/20 to-orange-500/20 border-yellow-500/30',
  'from-blue-500/20 to-cyan-500/20 border-blue-500/30',
  'from-green-500/20 to-emerald-500/20 border-green-500/30',
  'from-purple-500/20 to-pink-500/20 border-purple-500/30',
  'from-red-500/20 to-rose-500/20 border-red-500/30',
  'from-indigo-500/20 to-violet-500/20 border-indigo-500/30',
  'from-teal-500/20 to-cyan-500/20 border-teal-500/30',
  'from-amber-500/20 to-yellow-500/20 border-amber-500/30',
  'from-lime-500/20 to-green-500/20 border-lime-500/30',
  'from-fuchsia-500/20 to-purple-500/20 border-fuchsia-500/30',
];

export function OfferWall({ 
  offers, 
  isLoading, 
  onStartOffer,
  onWatchAd,
  onVisitEarn,
  adLoading,
  popupLoading
}: OfferWallProps) {
  const [loadingOfferId, setLoadingOfferId] = useState<number | null>(null);

  const handleOfferClick = async (offerId: number) => {
    setLoadingOfferId(offerId);
    try {
      const result = await onStartOffer(offerId);
      if (result?.offerUrl) {
        window.open(result.offerUrl, '_blank');
      }
    } finally {
      setLoadingOfferId(null);
    }
  };

  const handleWatchAd = async () => {
    await onWatchAd();
  };

  const handleVisitEarn = async () => {
    await onVisitEarn();
  };

  if (isLoading) {
    return <OfferWallSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Copilot Header */}
      <div className="flex items-center gap-3 p-4 rounded-xl bg-purple-500/10 border border-purple-500/20">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div>
          <span className="text-purple-400 text-xs font-medium uppercase tracking-wider">Copilot</span>
          <p className="text-gray-300 text-sm" data-testid="text-copilot-offers">
            "{CopilotMessages.offers.available}"
          </p>
        </div>
      </div>

      {/* Ad Reward Section */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Video className="w-5 h-5 text-purple-400" />
          Quick Rewards
        </h2>
        
        <div className="grid grid-cols-2 gap-3">
          {/* Watch Ad Button */}
          <Card className="p-4 vault-card border-blue-500/20" data-testid="card-watch-ad">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-xl neon-gradient-blue flex items-center justify-center mb-3">
                <Eye className="w-6 h-6 text-white" />
              </div>
              <h3 className="font-semibold text-sm mb-1" data-testid="text-watch-ad-title">Watch Ad</h3>
              <p className="text-xs text-muted-foreground mb-3">{CopilotMessages.offers.watchAd}</p>
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 mb-3" data-testid="badge-watch-ad-reward">
                +20 pts
              </Badge>
              <Button 
                size="sm" 
                className="w-full neon-gradient-blue"
                onClick={handleWatchAd}
                disabled={adLoading}
                data-testid="button-watch-ad"
              >
                {adLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Watch Now'
                )}
              </Button>
            </div>
          </Card>

          {/* Visit & Earn Button */}
          <Card className="p-4 vault-card border-emerald-500/20" data-testid="card-visit-earn">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-xl neon-gradient-green flex items-center justify-center mb-3">
                <ExternalLink className="w-6 h-6 text-white" />
              </div>
              <h3 className="font-semibold text-sm mb-1" data-testid="text-visit-earn-title">Visit & Earn</h3>
              <p className="text-xs text-muted-foreground mb-3">{CopilotMessages.offers.visitEarn}</p>
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 mb-3" data-testid="badge-visit-earn-reward">
                +30 pts
              </Badge>
              <Button 
                size="sm" 
                variant="secondary"
                className="w-full"
                onClick={handleVisitEarn}
                disabled={popupLoading}
                data-testid="button-visit-earn"
              >
                {popupLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Visit Now'
                )}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Offers Wall */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Gift className="w-5 h-5 text-purple-400" />
          Complete Offers
        </h2>
        <p className="text-sm text-muted-foreground">
          Each one's a step forward. Points credited after verification.
        </p>

        {offers.length === 0 ? (
          <Card className="p-8 text-center vault-card">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <Gift className="w-8 h-8 text-muted-foreground" />
            </div>
            <p className="text-muted-foreground">{CopilotMessages.empty.noLeads}</p>
            <p className="text-sm text-muted-foreground mt-1">New opportunities loading soon.</p>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {offers.map((offer, index) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                colorClass={OFFER_COLORS[index % OFFER_COLORS.length]}
                icon={OFFER_ICONS[offer.iconName] || OFFER_ICONS.gift}
                isLoading={loadingOfferId === offer.id}
                onClick={() => handleOfferClick(offer.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface OfferCardProps {
  offer: Offer;
  colorClass: string;
  icon: React.ReactNode;
  isLoading: boolean;
  onClick: () => void;
}

function OfferCard({ offer, colorClass, icon, isLoading, onClick }: OfferCardProps) {
  return (
    <Card 
      className={`relative overflow-hidden p-4 border bg-gradient-to-br ${colorClass} hover-elevate active-elevate-2 cursor-pointer transition-transform active:scale-[0.98]`}
      onClick={onClick}
      data-testid={`offer-card-${offer.id}`}
    >
      <div className="flex flex-col h-full min-h-[140px]">
        {/* Icon */}
        <div className="w-10 h-10 rounded-lg bg-background/50 flex items-center justify-center mb-3">
          {icon}
        </div>

        {/* Content */}
        <div className="flex-1">
          <h3 className="font-semibold text-sm line-clamp-2 mb-1" data-testid={`text-offer-title-${offer.id}`}>
            {offer.title}
          </h3>
          {offer.description && (
            <p className="text-xs text-muted-foreground line-clamp-2" data-testid={`text-offer-desc-${offer.id}`}>
              {offer.description}
            </p>
          )}
        </div>

        {/* Action */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/10">
          <span className="text-xs text-muted-foreground">Start</span>
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ExternalLink className="w-4 h-4" />
          )}
        </div>
      </div>
    </Card>
  );
}

function OfferWallSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-6 w-32" />
        <div className="grid grid-cols-2 gap-3">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full" />
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default OfferWall;
