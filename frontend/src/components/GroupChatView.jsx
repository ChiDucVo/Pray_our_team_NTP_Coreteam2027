import React, { useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Laugh,
  Loader2,
  Plus,
  Reply,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { prepareMediaWithinKbLimit } from '../utils/imageCompress.js';
import { formatTimeHM } from '../utils/text.js';
import EmojiPickerPopover from './EmojiPickerPopover.jsx';

const CHAT_QUICK_REACTIONS = ['❤️', '🙏', '😂', '🫂', '🔥'];

export default function GroupChatView({
  messages,
  memes,
  currentUser,
  settings,
  onSendMessage,
  onToggleReaction,
  onAddMeme,
  onAdminDeleteMessage,
  onAdminDeleteMeme,
}) {
  const maxImageKb = Number(settings.maxImageKb || 500);
  const maxMemeKb = Number(settings.maxMemeKb || 300);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showMemeDrawer, setShowMemeDrawer] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState('');

  const [newMemeTitle, setNewMemeTitle] = useState('');
  const [uploadingMeme, setUploadingMeme] = useState(false);

  const feedEndRef = useRef(null);
  const imageInputRef = useRef(null);
  const memeInputRef = useRef(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const messagesById = Object.fromEntries(messages.map((m) => [m.msgId, m]));

  async function handleSendText(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    setSending(true);
    try {
      await onSendMessage({
        type: 'text',
        content: text.trim(),
        replyToId: replyTo?.msgId || '',
      });
      setText('');
      setReplyTo(null);
    } catch (err) {
      setError(err.message || 'Gửi tin nhắn thất bại.');
    } finally {
      setSending(false);
    }
  }

  async function handleImageFile(file) {
    if (!file) return;
    setError('');
    setSending(true);
    try {
      const prepared = await prepareMediaWithinKbLimit(file, maxImageKb);
      await onSendMessage({
        type: 'image',
        content: prepared.wasCompressed
          ? `Đã tự nén ${prepared.originalKb} KB → ${prepared.sizeKb} KB`
          : '',
        mediaBase64: prepared.dataUrl,
        mimeType: prepared.mimeType,
        fileName: prepared.fileName,
        replyToId: replyTo?.msgId || '',
      });
      setReplyTo(null);
    } catch (err) {
      setError(err.message || 'Không thể gửi ảnh.');
    } finally {
      setSending(false);
    }
  }

  async function handlePaste(e) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) await handleImageFile(file);
        return;
      }
    }
  }

  async function handleSendMeme(meme) {
    setError('');
    setSending(true);
    setShowMemeDrawer(false);
    try {
      await onSendMessage({
        type: 'meme',
        memeId: meme.memeId,
        content: meme.title,
        replyToId: replyTo?.msgId || '',
      });
      setReplyTo(null);
    } catch (err) {
      setError(err.message || 'Không thể gửi meme.');
    } finally {
      setSending(false);
    }
  }

  async function handleUploadNewMeme(file) {
    if (!file) return;
    setError('');
    setUploadingMeme(true);
    try {
      const prepared = await prepareMediaWithinKbLimit(file, maxMemeKb);
      await onAddMeme({
        title: newMemeTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        mediaBase64: prepared.dataUrl,
        mimeType: prepared.mimeType,
        fileName: prepared.fileName,
      });
      setNewMemeTitle('');
    } catch (err) {
      setError(err.message || 'Không thể thêm meme vào kho.');
    } finally {
      setUploadingMeme(false);
    }
  }

  return (
    <div className="card-sanctuary flex h-[calc(100vh-11rem)] min-h-[500px] flex-col overflow-hidden rounded-3xl sm:h-[calc(100vh-8.5rem)]">
      {/* Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] bg-[var(--bg-soft)] px-4 py-3 sm:px-5">
        <div>
          <h2 className="font-serif-letter text-base font-bold text-[var(--text-primary)] sm:text-lg">
            💬 Group Chat Tổng Core Team
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Hỗ trợ gửi chữ, ảnh (tối đa <strong>{maxImageKb} KB</strong>) & meme (tối đa{' '}
            <strong>{maxMemeKb} KB</strong>) — tự động nén ảnh chụp nặng.
          </p>
        </div>
        <span className="rounded-full bg-[var(--mint-bg)] px-2.5 py-1 text-[10px] font-semibold text-[var(--mint-accent)]">
          ● Đồng bộ mỗi 2.5s
        </span>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-[var(--bg-main)] p-4 sm:p-5">
        {messages.map((m) => {
          const replied = m.replyToId ? messagesById[m.replyToId] : null;
          const reactionEntries = Object.entries(m.reactions || {});

          return (
            <div
              key={m.msgId}
              className={`group flex items-end gap-2 ${m.isMine ? 'flex-row-reverse' : ''}`}
            >
              {!m.isMine && (
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: m.senderAvatarColor || '#D66885' }}
                >
                  {(m.senderDisplay?.[0] || '🌸').toUpperCase()}
                </div>
              )}

              <div className={`max-w-[78%] sm:max-w-[68%] ${m.isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                {!m.isMine && (
                  <span className="mb-0.5 px-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {m.senderDisplay}
                  </span>
                )}

                <div
                  className={`relative rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                    m.isMine
                      ? 'rounded-br-sm bg-[var(--rose-primary)] text-white'
                      : 'rounded-bl-sm border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                  }`}
                >
                  {replied && (
                    <div
                      className={`mb-2 rounded-xl border-l-2 px-2.5 py-1 text-[11px] ${
                        m.isMine
                          ? 'border-white/70 bg-black/15 text-white/90'
                          : 'border-[var(--rose-primary)] bg-[var(--bg-soft)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="font-semibold">{replied.senderDisplay}: </span>
                      <span className="line-clamp-1">
                        {replied.type === 'image'
                          ? '🖼️ [Hình ảnh]'
                          : replied.type === 'meme'
                          ? `😄 [Meme: ${replied.content}]`
                          : replied.content}
                      </span>
                    </div>
                  )}

                  {m.type === 'text' && (
                    <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{m.content}</p>
                  )}

                  {(m.type === 'image' || m.type === 'meme') && (
                    <div className="space-y-1.5">
                      {m.mediaUrl && (
                        <img
                          src={m.mediaUrl}
                          alt={m.content || m.type}
                          onClick={() => setLightboxUrl(m.mediaUrl)}
                          onError={(e) => {
                            const src = e.currentTarget.src;
                            const match = src.match(/lh3\.googleusercontent\.com\/d\/([^/?]+)/);
                            if (match && !e.currentTarget.dataset.fallbackTried) {
                              e.currentTarget.dataset.fallbackTried = '1';
                              e.currentTarget.src = `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1200`;
                            }
                          }}
                          className="max-h-60 cursor-zoom-in rounded-xl object-contain bg-black/5"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2 text-[10px] opacity-85">
                        <span>{m.type === 'meme' ? `😄 ${m.content}` : m.content || '🖼️ Ảnh'}</span>
                        {m.sizeKb > 0 && <span>{m.sizeKb} KB</span>}
                      </div>
                    </div>
                  )}

                  <span
                    className={`mt-1 block text-[10px] ${
                      m.isMine ? 'text-right text-white/75' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {formatTimeHM(m.createdAt)}
                  </span>
                </div>

                {/* Message Reactions */}
                {reactionEntries.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 px-1">
                    {reactionEntries.map(([emoji, users]) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => onToggleReaction(m.msgId, emoji)}
                        className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] ${
                          users.includes(currentUser.userId)
                            ? 'border-[var(--rose-primary)] bg-[var(--rose-tint)] text-[var(--rose-primary)]'
                            : 'border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span>{emoji}</span>
                        <span>{users.length}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Hover quick actions */}
              <div className="flex items-center gap-0.5 opacity-80 transition sm:opacity-0 sm:group-hover:opacity-100">
                {CHAT_QUICK_REACTIONS.slice(0, 3).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => onToggleReaction(m.msgId, em)}
                    className="rounded-lg p-1 text-xs hover:bg-[var(--rose-tint)]"
                    title={`Thả ${em}`}
                  >
                    {em}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setReplyTo(m)}
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--text-primary)]"
                  title="Trả lời"
                >
                  <Reply className="h-3.5 w-3.5" />
                </button>
                {currentUser.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onAdminDeleteMessage(m.msgId)}
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
                    title="Admin xóa tin nhắn"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div ref={feedEndRef} />
      </div>

      {/* Error & Reply Preview */}
      {error && (
        <div className="flex items-center justify-between border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {replyTo && (
        <div className="flex items-center justify-between border-t border-[var(--border-soft)] bg-[var(--bg-soft)] px-4 py-2 text-xs">
          <span className="truncate text-[var(--text-secondary)]">
            Đang trả lời <strong>{replyTo.senderDisplay}</strong>:{' '}
            {replyTo.type === 'text' ? replyTo.content : `[${replyTo.type}]`}
          </span>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Meme Drawer */}
      {showMemeDrawer && (
        <div className="border-t border-[var(--border-soft)] bg-[var(--bg-card)] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              😄 Kho Meme của Team (Giới hạn mỗi meme ≤ {maxMemeKb} KB)
            </p>
            <button
              type="button"
              onClick={() => setShowMemeDrawer(false)}
              className="text-xs text-[var(--text-secondary)] hover:underline"
            >
              Đóng
            </button>
          </div>

          <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4">
            {memes.map((mm) => (
              <div
                key={mm.memeId}
                className="group relative overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] p-1.5"
              >
                <button
                  type="button"
                  onClick={() => handleSendMeme(mm)}
                  className="w-full text-left"
                >
                  <img
                    src={mm.mediaUrl}
                    alt={mm.title}
                    className="h-20 w-full rounded-xl object-cover"
                  />
                  <p className="mt-1 truncate px-1 text-[10px] font-semibold text-[var(--text-primary)]">
                    {mm.title}
                  </p>
                </button>
                {currentUser.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onAdminDeleteMeme(mm.memeId)}
                    className="absolute top-2 right-2 rounded-full bg-black/55 p-1 text-white opacity-0 transition group-hover:opacity-100"
                    title="Xóa meme"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Add new meme to team pack */}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-soft)] pt-2.5">
            <input
              type="text"
              value={newMemeTitle}
              onChange={(e) => setNewMemeTitle(e.target.value)}
              placeholder="Đặt tên meme mới (tùy chọn)..."
              className="min-w-[160px] flex-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3 py-1.5 text-xs outline-none focus:border-[var(--rose-primary)]"
            />
            <input
              ref={memeInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                handleUploadNewMeme(file);
              }}
            />
            <button
              type="button"
              disabled={uploadingMeme}
              onClick={() => memeInputRef.current?.click()}
              className="btn-rose inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              {uploadingMeme ? 'Đang tải...' : `Thêm Meme (≤ ${maxMemeKb} KB)`}
            </button>
          </div>
        </div>
      )}

      {/* Composer Bar */}
      <form
        onSubmit={handleSendText}
        className="relative flex items-center gap-1.5 border-t border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2.5 sm:px-4"
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowEmoji((v) => !v)}
            className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] hover:text-[var(--rose-primary)]"
            title="Chèn Emoji"
          >
            <Smile className="h-5 w-5" />
          </button>
          {showEmoji && (
            <div className="absolute bottom-12 left-0 z-40">
              <EmojiPickerPopover
                onSelect={(em) => setText((prev) => prev + em)}
                onClose={() => setShowEmoji(false)}
              />
            </div>
          )}
        </div>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            handleImageFile(file);
          }}
        />
        <button
          type="button"
          disabled={sending}
          onClick={() => imageInputRef.current?.click()}
          className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] hover:text-[var(--rose-primary)]"
          title={`Gửi hình ảnh (tối đa ${maxImageKb} KB)`}
        >
          <ImageIcon className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => setShowMemeDrawer((v) => !v)}
          className={`rounded-xl p-2 transition ${
            showMemeDrawer
              ? 'bg-[var(--rose-tint)] text-[var(--rose-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--rose-tint)] hover:text-[var(--rose-primary)]'
          }`}
          title={`Mở Kho Meme (tối đa ${maxMemeKb} KB)`}
        >
          <Laugh className="h-5 w-5" />
        </button>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={handlePaste}
          placeholder="Nhắn tin cho cả nhóm hoặc dán ảnh (Ctrl+V)..."
          className="flex-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-main)] px-3.5 py-2 text-xs outline-none focus:border-[var(--rose-primary)] sm:text-sm"
        />

        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="btn-rose flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl shadow-sm"
          title="Gửi tin nhắn"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl('')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <img
            src={lightboxUrl}
            alt="Phóng to"
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
