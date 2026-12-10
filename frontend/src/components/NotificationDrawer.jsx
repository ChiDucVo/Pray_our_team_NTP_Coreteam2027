import React, { useState } from 'react';
import { Bell, CheckCheck, Users, UserCheck, X } from 'lucide-react';
import { formatRelativeTime } from '../utils/text.js';
import { formatBadgeCount } from '../utils/unreadBadges.js';

export default function NotificationDrawer({
  open,
  onClose,
  notifications,
  unreadCounts,
  onMarkRead,
  onOpenLetter,
}) {
  const [activeTab, setActiveTab] = useState('personal');

  if (!open) return null;

  const list = activeTab === 'personal' ? notifications.personal : notifications.group;
  const unreadTabCount =
    activeTab === 'personal' ? unreadCounts.personal : unreadCounts.group;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]">
      <div className="card-sanctuary flex h-full w-full max-w-md flex-col rounded-none border-l sm:rounded-l-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--rose-tint)] text-[var(--rose-primary)]">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">Thông báo</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Cập nhật cầu nguyện & khích lệ trong team
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Two required tabs: Cá nhân & Cả nhóm */}
        <div className="grid grid-cols-2 gap-2 border-b border-[var(--border-soft)] bg-[var(--bg-soft)] p-3">
          <button
            type="button"
            onClick={() => setActiveTab('personal')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
              activeTab === 'personal'
                ? 'bg-[var(--bg-card)] text-[var(--personal-accent)] shadow-sm ring-1 ring-[var(--personal-border)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card)]/60'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Cá nhân</span>
            {unreadCounts.personal > 0 && (
              <span className="rounded-full bg-[var(--personal-accent)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {formatBadgeCount(unreadCounts.personal)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('group')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
              activeTab === 'group'
                ? 'bg-[var(--bg-card)] text-[var(--rose-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card)]/60'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Cả nhóm</span>
            {unreadCounts.group > 0 && (
              <span className="rounded-full bg-[var(--rose-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {formatBadgeCount(unreadCounts.group)}
              </span>
            )}
          </button>
        </div>

        {/* Sub-bar mark all read */}
        <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-5 py-2.5 text-xs">
          <span className="text-[var(--text-secondary)]">
            {activeTab === 'personal'
              ? 'Lời cầu nguyện & khích lệ gửi riêng cho bạn'
              : 'Thư nan đề mới, điểm danh & tin vui của team'}
          </span>
          {unreadTabCount > 0 && (
            <button
              type="button"
              onClick={() => onMarkRead(activeTab)}
              className="flex shrink-0 items-center gap-1 font-semibold text-[var(--rose-primary)] hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Đọc hết
            </button>
          )}
        </div>

        {/* Notification List */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {list.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-2 text-3xl">🌸</div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Chưa có thông báo nào ở mục này
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Khi có lời cầu nguyện, thả icon khích lệ hay thư mới, thông báo sẽ hiện tại đây.
              </p>
            </div>
          ) : (
            list.map((item) => (
              <button
                key={item.notifId}
                type="button"
                onClick={() => {
                  if (!item.isRead) onMarkRead(activeTab, item.notifId);
                  if (item.refLetterId) onOpenLetter(item.refLetterId);
                }}
                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                  item.isRead
                    ? 'border-[var(--border-soft)] bg-[var(--bg-main)] opacity-85 hover:opacity-100'
                    : activeTab === 'personal'
                    ? 'border-[var(--personal-border)] bg-[var(--personal-bg)] shadow-sm'
                    : 'border-[var(--border-strong)] bg-[var(--rose-tint)] shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--text-primary)]">{item.title}</p>
                  {!item.isRead && (
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--rose-primary)]" />
                  )}
                </div>
                {item.body && (
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.body}
                  </p>
                )}
                <p className="mt-2 text-[10px] font-medium text-[var(--text-muted)]">
                  {formatRelativeTime(item.createdAt)}
                  {item.refLetterId ? ' • Nhấn để xem thư →' : ''}
                </p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
