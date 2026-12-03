'use client';

import { useEffect, useState, useMemo } from 'react';
import { 
  ShieldCheck, Users, Music, ListMusic, Crown, UserCheck, Loader2, RefreshCw, 
  Clock, Search, Check, X, Sparkles, Filter, TrendingUp, Zap, ChevronRight
} from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';

const formatSeconds = (total) => {
  if (!total || total <= 0) return '0m';
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return 'Never';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatRelativeTime = (dateStr) => {
  if (!dateStr) return 'Never';
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now - d;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
};

export default function AdminDashboard() {
  const { isSuperAdmin, user } = useAuthStore();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  
  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState('all'); // 'all' | 'free' | 'premium'

  // Promotion modal / inline
  const [promotionalEmail, setPromotionalEmail] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoMessage, setPromoMessage] = useState(null);

  // Plan editing
  const [editingUserId, setEditingUserId] = useState(null);
  const [editPlan, setEditPlan] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (mounted && !isSuperAdmin()) router.push('/');
    if (mounted && isSuperAdmin()) fetchAdminStats();
  }, [mounted]);

  const fetchAdminStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('get_admin_stats');
      if (rpcError) throw rpcError;
      setStats(data);
    } catch (err) {
      console.error('Admin stats error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const changeUserPlan = async (userId, newPlan) => {
    setEditLoading(true);
    try {
      const { error } = await supabase.rpc('admin_update_user_plan', {
        target_user_id: userId,
        new_plan: newPlan
      });
      if (error) throw error;
      setEditingUserId(null);
      await fetchAdminStats();
    } catch (err) {
      console.error('Plan change error:', err);
      alert('Failed to update plan: ' + err.message);
    } finally {
      setEditLoading(false);
    }
  };

  const promoteUserByEmail = async (e) => {
    e?.preventDefault();
    if (!promotionalEmail) return;
    setPromoLoading(true);
    setPromoMessage(null);
    try {
      const userToPromote = stats?.user_plan_details?.find(
        u => u.email.toLowerCase() === promotionalEmail.trim().toLowerCase()
      );
      if (!userToPromote) {
        throw new Error("User with this email not found in database records.");
      }
      const { error: upgradeError } = await supabase.rpc('admin_update_user_plan', {
        target_user_id: userToPromote.user_id,
        new_plan: 'premium'
      });
      if (upgradeError) throw upgradeError;
      setPromoMessage({ text: `Promoted ${promotionalEmail} to Premium!`, type: 'success' });
      setPromotionalEmail('');
      await fetchAdminStats();
    } catch (err) {
      console.error('Promotion error:', err);
      setPromoMessage({ text: err.message, type: 'error' });
    } finally {
      setPromoLoading(false);
    }
  };

  // Filtered Users List
  const filteredUsers = useMemo(() => {
    if (!stats?.user_plan_details) return [];
    return stats.user_plan_details.filter(u => {
      const matchesSearch = 
        (u.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (u.display_name || '').toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesPlan = planFilter === 'all' || u.plan === planFilter;
      return matchesSearch && matchesPlan;
    });
  }, [stats, searchQuery, planFilter]);

  if (!mounted || !isSuperAdmin()) return null;

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-white p-6 lg:p-12 animate-fade-in pb-36">
      <div className="max-w-7xl mx-auto space-y-10">

        {/* ── Top Header ────────────────────────────────────────── */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-white/5">
          <div>
            <div className="flex items-center gap-2 text-[#fa2d48] mb-2 font-mono text-xs uppercase tracking-[0.25em] font-semibold">
              <ShieldCheck size={16} />
              <span>Superadmin Portal</span>
            </div>
            <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight">Management Dashboard</h1>
            <p className="text-white/40 text-sm mt-1">Control users, access tiers, and platform statistics</p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchAdminStats}
              disabled={loading}
              className="p-3 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-all active:scale-95 text-white/70 hover:text-white"
              title="Refresh statistics"
            >
              <RefreshCw size={18} className={loading ? 'animate-spin text-[#fa2d48]' : ''} />
            </button>

            <div className="flex items-center gap-3 bg-white/5 border border-white/10 px-4 py-2.5 rounded-2xl">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#fa2d48] to-[#af52de] flex items-center justify-center font-bold text-sm shadow-md">
                {user?.email?.[0]?.toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-semibold leading-tight">{user?.email}</p>
                <span className="inline-block text-[9px] font-mono font-bold text-[#fa2d48] uppercase tracking-wider">Super Admin</span>
              </div>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400 text-sm flex items-center gap-3">
            <X size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Loading Spinner */}
        {loading && !stats && (
          <div className="flex flex-col items-center justify-center py-24 space-y-4">
            <Loader2 size={36} className="animate-spin text-[#fa2d48]" />
            <p className="text-white/40 text-sm font-mono uppercase tracking-widest">Fetching admin metrics...</p>
          </div>
        )}

        {!loading && stats && (
          <>
            {/* ── Metric Cards Grid ──────────────────────────────── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-[#121215] border border-white/5 rounded-3xl p-6 relative overflow-hidden group hover:border-white/15 transition-all">
                <div className="flex items-center justify-between text-white/40 group-hover:text-white transition-colors mb-4">
                  <span className="text-xs font-mono uppercase tracking-wider font-semibold">Total Accounts</span>
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center"><Users size={18} /></div>
                </div>
                <div className="text-3xl font-extrabold tracking-tight">{stats.total_users || 0}</div>
                <p className="text-[11px] text-white/40 mt-2 flex items-center gap-1">
                  <TrendingUp size={12} className="text-emerald-400" /> Active in database
                </p>
              </div>

              <div className="bg-[#121215] border border-white/5 rounded-3xl p-6 relative overflow-hidden group hover:border-[#fa2d48]/30 transition-all">
                <div className="flex items-center justify-between text-white/40 group-hover:text-white transition-colors mb-4">
                  <span className="text-xs font-mono uppercase tracking-wider font-semibold">Premium Subscribers</span>
                  <div className="w-9 h-9 rounded-xl bg-[#fa2d48]/10 text-[#fa2d48] flex items-center justify-center"><Crown size={18} /></div>
                </div>
                <div className="text-3xl font-extrabold tracking-tight text-[#fa2d48]">{stats.premium_users || 0}</div>
                <p className="text-[11px] text-white/40 mt-2">
                  {stats.total_users ? Math.round((stats.premium_users / stats.total_users) * 100) : 0}% of userbase
                </p>
              </div>

              <div className="bg-[#121215] border border-white/5 rounded-3xl p-6 relative overflow-hidden group hover:border-white/15 transition-all">
                <div className="flex items-center justify-between text-white/40 group-hover:text-white transition-colors mb-4">
                  <span className="text-xs font-mono uppercase tracking-wider font-semibold">Free Tier</span>
                  <div className="w-9 h-9 rounded-xl bg-white/5 text-white/60 flex items-center justify-center"><Zap size={18} /></div>
                </div>
                <div className="text-3xl font-extrabold tracking-tight text-white/70">{stats.free_users || 0}</div>
                <p className="text-[11px] text-white/40 mt-2">Standard access</p>
              </div>

              <div className="bg-[#121215] border border-white/5 rounded-3xl p-6 relative overflow-hidden group hover:border-white/15 transition-all">
                <div className="flex items-center justify-between text-white/40 group-hover:text-white transition-colors mb-4">
                  <span className="text-xs font-mono uppercase tracking-wider font-semibold">Playlists Created</span>
                  <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center"><ListMusic size={18} /></div>
                </div>
                <div className="text-3xl font-extrabold tracking-tight">{stats.total_playlists || 0}</div>
                <p className="text-[11px] text-white/40 mt-2">{stats.total_songs || 0} total saved songs</p>
              </div>
            </div>

            {/* ── Main Layout: Table + Side Column ───────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

              {/* User Management Section (2 cols) */}
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-[#121215] border border-white/5 rounded-3xl p-6 lg:p-8 space-y-6">

                  {/* Header & Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold flex items-center gap-2">
                        <Users size={20} className="text-[#fa2d48]" /> User Directory
                      </h2>
                      <p className="text-xs text-white/40">Manage accounts and subscription plans</p>
                    </div>

                    {/* Search & Filter */}
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 sm:w-48">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
                        <input
                          type="text"
                          placeholder="Search email/name..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-1.5 text-xs outline-none focus:border-[#fa2d48] transition-colors"
                        />
                      </div>

                      <select
                        value={planFilter}
                        onChange={(e) => setPlanFilter(e.target.value)}
                        className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-semibold outline-none focus:border-[#fa2d48] cursor-pointer"
                      >
                        <option value="all">All Plans</option>
                        <option value="premium">Premium</option>
                        <option value="free">Free</option>
                      </select>
                    </div>
                  </div>

                  {/* Users Table */}
                  <div className="border border-white/5 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-white/5 bg-white/[0.02] text-white/40 uppercase font-mono text-[10px] tracking-wider">
                            <th className="py-3 px-4">User</th>
                            <th className="py-3 px-3 text-center">Plan</th>
                            <th className="py-3 px-3 text-center">Time Spent</th>
                            <th className="py-3 px-3">Joined</th>
                            <th className="py-3 px-3">Last Active</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-white/80">
                          {filteredUsers.map((u) => {
                            const isEditing = editingUserId === u.user_id;

                            return (
                              <tr key={u.user_id} className="hover:bg-white/[0.02] transition-colors group">
                                {/* User Details */}
                                <td className="py-3.5 px-4">
                                  <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                      u.plan === 'premium'
                                        ? 'bg-gradient-to-tr from-[#fa2d48] to-[#af52de] text-white shadow-md'
                                        : 'bg-white/10 text-white/60'
                                    }`}>
                                      {(u.display_name || u.email)?.[0]?.toUpperCase() || '?'}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-white truncate max-w-[160px] sm:max-w-[200px]">
                                        {u.display_name || u.email?.split('@')[0]}
                                      </p>
                                      <p className="text-[11px] text-white/40 truncate max-w-[160px] sm:max-w-[200px]">{u.email}</p>
                                    </div>
                                  </div>
                                </td>

                                {/* Plan Badge / Selector */}
                                <td className="py-3.5 px-3 text-center">
                                  {isEditing ? (
                                    <select
                                      value={editPlan}
                                      onChange={(e) => setEditPlan(e.target.value)}
                                      className="bg-black border border-white/20 rounded-lg text-xs px-2 py-1 outline-none focus:border-[#fa2d48]"
                                    >
                                      <option value="free">Free</option>
                                      <option value="premium">Premium</option>
                                    </select>
                                  ) : u.plan === 'premium' ? (
                                    <span className="inline-flex items-center gap-1 bg-[#fa2d48]/15 border border-[#fa2d48]/30 text-[#fa2d48] px-2.5 py-0.5 rounded-full font-semibold text-[10px]">
                                      <Crown size={10} /> Premium
                                    </span>
                                  ) : (
                                    <span className="inline-block bg-white/5 text-white/40 px-2.5 py-0.5 rounded-full font-semibold text-[10px]">
                                      Free
                                    </span>
                                  )}
                                </td>

                                {/* Time Spent */}
                                <td className="py-3.5 px-3 text-center font-mono text-white/60">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock size={11} className="text-white/30" />
                                    {formatSeconds(u.seconds_active)}
                                  </span>
                                </td>

                                {/* Joined */}
                                <td className="py-3.5 px-3 text-white/40 whitespace-nowrap">{formatDate(u.created_at)}</td>

                                {/* Last Active */}
                                <td className="py-3.5 px-3 text-white/40 whitespace-nowrap">{formatRelativeTime(u.last_sign_in_at)}</td>

                                {/* Actions */}
                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                  {isEditing ? (
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        onClick={() => changeUserPlan(u.user_id, editPlan)}
                                        disabled={editLoading}
                                        className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors"
                                        title="Save Plan"
                                      >
                                        {editLoading ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                                      </button>
                                      <button
                                        onClick={() => setEditingUserId(null)}
                                        className="p-1.5 rounded-lg bg-white/10 text-white/60 hover:bg-white/20 transition-colors"
                                        title="Cancel"
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={() => {
                                        setEditingUserId(u.user_id);
                                        setEditPlan(u.plan);
                                      }}
                                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white/5 border border-white/10 hover:bg-[#fa2d48]/10 hover:border-[#fa2d48]/30 hover:text-[#fa2d48] transition-all opacity-80 group-hover:opacity-100"
                                    >
                                      Change Plan
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}

                          {filteredUsers.length === 0 && (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-white/30 font-mono text-xs">
                                No users matching current filters
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              </div>

              {/* Sidebar Controls (1 col) */}
              <div className="space-y-6">

                {/* Instant Plan Upgrade */}
                <div className="bg-[#121215] border border-white/5 rounded-3xl p-6 space-y-4">
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <UserCheck size={18} className="text-[#fa2d48]" /> Grant Premium
                  </h3>
                  <p className="text-xs text-white/40">Enter user email to instantly elevate subscription tier to Premium.</p>

                  <form onSubmit={promoteUserByEmail} className="space-y-3">
                    <input
                      type="email"
                      placeholder="user@example.com"
                      value={promotionalEmail}
                      onChange={(e) => setPromotionalEmail(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs outline-none focus:border-[#fa2d48] transition-colors"
                    />

                    <button
                      type="submit"
                      disabled={promoLoading || !promotionalEmail}
                      className="w-full py-2.5 bg-[#fa2d48] hover:bg-[#fa2d48]/90 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      {promoLoading ? <Loader2 size={14} className="animate-spin" /> : 'Upgrade User to Premium'}
                    </button>
                  </form>

                  {promoMessage && (
                    <div className={`p-3 rounded-xl text-xs font-semibold ${
                      promoMessage.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }`}>
                      {promoMessage.text}
                    </div>
                  )}
                </div>

                {/* Plan Distribution Breakdown */}
                <div className="bg-[#121215] border border-white/5 rounded-3xl p-6 space-y-4">
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <Crown size={18} className="text-[#fa2d48]" /> Plan Distribution
                  </h3>

                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between text-white/60 mb-1">
                        <span>Free Tier Users</span>
                        <span className="font-bold text-white">{stats.free_users || 0}</span>
                      </div>
                      <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-white/30 rounded-full transition-all duration-500"
                          style={{ width: `${stats.total_users ? ((stats.free_users || 0) / stats.total_users * 100) : 0}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[#fa2d48] mb-1">
                        <span>Premium Tier Users</span>
                        <span className="font-bold">{stats.premium_users || 0}</span>
                      </div>
                      <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#fa2d48] to-[#af52de] rounded-full transition-all duration-500"
                          style={{ width: `${stats.total_users ? ((stats.premium_users || 0) / stats.total_users * 100) : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

              </div>

            </div>
          </>
        )}

      </div>
    </div>
  );
}
