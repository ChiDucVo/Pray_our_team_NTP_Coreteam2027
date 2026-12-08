import React, { useState } from 'react';
import { CalendarCheck2, Check, Hand } from 'lucide-react';
import { formatRelativeTime, formatTimeHM, getLast7DateKeys } from '../utils/text.js';

const MOODS = ['🌸 Bình an', '✨ Biết ơn', '💪 Cần thêm sức', '🙏 Đang cầu nguyện', '🌧️ Hơi mệt mỏi'];

export default function CheckInView({ state, onManualCheckIn }) {
  const { user, members, checkIns, todayKey } = state;
  const myToday = checkIns.find((c) => c.userId === user.userId && c.dateKey === todayKey);

  const [mood, setMood] = useState(myToday?.mood || MOODS[0]);
  const [note, setNote] = useState(myToday?.note || '');
  const [loading, setLoading] = useState(false);

  const days = getLast7DateKeys();
  const checkInLookup = {};
  for (const ci of checkIns) {
    checkInLookup[`${ci.userId}_${ci.dateKey}`] = ci;
  }

  async function handleCheckIn(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await onManualCheckIn(mood, note);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
          ✋ Điểm Danh & Hiện Diện Core Team
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Cơ chế điểm danh bằng tay: khi anh em đăng nhập vào app và bấm điểm danh, mọi người sẽ biết bạn đã có mặt hôm nay.
        </p>
      </div>

      {/* Personal Manual Check-in Box */}
      <form onSubmit={handleCheckIn} className="card-sanctuary rounded-3xl p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            {myToday ? '✅ Bạn đã điểm danh hôm nay' : '🌸 Điểm danh hôm nay của bạn'}
          </h3>
          {myToday && (
            <span className="text-xs font-medium text-[var(--mint-accent)]">
              Lúc {formatTimeHM(myToday.checkedInAt)}
            </span>
          )}
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {MOODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMood(m)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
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
            onChange={(e) => setNote(e.target.value)}
            maxLength={120}
            placeholder="Nhắn gửi đôi lời cho cả nhóm hôm nay (tùy chọn)..."
            className="flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-4 py-2.5 text-xs outline-none focus:border-[var(--rose-primary)]"
          />
          <button
            type="submit"
            disabled={loading}
            className="btn-rose inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-semibold"
          >
            <Hand className="h-4 w-4" />
            {loading ? 'Đang lưu...' : myToday ? 'Cập nhật trạng thái hôm nay' : 'Bấm Điểm Danh Ngay'}
          </button>
        </div>
      </form>

      {/* 7-Day Presence Table */}
      <div className="card-sanctuary overflow-hidden rounded-3xl">
        <div className="flex items-center gap-2 border-b border-[var(--border-soft)] bg-[var(--bg-soft)] px-5 py-3.5">
          <CalendarCheck2 className="h-4 w-4 text-[var(--rose-primary)]" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Nhịp đồng hành 7 ngày gần đây ({members.length} tài khoản)
          </h3>
        </div>

        <div className="overflow-x-auto p-4">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-soft)] text-[var(--text-muted)]">
                <th className="pb-2.5 font-semibold">Thành viên</th>
                <th className="pb-2.5 font-semibold">Hôm nay</th>
                {days.map((d) => (
                  <th key={d.dateKey} className="pb-2.5 text-center font-semibold">
                    <div>{d.label}</div>
                    <div className="text-[10px] font-normal">{d.dayNum}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-soft)]">
              {members.map((m) => {
                const todayCi = checkInLookup[`${m.userId}_${todayKey}`];
                return (
                  <tr key={m.userId}>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: m.avatarColor }}
                        >
                          {(m.displayName?.[0] || '🌸').toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-[var(--text-primary)]">
                            {m.displayName}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            Hoạt động: {formatRelativeTime(m.lastSeenAt)}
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
                              "{todayCi.note}"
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
