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
  ArrowLeft
} from "lucide-react";
import { Link } from "wouter";
import type { User, Withdrawal, Offer, Lead } from "@shared/schema";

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

  const pendingWithdrawals = withdrawals.filter(w => w.status === 'pending');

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
          <TabsList className="grid grid-cols-4 w-full">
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
            <TabsTrigger value="offers" data-testid="tab-offers">
              <Gift className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Offers</span>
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
