import { Card } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { HelpCircle, Coins, Clock, Wallet, CheckCircle } from "lucide-react";

const FAQ_ITEMS = [
  {
    id: "earn-points",
    icon: Coins,
    question: "How do I earn points?",
    answer: "Complete offers from our offer wall. When you finish an offer (like signing up for an app or completing a survey), points are automatically added to your balance after verification.",
  },
  {
    id: "reward-timing",
    icon: Clock,
    question: "How long does it take for my rewards to show?",
    answer: "Most rewards appear within a few minutes after completing an offer. Some offers may take up to 24 hours to verify and credit points to your account.",
  },
  {
    id: "cooldown",
    icon: Clock,
    question: "Why do I have to wait 1 minute between rewards?",
    answer: "The 60-second cooldown helps prevent duplicate rewards and ensures fair usage. This applies to completing offers, not to watching ads or visiting content.",
  },
  {
    id: "withdrawal",
    icon: Wallet,
    question: "What happens after I request a withdrawal?",
    answer: "Your withdrawal request goes through a review process. Once approved, the payment is processed via bank transfer. This usually takes 1-3 business days depending on your bank.",
  },
];

export function HelpFAQ() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <HelpCircle className="w-5 h-5 text-purple-400" />
        <h2 className="text-lg font-semibold">Help & FAQ</h2>
      </div>

      <Card className="vault-card p-4">
        <Accordion type="single" collapsible className="w-full">
          {FAQ_ITEMS.map((item) => (
            <AccordionItem key={item.id} value={item.id} className="border-border/50">
              <AccordionTrigger 
                className="text-left text-sm hover:no-underline py-3"
                data-testid={`faq-trigger-${item.id}`}
              >
                <div className="flex items-center gap-2">
                  <item.icon className="w-4 h-4 text-blue-400 flex-shrink-0" />
                  <span>{item.question}</span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground pl-6" data-testid={`faq-content-${item.id}`}>
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Card>

      <Card className="vault-card p-4 border-emerald-500/20">
        <div className="flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-medium text-emerald-400 mb-1">Quick Tips</p>
            <ul className="text-muted-foreground space-y-1">
              <li>Complete offers fully to ensure points are credited</li>
              <li>Minimum 2,000 points required for withdrawal</li>
              <li>Keep your bank details accurate for faster payments</li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default HelpFAQ;
