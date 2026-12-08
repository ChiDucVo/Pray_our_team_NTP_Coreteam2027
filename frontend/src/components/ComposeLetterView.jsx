import React, { useState } from 'react';
import {
  Edit3,
  Flame,
  History,
  Lock,
  Save,
  Send,
  Smile,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatRelativeTime } from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';

const TAG_SUGGESTIONS = ['Gia đình', 'Sức khỏe', 'Công việc / Học tập', 'Đức tin', 'Tài chính', 'Tạ ơn'];
const QUICK_PRAYER_ICONS = ['🙏', '🕊️', '💖', '😭', '🌿', '✨', '💪', '🫂'];

export default function ComposeLetterView({
  myLetters,
  onSaveLetter,
  onDeleteLetter,
  onLetterSentRedirect,
}) {
  const [subTab, setSubTab] = useState('compose'); // 'compose' | 'history'
  const [editingLetterId, setEditingLetterId] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState([]);
  const [isUrgent, setIsUrgent] = useState(false);

  const [showEmoji, setShowEmoji] = useState(false);
  const [showDestinationModal, setShowDestinationModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const myDrafts = myLetters.filter((l) => l.isDraft);
  const mySent = myLetters.filter((l) => !l.isDraft);

  function toggleTag(tag) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 5 ? [...prev, tag] : prev
    );
  }

  function resetForm() {
    setEditingLetterId('');
    setTitle('');
    setContent('');
    setTags([]);
    setIsUrgent(false);
  }

  function loadIntoEditor(letter) {
    setEditingLetterId(letter.letterId);
    setTitle(letter.title || '');
    setContent(letter.content || '');
    setTags(letter.tags || []);
    setIsUrgent(Boolean(letter.isUrgent));
    setSubTab('compose');
    setFeedback('');
  }

  async function handleSaveDraft() {
    if (!content.trim()) {
      setFeedback('Vui lòng viết nội dung nan đề trước khi lưu nháp.');
      return;
    }
    setSaving(true);
    setFeedback('');
    try {
      await onSaveLetter({
        letterId: editingLetterId || undefined,
        title: title.trim(),
        content: content.trim(),
        tags,
        isUrgent,
        scope: 'personal',
        isDraft: true,
      });
      resetForm();
      setFeedback('Đã lưu bản nháp riêng tư vào góc Tạo Thư của bạn.');
      setSubTab('history');
    } catch (err) {
      setFeedback(err.message || 'Không thể lưu nháp.');
    } finally {
      setSaving(false);
    }
  }

  function handleOpenSendModal(e) {
    e.preventDefault();
    if (!content.trim()) {
      setFeedback('Vui lòng viết nội dung thư nan đề trước khi bấm Gửi.');
      return;
    }
    setFeedback('');
    setShowDestinationModal(true);
  }

  async function confirmSendToScope(scope) {
    setSaving(true);
    setFeedback('');
    try {
      await onSaveLetter({
        letterId: editingLetterId || undefined,
        title: title.trim(),
        content: content.trim(),
        tags,
        isUrgent,
        scope,
        isDraft: false,
      });
      setShowDestinationModal(false);
      resetForm();
      onLetterSentRedirect(scope);
    } catch (err) {
      setFeedback(err.message || 'Gửi thư thất bại.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation inside personal Compose space */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-letter text-xl font-bold text-[var(--text-primary)]">
            ✍️ Tạo Thư — Không Gian Nan Đề Riêng
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Góc viết riêng tư của tài khoản bạn. Viết xong hãy bấm Gửi và chọn ô địa chỉ Cá nhân hoặc Cả nhóm.
          </p>
        </div>

        <div className="flex rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-1">
          <button
            type="button"
            onClick={() => setSubTab('compose')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === 'compose'
                ? 'bg-[var(--rose-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            Soạn thư mới
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === 'history'
                ? 'bg-[var(--rose-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Nháp & Đã gửi ({myLetters.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--rose-tint)] px-4 py-2.5 text-xs font-medium text-[var(--rose-primary)]">
          {feedback}
        </div>
      )}

      {subTab === 'compose' ? (
        <form onSubmit={handleOpenSendModal} className="card-sanctuary rounded-3xl p-5 sm:p-7">
          {editingLetterId && (
            <div className="mb-4 flex items-center justify-between rounded-2xl bg-[var(--bg-soft)] px-3.5 py-2 text-xs">
              <span className="font-medium text-[var(--text-secondary)]">
                Đang chỉnh sửa bản nháp / thư đã lưu
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="font-semibold text-[var(--rose-primary)] hover:underline"
              >
                Tạo thư mới tinh
              </button>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Tiêu đề ngắn (tùy chọn)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Cầu nguyện cho gia đình tuần này 🌸..."
                className="font-serif-letter w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-4 py-2.5 text-sm font-medium outline-none focus:border-[var(--rose-primary)] focus:ring-2 focus:ring-[var(--rose-tint)]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Nội dung lá thư / nan đề cầu nguyện
                </label>
                <div className="relative flex items-center gap-1">
                  {QUICK_PRAYER_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setContent((prev) => prev + ic)}
                      className="rounded-lg px-1.5 py-0.5 text-sm transition hover:scale-110 hover:bg-[var(--rose-tint)]"
                      title={`Thả ${ic} vào thư`}
                    >
                      {ic}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowEmoji((v) => !v)}
                    className="ml-1 inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--rose-primary)] hover:bg-[var(--rose-tint)]"
                  >
                    <Smile className="h-3.5 w-3.5" />
                    Thêm Emoji
                  </button>

                  {showEmoji && (
                    <EmojiPickerPopover
                      align="right"
                      onSelect={(em) => setContent((prev) => prev + em)}
                      onClose={() => setShowEmoji(false)}
                    />
                  )}
                </div>
              </div>

              <textarea
                rows={7}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Hãy mở lòng chia sẻ điều bạn đang trăn trở hoặc tạ ơn... Bạn có thể thả icon hay emoji bất kỳ lúc nào trong lúc viết."
                className="font-serif-letter w-full rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-4 text-[15px] leading-relaxed outline-none focus:border-[var(--rose-primary)] focus:ring-2 focus:ring-[var(--rose-tint)]"
              />
            </div>

            {/* Tags & Urgent Toggle */}
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-soft)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-semibold text-[var(--text-secondary)]">
                  Chủ đề:
                </span>
                {TAG_SUGGESTIONS.map((tag) => {
                  const selected = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        selected
                          ? 'bg-[var(--rose-primary)] text-white'
                          : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--rose-tint)]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>

              <label className="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-rose-200 bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:text-rose-300">
                <input
                  type="checkbox"
                  checked={isUrgent}
                  onChange={(e) => setIsUrgent(e.target.checked)}
                  className="accent-rose-600"
                />
                <Flame className="h-3.5 w-3.5" />
                Nan đề khẩn thiết
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-main)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-soft)]"
              >
                <Save className="h-4 w-4 text-[var(--text-secondary)]" />
                Lưu nháp riêng tư
              </button>

              <button
                type="submit"
                disabled={saving}
                className="btn-rose inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-semibold shadow-sm"
              >
                <Send className="h-4 w-4" />
                Gửi Thư (Chọn địa chỉ)
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          {/* Private Drafts */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Lock className="h-4 w-4 text-[var(--personal-accent)]" />
              Bản nháp riêng tư — chỉ mình bạn thấy ({myDrafts.length})
            </h3>
            {myDrafts.length === 0 ? (
              <p className="card-sanctuary rounded-2xl p-4 text-xs text-[var(--text-muted)]">
                Bạn chưa lưu bản nháp nào.
              </p>
            ) : (
              myDrafts.map((d) => (
                <div key={d.letterId} className="card-sanctuary rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-serif-letter text-sm font-bold text-[var(--text-primary)]">
                        {d.title || 'Bản nháp chưa đặt tiêu đề'}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {d.content}
                      </p>
                      <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                        Lưu lần cuối: {formatRelativeTime(d.updatedAt)}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadIntoEditor(d)}
                        className="btn-rose rounded-xl px-3 py-1.5 text-xs font-semibold"
                      >
                        Viết tiếp & Gửi
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLetter(d.letterId)}
                        className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>

          {/* My Sent Letters */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              📮 Thư tôi đã gửi ({mySent.length})
            </h3>
            {mySent.length === 0 ? (
              <p className="card-sanctuary rounded-2xl p-4 text-xs text-[var(--text-muted)]">
                Bạn chưa gửi lá thư nan đề nào.
              </p>
            ) : (
              mySent.map((l) => (
                <div key={l.letterId} className="card-sanctuary rounded-2xl p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            l.scope === 'personal'
                              ? 'bg-[var(--personal-bg)] text-[var(--personal-accent)]'
                              : 'bg-[var(--group-bg)] text-[var(--group-accent)]'
                          }`}
                        >
                          {l.scope === 'personal' ? 'Gửi mục Cá nhân (Ẩn danh)' : 'Gửi mục Cả nhóm'}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {formatRelativeTime(l.createdAt)}
                        </span>
                      </div>
                      {l.title && (
                        <p className="font-serif-letter mt-1 text-sm font-bold">{l.title}</p>
                      )}
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {l.content}
                      </p>
                      <p className="mt-2 text-[11px] font-medium text-[var(--rose-primary)]">
                        🙏 {l.prayerCount} người đã cầu nguyện • 💌 {l.privateEncouragements?.length || 0} khích lệ riêng
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLetter(l.letterId)}
                      className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
                      title="Xóa thư"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* Destination Selector Modal ("chọn ô địa chỉ khi gửi: mục cá nhân và mục cả nhóm") */}
      {showDestinationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div className="card-sanctuary w-full max-w-lg rounded-3xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-serif-letter text-lg font-bold text-[var(--text-primary)]">
                  Chọn địa chỉ gửi thư nan đề
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Hãy chọn nơi chuyển thư vào Hộp thư chung của Core Team:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDestinationModal(false)}
                className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Option 1: Personal (Anonymous) */}
              <button
                type="button"
                disabled={saving}
                onClick={() => confirmSendToScope('personal')}
                className="flex flex-col items-start rounded-2xl border-2 border-[var(--personal-border)] bg-[var(--personal-bg)] p-4 text-left transition hover:border-[var(--personal-accent)] hover:shadow-md"
              >
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--personal-accent)] text-white">
                  <Lock className="h-5 w-5" />
                </div>
                <span className="text-sm font-bold text-[var(--personal-accent)]">
                  📮 Mục Cá Nhân (Ẩn danh)
                </span>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Thư sẽ được public trong Hộp thư Cá nhân để mọi người cùng cầu nguyện, nhưng{' '}
                  <strong>ẩn hoàn toàn tên và ID người gửi</strong> (chỉ riêng Admin Người quan sát mới biết).
                </p>
              </button>

              {/* Option 2: Group (Public Name) */}
              <button
                type="button"
                disabled={saving}
                onClick={() => confirmSendToScope('group')}
                className="flex flex-col items-start rounded-2xl border-2 border-[var(--group-border)] bg-[var(--group-bg)] p-4 text-left transition hover:border-[var(--group-accent)] hover:shadow-md"
              >
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--group-accent)] text-white">
                  <Users className="h-5 w-5" />
                </div>
                <span className="text-sm font-bold text-[var(--group-accent)]">
                  💌 Mục Cả Nhóm (Công khai)
                </span>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Thư sẽ chuyển đến Hộp thư Nhóm nhỏ,{' '}
                  <strong>hiển thị đầy đủ nội dung lẫn biệt danh và icon của bạn</strong> để cả team đọc.
                </p>
              </button>
            </div>

            {saving && (
              <p className="mt-4 text-center text-xs font-semibold text-[var(--rose-primary)]">
                Đang gửi lá thư của bạn vào Hộp thư chung...
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
