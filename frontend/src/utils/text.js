export const MAX_NICKNAME_GRAPHEMES = 39; // Strictly < 40 characters including icons & emojis

export function countGraphemes(str) {
  const value = String(str ?? '');
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    let count = 0;
    for (const _ of segmenter.segment(value)) {
      count += 1;
    }
    return count;
  }
  return Array.from(value).length;
}

export function sliceGraphemes(str, maxCount) {
  const value = String(str ?? '');
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    const result = [];
    for (const part of segmenter.segment(value)) {
      if (result.length >= maxCount) break;
      result.push(part.segment);
    }
    return result.join('');
  }
  return Array.from(value).slice(0, maxCount).join('');
}

export function validateNickname(raw) {
  const trimmed = String(raw ?? '').trim();
  const count = countGraphemes(trimmed);
  if (count === 0) {
    return { valid: false, count, error: 'Vui lòng nhập tên hiển thị / biệt danh của bạn.' };
  }
  if (count >= 40) {
    return {
      valid: false,
      count,
      error: `Tên hiển thị phải dưới 40 ký tự (tối đa 39 ký tự gồm cả icon/emoji). Hiện tại: ${count}.`,
    };
  }
  return { valid: true, count, value: trimmed, error: '' };
}

export function slugifyVietnameseUsername(fullName) {
  return String(fullName ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 28);
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'Chưa có';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatTimeHM(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTodayDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLast7DateKeys() {
  const keys = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    keys.push({
      dateKey: `${y}-${m}-${day}`,
      label: d.toLocaleDateString('vi-VN', { weekday: 'short' }),
      dayNum: day,
    });
  }
  return keys;
}
