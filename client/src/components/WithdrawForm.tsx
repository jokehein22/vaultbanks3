import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { 
  Wallet, 
  Building, 
  AlertCircle,
  CheckCircle2,
  Loader2,
  Info,
  ArrowRight
} from "lucide-react";
import { MINIMUM_WITHDRAWAL_POINTS } from "@shared/schema";
import type { UserProfile, WithdrawResponse } from "@shared/schema";
import { hapticFeedback } from "@/lib/telegram";

const withdrawFormSchema = z.object({
  pointsToWithdraw: z.number()
    .min(MINIMUM_WITHDRAWAL_POINTS, `Minimum withdrawal is ${MINIMUM_WITHDRAWAL_POINTS} points`)
    .int("Points must be a whole number"),
  bankName: z.string().min(2, "Bank name is required"),
  accountNumber: z.string().min(5, "Account number is required"),
  accountHolder: z.string().min(2, "Account holder name is required"),
  swiftCode: z.string().optional(),
  routingNumber: z.string().optional(),
});

type WithdrawFormValues = z.infer<typeof withdrawFormSchema>;

interface WithdrawFormProps {
  user: UserProfile | null;
  onWithdraw: (data: { pointsToWithdraw: number; bankInfoSummary: string }) => Promise<WithdrawResponse | null>;
  isPending: boolean;
}

const PRESET_AMOUNTS = [2000, 5000, 10000, 20000];

export function WithdrawForm({ user, onWithdraw, isPending }: WithdrawFormProps) {
  const [success, setSuccess] = useState<WithdrawResponse | null>(null);

  const form = useForm<WithdrawFormValues>({
    resolver: zodResolver(withdrawFormSchema),
    defaultValues: {
      pointsToWithdraw: MINIMUM_WITHDRAWAL_POINTS,
      bankName: "",
      accountNumber: "",
      accountHolder: "",
      swiftCode: "",
      routingNumber: "",
    },
  });

  const pointsToWithdraw = form.watch("pointsToWithdraw");
  const availablePoints = user?.pointsBalance || 0;
  const canWithdraw = availablePoints >= MINIMUM_WITHDRAWAL_POINTS;

  // Calculate USD value
  const usdValue = user 
    ? (pointsToWithdraw / user.payoutRate.points) * user.payoutRate.usd 
    : 0;

  const handlePresetClick = (amount: number) => {
    hapticFeedback('selection');
    if (amount <= availablePoints) {
      form.setValue("pointsToWithdraw", amount);
    }
  };

  const onSubmit = async (values: WithdrawFormValues) => {
    hapticFeedback('medium');
    
    const bankInfoSummary = [
      values.bankName,
      `****${values.accountNumber.slice(-4)}`,
      values.accountHolder,
    ].join(' | ');

    const result = await onWithdraw({
      pointsToWithdraw: values.pointsToWithdraw,
      bankInfoSummary,
    });

    if (result) {
      hapticFeedback('success');
      setSuccess(result);
      form.reset();
    }
  };

  if (success) {
    return (
      <Card className="p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-8 h-8 text-green-400" />
        </div>
        <h2 className="text-xl font-semibold mb-2">Withdrawal Submitted</h2>
        <p className="text-muted-foreground mb-4">
          Your withdrawal request has been submitted successfully.
        </p>
        <div className="bg-muted/30 rounded-lg p-4 mb-6 space-y-2">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Points</span>
            <span className="font-semibold tabular-nums">-{success.pointsDeducted}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">USD Amount</span>
            <span className="font-semibold tabular-nums">${success.usdAmount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">New Balance</span>
            <span className="font-semibold tabular-nums">{success.newBalance} pts</span>
          </div>
        </div>
        <Button 
          onClick={() => setSuccess(null)} 
          className="w-full"
          data-testid="button-new-withdrawal"
        >
          Make Another Withdrawal
        </Button>
      </Card>
    );
  }

  if (!canWithdraw) {
    return (
      <Card className="p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-yellow-500/20 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-yellow-400" />
        </div>
        <h2 className="text-xl font-semibold mb-2">Insufficient Points</h2>
        <p className="text-muted-foreground mb-4">
          You need at least {MINIMUM_WITHDRAWAL_POINTS.toLocaleString()} points to withdraw.
        </p>
        <div className="bg-muted/30 rounded-lg p-4 mb-4">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Your Balance</span>
            <span className="font-semibold text-xl tabular-nums">{availablePoints.toLocaleString()} pts</span>
          </div>
          <div className="mt-2 h-2 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full gold-gradient transition-all duration-500"
              style={{ width: `${Math.min((availablePoints / MINIMUM_WITHDRAWAL_POINTS) * 100, 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            {Math.max(MINIMUM_WITHDRAWAL_POINTS - availablePoints, 0).toLocaleString()} more points needed
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Balance & Rate Info */}
      <Card className="p-4 border-primary/20">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Available</span>
          </div>
          <span className="font-semibold text-lg tabular-nums" data-testid="text-available-points">
            {availablePoints.toLocaleString()} pts
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Badge variant="outline" className="bg-accent/10 text-accent-foreground border-accent/30">
            {user?.tier === 'TIER_1' ? 'Premium' : user?.tier === 'TIER_2' ? 'Standard' : 'Basic'}
          </Badge>
          <span className="text-muted-foreground">
            {user?.payoutRate.points} pts = ${user?.payoutRate.usd}
          </span>
        </div>
      </Card>

      {/* Withdrawal Form */}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* Amount Selection */}
          <Card className="p-4">
            <FormField
              control={form.control}
              name="pointsToWithdraw"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    Amount to Withdraw
                    <Info className="w-4 h-4 text-muted-foreground" />
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={MINIMUM_WITHDRAWAL_POINTS}
                      max={availablePoints}
                      {...field}
                      onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                      className="text-lg font-semibold tabular-nums"
                      data-testid="input-points-amount"
                    />
                  </FormControl>
                  <FormDescription className="flex items-center gap-2">
                    <ArrowRight className="w-3 h-3" />
                    <span className="tabular-nums">${usdValue.toFixed(2)} USD</span>
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            {/* Preset amounts */}
            <div className="flex gap-2 mt-3 flex-wrap">
              {PRESET_AMOUNTS.filter(amt => amt <= availablePoints).map((amount) => (
                <Button
                  key={amount}
                  type="button"
                  variant={pointsToWithdraw === amount ? "default" : "outline"}
                  size="sm"
                  onClick={() => handlePresetClick(amount)}
                  data-testid={`button-preset-${amount}`}
                >
                  {amount.toLocaleString()}
                </Button>
              ))}
              <Button
                type="button"
                variant={pointsToWithdraw === availablePoints ? "default" : "outline"}
                size="sm"
                onClick={() => handlePresetClick(availablePoints)}
                data-testid="button-preset-max"
              >
                Max
              </Button>
            </div>
          </Card>

          {/* Bank Information */}
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <Building className="w-5 h-5 text-muted-foreground" />
              <h3 className="font-semibold">Bank Information</h3>
            </div>

            <div className="space-y-4">
              <FormField
                control={form.control}
                name="accountHolder"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Account Holder Name</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="John Doe" 
                        {...field}
                        data-testid="input-account-holder"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="bankName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bank Name</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Bank of America" 
                        {...field}
                        data-testid="input-bank-name"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="accountNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Account Number / IBAN</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="1234567890" 
                        {...field}
                        data-testid="input-account-number"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="additional" className="border-0">
                  <AccordionTrigger className="text-sm text-muted-foreground py-2">
                    Additional Details (Optional)
                  </AccordionTrigger>
                  <AccordionContent className="space-y-4 pt-2">
                    <FormField
                      control={form.control}
                      name="swiftCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>SWIFT/BIC Code</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="BOFAUS3N" 
                              {...field}
                              data-testid="input-swift-code"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="routingNumber"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Routing Number</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="026009593" 
                              {...field}
                              data-testid="input-routing-number"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </Card>

          {/* Submit Button */}
          <Button 
            type="submit" 
            className="w-full h-12 text-base"
            disabled={isPending || pointsToWithdraw > availablePoints}
            data-testid="button-submit-withdrawal"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                Withdraw ${usdValue.toFixed(2)}
              </>
            )}
          </Button>

          <p className="text-xs text-center text-muted-foreground">
            Withdrawals are typically processed within 1-3 business days.
          </p>
        </form>
      </Form>
    </div>
  );
}

export default WithdrawForm;
