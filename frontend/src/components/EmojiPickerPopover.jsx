import React, { useState } from 'react';

const EMOJI_GROUPS = [
  {
    id: 'pray',
    label: 'Cầu nguyện',
    icon: '🙏',
    items: ['🙏', '🕊️', '✨', '🌸', '🌿', '🕯️', '✝️', '📖', '🌅', '🌈', '⭐', '🌟', '💫', '🤍', '🫧', '🍃'],
  },
  {
    id: 'hearts',
    label: 'Yêu thương',
    icon: '💖',
    items: ['💖', '💗', '💓', '💕', '❤️', '🩷', '🫂', '🤝', '🫶', '🌷', '🌺', '🌹', '💐', '🌻', '🌼', '🦋'],
  },
  {
    id: 'faces',
    label: 'Cảm xúc',
    icon: '😊',
    items: ['😊', '😇', '🥹', '🥲', '😭', '😔', '😌', '🥰', '😂', '🤣', '😅', '🤗', '😴', '🤔', '🫡', '🙌'],
  },
  {
    id: 'cheer',
    label: 'Khích lệ',
    icon: '💪',
    items: ['💪', '🔥', '👏', '🎉', '🎊', '🏆', '☀️', '🌤️', '🌊', '🪴', '🎵', '☕', '🍵', '💌', '✉️', '📌'],
  },
];

export default function EmojiPickerPopover({ onSelect, onClose, align = 'left' }) {
  const [activeGroup, setActiveGroup] = useState('pray');
  const current = EMOJI_GROUPS.find((g) => g.id === activeGroup) || EMOJI_GROUPS[0];

  return (
    <div
      className={`card-sanctuary absolute z-50 mt-2 w-72 rounded-2xl p-3 shadow-xl ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
    >
      <div className="mb-2 flex items-center justify-between border-b border-[var(--border-soft)] pb-2">
        <div className="flex gap-1">
          {EMOJI_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGroup(g.id)}
              title={g.label}
              className={`rounded-lg px-2 py-1 text-sm transition ${
                activeGroup === g.id
                  ? 'bg-[var(--rose-tint)] text-[var(--rose-primary)] font-semibold'
                  : 'hover:bg-[var(--bg-soft)]'
              }`}
            >
              {g.icon}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-0.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]"
          >
            Đóng
          </button>
        )}
      </div>

      <p className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">{current.label}</p>
      <div className="grid grid-cols-8 gap-1">
        {current.items.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSelect(emoji)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition hover:scale-110 hover:bg-[var(--rose-tint)]"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
