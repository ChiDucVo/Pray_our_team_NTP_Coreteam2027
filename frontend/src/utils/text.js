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

export function suggestAvailableUsername(rawCandidate, existingUsers = []) {
  const base = String(rawCandidate || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);
  if (!base) {
    return { normalized: '', isDuplicate: false, suggestion: '' };
  }
  const taken = new Set(
    (Array.isArray(existingUsers) ? existingUsers : [])
      .map((u) => String(u?.username || '').trim().toLowerCase())
      .filter(Boolean)
  );
  if (!taken.has(base)) {
    return { normalized: base, isDuplicate: false, suggestion: base };
  }
  for (let i = 2; i <= 99; i += 1) {
    const suffix = String(i);
    const candidate = `${base.slice(0, 32 - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) {
      return { normalized: base, isDuplicate: true, suggestion: candidate };
    }
  }
  return { normalized: base, isDuplicate: true, suggestion: `${base.slice(0, 27)}${Date.now().toString().slice(-4)}` };
}

export function validateSimplePassword(password) {
  const pwd = String(password ?? '');
  if (pwd.length < 6) {
    return {
      valid: false,
      error: 'Mật khẩu cần tối thiểu 6 ký tự (chấp nhận chữ, số hoặc kết hợp).',
    };
  }
  return { valid: true, error: '' };
}

export function normalizeVietnameseSearch(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeCsvCellSafe(val) {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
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

export function formatDateVN(isoOrKey) {
  if (!isoOrKey) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(isoOrKey))) {
    const [y, m, d] = String(isoOrKey).split('-');
    return `${d}/${m}/${y}`;
  }
  const date = new Date(isoOrKey);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

export function formatTimeHM(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

export function getTodayDateKey() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function getLast7DateKeys() {
  const keys = [];
  const todayStr = getTodayDateKey();
  const [y, m, d] = todayStr.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(base.getTime() - i * 86400000);
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    keys.push({
      dateKey: `${yy}-${mm}-${dd}`,
      label: dt.toLocaleDateString('vi-VN', { weekday: 'short', timeZone: 'UTC' }),
      dayNum: dd,
    });
  }
  return keys;
}
