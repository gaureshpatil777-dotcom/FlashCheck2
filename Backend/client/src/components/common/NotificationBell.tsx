import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { SOCKET_EVENTS, type NotificationDTO } from '@flashcheck/shared';
import { useSocket } from '../../contexts/SocketContext';
import { apiFetch } from '../../services/api';

interface NotificationsResponse {
  unreadCount: number;
  notifications: NotificationDTO[];
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const { socket } = useSocket();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<NotificationsResponse>('/api/notifications'),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!socket) return;
    const onNew = () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };
    socket.on(SOCKET_EVENTS.NOTIFICATION_NEW, onNew);
    return () => {
      socket.off(SOCKET_EVENTS.NOTIFICATION_NEW, onNew);
    };
  }, [socket, queryClient]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/api/notifications/read-all', { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unreadCount = data?.unreadCount ?? 0;
  const items = data?.notifications ?? [];

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        aria-label="Notifications"
        onClick={() => setOpen((prev) => !prev)}
        className="relative w-10 h-10 rounded-lg bg-surface-container-low border border-outline-variant/20 hover:bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-all active:scale-95"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-secondary ring-2 ring-surface-container-low" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-surface-container-low/95 backdrop-blur-md border border-outline-variant/30 shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/20">
            <div className="flex items-center gap-2">
              <span className="font-headline-sm text-sm text-on-surface">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono-badge text-mono-badge">
                  {unreadCount} NEW
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/15">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center font-body-sm text-body-sm text-on-surface-variant">
                No notifications yet.
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.isRead) markReadMutation.mutate(n.id);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-surface-container/60 transition-colors ${
                    n.isRead ? 'opacity-70' : 'bg-primary-container/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label-lg text-sm text-on-surface">{n.title}</span>
                    {!n.isRead && <span className="w-2 h-2 rounded-full bg-secondary shrink-0" />}
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">{n.message}</p>
                  <span className="font-mono-data text-[11px] text-outline mt-1 block tabular-nums">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
