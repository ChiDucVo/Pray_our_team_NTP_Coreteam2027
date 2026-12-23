import React, { useState } from 'react';
import { Bell, CheckCheck, Layers, UserCheck, Users, X } from 'lucide-react';
import { formatRelativeTime } from '../utils/text.js';

export default function NotificationDrawer({
  open,
  onClose,
  notifications,
  unreadCounts,
  onMarkRead,
  onOpenPost,
}) {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'personal' | 'group'

  if (!open) return null;

  const safeNotifs = notifications || { all: [], personal: [], group: [] };
  const safeCounts = unreadCounts || { all: 0, personal: 0, group: 0 };

  const list =
    activeTab === 'personal'
      ? safeNotifs.personal || []
      : activeTab === 'group'
      ? safeNotifs.group || []
      : safeNotifs.all || [];

  const unreadTabCount =
    activeTab === 'personal'
      ? safeCounts.personal || 0
      : activeTab === 'group'
      ? safeCounts.group || 0
      : safeCounts.all || 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thông báo"
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]"
    >
      <div className="card-sanctuary flex h-full w-full max-w-md flex-col rounded-none border-l sm:rounded-l-3xl">
        <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--rose-tint)] text-[var(--rose-primary)]">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">Thông báo</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Chỉ hiển thị hoạt động từ thành viên khác
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            className="min-h-[40px] min-w-[40px] rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3 tabs: Tất cả | Cá nhân | Cả nhóm (Mục 13) */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-[var(--border-soft)] bg-[var(--bg-soft)] p-2.5">
          {[
            { id: 'all', label: 'Tất cả', icon: Layers, count: safeCounts.all || 0 },
            { id: 'personal', label: 'Cá nhân', icon: UserCheck, count: safeCounts.personal || 0 },
            { id: 'group', label: 'Cả nhóm', icon: Users, count: safeCounts.group || 0 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                  active ? 'tab-active-tint font-bold' : 'tab-inactive'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {tab.count > 0 && (
                  <span className="tab-active-rose rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-4 py-2.5 text-xs">
          <span className="text-[var(--text-secondary)]">
            {activeTab === 'personal'
              ? 'Hiệp ý, bình luận & khích lệ dành cho bạn'
              : activeTab === 'group'
              ? 'Chia sẻ mới, điểm danh & Lời Chúa nhóm'
              : 'Tất cả thông báo chưa đọc & gần đây'}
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

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {list.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-2 text-3xl">🌸</div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Chưa có thông báo nào ở mục này
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Khi có thành viên khác gửi bài, hiệp ý, điểm danh hay gửi lời khích lệ, thông báo sẽ hiện tại đây.
              </p>
            </div>
          ) : (
            list.map((item) => (
              <button
                key={item.notifId}
                type="button"
                onClick={() => {
                  if (!item.isRead) onMarkRead(item.category || 'all', item.notifId);
                  onOpenPost(item.refLetterId, item);
                }}
                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                  item.isRead
                    ? 'border-[var(--border-soft)] bg-[var(--bg-main)] opacity-85 hover:opacity-100'
                    : item.category === 'personal'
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
                  {item.refLetterId
                    ? ' • Nhấn để mở bài →'
                    : item.entityType === 'checkin' ||
                      item.type === 'member_checkin' ||
                      item.entityType === 'devotion' ||
                      item.type === 'daily_devotion'
                    ? ' • Nhấn để xem →'
                    : ''}
                </p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
