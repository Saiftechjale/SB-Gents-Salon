import React, { useMemo, useState } from 'react';
import { Bell, BellRing, CheckCheck, X } from 'lucide-react';
import type { NotificationItem, UserRole } from '../types/salon';
import { apiFetch } from '../lib/api';
import {
  ensureWebPushSubscribed,
  getNotificationPermissionState,
  type PushPermissionState,
} from '../lib/alerts';

interface RoleAlertsButtonProps {
  notifications: NotificationItem[];
  targetRole: 'OWNER' | 'RECEPTION' | 'STAFF';
  staffPhone?: string;
  onRefresh: () => Promise<void>;
}

export const RoleAlertsButton: React.FC<RoleAlertsButtonProps> = ({
  notifications,
  targetRole,
  staffPhone,
  onRefresh,
}) => {
  const [open, setOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [pushPerm, setPushPerm] = useState<PushPermissionState>(() => getNotificationPermissionState());
  const [enablingPush, setEnablingPush] = useState(false);

  const scopedAlerts = useMemo(() => {
    const cleanPhone = (staffPhone || '').replace(/\D/g, '').slice(-10);
    return (notifications || [])
      .filter((n) => {
        const txt = `${n.title || ''} ${n.message || ''}`.toLowerCase();
        if (txt.includes('naya customer register') || txt.includes('account banaya hai')) {
          return false;
        }
        if (targetRole === 'STAFF') {
          if (n.recipient_role !== 'STAFF') return false;
          const nPhone = (n.recipient_phone || '').replace(/\D/g, '').slice(-10);
          return !cleanPhone || !nPhone || nPhone === cleanPhone;
        }
        return n.recipient_role === 'OWNER' || n.recipient_role === 'RECEPTION';
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 10);
  }, [notifications, targetRole, staffPhone]);

  const unreadCount = scopedAlerts.filter((n) => !n.is_read).length;

  const handleEnableBackgroundPush = async () => {
    setEnablingPush(true);
    try {
      const res = await ensureWebPushSubscribed({
        phone: staffPhone,
        promptIfDefault: true,
      });
      setPushPerm(res.permission);
    } finally {
      setEnablingPush(false);
    }
  };

  const handleMarkAllRead = async () => {
    setClearing(true);
    try {
      const rolePayload: UserRole = targetRole === 'STAFF' ? 'STAFF' : 'OWNER';
      await apiFetch('/api/notifications/mark-read', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: rolePayload,
          phone: targetRole === 'STAFF' && staffPhone ? staffPhone : undefined,
        }),
      });
      await onRefresh();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setPushPerm(getNotificationPermissionState());
          setOpen((v) => !v);
        }}
        aria-label="Notifications"
        className="relative w-8 h-8 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shadow-sm"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : pushPerm === 'default' ? (
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />
        ) : null}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-[#141028] dark:text-white">
                  Live Alerts
                </span>
                {pushPerm === 'granted' && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold">
                    PUSH ON
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={clearing}
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-bold text-[#6C3BF5] flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{clearing ? '...' : 'Clear'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {pushPerm !== 'granted' && pushPerm !== 'unsupported' && (
              <div className="px-3.5 py-2.5 bg-[#F3EFFF] dark:bg-purple-950/40 border-b border-purple-200/70 dark:border-purple-800/50 flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold text-[#5B21B6] dark:text-purple-200 leading-tight">
                  {pushPerm === 'denied'
                    ? 'Browser settings me Notification Allow karein'
                    : 'App band hone par bhi popup alert paayein'}
                </div>
                {pushPerm === 'default' && (
                  <button
                    type="button"
                    disabled={enablingPush}
                    onClick={handleEnableBackgroundPush}
                    className="px-2.5 py-1.5 rounded-lg bg-[#6C3BF5] text-white text-[10px] font-extrabold flex items-center gap-1 shrink-0"
                  >
                    <BellRing className="w-3 h-3" />
                    <span>{enablingPush ? '...' : 'ON Karein'}</span>
                  </button>
                )}
              </div>
            )}

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {scopedAlerts.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Abhi koi naya alert nahi hai.
                </div>
              ) : (
                scopedAlerts.map((n) => (
                  <div
                    key={n.id}
                    className={`px-3.5 py-2.5 space-y-0.5 ${
                      !n.is_read ? 'bg-[#F3EFFF]/60 dark:bg-purple-950/30' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#141028] dark:text-white truncate">
                        {n.title}
                      </span>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-[#6C3BF5] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {n.message}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
