import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  exportBackupJSON,
  importBackupJSON,
  initializeDatabase,
  resetDatabaseToStarter,
} from './db/db';
import type { NavTab } from './types';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useStats } from './hooks/useStats';
import {
  ApiError,
  clearStoredSession,
  connectLiveEvents,
  fetchCurrentUser,
  fetchNotifications,
  getLastUserId,
  loadStoredSession,
  markNotificationsRead,
  pullCloudSnapshot,
  pushCloudSnapshot,
  saveStoredSession,
  showBrowserNotification,
  type AppNotification,
  type AuthSession,
  type AuthUser,
  type ChatMessage,
  type SyncState,
} from './utils/api';
import { AuthScreen } from './components/auth/AuthScreen';
import { ProfileSetup } from './components/auth/ProfileSetup';
import { AppShell } from './components/layout/AppShell';
import { Dashboard } from './components/dashboard/Dashboard';
import { ReviewSession } from './components/review/ReviewSession';
import { QuizArena } from './components/quiz/QuizArena';
import { ContextStudio } from './components/context/ContextStudio';
import { ShadowingLab } from './components/shadowing/ShadowingLab';
import { VocabVault } from './components/vocab/VocabVault';
import { NotesStudio } from './components/notes/NotesStudio';
import { SocialHub } from './components/social/SocialHub';
import { SteamProfile } from './components/profile/SteamProfile';
import { AdminPanel } from './components/admin/AdminPanel';
import { Settings } from './components/settings/Settings';
import { I18nProvider } from './utils/i18n';
import { ThemeProvider } from './utils/theme';

const VALID_TABS: NavTab[] = [
  'dashboard',
  'review',
  'quiz',
  'context',
  'shadowing',
  'vocab',
  'notes',
  'social',
  'profile',
  'admin',
  'settings',
];

function getInitialTabFromURL(): NavTab {
  if (typeof window === 'undefined') return 'dashboard';
  const param = new URLSearchParams(window.location.search).get('tab') as NavTab | null;
  if (param && VALID_TABS.includes(param)) return param;
  return 'dashboard';
}

const AppContent: React.FC = () => {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>(getInitialTabFromURL);
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');

  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());
  const [syncState, setSyncState] = useState<SyncState>('idle');

  // Live Notifications & SSE Chat state
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [incomingChatMessage, setIncomingChatMessage] = useState<ChatMessage | null>(null);
  const [deletedChatMessageId, setDeletedChatMessageId] = useState<string | null>(null);
  const [friendsRefreshTick, setFriendsRefreshTick] = useState(0);
  const [feedRefreshTick, setFeedRefreshTick] = useState(0);

  const isOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  const stats = useStats();

  const suppressAutoSyncRef = useRef(false);
  const lastDigestRef = useRef<string>('');

  useEffect(() => {
    initializeDatabase()
      .then(() => setDbReady(true))
      .catch((err) => {
        setDbError(
          err instanceof Error
            ? err.message
            : 'Yerel IndexedDB veritabanı başlatılamadı.'
        );
      });
  }, []);

  const handleLogout = useCallback(() => {
    clearStoredSession();
    setSession(null);
    setNotifications([]);
    setUnreadNotifs(0);
    setSyncState('idle');
  }, []);

  const handleAccountDeleted = useCallback(async () => {
    await resetDatabaseToStarter();
    handleLogout();
  }, [handleLogout]);

  const syncPushNow = useCallback(
    async (activeSession: AuthSession) => {
      if (!navigator.onLine) {
        setSyncState('offline');
        return;
      }
      setSyncState('syncing');
      try {
        const backup = await exportBackupJSON();
        const res = await pushCloudSnapshot(activeSession.token, backup);
        const updatedSession: AuthSession = {
          ...activeSession,
          lastSyncedAt: res.updatedAt,
        };
        saveStoredSession(updatedSession);
        setSession(updatedSession);
        setSyncState('synced');
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
          return;
        }
        setSyncState('error');
      }
    },
    [handleLogout]
  );

  // Verify existing session, load notifications & pull newer cloud snapshot on startup
  useEffect(() => {
    if (!dbReady || !session) return;
    if (!isOnline) {
      setSyncState('offline');
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const [me, notifRes] = await Promise.all([
          fetchCurrentUser(session.token),
          fetchNotifications(session.token).catch(() => ({ unreadCount: 0, items: [] })),
        ]);
        if (cancelled) return;

        setNotifications(notifRes.items);
        setUnreadNotifs(notifRes.unreadCount);

        const refreshedSession: AuthSession = {
          token: session.token,
          user: me.user,
          lastSyncedAt: session.lastSyncedAt,
        };
        saveStoredSession(refreshedSession);
        setSession(refreshedSession);

        if (
          me.hasSnapshot &&
          me.snapshotUpdatedAt &&
          (!session.lastSyncedAt || me.snapshotUpdatedAt > session.lastSyncedAt)
        ) {
          setSyncState('syncing');
          const cloud = await pullCloudSnapshot(session.token);
          if (!cancelled && cloud.snapshot) {
            suppressAutoSyncRef.current = true;
            await importBackupJSON(JSON.stringify(cloud.snapshot), 'replace');
            const updated: AuthSession = {
              token: session.token,
              user: me.user,
              lastSyncedAt: cloud.updatedAt,
            };
            saveStoredSession(updated);
            setSession(updated);
            setSyncState('synced');
            window.setTimeout(() => {
              suppressAutoSyncRef.current = false;
            }, 1500);
          }
        } else {
          setSyncState('synced');
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
        } else {
          setSyncState('offline');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbReady, isOnline, session?.token]);

  // Real-time Server-Sent Events (SSE) for instant English Chat & Notifications
  useEffect(() => {
    if (!session || !isOnline || !session.user.profileCompleted) return;

    const disconnect = connectLiveEvents(session.token, {
      onNotification(notif) {
        setNotifications((prev) =>
          prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 40)
        );
        setUnreadNotifs((c) => c + 1);
        showBrowserNotification(notif.title, notif.body);
      },
      onChatMessage(msg) {
        setIncomingChatMessage(msg);
      },
      onChatMessageDeleted(payload) {
        setDeletedChatMessageId(payload.id);
      },
      onFriendsUpdated() {
        setFriendsRefreshTick((t) => t + 1);
      },
      onFeedUpdated() {
        setFeedRefreshTick((t) => t + 1);
      },
    });

    return disconnect;
  }, [session?.token, session?.user.profileCompleted, isOnline]);

  // Debounced auto-sync whenever local IndexedDB data changes (Cards, Reviews, Notes, Mistakes!)
  const activityDigest = stats
    ? `${stats.totalCards}:${stats.reviewsTodayCount}:${stats.practiceTodayCount}:${stats.quizMistakesCount}:${stats.notesCount}:${stats.notesLatestUpdatedAt}:${stats.deckSummaries.length}:${stats.settings.dailyGoal}:${stats.settings.ttsRate}:${stats.settings.streakCount}`
    : '';

  useEffect(() => {
    if (!dbReady || !session || !activityDigest) return;
    if (lastDigestRef.current === '') {
      lastDigestRef.current = activityDigest;
      return;
    }
    if (lastDigestRef.current === activityDigest) return;
    lastDigestRef.current = activityDigest;

    if (suppressAutoSyncRef.current) return;
    if (!isOnline) {
      setSyncState('offline');
      return;
    }

    const timer = window.setTimeout(() => {
      void syncPushNow(session);
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [activityDigest, dbReady, isOnline, session, syncPushNow]);

  const handleAuthenticated = async ({
    token,
    user,
    isNewRegistration,
  }: {
    token: string;
    user: AuthUser;
    isNewRegistration: boolean;
  }) => {
    const previousUserId = getLastUserId();
    const switchedAccount = Boolean(previousUserId && previousUserId !== user.id);

    suppressAutoSyncRef.current = true;
    try {
      if (isNewRegistration) {
        if (switchedAccount) {
          await resetDatabaseToStarter();
        }
        const backup = await exportBackupJSON();
        const res = await pushCloudSnapshot(token, backup);
        const nextSession: AuthSession = { token, user, lastSyncedAt: res.updatedAt };
        saveStoredSession(nextSession);
        setSession(nextSession);
        setSyncState('synced');
      } else {
        const cloud = await pullCloudSnapshot(token);
        if (cloud.snapshot) {
          await importBackupJSON(JSON.stringify(cloud.snapshot), 'replace');
          const nextSession: AuthSession = { token, user, lastSyncedAt: cloud.updatedAt };
          saveStoredSession(nextSession);
          setSession(nextSession);
          setSyncState('synced');
        } else {
          if (switchedAccount) {
            await resetDatabaseToStarter();
          }
          const backup = await exportBackupJSON();
          const res = await pushCloudSnapshot(token, backup);
          const nextSession: AuthSession = { token, user, lastSyncedAt: res.updatedAt };
          saveStoredSession(nextSession);
          setSession(nextSession);
          setSyncState('synced');
        }
      }
    } finally {
      window.setTimeout(() => {
        suppressAutoSyncRef.current = false;
      }, 1500);
    }
  };

  const handleProfileUpdated = (updatedUser: AuthUser) => {
    if (!session) return;
    const next: AuthSession = { ...session, user: updatedUser };
    saveStoredSession(next);
    setSession(next);
  };

  const handleMarkAllNotifsRead = async () => {
    if (!session) return;
    setUnreadNotifs(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await markNotificationsRead(session.token);
    } catch {
      // ignore offline
    }
  };

  const handleStartDeckReview = (deckId: string) => {
    setSelectedDeckId(deckId);
    setActiveTab('review');
  };

  if (dbError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090B] p-6 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-[#18181B] p-6">
          <h1 className="text-lg font-bold text-white">Veritabanı Hatası</h1>
          <p className="mt-2 text-sm text-zinc-400">{dbError}</p>
        </div>
      </div>
    );
  }

  if (!dbReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#09090B]">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#27272A] bg-[#18181B]">
          <span className="font-mono text-base font-extrabold text-white">
            L<span className="text-[#FF4D00]">C</span>
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#FF4D00]" />
          <span>Yerel veritabanı hazırlanıyor...</span>
        </div>
      </div>
    );
  }

  // 1. Mandatory Invite-Only Auth Gate
  if (!session) {
    return <AuthScreen isOnline={isOnline} onAuthenticated={handleAuthenticated} />;
  }

  // 2. Post-Registration Profile Creation Gate (Name + Avatar + Level)
  if (!session.user.profileCompleted) {
    return (
      <ProfileSetup
        token={session.token}
        user={session.user}
        onCompleted={handleProfileUpdated}
      />
    );
  }

  if (!stats) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#09090B]">
        <Loader2 className="h-5 w-5 animate-spin text-[#FF4D00]" />
      </div>
    );
  }

  const isAdmin = session.user.role === 'admin';

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      isOnline={isOnline}
      pwa={pwa}
      dueCount={stats.dueTodayCount}
      mistakeCount={stats.quizMistakesCount}
      notesCount={stats.notesCount}
      streak={stats.activeStreak}
      user={session.user}
      syncState={syncState}
      notifications={notifications}
      unreadNotifs={unreadNotifs}
      onMarkAllNotifsRead={() => void handleMarkAllNotifsRead()}
      onManualSync={() => void syncPushNow(session)}
      onLogout={handleLogout}
    >
      {activeTab === 'dashboard' && (
        <Dashboard
          stats={stats}
          pwa={pwa}
          onNavigate={setActiveTab}
          onStartDeckReview={handleStartDeckReview}
        />
      )}

      {activeTab === 'review' && (
        <ReviewSession
          selectedDeckId={selectedDeckId}
          onSelectDeck={setSelectedDeckId}
          settings={stats.settings}
        />
      )}

      {activeTab === 'quiz' && (
        <QuizArena
          ttsRate={stats.settings.ttsRate}
          ttsVoiceName={stats.settings.ttsVoiceName}
        />
      )}

      {activeTab === 'context' && (
        <ContextStudio
          isOnline={isOnline}
          ttsRate={stats.settings.ttsRate}
          ttsVoiceName={stats.settings.ttsVoiceName}
        />
      )}

      {activeTab === 'shadowing' && (
        <ShadowingLab
          defaultRate={stats.settings.ttsRate}
          voiceName={stats.settings.ttsVoiceName}
        />
      )}

      {activeTab === 'vocab' && (
        <VocabVault
          ttsRate={stats.settings.ttsRate}
          ttsVoiceName={stats.settings.ttsVoiceName}
          onStartDeckReview={handleStartDeckReview}
        />
      )}

      {activeTab === 'notes' && (
        <NotesStudio
          ttsRate={stats.settings.ttsRate}
          ttsVoiceName={stats.settings.ttsVoiceName}
        />
      )}

      {activeTab === 'social' && (
        <SocialHub
          token={session.token}
          currentUser={session.user}
          isOnline={isOnline}
          ttsRate={stats.settings.ttsRate}
          ttsVoiceName={stats.settings.ttsVoiceName}
          incomingChatMessage={incomingChatMessage}
          deletedChatMessageId={deletedChatMessageId}
          friendsRefreshTick={friendsRefreshTick}
          feedRefreshTick={feedRefreshTick}
        />
      )}

      {activeTab === 'profile' && (
        <SteamProfile
          token={session.token}
          user={session.user}
          stats={stats}
          onProfileUpdated={handleProfileUpdated}
        />
      )}

      {activeTab === 'admin' && isAdmin && (
        <AdminPanel token={session.token} currentUserId={session.user.id} />
      )}

      {activeTab === 'settings' && (
        <Settings
          settings={stats.settings}
          pwa={pwa}
          totalCards={stats.totalCards}
          totalDecks={stats.deckSummaries.length}
          session={session}
          syncState={syncState}
          onManualSync={() => void syncPushNow(session)}
          onProfileUpdated={handleProfileUpdated}
          onTokenRotated={(newToken) => {
            const updated: AuthSession = { ...session, token: newToken };
            saveStoredSession(updated);
            setSession(updated);
          }}
          onAccountDeleted={handleAccountDeleted}
          onOpenAdmin={isAdmin ? () => setActiveTab('admin') : undefined}
          onLogout={handleLogout}
        />
      )}
    </AppShell>
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  </ThemeProvider>
);

export default App;
