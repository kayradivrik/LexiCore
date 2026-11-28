import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Users,
  KeyRound,
  Activity,
  RefreshCw,
  Ban,
  CheckCircle2,
  LogOut,
  Trash2,
  Crown,
  Plus,
  Copy,
  Unlock,
  AlertTriangle,
  Search,
  Loader2,
  LifeBuoy,
  Send,
} from 'lucide-react';
import {
  adminClearLockout,
  adminCreateInviteCode,
  adminDeleteInviteCode,
  adminDeleteUser,
  adminForceLogoutUser,
  adminToggleInviteCode,
  adminUpdateTicket,
  adminUpdateUser,
  ApiError,
  fetchAdminOverview,
  type AdminOverviewResponse,
  type AdminSupportTicket,
  type AdminUserRow,
} from '../../utils/api';
import { UserAvatar } from '../common/UserAvatar';

interface AdminPanelProps {
  token: string;
  currentUserId: string;
}

const EVENT_BADGE: Record<string, string> = {
  LOGIN_SUCCESS: 'bg-emerald-500/15 text-emerald-300',
  REGISTER_SUCCESS: 'bg-sky-500/15 text-sky-300',
  LOGIN_FAIL: 'bg-amber-500/15 text-amber-300',
  LOGIN_LOCKED: 'bg-rose-500/20 text-rose-300',
  IP_BANNED: 'bg-rose-600/25 text-rose-200',
  INVITE_REJECTED: 'bg-rose-500/15 text-rose-300',
  PASSWORD_CHANGED: 'bg-purple-500/15 text-purple-300',
  USER_DISABLED: 'bg-rose-500/15 text-rose-300',
  ADMIN_ACCESS_DENIED: 'bg-rose-600/25 text-rose-200',
};

export const AdminPanel: React.FC<AdminPanelProps> = ({ token, currentUserId }) => {
  const [subTab, setSubTab] = useState<'users' | 'tickets' | 'invites' | 'security'>('users');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Create invite code form
  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newMaxUses, setNewMaxUses] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview(token);
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Admin panel verileri yüklenemedi.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.inviteCode.toLowerCase().includes(q)
    );
  }, [data, userSearch]);

  const handleToggleDisable = async (u: AdminUserRow) => {
    try {
      await adminUpdateUser(token, u.id, { isDisabled: !u.isDisabled });
      showToast(
        u.isDisabled
          ? `@${u.username} hesabı tekrar aktifleştirildi.`
          : `@${u.username} hesabı devre dışı bırakıldı ve oturumu kesildi.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'İşlem başarısız.');
    }
  };

  const handleToggleRole = async (u: AdminUserRow) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    if (
      !window.confirm(
        `@${u.username} kullanıcısının rolünü "${nextRole}" yapmak istediğinize emin misiniz?`
      )
    ) {
      return;
    }
    try {
      await adminUpdateUser(token, u.id, { role: nextRole });
      showToast(`@${u.username} rolü "${nextRole}" olarak güncellendi.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Rol güncellenemedi.');
    }
  };

  const handleForceLogout = async (u: AdminUserRow) => {
    try {
      await adminForceLogoutUser(token, u.id);
      showToast(`@${u.username} kullanıcısının tüm cihaz oturumları sonlandırıldı.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Oturum sonlandırılamadı.');
    }
  };

  const handleDeleteUser = async (u: AdminUserRow) => {
    if (
      !window.confirm(
        `@${u.username} hesabını ve sunucudaki tüm yedeğini KALICI olarak silmek istiyor musunuz?`
      )
    ) {
      return;
    }
    try {
      await adminDeleteUser(token, u.id);
      showToast(`@${u.username} hesabı kalıcı olarak silindi.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kullanıcı silinemedi.');
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim()) return;
    setCreatingInvite(true);
    setError(null);
    try {
      await adminCreateInviteCode(token, {
        code: newCode.trim(),
        label: newLabel.trim(),
        maxUses: newMaxUses.trim() ? Number(newMaxUses) : null,
      });
      setNewCode('');
      setNewLabel('');
      setNewMaxUses('');
      showToast('Yeni davet kodu oluşturuldu.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Davet kodu oluşturulamadı.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleToggleInvite = async (code: string, isActive: boolean) => {
    await adminToggleInviteCode(token, code, !isActive);
    showToast(`${code} davet kodu ${!isActive ? 'aktif edildi' : 'pasifleştirildi'}.`);
    await loadData();
  };

  const handleDeleteInvite = async (code: string) => {
    if (!window.confirm(`${code} davet kodunu silmek istiyor musunuz?`)) return;
    await adminDeleteInviteCode(token, code);
    showToast(`${code} davet kodu silindi.`);
    await loadData();
  };

  const handleClearLockout = async (key: string) => {
    await adminClearLockout(token, key);
    showToast(`Kilit kaldırıldı: ${key}`);
    await loadData();
  };

  const handleUpdateTicket = async (
    ticket: AdminSupportTicket,
    status: 'open' | 'in_progress' | 'resolved'
  ) => {
    const reply = replyDrafts[ticket.id] ?? ticket.adminReply ?? '';
    await adminUpdateTicket(token, ticket.id, { status, adminReply: reply });
    showToast(`Ticket güncellendi ve @${ticket.username} kişisine bildirim gönderildi.`);
    await loadData();
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Kopyalandı: ${code}`);
    } catch {
      // ignore
    }
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Kontrol Merkezi
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
            Kullanıcılar, Davetler & Güvenlik
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#18181B] px-3 py-2 text-xs font-bold text-zinc-200 transition hover:border-[#FF4D00] hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#FF4D00] ${loading ? 'animate-spin' : ''}`} />
          Yenile
        </button>
      </div>

      {toast && (
        <div className="animate-slide-up flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="card-surface flex items-center justify-center gap-2 rounded-2xl p-12 text-xs text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin text-[#FF4D00]" />
          <span>Admin verileri yükleniyor...</span>
        </div>
      ) : data ? (
        <>
          {/* KPI Grid (320px safe 2x2 -> 4-col) */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="card-surface min-w-0 rounded-2xl p-3.5">
              <div className="text-[11px] text-zinc-400">Kullanıcılar</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {data.stats.totalUsers}
              </div>
              <div className="font-mono text-[10px] text-emerald-400">
                {data.stats.activeUsers} aktif · {data.stats.disabledUsers} engelli
              </div>
            </div>

            <div className="card-surface min-w-0 rounded-2xl p-3.5">
              <div className="text-[11px] text-zinc-400">Senkronize Veri</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#FF4D00]">
                {data.stats.totalSyncedCards}
              </div>
              <div className="font-mono text-[10px] text-zinc-500">
                kart · {data.stats.totalSyncedNotes} not
              </div>
            </div>

            <div className="card-surface min-w-0 rounded-2xl p-3.5">
              <div className="text-[11px] text-zinc-400">24s Hatalı Deneme</div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-400">
                {data.stats.failedAttempts24h}
              </div>
              <div className="font-mono text-[10px] text-zinc-500">brute-force / davet</div>
            </div>

            <div className="card-surface min-w-0 rounded-2xl p-3.5">
              <div className="text-[11px] text-zinc-400">Aktif Kilit</div>
              <div className="mt-1 font-mono text-2xl font-bold text-rose-400">
                {data.stats.activeLockouts}
              </div>
              <div className="font-mono text-[10px] text-zinc-500">IP / hesap kilidi</div>
            </div>
          </div>

          {/* Sub-Tabs (4 crisp tabs) */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#27272A] bg-[#18181B] p-1 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setSubTab('users')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition sm:text-xs ${
                subTab === 'users' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Kullanıcılar
            </button>
            <button
              type="button"
              onClick={() => setSubTab('tickets')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition sm:text-xs ${
                subTab === 'tickets' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              Destek
              {data.stats.openTickets > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[9.5px] text-white">
                  {data.stats.openTickets}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('invites')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition sm:text-xs ${
                subTab === 'invites' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Davetler
            </button>
            <button
              type="button"
              onClick={() => setSubTab('security')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition sm:text-xs ${
                subTab === 'security'
                  ? 'bg-[#FF4D00] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Güvenlik
            </button>
          </div>

          {/* =============================================================== */}
          {/* TAB 1: USERS MANAGEMENT                                         */}
          {/* =============================================================== */}
          {subTab === 'users' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Kullanıcı adı, e-posta veya davet kodu ara..."
                  className="w-full rounded-xl border border-[#27272A] bg-[#18181B] py-2.5 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <div
                      key={u.id}
                      className="card-surface flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <UserAvatar
                          avatar={u.avatar}
                          name={u.displayName || u.username}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-extrabold text-white">
                              {u.displayName || u.username}
                            </span>
                            <span className="font-mono text-[11px] text-zinc-500">
                              @{u.username}
                            </span>
                          {u.role === 'admin' && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#FF4D00]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FF4D00]">
                              <Crown className="h-3 w-3" />
                              ADMIN
                            </span>
                          )}
                          {u.isDisabled && (
                            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                              ENGELLİ
                            </span>
                          )}
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                            {u.inviteCode}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">{u.email}</p>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-500">
                          <span>{u.cardsCount} kart</span>
                          <span>{u.notesCount} not</span>
                          <span>{u.streakCount} gün seri</span>
                          <span>
                            Kayıt: {new Date(u.createdAt).toLocaleDateString('tr-TR')}
                          </span>
                        </div>
                        </div>
                      </div>

                      {!isSelf && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleDisable(u)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                              u.isDisabled
                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            {u.isDisabled ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Aç
                              </>
                            ) : (
                              <>
                                <Ban className="h-3.5 w-3.5" />
                                Engelle
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleForceLogout(u)}
                            title="Tüm cihaz oturumlarını sonlandır"
                            className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-400 transition hover:text-white"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleRole(u)}
                            title={u.role === 'admin' ? 'Admin yetkisini al' : 'Admin yap'}
                            className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-400 transition hover:text-[#FF4D00]"
                          >
                            <Crown className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(u)}
                            title="Kullanıcıyı sil"
                            className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-400 transition hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 1.5: SUPPORT TICKETS & BUG REPORTS                          */}
          {/* =============================================================== */}
          {subTab === 'tickets' && (
            <div className="space-y-3">
              {data.tickets.length === 0 ? (
                <div className="card-surface rounded-2xl p-8 text-center text-xs text-zinc-500">
                  Henüz destek talebi veya hata bildirimi yok.
                </div>
              ) : (
                data.tickets.map((t) => (
                  <div
                    key={t.id}
                    className="card-surface space-y-3 rounded-2xl p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar avatar={t.avatar} name={t.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-white">
                              {t.subject}
                            </span>
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                              {t.category}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-zinc-500">
                            {t.displayName} (@{t.username}) ·{' '}
                            {new Date(t.createdAt).toLocaleString('tr-TR')}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${
                          t.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : t.status === 'in_progress'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {t.status === 'resolved'
                          ? 'Çözüldü'
                          : t.status === 'in_progress'
                            ? 'İnceleniyor'
                            : 'Açık'}
                      </span>
                    </div>

                    <p className="rounded-xl border border-[#27272A] bg-[#09090B] p-3 text-xs leading-relaxed text-zinc-200">
                      {t.message}
                    </p>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={replyDrafts[t.id] ?? t.adminReply ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                        placeholder="Kullanıcıya yanıt yaz..."
                        className="min-w-0 flex-1 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleUpdateTicket(t, 'in_progress')}
                          className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
                        >
                          İnceleniyor
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateTicket(t, 'resolved')}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-emerald-500"
                        >
                          <Send className="h-3 w-3" />
                          Yanıtla & Çöz
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: DYNAMIC INVITE CODES                                     */}
          {/* =============================================================== */}
          {subTab === 'invites' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateInvite}
                className="card-surface grid gap-2.5 rounded-2xl p-4 sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  placeholder="Yeni kod (örn: VIP2027)"
                  className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 font-mono text-xs uppercase text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                />
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Açıklama (örn: Arkadaşlar)"
                  className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  value={newMaxUses}
                  onChange={(e) => setNewMaxUses(e.target.value)}
                  placeholder="Limit (boş = sınırsız)"
                  className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 font-mono text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={creatingInvite}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF4D00] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#FF621F]"
                >
                  <Plus className="h-4 w-4" />
                  Kod Oluştur
                </button>
              </form>

              <div className="space-y-2">
                {data.invites.map((inv) => (
                  <div
                    key={inv.code}
                    className="card-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-white">
                          {inv.code}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            inv.isActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          {inv.isActive ? 'AKTİF' : 'PASİF'}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                        Kullanım: {inv.usedCount} / {inv.maxUses ?? '∞'}
                        {inv.label ? ` • ${inv.label}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copyCode(inv.code)}
                        className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-400 hover:text-white"
                        title="Kodu kopyala"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleInvite(inv.code, inv.isActive)}
                        className="rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-[#FF4D00]"
                      >
                        {inv.isActive ? 'Pasif Yap' : 'Aktif Yap'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteInvite(inv.code)}
                        className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: SECURITY AUDIT LOGS & BRUTE-FORCE LOCKOUTS               */}
          {/* =============================================================== */}
          {subTab === 'security' && (
            <div className="space-y-4">
              {/* Active Lockouts */}
              <div className="card-surface space-y-2.5 rounded-2xl p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Aktif Brute-Force Kilitleri ({data.lockouts.length})
                </h3>
                {data.lockouts.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Şu anda kilitli IP veya hesap bulunmuyor.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.lockouts.map((l) => (
                      <div
                        key={l.key}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2"
                      >
                        <div className="min-w-0 font-mono text-xs">
                          <div className="truncate font-bold text-rose-200">{l.key}</div>
                          <div className="text-[10px] text-rose-300/80">
                            {l.failCount} hata · Bitiş:{' '}
                            {new Date(l.lockedUntil).toLocaleTimeString('tr-TR')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleClearLockout(l.key)}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-zinc-800"
                        >
                          <Unlock className="h-3 w-3 text-emerald-400" />
                          Kilidi Aç
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Audit Log */}
              <div className="card-surface space-y-2.5 rounded-2xl p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Son Güvenlik Olayları ({data.events.length})
                </h3>
                <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                  {data.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-col gap-1 rounded-xl border border-[#27272A] bg-[#09090B] p-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              EVENT_BADGE[ev.eventType] || 'bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            {ev.eventType}
                          </span>
                          {ev.identifier && (
                            <span className="truncate font-mono text-xs text-white">
                              {ev.identifier}
                            </span>
                          )}
                        </div>
                        {ev.details && (
                          <p className="mt-0.5 break-words text-[11px] text-zinc-400">
                            {ev.details}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 font-mono text-[10px] text-zinc-500 sm:text-right">
                        <div>{ev.ip}</div>
                        <div>{new Date(ev.createdAt).toLocaleString('tr-TR')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
