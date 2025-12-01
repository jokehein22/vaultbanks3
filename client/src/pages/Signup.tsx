import { useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ChevronRight } from "lucide-react";
import { Link } from "wouter";
import vaultBgImage from "@assets/Gemini_Generated_Image_xxqnv9xxqnv9xxqn_1764575445766.png";

const signupSchema = z.object({
  firstName: z.string().min(1, "Name is required").max(50, "Name too long"),
  email: z.string().email("Please enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  referralCode: z.string().optional(),
});

type SignupForm = z.infer<typeof signupSchema>;

export default function Signup() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const searchParams = new URLSearchParams(window.location.search);
  const refCode = searchParams.get('ref') || '';

  const form = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      firstName: "",
      email: "",
      password: "",
      referralCode: refCode,
    },
  });

  const signupMutation = useMutation({
    mutationFn: async (data: SignupForm) => {
      const payload = {
        ...data,
        browserLocale: navigator.language,
      };
      const response = await apiRequest("POST", "/api/auth/register", payload);
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/session"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me"] });
      toast({
        title: "Account Created!",
        description: "Welcome to VaultBanks. Start earning points now!",
      });
      setLocation("/");
    },
    onError: (error: Error) => {
      toast({
        title: "Signup Failed",
        description: error.message || "Could not create account",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: SignupForm) => {
    signupMutation.mutate(data);
  };

  return (
    <div 
      className="min-h-screen overflow-auto vault-bg-overlay"
      style={{
        backgroundImage: `url(${vaultBgImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Top Navigation */}
      <nav className="flex items-center justify-between px-6 py-4 border-b border-purple-900/30 backdrop-blur-sm bg-black/20">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-full vaultbanks-logo flex items-center justify-center">
            <span className="text-white font-bold text-sm">V</span>
          </div>
          <span className="text-xl font-bold text-white">
            Vault<span className="text-purple-400">Banks</span>
          </span>
        </div>
        
        <div className="hidden md:flex items-center gap-8">
          <span className="text-white font-medium border-b-2 border-purple-500 pb-1">Dashboard</span>
        </div>
        
        <div className="w-8" />
      </nav>

      {/* Main Content */}
      <div className="px-4 md:px-8 py-6 max-w-7xl mx-auto">
        {/* Hero Section */}
        <div className="vault-hero-card rounded-3xl p-6 md:p-10 mb-6 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row items-center gap-8">
            {/* Left Content */}
            <div className="flex-1 z-10">
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold vault-tagline-gradient leading-tight mb-8">
                Freedom Isn't
                <br />
                Given. It's
                <br />
                Taken.
              </h1>
              
              <Link href="/login" className="inline-block">
                <button 
                  className="vault-get-started-btn text-lg px-8 py-6 rounded-full font-semibold cursor-pointer"
                  data-testid="button-signin-hero"
                >
                  Sign In
                </button>
              </Link>
            </div>
            
            {/* Right Content - Knight Mascot */}
            <div className="flex-1 flex justify-center lg:justify-end relative">
              <div className="vault-knight-container">
                {/* Floating Dollar Signs */}
                <div className="vault-coin coin-1">$</div>
                <div className="vault-coin coin-2">$</div>
                <div className="vault-coin coin-3">$</div>
                
                {/* Knight SVG */}
                <svg viewBox="0 0 200 280" className="vault-knight w-48 md:w-64 lg:w-72 h-auto">
                  {/* Helmet */}
                  <ellipse cx="100" cy="45" rx="45" ry="35" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <path d="M70 45 L100 25 L130 45" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <line x1="100" y1="25" x2="100" y2="15" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  {/* Visor */}
                  <path d="M65 50 Q100 65 135 50" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <line x1="75" y1="55" x2="90" y2="55" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <line x1="110" y1="55" x2="125" y2="55" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  
                  {/* Neck */}
                  <rect x="85" y="75" width="30" height="15" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  
                  {/* Shoulders */}
                  <ellipse cx="45" cy="110" rx="30" ry="20" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <ellipse cx="155" cy="110" rx="30" ry="20" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  
                  {/* Chest */}
                  <path d="M55 95 L100 85 L145 95 L145 170 L100 185 L55 170 Z" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  {/* Chest detail lines */}
                  <line x1="100" y1="95" x2="100" y2="175" stroke="#A855F7" strokeWidth="1.5" className="vault-knight-glow" />
                  <path d="M70 110 Q100 125 130 110" fill="none" stroke="#A855F7" strokeWidth="1.5" className="vault-knight-glow" />
                  <path d="M70 135 Q100 150 130 135" fill="none" stroke="#A855F7" strokeWidth="1.5" className="vault-knight-glow" />
                  
                  {/* Arms */}
                  <path d="M20 115 L20 180 L35 185 L35 125" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <path d="M180 115 L180 180 L165 185 L165 125" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  
                  {/* Forearms */}
                  <rect x="15" y="185" width="25" height="40" rx="5" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <rect x="160" y="185" width="25" height="40" rx="5" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  
                  {/* Hands */}
                  <ellipse cx="27" cy="235" rx="15" ry="12" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <ellipse cx="173" cy="235" rx="15" ry="12" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  
                  {/* Belt */}
                  <rect x="60" y="175" width="80" height="20" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <rect x="90" y="175" width="20" height="20" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  
                  {/* Legs */}
                  <path d="M65 195 L55 270 L80 270 L85 200" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                  <path d="M135 195 L145 270 L120 270 L115 200" fill="none" stroke="#A855F7" strokeWidth="2" className="vault-knight-glow" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Section - Create Account & Dashboard */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create Account Card */}
          <div className="vault-bottom-card rounded-2xl p-6">
            <h3 className="text-xl font-semibold text-white mb-6">Create Account</h3>
            
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-gray-400 text-sm">Your Name</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="John"
                          className="vault-input-alt h-12"
                          data-testid="input-name"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-gray-400 text-sm">Email</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="you@example.com"
                          className="vault-input-alt h-12"
                          data-testid="input-email"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-gray-400 text-sm">Password</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="At least 6 characters"
                          className="vault-input-alt h-12"
                          data-testid="input-password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="referralCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-gray-400 text-sm">Referral Code (optional)</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Enter referral code"
                          className="vault-input-alt h-12"
                          data-testid="input-referral"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full vault-signin-btn h-12 text-base font-semibold rounded-full mt-2"
                  disabled={signupMutation.isPending}
                  data-testid="button-signup"
                >
                  {signupMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Creating account...
                    </>
                  ) : (
                    "Get Started"
                  )}
                </Button>
              </form>
            </Form>
            
            <p className="text-center text-sm text-gray-500 mt-4">
              Already have an account?{" "}
              <Link href="/login" className="text-purple-400 hover:text-purple-300" data-testid="link-login">
                Sign in
              </Link>
            </p>
          </div>

          {/* Dashboard Preview Card */}
          <div className="vault-bottom-card rounded-2xl p-6">
            <h3 className="text-xl font-bold text-white mb-6">Dashboard</h3>
            
            <div className="space-y-4">
              <div className="vault-dashboard-item flex items-center justify-between p-4 rounded-xl cursor-pointer">
                <span className="text-gray-300 font-medium">Earn Points</span>
                <ChevronRight className="w-5 h-5 text-gray-500" />
              </div>
              
              <div className="vault-dashboard-item flex items-center justify-between p-4 rounded-xl cursor-pointer">
                <span className="text-gray-300 font-medium">Transactions</span>
                <ChevronRight className="w-5 h-5 text-gray-500" />
              </div>
              
              <div className="vault-dashboard-item flex items-center justify-between p-4 rounded-xl cursor-pointer">
                <span className="text-gray-300 font-medium">Withdraw</span>
                <ChevronRight className="w-5 h-5 text-gray-500" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
