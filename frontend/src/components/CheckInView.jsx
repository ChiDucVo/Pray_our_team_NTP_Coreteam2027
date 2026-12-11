import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, Check, Hand, RefreshCw } from 'lucide-react';
import {
  formatDateVN,
  formatRelativeTime,
  formatTimeHM,
  getLast7DateKeys,
  sliceGraphemes,
} from '../utils/text.js';

const MOODS = ['🌸 Bình an', '✨ Biết ơn', '💪 Cần thêm sức', '🙏 Đang cầu nguyện', '🌧️ Hơi mệt mỏi'];

function buildDateKeys(daysCount, todayKey) {
  const keys = [];
  const [y, m, d] = String(todayKey || '').split('-').map(Number);
  if (!y || !m || !d) return getLast7DateKeys();
  const base = new Date(Date.UTC(y, m - 1, d));
  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const dt = new Date(base.getTime() - i * 86400000);
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    keys.push({
      dateKey: `${yy}-${mm}-${dd}`,
      label: dt.toLocaleDateString('vi-VN', { weekday: 'short', timeZone: 'UTC' }),
      dayNum: dd,
      shortDate: `${dd}/${mm}`,
    });
  }
  return keys;
}

export default function CheckInView({ state, onManualCheckIn, checkInMutation = null, onRetryMutation }) {
  const { user, members = [], checkIns = [], todayKey } = state;
  const myToday = useMemo(
    () => checkIns.find((c) => c.userId === user.userId && c.dateKey === todayKey),
    [checkIns, user.userId, todayKey]
  );

  const [mood, setMood] = useState(myToday?.mood || MOODS[0]);
  const [note, setNote] = useState(myToday?.note || '');
  const [dirty, setDirty] = useState(false);
  const [rangeDays, setRangeDays] = useState(7);
  const [filterDateKey, setFilterDateKey] = useState('');

  useEffect(() => {
    if (!dirty && myToday) {
      setMood(myToday.mood || MOODS[0]);
      setNote(myToday.note || '');
    }
  }, [myToday?.mood, myToday?.note, myToday?.checkedInAt, dirty]);

  const days = useMemo(() => buildDateKeys(rangeDays, todayKey), [rangeDays, todayKey]);
  const checkInLookup = useMemo(() => {
    const map = {};
    for (const ci of checkIns) {
      map[`${ci.userId}_${ci.dateKey}`] = ci;
    }
    return map;
  }, [checkIns]);

  const todayCount = useMemo(
    () => members.filter((m) => Boolean(checkInLookup[`${m.userId}_${todayKey}`])).length,
    [members, checkInLookup, todayKey]
  );

  const availableDates = useMemo(() => {
    const set = new Set(checkIns.map((c) => c.dateKey).filter(Boolean));
    return Array.from(set).sort((a, b) => (a < b ? 1 : -1));
  }, [checkIns]);

  function handleCheckIn(e) {
    e.preventDefault();
    setDirty(false);
    onManualCheckIn(mood, note);
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
            ✋ Điểm Danh & Hiện Diện Core Team
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Cơ chế điểm danh thủ công bằng nút bấm (múi giờ Việt Nam): phản hồi tức thì, đồng bộ tự động đến mọi thành viên đang mở app không cần F5.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--mint-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mint-accent)]">
          Hôm nay: {todayCount}/{members.length} thành viên
        </span>
      </div>

      {/* Personal Manual Check-in Box */}
      <form onSubmit={handleCheckIn} className="card-sanctuary rounded-3xl p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            {myToday ? '✅ Bạn đã điểm danh hôm nay' : '🌸 Điểm danh hôm nay của bạn'}
          </h3>
          {myToday && (
            <span className="text-xs font-medium text-[var(--mint-accent)]">
              Lúc {formatTimeHM(myToday.checkedInAt)} ({formatDateVN(myToday.dateKey)})
            </span>
          )}
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {MOODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMood(m);
                setDirty(true);
              }}
              className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                mood === m
                  ? 'bg-[var(--rose-primary)] text-white shadow-xs'
                  : 'border border-[var(--border-soft)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setDirty(true);
            }}
            maxLength={120}
            placeholder="Nhắn gửi đôi lời cho cả nhóm hôm nay (tùy chọn)..."
            className="min-w-0 flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-4 py-2.5 text-xs outline-none focus:border-[var(--rose-primary)]"
          />
          <button
            type="submit"
            className="btn-rose inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-semibold"
          >
            <Hand className="h-4 w-4" />
            {myToday ? 'Cập nhật tâm trạng hôm nay' : 'Bấm Điểm Danh Ngay'}
          </button>
        </div>
        {checkInMutation && checkInMutation.status !== 'sent' && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
            <RefreshCw
              className={`h-3 w-3 ${
                checkInMutation.status === 'failed' ? 'text-red-500' : 'animate-spin text-[var(--rose-primary)]'
              }`}
            />
            <span>
              {checkInMutation.status === 'failed'
                ? `⚠️ Chưa đồng bộ được: ${checkInMutation.lastError}`
                : checkInMutation.status === 'retrying'
                ? 'Đang thử đồng bộ lại...'
                : 'Đang đồng bộ điểm danh với Core Team ở chế độ nền...'}
            </span>
            {checkInMutation.status === 'failed' && onRetryMutation && (
              <button
                type="button"
                onClick={() => onRetryMutation(checkInMutation.id, null)}
                className="font-semibold text-[var(--rose-primary)] hover:underline"
              >
                Thử lại
              </button>
            )}
          </div>
        )}
        {myToday && (
          <p className="mt-2 text-[11px] text-[var(--text-muted)]">
            💡 Cập nhật tâm trạng/lời nhắn trong ngày sẽ cập nhật trên cùng bản ghi hôm nay, không tạo điểm danh trùng hay spam thông báo.
          </p>
        )}
      </form>

      {/* Mobile Today Cards (<640px) */}
      <div className="space-y-2.5 sm:hidden">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-[var(--text-primary)]">
            Hiện diện ngày {formatDateVN(filterDateKey || todayKey)}
          </h3>
          <select
            value={filterDateKey}
            onChange={(e) => setFilterDateKey(e.target.value)}
            aria-label="Chọn ngày xem điểm danh"
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
          >
            <option value="">Hôm nay ({formatDateVN(todayKey)})</option>
            {availableDates
              .filter((dk) => dk !== todayKey)
              .slice(0, 30)
              .map((dk) => (
                <option key={dk} value={dk}>
                  {formatDateVN(dk)}
                </option>
              ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {members.map((m) => {
            const targetKey = filterDateKey || todayKey;
            const ci = checkInLookup[`${m.userId}_${targetKey}`];
            return (
              <div
                key={m.userId}
                className="card-sanctuary flex min-w-0 items-center justify-between gap-2.5 rounded-2xl p-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: m.avatarColor || '#D66885' }}
                  >
                    {sliceGraphemes(m.displayName || '🌸', 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {m.displayName}
                    </p>
                    <p className="truncate text-[10px] text-[var(--text-muted)]">
                      {ci?.note ? `“${ci.note}”` : `Hoạt động: ${formatRelativeTime(m.lastSeenAt)}`}
                    </p>
                  </div>
                </div>
                {ci ? (
                  <span className="shrink-0 rounded-full bg-[var(--mint-bg)] px-2.5 py-1 text-[10px] font-semibold text-[var(--mint-accent)]">
                    {ci.mood} • {formatTimeHM(ci.checkedInAt)}
                  </span>
                ) : (
                  <span className="shrink-0 text-[10px] text-[var(--text-muted)]">Chưa điểm danh</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Multi-Day Presence Matrix Table */}
      <div className="card-sanctuary overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] bg-[var(--bg-soft)] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 shrink-0 text-[var(--rose-primary)]" />
            <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
              Nhịp đồng hành {rangeDays} ngày gần đây ({members.length} thành viên)
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
                  rangeDays === d
                    ? 'bg-[var(--rose-primary)] text-white'
                    : 'border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
                }`}
              >
                {d} ngày
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto p-3 sm:p-4">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-soft)] text-[var(--text-muted)]">
                <th className="pb-2.5 pr-3 font-semibold">Thành viên</th>
                <th className="pb-2.5 pr-3 font-semibold">
                  {filterDateKey ? formatDateVN(filterDateKey) : 'Hôm nay'}
                </th>
                {days.map((d) => (
                  <th key={d.dateKey} className="pb-2.5 text-center font-semibold">
                    <div>{d.label}</div>
                    <div className="text-[10px] font-normal">{d.shortDate}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-soft)]">
              {members.map((m) => {
                const targetKey = filterDateKey || todayKey;
                const todayCi = checkInLookup[`${m.userId}_${targetKey}`];
                return (
                  <tr key={m.userId}>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: m.avatarColor || '#D66885' }}
                        >
                          {sliceGraphemes(m.displayName || '🌸', 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[140px] truncate font-semibold text-[var(--text-primary)]">
                            {m.displayName}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            {formatRelativeTime(m.lastSeenAt)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      {todayCi ? (
                        <div>
                          <span className="inline-block rounded-full bg-[var(--mint-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--mint-accent)]">
                            {todayCi.mood} • {formatTimeHM(todayCi.checkedInAt)}
                          </span>
                          {todayCi.note && (
                            <p className="mt-0.5 max-w-[180px] truncate text-[10px] text-[var(--text-secondary)]">
                              “{todayCi.note}”
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">Chưa điểm danh</span>
                      )}
                    </td>
                    {days.map((d) => {
                      const ci = checkInLookup[`${m.userId}_${d.dateKey}`];
                      return (
                        <td key={d.dateKey} className="py-3 text-center">
                          {ci ? (
                            <span
                              title={`${ci.mood} (${formatTimeHM(ci.checkedInAt)})`}
                              className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[var(--mint-bg)] text-[var(--mint-accent)]"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span className="mx-auto block h-2 w-2 rounded-full bg-[var(--border-soft)]" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
