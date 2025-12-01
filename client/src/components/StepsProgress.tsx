import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { 
  Lock, 
  Unlock, 
  CheckCircle2, 
  Timer, 
  ExternalLink, 
  Loader2,
  Sparkles,
  Trophy,
  Zap
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { StepsProgressResponse, StepInfo } from "@shared/schema";
import { AICopilotMessage } from "@/components/CopilotMessage";

interface ActiveTimer {
  clickId: string;
  stepNumber: number;
  endTime: number;
  remainingSeconds: number;
}

export function StepsProgress() {
  const { toast } = useToast();
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);

  const { data: progress, isLoading, refetch } = useQuery<StepsProgressResponse>({
    queryKey: ['/api/steps/progress'],
    refetchInterval: activeTimer ? 1000 : 30000,
  });

  const openStepMutation = useMutation({
    mutationFn: async (stepNumber: number) => {
      const res = await apiRequest('POST', '/api/open_step', { stepNumber });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        window.open(data.smartlinkUrl, '_blank');
        
        setActiveTimer({
          clickId: data.clickId,
          stepNumber: data.stepNumber || progress?.currentStep || 1,
          endTime: Date.now() + data.timerSeconds * 1000,
          remainingSeconds: data.timerSeconds,
        });
        
        toast({
          title: "Step Started",
          description: `Complete the task and return here. Timer: ${data.timerSeconds}s`,
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to open step",
        variant: "destructive",
      });
    },
  });

  const completeTimerMutation = useMutation({
    mutationFn: async (clickId: string) => {
      const res = await apiRequest('POST', '/api/steps/complete-timer', { clickId });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        setActiveTimer(null);
        queryClient.invalidateQueries({ queryKey: ['/api/steps/progress'] });
        queryClient.invalidateQueries({ queryKey: ['/api/me'] });
        
        toast({
          title: "Step Complete!",
          description: `Step unlocked! Move to the next one.`,
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to complete timer",
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    if (!activeTimer) return;

    const interval = setInterval(() => {
      const remaining = Math.ceil((activeTimer.endTime - Date.now()) / 1000);
      
      if (remaining <= 0) {
        clearInterval(interval);
        completeTimerMutation.mutate(activeTimer.clickId);
      } else {
        setActiveTimer(prev => prev ? { ...prev, remainingSeconds: remaining } : null);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeTimer?.clickId, activeTimer?.endTime]);

  const handleStartStep = useCallback((stepNumber: number) => {
    if (activeTimer) {
      toast({
        title: "Timer Active",
        description: "Please wait for the current step timer to complete.",
        variant: "destructive",
      });
      return;
    }
    openStepMutation.mutate(stepNumber);
  }, [activeTimer, openStepMutation, toast]);

  if (isLoading) {
    return <StepsProgressSkeleton />;
  }

  if (!progress) {
    return (
      <div className="text-center text-muted-foreground py-8">
        Unable to load steps progress
      </div>
    );
  }

  const progressPercent = (progress.completedSteps / 10) * 100;

  return (
    <div className="space-y-6">
      <AICopilotMessage context="offers" />

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Zap className="w-5 h-5 text-purple-400" />
            Daily Steps
          </h2>
          <Badge 
            variant="outline" 
            className="bg-purple-500/10 text-purple-400 border-purple-500/30"
            data-testid="badge-steps-count"
          >
            {progress.completedSteps}/10 Complete
          </Badge>
        </div>

        <Card className="p-4 vault-card" data-testid="card-steps-progress">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Today's Progress</span>
              <span className="font-medium">{progress.completedSteps}/10 steps</span>
            </div>
            <Progress value={progressPercent} className="h-2" />
          </div>
        </Card>

        {progress.dailyLimitReached && (
          <Card className="p-4 vault-card border-emerald-500/30 bg-emerald-500/5" data-testid="card-daily-complete">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <Trophy className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <h3 className="font-semibold text-emerald-400">All Steps Complete!</h3>
                <p className="text-sm text-muted-foreground">
                  You've completed all 10 steps for today. Come back tomorrow for more!
                </p>
              </div>
            </div>
          </Card>
        )}

        <div className="space-y-3">
          {progress.steps.map((step) => (
            <StepCard
              key={step.stepNumber}
              step={step}
              isActive={activeTimer?.stepNumber === step.stepNumber}
              timerSeconds={activeTimer?.stepNumber === step.stepNumber ? activeTimer.remainingSeconds : undefined}
              onStart={() => handleStartStep(step.stepNumber)}
              isLoading={openStepMutation.isPending}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface StepCardProps {
  step: StepInfo;
  isActive: boolean;
  timerSeconds?: number;
  onStart: () => void;
  isLoading: boolean;
}

function StepCard({ step, isActive, timerSeconds, onStart, isLoading }: StepCardProps) {
  const getStatusIcon = () => {
    switch (step.status) {
      case 'completed':
        return <CheckCircle2 className="w-5 h-5 text-emerald-400" />;
      case 'pending':
        return <Timer className="w-5 h-5 text-yellow-400 animate-pulse" />;
      case 'available':
        return <Unlock className="w-5 h-5 text-purple-400" />;
      case 'locked':
      default:
        return <Lock className="w-5 h-5 text-muted-foreground" />;
    }
  };

  const getStatusBadge = () => {
    switch (step.status) {
      case 'completed':
        return (
          <Badge 
            variant="outline" 
            className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
            data-testid={`badge-step-status-${step.stepNumber}`}
          >
            {step.pointsAwarded ? `+${step.pointsAwarded} pts` : 'Complete'}
          </Badge>
        );
      case 'pending':
        return (
          <Badge 
            variant="outline" 
            className="bg-yellow-500/10 text-yellow-400 border-yellow-500/30"
            data-testid={`badge-step-status-${step.stepNumber}`}
          >
            {timerSeconds ? `${timerSeconds}s` : 'Waiting...'}
          </Badge>
        );
      case 'available':
        return (
          <Badge 
            variant="outline" 
            className="bg-purple-500/10 text-purple-400 border-purple-500/30"
            data-testid={`badge-step-status-${step.stepNumber}`}
          >
            Ready
          </Badge>
        );
      case 'locked':
      default:
        return (
          <Badge 
            variant="outline" 
            className="text-muted-foreground"
            data-testid={`badge-step-status-${step.stepNumber}`}
          >
            Locked
          </Badge>
        );
    }
  };

  const getCardClasses = () => {
    let baseClasses = "p-4 vault-card transition-all duration-300 ";
    
    if (step.status === 'completed') {
      return baseClasses + "border-emerald-500/20 bg-emerald-500/5";
    }
    if (step.status === 'pending' || isActive) {
      return baseClasses + "border-yellow-500/30 bg-yellow-500/5 ring-1 ring-yellow-500/20";
    }
    if (step.status === 'available') {
      return baseClasses + "border-purple-500/30 bg-purple-500/5 hover:border-purple-500/50";
    }
    return baseClasses + "opacity-60";
  };

  return (
    <Card 
      className={getCardClasses()}
      data-testid={`card-step-${step.stepNumber}`}
    >
      <div className="flex items-center gap-4">
        <div className={`
          w-12 h-12 rounded-xl flex items-center justify-center
          ${step.status === 'completed' ? 'bg-emerald-500/20' : 
            step.status === 'pending' || isActive ? 'bg-yellow-500/20' :
            step.status === 'available' ? 'neon-gradient' : 
            'bg-muted/50'}
        `}>
          {step.status === 'available' ? (
            <Sparkles className="w-6 h-6 text-white" />
          ) : (
            <span className={`text-lg font-bold ${
              step.status === 'completed' ? 'text-emerald-400' :
              step.status === 'pending' ? 'text-yellow-400' :
              step.status === 'available' ? 'text-purple-400' :
              'text-muted-foreground'
            }`}>
              {step.stepNumber}
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {getStatusIcon()}
            <h3 className="font-medium" data-testid={`text-step-title-${step.stepNumber}`}>
              Step {step.stepNumber}
            </h3>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            {step.status === 'completed' ? 'Task completed' :
             step.status === 'pending' ? 'Waiting for verification...' :
             step.status === 'available' ? 'Tap to start this step' :
             'Complete previous steps first'}
          </p>
        </div>

        <div className="flex flex-col items-end gap-2">
          {getStatusBadge()}
          
          {step.status === 'available' && !isActive && (
            <Button
              size="sm"
              className="neon-gradient gap-1"
              onClick={onStart}
              disabled={isLoading}
              data-testid={`button-start-step-${step.stepNumber}`}
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  Start <ExternalLink className="w-3 h-3" />
                </>
              )}
            </Button>
          )}

          {isActive && timerSeconds && timerSeconds > 0 && (
            <div className="flex items-center gap-1 text-yellow-400">
              <Timer className="w-4 h-4 animate-pulse" />
              <span className="font-mono text-sm">{timerSeconds}s</span>
            </div>
          )}
        </div>
      </div>

      {isActive && timerSeconds && (
        <div className="mt-3 pt-3 border-t border-border/50">
          <Progress 
            value={(1 - timerSeconds / 40) * 100} 
            className="h-1.5"
          />
          <p className="text-xs text-muted-foreground mt-2 text-center">
            Complete the task on the opened page, then return here
          </p>
        </div>
      )}
    </Card>
  );
}

function StepsProgressSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-6 w-24" />
        </div>
        
        <Card className="p-4 vault-card">
          <div className="space-y-2">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-2 w-full" />
          </div>
        </Card>

        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="p-4 vault-card">
              <div className="flex items-center gap-4">
                <Skeleton className="w-12 h-12 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-4 w-40" />
                </div>
                <Skeleton className="h-6 w-20" />
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
