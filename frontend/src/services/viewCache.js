/**
 * Session-scoped in-memory SWR view cache.
 * Eliminates blocking spinners & duplicate GAS roundtrips when switching tabs/sub-tabs/pages.
 * Strictly kept in RAM (never writes posts/encouragements/session data to localStorage)
 * and wiped cleanly when switching accounts or logging out.
 */

let activeCacheGen = 0;
const queryStore = new Map();

export function clearViewQueryCache(nextGen = activeCacheGen + 1) {
  activeCacheGen = Number(nextGen);
  queryStore.clear();
}

export function buildViewQueryKey(prefix, params = {}) {
  const ordered = Object.keys(params)
    .sort()
    .map((k) => `${k}=${String(params[k] ?? '')}`)
    .join('&');
  return `${prefix}|${ordered}`;
}

export function getCachedViewQuery(key) {
  const entry = queryStore.get(key);
  if (!entry || entry.sessionGen !== activeCacheGen) return null;
  return entry;
}

export function setCachedViewQuery(key, revKey, data) {
  if (queryStore.size > 80) {
    const oldestKey = queryStore.keys().next().value;
    if (oldestKey) queryStore.delete(oldestKey);
  }
  queryStore.set(key, {
    sessionGen: activeCacheGen,
    revKey: String(revKey || ''),
    data,
    savedAt: Date.now(),
  });
}

/**
 * Instantly filters already-loaded RAM posts (canonicalPosts / appState.posts)
 * as a zero-ms UI seed while GAS loads full history on the first visit to a filter.
 */
export function selectInstantSeedPosts(canonicalPostsMap, predicate, limit = 15) {
  if (!canonicalPostsMap || typeof canonicalPostsMap !== 'object') return [];
  const matches = [];
  for (const post of Object.values(canonicalPostsMap)) {
    if (!post || post.isDraft || post.deletedAt) continue;
    if (predicate(post)) matches.push(post);
  }
  matches.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return matches.slice(0, limit);
}
