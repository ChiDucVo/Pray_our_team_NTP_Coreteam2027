const SEEN_KEY_PREFIX = 'pray_team_seen_nav_v1_';
const MAX_HISTORICAL_IDS = 200;

/**
 * Formats an unread counter for compact pill badges (hidden at 0, capped at 99+).
 */
export function formatBadgeCount(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return '';
  const whole = Math.floor(n);
  return whole > 99 ? '99+' : String(whole);
}

export function createEmptySeenState() {
  return {
    letterIds: new Set(),
    chatIds: new Set(),
  };
}

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  return typeof globalThis !== 'undefined' ? globalThis.localStorage : null;
}

export function loadSeenNavState(userId, customStorage) {
  if (!userId) return createEmptySeenState();
  const store = getStorage(customStorage);
  if (!store) return createEmptySeenState();

  try {
    const raw = store.getItem(`${SEEN_KEY_PREFIX}${userId}`);
    if (!raw) return createEmptySeenState();
    const parsed = JSON.parse(raw);
    return {
      letterIds: new Set(Array.isArray(parsed?.letterIds) ? parsed.letterIds : []),
      chatIds: new Set(Array.isArray(parsed?.chatIds) ? parsed.chatIds : []),
    };
  } catch {
    return createEmptySeenState();
  }
}

function pruneIdList(idSet, activeIds) {
  const activeSet = new Set(activeIds);
  const retainedActive = [];
  const retainedHistorical = [];

  for (const id of idSet) {
    if (activeSet.has(id)) retainedActive.push(id);
    else retainedHistorical.push(id);
  }

  const keptHistorical = retainedHistorical.slice(-MAX_HISTORICAL_IDS);

  return [...keptHistorical, ...retainedActive];
}

export function saveSeenNavState(
  userId,
  seenState,
  activeLetterIds = [],
  activeChatIds = [],
  customStorage
) {
  if (!userId) return;
  const store = getStorage(customStorage);
  if (!store) return;

  const payload = {
    letterIds: pruneIdList(seenState.letterIds, activeLetterIds),
    chatIds: pruneIdList(seenState.chatIds, activeChatIds),
  };

  try {
    store.setItem(`${SEEN_KEY_PREFIX}${userId}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors in restricted browser modes
  }
}

export function computeUnreadNavCounts({ letters = [], chatMessages = [], seenState }) {
  const letterSeen = seenState?.letterIds || new Set();
  const chatSeen = seenState?.chatIds || new Set();

  let mailbox = 0;
  for (const l of letters) {
    if (!l || l.isDraft || l.isMine) continue;
    if (!letterSeen.has(l.letterId)) mailbox += 1;
  }

  let chat = 0;
  for (const m of chatMessages) {
    if (!m || m.isMine) continue;
    if (!chatSeen.has(m.msgId)) chat += 1;
  }

  return { mailbox, chat };
}

/**
 * Adds unseen IDs from items into the target Set, returning a new seenState only if changed.
 */
export function markItemsAsSeen(seenState, key, items, getId) {
  const currentSet = seenState[key];
  let changed = false;
  for (const item of items) {
    const id = getId(item);
    if (id && !currentSet.has(id)) {
      changed = true;
      break;
    }
  }
  if (!changed) return null;

  const nextSet = new Set(currentSet);
  for (const item of items) {
    const id = getId(item);
    if (id) nextSet.add(id);
  }
  return {
    ...seenState,
    [key]: nextSet,
  };
}
