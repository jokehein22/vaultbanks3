import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle,
  DialogFooter,
  DialogTrigger
} from "@/components/ui/dialog";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { 
  Users, 
  DollarSign, 
  TrendingUp, 
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Gift,
  BarChart3,
  Settings,
  ArrowLeft,
  Network,
  Copy,
  Check,
  CreditCard,
  RefreshCw,
  Send,
  Loader2,
  Ban
} from "lucide-react";
import { Link } from "wouter";
import type { User, Withdrawal, Offer, Lead, CpaNetwork } from "@shared/schema";

interface WiseStatus {
  configured: boolean;
  balance: any[] | null;
  balanceError: string | null;
}

interface AnalyticsData {
  totalUsers: number;
  totalLeads: number;
  totalPointsInCirculation: number;
  totalWithdrawals: number;
  pendingWithdrawals: number;
  completedWithdrawals: number;
  totalUsdWithdrawn: number;
  totalOffers: number;
  activeOffers: number;
  leadsByGeo: Record<string, number>;
  leadsByOffer: Record<string, number>;
  dailyLeads: Record<string, number>;
}

function StatCard({ title, value, icon: Icon, description }: { 
  title: string; 
  value: string | number; 
  icon: any; 
  description?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold">{value}</p>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          <Icon className="h-8 w-8 text-muted-foreground" />
        </div>
      </CardContent>
    </Card>
  );
}

function WithdrawalRow({ withdrawal, onUpdate }: { 
  withdrawal: Withdrawal; 
  onUpdate: (id: number, status: string, notes: string) => void;
}) {
  const [status, setStatus] = useState(withdrawal.status);
  const [notes, setNotes] = useState(withdrawal.adminNotes || '');
  const [open, setOpen] = useState(false);

  const handleSave = () => {
    onUpdate(withdrawal.id, status, notes);
    setOpen(false);
  };

  const statusColors: Record<string, string> = {
    pending: 'bg-yellow-500/20 text-yellow-500',
    approved: 'bg-blue-500/20 text-blue-500',
    rejected: 'bg-red-500/20 text-red-500',
    processing: 'bg-purple-500/20 text-purple-500',
    completed: 'bg-green-500/20 text-green-500',
    wise_pending: 'bg-indigo-500/20 text-indigo-500',
    wise_failed: 'bg-red-600/20 text-red-600',
    refunded: 'bg-orange-500/20 text-orange-500',
  };

  return (
    <div className="flex items-center justify-between p-3 border-b last:border-0" data-testid={`withdrawal-row-${withdrawal.id}`}>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="font-medium">#{withdrawal.id}</span>
          <Badge className={statusColors[withdrawal.status]}>{withdrawal.status}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          User #{withdrawal.userId} • {withdrawal.pointsAmount} pts • ${withdrawal.usdAmount.toFixed(2)}
        </p>
        <p className="text-xs text-muted-foreground">{withdrawal.bankInfoSummary}</p>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" data-testid={`button-manage-${withdrawal.id}`}>Manage</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Withdrawal #{withdrawal.id}</DialogTitle>
            <DialogDescription>
              Update the status or add notes to this withdrawal request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Status</label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger data-testid="select-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="wise_pending">Wise Pending</SelectItem>
                  <SelectItem value="wise_failed">Wise Failed</SelectItem>
                  <SelectItem value="refunded">Refunded</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Admin Notes</label>
              <Textarea 
                value={notes} 
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes about this withdrawal..."
                data-testid="textarea-admin-notes"
              />
            </div>
            <div className="bg-muted p-3 rounded-md text-sm space-y-1">
              <p><strong>Amount:</strong> ${withdrawal.usdAmount.toFixed(2)} ({withdrawal.pointsAmount} points)</p>
              <p><strong>Country:</strong> {withdrawal.countryCode}</p>
              <p><strong>Bank Info:</strong> {withdrawal.bankInfoSummary}</p>
              <p><strong>Requested:</strong> {new Date(withdrawal.createdAt).toLocaleString()}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} data-testid="button-save-withdrawal">Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OfferRow({ offer, onUpdate, onDelete }: { 
  offer: Offer; 
  onUpdate: (id: number, data: Partial<Offer>) => void;
  onDelete: (id: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(offer.title);
  const [description, setDescription] = useState(offer.description || '');
  const [lockerUrl, setLockerUrl] = useState(offer.lockerUrl);
  const [isActive, setIsActive] = useState(offer.isActive);

  const handleSave = () => {
    onUpdate(offer.id, { title, description, lockerUrl, isActive });
    setEditing(false);
  };

  return (
    <div className="flex items-center justify-between p-3 border-b last:border-0" data-testid={`offer-row-${offer.id}`}>
      <div className="space-y-1 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium">{offer.title}</span>
          <Badge variant={offer.isActive ? "default" : "secondary"}>
            {offer.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">{offer.description}</p>
        <p className="text-xs text-muted-foreground font-mono">{offer.code}</p>
      </div>
      <div className="flex gap-2">
        <Dialog open={editing} onOpenChange={setEditing}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" data-testid={`button-edit-offer-${offer.id}`}>Edit</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Offer</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Title</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} data-testid="input-offer-title" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Description</label>
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} data-testid="input-offer-description" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Locker URL</label>
                <Input value={lockerUrl} onChange={(e) => setLockerUrl(e.target.value)} data-testid="input-offer-url" />
              </div>
              <div className="flex items-center gap-2">
                <input 
                  type="checkbox" 
                  checked={isActive} 
                  onChange={(e) => setIsActive(e.target.checked)}
                  id="isActive"
                  data-testid="checkbox-offer-active"
                />
                <label htmlFor="isActive" className="text-sm">Active</label>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              <Button onClick={handleSave} data-testid="button-save-offer">Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Button 
          variant="destructive" 
          size="sm" 
          onClick={() => onDelete(offer.id)}
          data-testid={`button-delete-offer-${offer.id}`}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

function NetworkRow({ network, onUpdate }: { 
  network: CpaNetwork; 
  onUpdate: (id: number, data: Partial<CpaNetwork>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(network.name);
  const [postbackSecret, setPostbackSecret] = useState(network.postbackSecret || '');
  const [basePayoutMultiplier, setBasePayoutMultiplier] = useState(network.basePayoutMultiplier);
  const [isActive, setIsActive] = useState(network.isActive);
  const [copied, setCopied] = useState(false);

  const handleSave = () => {
    onUpdate(network.id, { name, postbackSecret, basePayoutMultiplier, isActive });
    setEditing(false);
  };

  const postbackUrl = `${window.location.origin}/api/postback?click_id={click_id}&payout={payout}&network_id=${network.code}${network.postbackSecret ? `&secret=${network.postbackSecret}` : ''}`;

  const copyPostbackUrl = async () => {
    await navigator.clipboard.writeText(postbackUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col gap-2 p-3 border-b last:border-0" data-testid={`network-row-${network.id}`}>
      <div className="flex items-center justify-between">
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium">{network.name}</span>
            <Badge variant={network.isActive ? "default" : "secondary"}>
              {network.isActive ? 'Active' : 'Inactive'}
            </Badge>
            <Badge variant="outline">{network.basePayoutMultiplier}x</Badge>
          </div>
          <p className="text-xs text-muted-foreground font-mono">{network.code}</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={editing} onOpenChange={setEditing}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" data-testid={`button-edit-network-${network.id}`}>Edit</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit Network: {network.code}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Display Name</label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Postback Secret</label>
                  <Input 
                    value={postbackSecret} 
                    onChange={(e) => setPostbackSecret(e.target.value)} 
                    placeholder="Leave empty to disable"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Payout Multiplier</label>
                  <Input 
                    type="number" 
                    step="0.1"
                    value={basePayoutMultiplier} 
                    onChange={(e) => setBasePayoutMultiplier(parseFloat(e.target.value) || 1.0)} 
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input 
                    type="checkbox" 
                    checked={isActive} 
                    onChange={(e) => setIsActive(e.target.checked)}
                    id={`isActive-${network.id}`}
                  />
                  <label htmlFor={`isActive-${network.id}`} className="text-sm">Active</label>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
                <Button onClick={handleSave}>Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
      <div className="bg-muted/50 rounded p-2 flex items-center gap-2">
        <code className="text-xs flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-muted-foreground">
          {postbackUrl}
        </code>
        <Button 
          variant="ghost" 
          size="icon" 
          className="h-6 w-6 shrink-0"
          onClick={copyPostbackUrl}
          data-testid={`button-copy-postback-${network.id}`}
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        </Button>
      </div>
    </div>
  );
}

export default function Admin() {
  const { toast } = useToast();
  const [newOfferOpen, setNewOfferOpen] = useState(false);
  const [newOffer, setNewOffer] = useState({ code: '', title: '', description: '', lockerUrl: '', iconName: 'gift' });

  const { data: analytics, isLoading: analyticsLoading } = useQuery<AnalyticsData>({
    queryKey: ['/api/admin/analytics'],
  });

  const { data: withdrawals = [], isLoading: withdrawalsLoading } = useQuery<Withdrawal[]>({
    queryKey: ['/api/admin/withdrawals'],
  });

  const { data: offers = [], isLoading: offersLoading } = useQuery<Offer[]>({
    queryKey: ['/api/admin/offers'],
  });

  const { data: users = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ['/api/admin/users'],
  });

  const { data: networks = [], isLoading: networksLoading } = useQuery<CpaNetwork[]>({
    queryKey: ['/api/admin/networks'],
  });

  const [newNetworkOpen, setNewNetworkOpen] = useState(false);
  const [newNetwork, setNewNetwork] = useState({ 
    code: '', 
    name: '', 
    postbackSecret: '', 
    basePayoutMultiplier: 1.0,
    isActive: true 
  });

  const updateWithdrawalMutation = useMutation({
    mutationFn: async ({ id, status, adminNotes }: { id: number; status: string; adminNotes: string }) => {
      return apiRequest('PATCH', `/api/admin/withdrawals/${id}`, { status, adminNotes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/withdrawals'] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/analytics'] });
      toast({ title: "Withdrawal updated" });
    },
    onError: () => {
      toast({ title: "Failed to update withdrawal", variant: "destructive" });
    },
  });

  const updateOfferMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Offer> }) => {
      return apiRequest('PATCH', `/api/admin/offers/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/offers'] });
      toast({ title: "Offer updated" });
    },
    onError: () => {
      toast({ title: "Failed to update offer", variant: "destructive" });
    },
  });

  const deleteOfferMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest('DELETE', `/api/admin/offers/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/offers'] });
      toast({ title: "Offer deleted" });
    },
    onError: () => {
      toast({ title: "Failed to delete offer", variant: "destructive" });
    },
  });

  const createOfferMutation = useMutation({
    mutationFn: async (data: typeof newOffer) => {
      return apiRequest('POST', '/api/admin/offers', { ...data, isActive: true });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/offers'] });
      setNewOfferOpen(false);
      setNewOffer({ code: '', title: '', description: '', lockerUrl: '', iconName: 'gift' });
      toast({ title: "Offer created" });
    },
    onError: () => {
      toast({ title: "Failed to create offer", variant: "destructive" });
    },
  });

  const createNetworkMutation = useMutation({
    mutationFn: async (data: typeof newNetwork) => {
      return apiRequest('POST', '/api/admin/networks', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/networks'] });
      setNewNetworkOpen(false);
      setNewNetwork({ code: '', name: '', postbackSecret: '', basePayoutMultiplier: 1.0, isActive: true });
      toast({ title: "Network created" });
    },
    onError: () => {
      toast({ title: "Failed to create network", variant: "destructive" });
    },
  });

  const updateNetworkMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<CpaNetwork> }) => {
      return apiRequest('PATCH', `/api/admin/networks/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/networks'] });
      toast({ title: "Network updated" });
    },
    onError: () => {
      toast({ title: "Failed to update network", variant: "destructive" });
    },
  });

  // Wise API status
  const { data: wiseStatus, isLoading: wiseLoading, refetch: refetchWiseStatus } = useQuery<WiseStatus>({
    queryKey: ['/api/admin/wise/status'],
  });

  // Wise sync all mutation
  const wiseSyncAllMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', '/api/admin/wise/sync-all', {});
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/withdrawals'] });
      toast({ title: `Synced ${data.processed} withdrawal(s)` });
    },
    onError: () => {
      toast({ title: "Failed to sync withdrawals", variant: "destructive" });
    },
  });

  // Wise sync single withdrawal mutation
  const wiseSyncMutation = useMutation({
    mutationFn: async (withdrawalId: number) => {
      return apiRequest('POST', `/api/admin/wise/sync/${withdrawalId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/withdrawals'] });
      toast({ title: "Withdrawal synced with Wise" });
    },
    onError: (error: any) => {
      toast({ title: error.message || "Failed to sync", variant: "destructive" });
    },
  });

  // Wise cancel transfer mutation
  const wiseCancelMutation = useMutation({
    mutationFn: async (withdrawalId: number) => {
      return apiRequest('POST', `/api/admin/wise/cancel/${withdrawalId}`, {});
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/withdrawals'] });
      toast({ title: `Transfer cancelled. ${data.pointsRefunded} points refunded.` });
    },
    onError: (error: any) => {
      toast({ title: error.message || "Failed to cancel", variant: "destructive" });
    },
  });

  const pendingWithdrawals = withdrawals.filter(w => w.status === 'pending');
  const wiseWithdrawals = withdrawals.filter(w => 
    ['approved', 'processing', 'wise_pending', 'wise_failed', 'refunded'].includes(w.status)
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur-sm">
        <div className="container flex h-14 items-center gap-4 px-4">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-semibold">Admin Panel</h1>
          </div>
        </div>
      </header>

      <main className="container px-4 py-6 max-w-4xl mx-auto">
        <Tabs defaultValue="dashboard" className="space-y-6">
          <TabsList className="grid grid-cols-6 w-full">
            <TabsTrigger value="dashboard" data-testid="tab-dashboard">
              <BarChart3 className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Dashboard</span>
            </TabsTrigger>
            <TabsTrigger value="withdrawals" data-testid="tab-withdrawals">
              <DollarSign className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Withdrawals</span>
              {pendingWithdrawals.length > 0 && (
                <Badge variant="destructive" className="ml-2 h-5 w-5 p-0 flex items-center justify-center">
                  {pendingWithdrawals.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="payments" data-testid="tab-payments">
              <CreditCard className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Payments</span>
              {wiseWithdrawals.length > 0 && (
                <Badge variant="secondary" className="ml-2 h-5 w-5 p-0 flex items-center justify-center">
                  {wiseWithdrawals.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="offers" data-testid="tab-offers">
              <Gift className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Offers</span>
            </TabsTrigger>
            <TabsTrigger value="networks" data-testid="tab-networks">
              <Network className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Networks</span>
            </TabsTrigger>
            <TabsTrigger value="users" data-testid="tab-users">
              <Users className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Users</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-4">
            {analyticsLoading ? (
              <p className="text-center text-muted-foreground">Loading analytics...</p>
            ) : analytics ? (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <StatCard 
                    title="Total Users" 
                    value={analytics.totalUsers} 
                    icon={Users} 
                  />
                  <StatCard 
                    title="Total Leads" 
                    value={analytics.totalLeads} 
                    icon={TrendingUp} 
                  />
                  <StatCard 
                    title="Pending Withdrawals" 
                    value={analytics.pendingWithdrawals} 
                    icon={Clock}
                  />
                  <StatCard 
                    title="USD Withdrawn" 
                    value={`$${analytics.totalUsdWithdrawn.toFixed(2)}`} 
                    icon={DollarSign}
                  />
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Points in Circulation</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-3xl font-bold gold-text-gradient">
                      {analytics.totalPointsInCirculation.toLocaleString()} pts
                    </p>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-2 gap-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Leads by Country</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        {Object.entries(analytics.leadsByGeo)
                          .sort(([, a], [, b]) => b - a)
                          .slice(0, 5)
                          .map(([country, count]) => (
                            <div key={country} className="flex justify-between text-sm">
                              <span>{country}</span>
                              <span className="font-medium">{count}</span>
                            </div>
                          ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Daily Leads (7d)</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        {Object.entries(analytics.dailyLeads)
                          .sort(([a], [b]) => b.localeCompare(a))
                          .slice(0, 7)
                          .map(([day, count]) => (
                            <div key={day} className="flex justify-between text-sm">
                              <span>{day}</span>
                              <span className="font-medium">{count}</span>
                            </div>
                          ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </>
            ) : (
              <p className="text-center text-muted-foreground">No analytics data available</p>
            )}
          </TabsContent>

          <TabsContent value="withdrawals" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Pending Withdrawals</CardTitle>
                <CardDescription>
                  {pendingWithdrawals.length} withdrawal(s) awaiting approval
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-64">
                  {pendingWithdrawals.length === 0 ? (
                    <p className="p-4 text-center text-muted-foreground">No pending withdrawals</p>
                  ) : (
                    pendingWithdrawals.map(w => (
                      <WithdrawalRow 
                        key={w.id} 
                        withdrawal={w}
                        onUpdate={(id, status, notes) => 
                          updateWithdrawalMutation.mutate({ id, status, adminNotes: notes })
                        }
                      />
                    ))
                  )}
                </ScrollArea>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>All Withdrawals</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-80">
                  {withdrawalsLoading ? (
                    <p className="p-4 text-center text-muted-foreground">Loading...</p>
                  ) : withdrawals.length === 0 ? (
                    <p className="p-4 text-center text-muted-foreground">No withdrawals yet</p>
                  ) : (
                    withdrawals.map(w => (
                      <WithdrawalRow 
                        key={w.id} 
                        withdrawal={w}
                        onUpdate={(id, status, notes) => 
                          updateWithdrawalMutation.mutate({ id, status, adminNotes: notes })
                        }
                      />
                    ))
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="payments" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Wise Integration</CardTitle>
                    <CardDescription>
                      Automated payment processing via Wise (TransferWise)
                    </CardDescription>
                  </div>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => refetchWiseStatus()}
                    disabled={wiseLoading}
                    data-testid="button-refresh-wise"
                  >
                    <RefreshCw className={`h-4 w-4 mr-2 ${wiseLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {wiseLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : wiseStatus?.configured ? (
                  <>
                    <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-md">
                      <CheckCircle className="h-5 w-5 text-green-500" />
                      <span className="text-green-600 dark:text-green-400 font-medium">
                        Wise API Connected
                      </span>
                    </div>
                    
                    {wiseStatus.balance && wiseStatus.balance.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-sm font-medium">Account Balances:</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {wiseStatus.balance.map((b: any, i: number) => (
                            <div key={i} className="bg-muted/50 p-2 rounded text-center">
                              <p className="text-xs text-muted-foreground">{b.currency}</p>
                              <p className="font-mono font-semibold">
                                {b.amount?.value?.toLocaleString() || 0}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {wiseStatus.balanceError && (
                      <div className="flex items-center gap-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-md">
                        <AlertCircle className="h-5 w-5 text-yellow-500" />
                        <span className="text-sm text-yellow-600 dark:text-yellow-400">
                          {wiseStatus.balanceError}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-md">
                    <AlertCircle className="h-5 w-5 text-yellow-500" />
                    <div>
                      <p className="text-yellow-600 dark:text-yellow-400 font-medium">
                        Wise API Not Configured
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Set WISE_API_TOKEN and WISE_PROFILE_ID environment variables
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Pending Payments ({wiseWithdrawals.length})</CardTitle>
                    <CardDescription>
                      Withdrawals ready for Wise processing
                    </CardDescription>
                  </div>
                  <Button 
                    variant="outline"
                    size="sm"
                    onClick={() => wiseSyncAllMutation.mutate()}
                    disabled={wiseSyncAllMutation.isPending || !wiseStatus?.configured}
                    data-testid="button-sync-all-wise"
                  >
                    {wiseSyncAllMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-2" />
                    )}
                    Sync All
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-96">
                  {wiseWithdrawals.length === 0 ? (
                    <p className="p-4 text-center text-muted-foreground">
                      No withdrawals pending payment processing
                    </p>
                  ) : (
                    wiseWithdrawals.map(w => (
                      <div 
                        key={w.id} 
                        className="flex items-center justify-between p-3 border-b last:border-0"
                        data-testid={`wise-withdrawal-row-${w.id}`}
                      >
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium">#{w.id}</span>
                            <Badge 
                              className={
                                w.status === 'completed' ? 'bg-green-500/20 text-green-500' :
                                w.status === 'wise_failed' ? 'bg-red-500/20 text-red-500' :
                                w.status === 'wise_pending' ? 'bg-blue-500/20 text-blue-500' :
                                w.status === 'processing' ? 'bg-purple-500/20 text-purple-500' :
                                w.status === 'refunded' ? 'bg-orange-500/20 text-orange-500' :
                                'bg-yellow-500/20 text-yellow-500'
                              }
                            >
                              {w.status}
                            </Badge>
                            {w.wiseStatus && (
                              <Badge variant="outline" className="text-xs">
                                wise: {w.wiseStatus}
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            User #{w.userId} • ${w.usdAmount.toFixed(2)}
                            {w.targetAmount && w.targetCurrency && (
                              <> ({w.targetAmount.toFixed(2)} {w.targetCurrency})</>
                            )}
                          </p>
                          {w.wiseTransferId && (
                            <p className="text-xs text-muted-foreground font-mono">
                              Transfer ID: {w.wiseTransferId}
                            </p>
                          )}
                          {w.wiseError && (
                            <p className="text-xs text-red-500">{w.wiseError}</p>
                          )}
                        </div>
                        <div className="flex gap-2 shrink-0">
                          {w.wiseTransferId && w.status !== 'completed' && (
                            <>
                              <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => wiseSyncMutation.mutate(w.id)}
                                disabled={wiseSyncMutation.isPending}
                                data-testid={`button-sync-${w.id}`}
                              >
                                <RefreshCw className="h-3 w-3" />
                              </Button>
                              <Button 
                                variant="destructive" 
                                size="sm"
                                onClick={() => wiseCancelMutation.mutate(w.id)}
                                disabled={wiseCancelMutation.isPending}
                                data-testid={`button-cancel-${w.id}`}
                              >
                                <Ban className="h-3 w-3" />
                              </Button>
                            </>
                          )}
                          {!w.wiseTransferId && w.status === 'approved' && (
                            <Button 
                              variant="default" 
                              size="sm"
                              disabled={!wiseStatus?.configured}
                              data-testid={`button-process-${w.id}`}
                            >
                              <Send className="h-3 w-3 mr-1" />
                              Process
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </ScrollArea>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Manual Processing</CardTitle>
                <CardDescription>
                  Process withdrawals manually via Wise API
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  To process a withdrawal:
                </p>
                <ol className="list-decimal list-inside text-sm text-muted-foreground mt-2 space-y-1">
                  <li>Approve the withdrawal in the Withdrawals tab</li>
                  <li>Click "Process" to initiate Wise transfer</li>
                  <li>Provide recipient bank details when prompted</li>
                  <li>The system will create quote, recipient, and fund transfer automatically</li>
                  <li>Use "Sync" to check transfer status updates from Wise</li>
                </ol>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="offers" className="space-y-4">
            <div className="flex justify-end">
              <Dialog open={newOfferOpen} onOpenChange={setNewOfferOpen}>
                <DialogTrigger asChild>
                  <Button data-testid="button-new-offer">
                    <Gift className="h-4 w-4 mr-2" />
                    New Offer
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create New Offer</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Code</label>
                      <Input 
                        value={newOffer.code} 
                        onChange={(e) => setNewOffer(prev => ({ ...prev, code: e.target.value }))}
                        placeholder="offer_code"
                        data-testid="input-new-offer-code"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Title</label>
                      <Input 
                        value={newOffer.title} 
                        onChange={(e) => setNewOffer(prev => ({ ...prev, title: e.target.value }))}
                        placeholder="Offer Title"
                        data-testid="input-new-offer-title"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Description</label>
                      <Textarea 
                        value={newOffer.description} 
                        onChange={(e) => setNewOffer(prev => ({ ...prev, description: e.target.value }))}
                        placeholder="Description..."
                        data-testid="input-new-offer-description"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Locker URL</label>
                      <Input 
                        value={newOffer.lockerUrl} 
                        onChange={(e) => setNewOffer(prev => ({ ...prev, lockerUrl: e.target.value }))}
                        placeholder="https://..."
                        data-testid="input-new-offer-url"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setNewOfferOpen(false)}>Cancel</Button>
                    <Button 
                      onClick={() => createOfferMutation.mutate(newOffer)}
                      disabled={!newOffer.code || !newOffer.title || !newOffer.lockerUrl}
                      data-testid="button-create-offer"
                    >
                      Create
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>All Offers ({offers.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-96">
                  {offersLoading ? (
                    <p className="p-4 text-center text-muted-foreground">Loading...</p>
                  ) : offers.length === 0 ? (
                    <p className="p-4 text-center text-muted-foreground">No offers yet</p>
                  ) : (
                    offers.map(offer => (
                      <OfferRow 
                        key={offer.id} 
                        offer={offer}
                        onUpdate={(id, data) => updateOfferMutation.mutate({ id, data })}
                        onDelete={(id) => deleteOfferMutation.mutate(id)}
                      />
                    ))
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="networks" className="space-y-4">
            <div className="flex justify-end">
              <Dialog open={newNetworkOpen} onOpenChange={setNewNetworkOpen}>
                <DialogTrigger asChild>
                  <Button data-testid="button-new-network">
                    <Network className="h-4 w-4 mr-2" />
                    New Network
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add CPA Network</DialogTitle>
                    <DialogDescription>
                      Configure a new CPA network for postback integration.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Network Code</label>
                      <Input 
                        value={newNetwork.code} 
                        onChange={(e) => setNewNetwork(prev => ({ ...prev, code: e.target.value }))}
                        placeholder="e.g., cpalead, ogads"
                        data-testid="input-network-code"
                      />
                      <p className="text-xs text-muted-foreground">
                        Used in postback URL as network_id parameter
                      </p>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Display Name</label>
                      <Input 
                        value={newNetwork.name} 
                        onChange={(e) => setNewNetwork(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="e.g., CPALead, OGAds"
                        data-testid="input-network-name"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Postback Secret (Optional)</label>
                      <Input 
                        value={newNetwork.postbackSecret} 
                        onChange={(e) => setNewNetwork(prev => ({ ...prev, postbackSecret: e.target.value }))}
                        placeholder="Secret for validation"
                        data-testid="input-network-secret"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Payout Multiplier</label>
                      <Input 
                        type="number" 
                        step="0.1"
                        value={newNetwork.basePayoutMultiplier} 
                        onChange={(e) => setNewNetwork(prev => ({ ...prev, basePayoutMultiplier: parseFloat(e.target.value) || 1.0 }))}
                        placeholder="1.0"
                        data-testid="input-network-multiplier"
                      />
                      <p className="text-xs text-muted-foreground">
                        1.0 = 100% payout, 0.8 = 80% payout, 1.2 = 120% bonus
                      </p>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setNewNetworkOpen(false)}>Cancel</Button>
                    <Button 
                      onClick={() => createNetworkMutation.mutate(newNetwork)}
                      disabled={!newNetwork.code || !newNetwork.name}
                      data-testid="button-create-network"
                    >
                      Create
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>CPA Networks ({networks.length})</CardTitle>
                <CardDescription>
                  Manage your CPA network integrations and postback URLs
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-96">
                  {networksLoading ? (
                    <p className="p-4 text-center text-muted-foreground">Loading...</p>
                  ) : networks.length === 0 ? (
                    <p className="p-4 text-center text-muted-foreground">No networks configured yet</p>
                  ) : (
                    networks.map(network => (
                      <NetworkRow 
                        key={network.id}
                        network={network}
                        onUpdate={(id, data) => updateNetworkMutation.mutate({ id, data })}
                      />
                    ))
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="users" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>All Users ({users.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-96">
                  {usersLoading ? (
                    <p className="p-4 text-center text-muted-foreground">Loading...</p>
                  ) : users.length === 0 ? (
                    <p className="p-4 text-center text-muted-foreground">No users yet</p>
                  ) : (
                    users.map(user => (
                      <div 
                        key={user.id} 
                        className="flex items-center justify-between p-3 border-b last:border-0"
                        data-testid={`user-row-${user.id}`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{user.firstName}</span>
                            {user.isAdmin && <Badge variant="default">Admin</Badge>}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            @{user.username || 'no-username'} • {user.countryCode || 'Unknown'}
                          </p>
                          <p className="text-xs text-muted-foreground font-mono">
                            TG ID: {user.telegramId}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold gold-text-gradient">
                            {user.pointsBalance.toLocaleString()} pts
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {user.lifetimeLeads} leads
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
