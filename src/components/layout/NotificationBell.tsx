import React, { useState } from 'react';
import { Bell, CheckCheck, X, BellRing, MessageSquare, UserPlus, Sparkles } from 'lucide-react';
import type { AppNotification } from '../../utils/api';
import { UserAvatar } from '../common/UserAvatar';

interface NotificationBellProps {
  unreadCount: number;
  items: AppNotification[];
  onMarkAllRead: () => void;
  onOpenSocial: () => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  unreadCount,
  items,
  onMarkAllRead,
  onOpenSocial,
}) => {
  const [open, setOpen] = useState(false);
  const [permState, setPermState] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const handleRequestBrowserPerm = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setPermState(res);
    } catch {
      // ignore
    }
  };

  const handleOpen = () => {
    setOpen((v) => !v);
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Bildirimler"
        title="Bildirimler"
        onClick={handleOpen}
        className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
          open
            ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-[#FF4D00]'
            : 'border-[#27272A] bg-[#18181B] text-zinc-300 hover:border-zinc-500 hover:text-white'
        }`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF4D00] px-1 font-mono text-[9px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="animate-slide-up fixed inset-x-3 top-14 z-50 mx-auto max-w-sm overflow-hidden rounded-2xl border border-[#27272A] bg-[#18181B] shadow-2xl shadow-black/70 sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-80">
            <div className="flex items-center justify-between border-b border-[#27272A] px-3.5 py-2.5">
              <span className="text-xs font-bold text-white">
                Bildirimler {unreadCount > 0 ? `(${unreadCount})` : ''}
              </span>
              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-[#FF4D00] hover:bg-[#FF4D00]/10"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Tümünü Oku
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded p-1 text-zinc-500 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {permState === 'default' && (
              <div className="flex items-center justify-between gap-2 border-b border-[#27272A] bg-[#FF4D00]/10 px-3.5 py-2">
                <span className="text-[11px] text-zinc-200">
                  Cihaz bildirimlerini aç?
                </span>
                <button
                  type="button"
                  onClick={() => void handleRequestBrowserPerm()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FF4D00] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#FF621F]"
                >
                  <BellRing className="h-3 w-3" />
                  İzin Ver
                </button>
              </div>
            )}

            <div className="max-h-80 divide-y divide-[#27272A]/70 overflow-y-auto">
              {items.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-zinc-500">
                  Henüz bildirimin yok. Arkadaş ekleyip İngilizce sohbete katılabilirsin!
                </div>
              ) : (
                items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenSocial();
                    }}
                    className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition hover:bg-[#222226] ${
                      !n.isRead ? 'bg-[#FF4D00]/5' : ''
                    }`}
                  >
                    {n.fromAvatar ? (
                      <UserAvatar
                        avatar={n.fromAvatar}
                        name={n.fromDisplayName || 'User'}
                        size="sm"
                      />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-[#FF4D00]">
                        {n.type === 'chat_message' ? (
                          <MessageSquare className="h-4 w-4" />
                        ) : n.type === 'friend_request' ? (
                          <UserPlus className="h-4 w-4" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-white">{n.title}</span>
                        {!n.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF4D00]" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">{n.body}</p>
                      <span className="mt-1 block font-mono text-[9.5px] text-zinc-600">
                        {new Date(n.createdAt).toLocaleTimeString('tr-TR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
