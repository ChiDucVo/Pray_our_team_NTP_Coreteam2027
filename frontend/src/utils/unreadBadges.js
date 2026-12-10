/**
 * Formats an unread counter for compact pill badges (hidden at 0, capped at 99+).
 */
export function formatBadgeCount(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return '';
  const whole = Math.floor(n);
  return whole > 99 ? '99+' : String(whole);
}
