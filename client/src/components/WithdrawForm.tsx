import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
  Wallet, 
  Building, 
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Shield,
  Lock,
  AlertTriangle,
  CreditCard,
  Trash2,
  Check,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import { MINIMUM_WITHDRAWAL_POINTS } from "@shared/schema";
import type { UserProfile, WithdrawResponse } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { CopilotMessages } from "@/lib/copilot";

const withdrawFormSchema = z.object({
  pointsToWithdraw: z.number()
    .min(MINIMUM_WITHDRAWAL_POINTS, `Minimum withdrawal is ${MINIMUM_WITHDRAWAL_POINTS} points`)
    .int("Points must be a whole number"),
  fullName: z.string().min(2, "Full name is required (as it appears on your bank account)"),
  country: z.string().min(2, "Country is required"),
  bankName: z.string().min(2, "Bank name is required"),
  iban: z.string().min(5, "IBAN or Account Number is required"),
  swiftBic: z.string().optional(),
  saveForFuture: z.boolean().default(false),
});

type WithdrawFormValues = z.infer<typeof withdrawFormSchema>;

interface SavedBankAccount {
  id: number;
  fullName: string;
  country: string;
  bankName: string;
  accountNumberLast4: string;
  hasSwiftBic: boolean;
  createdAt: string;
  updatedAt: string;
}

interface BankAccountResponse {
  saved: boolean;
  bankAccount?: SavedBankAccount;
}

interface FullBankAccount {
  id: number;
  fullName: string;
  country: string;
  bankName: string;
  accountNumber: string;
  swiftBic: string;
}

interface WithdrawFormProps {
  user: UserProfile | null;
  onWithdraw: (data: { pointsToWithdraw: number; bankInfoSummary: string }) => Promise<WithdrawResponse | null>;
  isPending: boolean;
}

const PRESET_AMOUNTS = [2000, 5000, 10000, 20000];

const COMMON_COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "ES", name: "Spain" },
  { code: "IT", name: "Italy" },
  { code: "NL", name: "Netherlands" },
  { code: "BR", name: "Brazil" },
  { code: "MX", name: "Mexico" },
  { code: "IN", name: "India" },
  { code: "PH", name: "Philippines" },
  { code: "NG", name: "Nigeria" },
  { code: "PK", name: "Pakistan" },
  { code: "BD", name: "Bangladesh" },
];

export function WithdrawForm({ user, onWithdraw, isPending }: WithdrawFormProps) {
  const [success, setSuccess] = useState<WithdrawResponse | null>(null);
  const [useSavedAccount, setUseSavedAccount] = useState(false);
  const [showBankForm, setShowBankForm] = useState(false);
  const { toast } = useToast();

  const { data: bankData, isLoading: bankLoading } = useQuery<BankAccountResponse>({
    queryKey: ['/api/bank-account'],
  });

  const { data: fullBankData, refetch: refetchFullBank } = useQuery<FullBankAccount>({
    queryKey: ['/api/bank-account/full'],
    enabled: false,
  });

  const saveBankMutation = useMutation({
    mutationFn: async (data: { fullName: string; country: string; bankName: string; accountNumber: string; swiftBic?: string }) => {
      return apiRequest('POST', '/api/bank-account', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/bank-account'] });
      toast({
        title: "Bank Info Saved",
        description: "Your bank information has been securely saved for future withdrawals.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save bank information. Please try again.",
        variant: "destructive",
      });
    }
  });

  const deleteBankMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('DELETE', '/api/bank-account');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/bank-account'] });
      setUseSavedAccount(false);
      setShowBankForm(true);
      toast({
        title: "Bank Info Removed",
        description: "Your saved bank information has been deleted.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to remove bank information. Please try again.",
        variant: "destructive",
      });
    }
  });

  const form = useForm<WithdrawFormValues>({
    resolver: zodResolver(withdrawFormSchema),
    defaultValues: {
      pointsToWithdraw: MINIMUM_WITHDRAWAL_POINTS,
      fullName: "",
      country: user?.countryCode || "",
      bankName: "",
      iban: "",
      swiftBic: "",
      saveForFuture: true,
    },
  });

  useEffect(() => {
    if (bankData?.saved && bankData.bankAccount) {
      setUseSavedAccount(true);
      setShowBankForm(false);
    } else {
      setShowBankForm(true);
    }
  }, [bankData]);

  useEffect(() => {
    if (useSavedAccount && bankData?.saved) {
      refetchFullBank().then(({ data }) => {
        if (data) {
          form.setValue("fullName", data.fullName);
          form.setValue("country", data.country);
          form.setValue("bankName", data.bankName);
          form.setValue("iban", data.accountNumber);
          form.setValue("swiftBic", data.swiftBic || "");
        }
      });
    }
  }, [useSavedAccount, bankData?.saved, refetchFullBank, form]);

  const pointsToWithdraw = form.watch("pointsToWithdraw");
  const availablePoints = user?.pointsBalance || 0;
  const canWithdraw = availablePoints >= MINIMUM_WITHDRAWAL_POINTS;

  const usdValue = user 
    ? (pointsToWithdraw / user.payoutRate.points) * user.payoutRate.usd 
    : 0;

  const handlePresetClick = (amount: number) => {
    if (amount <= availablePoints) {
      form.setValue("pointsToWithdraw", amount);
    }
  };

  const handleUseNewAccount = () => {
    setUseSavedAccount(false);
    setShowBankForm(true);
    form.setValue("fullName", "");
    form.setValue("country", user?.countryCode || "");
    form.setValue("bankName", "");
    form.setValue("iban", "");
    form.setValue("swiftBic", "");
  };

  const handleUseSavedAccount = () => {
    setUseSavedAccount(true);
    setShowBankForm(false);
    if (bankData?.saved) {
      refetchFullBank().then(({ data }) => {
        if (data) {
          form.setValue("fullName", data.fullName);
          form.setValue("country", data.country);
          form.setValue("bankName", data.bankName);
          form.setValue("iban", data.accountNumber);
          form.setValue("swiftBic", data.swiftBic || "");
        }
      });
    }
  };

  const onSubmit = async (values: WithdrawFormValues) => {
    const maskedIban = values.iban.length > 4 
      ? `****${values.iban.slice(-4)}` 
      : values.iban;
    
    const bankInfoSummary = [
      values.fullName,
      values.country,
      values.bankName,
      maskedIban,
    ].join(' | ');

    if (values.saveForFuture && !useSavedAccount) {
      await saveBankMutation.mutateAsync({
        fullName: values.fullName,
        country: values.country,
        bankName: values.bankName,
        accountNumber: values.iban,
        swiftBic: values.swiftBic,
      });
    }

    const result = await onWithdraw({
      pointsToWithdraw: values.pointsToWithdraw,
      bankInfoSummary,
    });

    if (result) {
      setSuccess(result);
      form.reset();
    }
  };

  if (success) {
    return (
      <Card className="p-6 text-center vault-card">
        <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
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
            <span className="font-semibold tabular-nums text-emerald-400">${success.usdAmount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">New Balance</span>
            <span className="font-semibold tabular-nums">{success.newBalance} pts</span>
          </div>
        </div>
        <Button 
          onClick={() => setSuccess(null)} 
          className="w-full neon-gradient-purple"
          data-testid="button-new-withdrawal"
        >
          Make Another Withdrawal
        </Button>
      </Card>
    );
  }

  if (!canWithdraw) {
    return (
      <Card className="p-6 text-center vault-card">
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
            <span className="font-semibold text-xl tabular-nums neon-text-gradient">{availablePoints.toLocaleString()} pts</span>
          </div>
          <div className="mt-3 h-2 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full neon-gradient-purple transition-all duration-500"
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
      {/* Copilot Header */}
      <div className="flex items-center gap-3 p-4 rounded-xl bg-purple-500/10 border border-purple-500/20">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div>
          <span className="text-purple-400 text-xs font-medium uppercase tracking-wider">Copilot</span>
          <p className="text-gray-300 text-sm" data-testid="text-copilot-withdraw">
            "{CopilotMessages.withdrawal.ready}"
          </p>
        </div>
      </div>

      {/* Balance & Rate Info */}
      <Card className="p-4 vault-card border-purple-500/20">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-purple-400" />
            <span className="text-sm text-muted-foreground">Available</span>
          </div>
          <span className="font-semibold text-lg tabular-nums neon-text-gradient" data-testid="text-available-points">
            {availablePoints.toLocaleString()} pts
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Badge variant="outline" className="bg-purple-500/10 text-purple-400 border-purple-500/30">
            {user?.tier === 'TIER_1' ? 'Premium' : user?.tier === 'TIER_2' ? 'Standard' : 'Basic'}
          </Badge>
          <span className="text-muted-foreground">
            {user?.payoutRate.points} pts = ${user?.payoutRate.usd}
          </span>
        </div>
      </Card>

      {/* Security Trust Banner */}
      <Card className="p-4 vault-card border-emerald-500/20 bg-emerald-500/5">
        <div className="flex gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="space-y-1">
            <h4 className="font-semibold text-sm flex items-center gap-2 text-emerald-400">
              Your Information is Safe With Us
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              We use bank-level encryption to protect your payment details. Your information is stored securely and never shared with third parties.
            </p>
          </div>
        </div>
      </Card>

      {/* Withdrawal Form */}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* Amount Selection */}
          <Card className="p-4 vault-card">
            <FormField
              control={form.control}
              name="pointsToWithdraw"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    Amount to Withdraw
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
                  <FormDescription className="flex items-center gap-2 text-emerald-400">
                    <ArrowRight className="w-3 h-3" />
                    <span className="tabular-nums font-medium">${usdValue.toFixed(2)} USD</span>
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

          {/* Saved Bank Account */}
          {!bankLoading && bankData?.saved && bankData.bankAccount && (
            <Card className="p-4 vault-card border-blue-500/20">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-blue-400" />
                  <h3 className="font-semibold">Saved Payment Method</h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteBankMutation.mutate()}
                  disabled={deleteBankMutation.isPending}
                  className="text-muted-foreground hover:text-destructive"
                  data-testid="button-delete-bank"
                >
                  {deleteBankMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </Button>
              </div>

              <div 
                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                  useSavedAccount 
                    ? 'border-blue-500 bg-blue-500/10' 
                    : 'border-border hover:border-blue-500/50'
                }`}
                onClick={handleUseSavedAccount}
                data-testid="button-use-saved-account"
              >
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="font-medium">{bankData.bankAccount.fullName}</p>
                    <p className="text-sm text-muted-foreground">
                      {bankData.bankAccount.bankName} • ****{bankData.bankAccount.accountNumberLast4}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {COMMON_COUNTRIES.find(c => c.code === bankData.bankAccount!.country)?.name || bankData.bankAccount.country}
                    </p>
                  </div>
                  {useSavedAccount && (
                    <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center">
                      <Check className="w-4 h-4 text-white" />
                    </div>
                  )}
                </div>
              </div>

              {useSavedAccount && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleUseNewAccount}
                  className="mt-2 text-muted-foreground"
                  data-testid="button-use-new-account"
                >
                  Use a different account
                </Button>
              )}
            </Card>
          )}

          {/* Bank Information Form */}
          {showBankForm && (
            <Card className="p-4 vault-card">
              <div className="flex items-center gap-2 mb-4">
                <Building className="w-5 h-5 text-purple-400" />
                <h3 className="font-semibold">
                  {bankData?.saved ? 'New Bank Account' : 'Bank Information'}
                </h3>
              </div>

              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="fullName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Name (as in bank account)</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="John Doe" 
                          {...field}
                          data-testid="input-full-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="country"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Country</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-country">
                            <SelectValue placeholder="Select your country" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {COMMON_COUNTRIES.map((country) => (
                            <SelectItem key={country.code} value={country.code}>
                              {country.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
                  name="iban"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>IBAN or Account Number</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="GB82 WEST 1234 5698 7654 32" 
                          {...field}
                          data-testid="input-iban"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="swiftBic"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        SWIFT / BIC Code
                        <span className="text-muted-foreground text-xs ml-2">(Optional)</span>
                      </FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="BOFAUS3N" 
                          {...field}
                          data-testid="input-swift-bic"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Save for Future Option */}
                <FormField
                  control={form.control}
                  name="saveForFuture"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 bg-muted/20">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="checkbox-save-bank"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel className="cursor-pointer">
                          Save for faster withdrawals
                        </FormLabel>
                        <FormDescription>
                          Securely store your bank details for future withdrawals
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />
              </div>
            </Card>
          )}

          {/* Security Notice */}
          <Card className="p-4 vault-card border-blue-500/20 bg-blue-500/5">
            <div className="flex gap-3">
              <div className="w-10 h-10 rounded-lg neon-gradient-blue flex items-center justify-center flex-shrink-0">
                <Shield className="w-5 h-5 text-white" />
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-sm flex items-center gap-2">
                  <Lock className="w-3 h-3" />
                  Secure Payment
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Your payout is processed via our secure payment gateway powered by Wise. We protect your data with industry-standard encryption.
                </p>
              </div>
            </div>
          </Card>

          {/* Security Warning */}
          <div className="flex items-start gap-2 px-2">
            <AlertTriangle className="w-4 h-4 text-yellow-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground">
              <strong className="text-yellow-500">Important:</strong> Never share your bank information with anyone in chat. Only enter it inside this secure form.
            </p>
          </div>

          {/* Submit Button */}
          <Button 
            type="submit" 
            className="w-full h-12 text-base font-semibold neon-gradient-purple"
            disabled={isPending || pointsToWithdraw > availablePoints || saveBankMutation.isPending}
            data-testid="button-submit-withdrawal"
          >
            {isPending || saveBankMutation.isPending ? (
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
