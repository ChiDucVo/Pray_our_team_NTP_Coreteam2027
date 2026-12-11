import React, { useState } from 'react';
import { Smile, Sparkles } from 'lucide-react';
import { callApi } from '../services/api.js';
import {
  countGraphemes,
  MAX_NICKNAME_GRAPHEMES,
  sliceGraphemes,
  validateNickname,
} from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';

const AVATAR_COLORS = ['#D66885', '#74649B', '#C96D63', '#4B9377', '#C77B96', '#A67B38'];

export default function OnboardingNicknameModal({ user, onCompleted }) {
  const [nickname, setNickname] = useState(user.fullName ? `${user.fullName} 🌸` : '');
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || '#D66885');
  const [showEmoji, setShowEmoji] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const charCount = countGraphemes(nickname);
  const isNearLimit = charCount >= 34;

  function handleChange(e) {
    const val = e.target.value;
    if (countGraphemes(val) <= MAX_NICKNAME_GRAPHEMES) {
      setNickname(val);
    } else {
      setNickname(sliceGraphemes(val, MAX_NICKNAME_GRAPHEMES));
    }
    setError('');
  }

  function handleInsertEmoji(emoji) {
    const candidate = nickname + emoji;
    if (countGraphemes(candidate) > MAX_NICKNAME_GRAPHEMES) {
      setError(`Đã đạt tối đa ${MAX_NICKNAME_GRAPHEMES} ký tự (phải dưới 40 ký tự).`);
      return;
    }
    setNickname(candidate);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const check = validateNickname(nickname);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await callApi('completeOnboarding', {
        displayName: check.value,
        avatarColor,
      });
      onCompleted(res.user);
    } catch (err) {
      setError(err.message || 'Không thể lưu biệt danh.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
      <div className="card-sanctuary w-full max-w-md rounded-3xl p-6 sm:p-7">
        <div className="mb-5 text-center">
          <span className="inline-block rounded-full bg-[var(--rose-tint)] px-3 py-1 text-xs font-semibold text-[var(--rose-primary)]">
            Lần đầu vào ngôi nhà chung ✨
          </span>
          <h2 className="font-serif-letter mt-2 text-xl font-bold text-[var(--text-primary)]">
            Chào mừng {user.fullName}!
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Hãy đặt tên hiển thị / biệt danh bạn yêu thích (có thể thêm icon & emoji, giới hạn dưới 40 ký tự).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label className="font-semibold text-[var(--text-secondary)]">
                Biệt danh + Icon / Emoji
              </label>
              <span
                className={`font-semibold ${
                  isNearLimit ? 'text-[var(--group-accent)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {charCount} / {MAX_NICKNAME_GRAPHEMES} ký tự
              </span>
            </div>

            <div className="relative flex items-center gap-2">
              <input
                type="text"
                value={nickname}
                onChange={handleChange}
                placeholder="Ví dụ: Chí Đức 🙏✨"
                className="w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-4 py-2.5 text-sm outline-none focus:border-[var(--rose-primary)] focus:ring-2 focus:ring-[var(--rose-tint)]"
              />
              <button
                type="button"
                onClick={() => setShowEmoji((v) => !v)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
                title="Chọn Icon / Emoji"
              >
                <Smile className="h-5 w-5" />
              </button>

              {showEmoji && (
                <EmojiPickerPopover
                  align="right"
                  onSelect={handleInsertEmoji}
                  onClose={() => setShowEmoji(false)}
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
              Chọn màu huy hiệu đại diện
            </label>
            <div className="flex items-center gap-2.5">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAvatarColor(color)}
                  className={`h-8 w-8 rounded-full transition ${
                    avatarColor === color
                      ? 'scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-card)]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          {/* Live Preview */}
          <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3">
            <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              Xem trước tên bạn trong Cầu nguyện & Hành trình:
            </p>
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: avatarColor }}
              >
                {sliceGraphemes(nickname.trim() || user.fullName || '🌸', 1).toUpperCase()}
              </div>
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                {nickname.trim() || 'Tên của bạn sẽ hiện ở đây'}
              </span>
            </div>
          </div>

          {user.isDefaultPassword && (
            <p className="rounded-xl bg-[var(--rose-tint)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              💡 Mật khẩu hiện tại của bạn đang là <strong>123456</strong>. Sau khi vào trong, bạn có thể vào mục <strong>Hồ sơ</strong> để tự đổi sang mật khẩu riêng bất cứ lúc nào.
            </p>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-rose flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Đang lưu...' : 'Bắt đầu vào Ngôi Nhà Cầu Nguyện'}
          </button>
        </form>
      </div>
    </div>
  );
}
