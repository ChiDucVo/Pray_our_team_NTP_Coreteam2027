/**
 * Asynchronous Scoped Mutation Queue & Pure Optimistic Reconciliation
 *
 * Security & Concurrency guarantees:
 * - Strictly in-memory & scoped by (ownerUserId, sessionGen): never stores private
 *   encouragements, session tokens, or confidential post payloads in localStorage.
 * - Per-scope FIFO lane ordering (e.g. `post:<postId>`) with bounded global concurrency (max 2).
 * - Failed root mutation does NOT stall independent queued mutations in the same lane;
 *   only dependent child mutations (e.g. reply/edit targeting an uncommitted parent tempId) wait/fail cleanly.
 * - Unchanged retries ALWAYS reuse the exact `clientMutationId` for GAS MutationLedger idempotency;
 *   edited retries mint a fresh `clientMutationId` while preserving the same local bubble ID.
 */

export const TEMP_ID_PREFIX = 'opt_';

const SENT_BADGE_TTL_MS = 3500;
const COALESCEABLE_KINDS = new Set([
  'prayer_toggle',
  'thanks_toggle',
  'reaction_set',
  'bookmark_toggle',
  'checkin',
  'notif_read',
]);

const MUTATION_ONLY_TYPES = new Set([
  'queued',
  'pending',
  'retrying',
  'failed',
]);

export function isTempId(id) {
  return typeof id === 'string' && id.startsWith(TEMP_ID_PREFIX);
}

export function resolveMappedId(id, idMap = {}) {
  let cur = String(id || '');
  let hops = 0;
  while (cur && idMap[cur] && idMap[cur] !== cur && hops < 5) {
    cur = idMap[cur];
    hops += 1;
  }
  return cur;
}

export function adjustReactionCounts(reactionCounts, oldReaction, newReaction) {
  const counts = { ...(reactionCounts || {}) };
  if (oldReaction && counts[oldReaction]) {
    counts[oldReaction] = Math.max(0, Number(counts[oldReaction]) - 1);
    if (counts[oldReaction] === 0) delete counts[oldReaction];
  }
  if (newReaction) {
    counts[newReaction] = Number(counts[newReaction] || 0) + 1;
  }
  return counts;
}

/**
 * Union-merges incoming server post into existing canonical server snapshot
 * so feed slice(-3) responses or out-of-order syncDelta payloads never wipe
 * already-confirmed comments visible in the current session.
 */
export function mergeServerPost(prevPost, incomingPost, deletedCommentIds = null) {
  if (!incomingPost) return null;
  if (!prevPost || prevPost.postId !== incomingPost.postId) {
    if (!deletedCommentIds || !deletedCommentIds.size) return incomingPost;
    const filtered = (incomingPost.comments || []).filter((c) => !deletedCommentIds.has(c.id));
    return { ...incomingPost, comments: filtered };
  }

  const prevComments = Array.isArray(prevPost.comments) ? prevPost.comments : [];
  const nextComments = Array.isArray(incomingPost.comments) ? incomingPost.comments : [];
  const nextMap = new Map();
  for (const c of prevComments) {
    if (c?.id && !deletedCommentIds?.has(c.id)) nextMap.set(c.id, c);
  }
  for (const c of nextComments) {
    if (c?.id && !deletedCommentIds?.has(c.id)) nextMap.set(c.id, c);
  }

  const mergedComments = Array.from(nextMap.values()).sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
  );

  // Use incoming canonical privateEncouragements if provided (usually authoritative)
  const mergedUpdates =
    Array.isArray(incomingPost.updates) && incomingPost.updates.length >= (prevPost.updates?.length || 0)
      ? incomingPost.updates
      : prevPost.updates || incomingPost.updates || [];

  return {
    ...incomingPost,
    comments: mergedComments.length >= nextComments.length ? mergedComments : nextComments,
    hasMoreComments: Boolean(
      incomingPost.hasMoreComments &&
        Number(incomingPost.commentCount || 0) > mergedComments.length
    ),
    updates: mergedUpdates,
  };
}

/**
 * Pure projection layer: overlays active (and recently sent) queue mutations
 * onto a confirmed/base post snapshot without mutating the base post.
 */
export function resolvePostWithQueue(basePost, queueItems = [], idMap = {}, currentUserId = '') {
  if (!basePost) return null;
  if (!Array.isArray(queueItems) || queueItems.length === 0) return basePost;

  const baseRealId = resolveMappedId(basePost.postId, idMap);
  const relevant = queueItems.filter((item) => {
    if (currentUserId && item.ownerUserId !== currentUserId) return false;
    const itemPostId = resolveMappedId(item.targetPostId, idMap);
    if (itemPostId === baseRealId || item.targetPostId === basePost.postId) return true;
    if (item.kind === 'prayer_status_change' && item.meta?.tempThanksPostId === basePost.postId) {
      return true;
    }
    return false;
  });

  if (relevant.length === 0) return basePost;

  let post = { ...basePost };
  let comments = Array.isArray(post.comments) ? post.comments.map((c) => ({ ...c })) : [];
  let commentCount = Number(post.commentCount || comments.length || 0);
  let privateEncouragements = Array.isArray(post.privateEncouragements)
    ? post.privateEncouragements.map((pm) => ({ ...pm }))
    : [];
  let updates = Array.isArray(post.updates) ? post.updates.map((u) => ({ ...u })) : [];
  let deletedPostOptimistic = false;
  let postSyncBadge = null;

  for (const item of relevant) {
    if (item.kind === 'post_delete') {
      if (item.status !== 'failed') {
        deletedPostOptimistic = true;
      } else {
        postSyncBadge = { status: 'failed', error: item.lastError, label: 'Xóa bài thất bại' };
      }
      continue;
    }

    if (item.kind === 'post_create' || item.kind === 'post_update') {
      if (item.status !== 'sent' || Date.now() - (item.settledAt || 0) < SENT_BADGE_TTL_MS) {
        postSyncBadge = {
          status: item.status,
          error: item.lastError || '',
          mutationId: item.id,
          kind: item.kind,
          label:
            item.status === 'failed'
              ? 'Chưa đồng bộ được'
              : item.status === 'retrying'
              ? 'Đang thử lại...'
              : item.status === 'sent'
              ? 'Đã lưu ✓'
              : 'Đang đồng bộ...',
        };
      }
      if (item.kind === 'post_update' && item.status !== 'failed' && item.meta?.patch) {
        post = { ...post, ...item.meta.patch };
      }
      continue;
    }

    if (item.kind === 'prayer_toggle' && item.status !== 'failed') {
      const desired = Boolean(item.payload?.desiredState);
      if (desired !== Boolean(post.hasPrayed)) {
        post.hasPrayed = desired;
        post.prayerCount = Math.max(0, Number(post.prayerCount || 0) + (desired ? 1 : -1));
      }
      continue;
    }

    if (item.kind === 'thanks_toggle' && item.status !== 'failed') {
      const desired = Boolean(item.payload?.desiredState);
      if (desired !== Boolean(post.hasJoinedThanks)) {
        post.hasJoinedThanks = desired;
        post.thanksCount = Math.max(0, Number(post.thanksCount || 0) + (desired ? 1 : -1));
      }
      continue;
    }

    if (item.kind === 'reaction_set' && item.status !== 'failed') {
      const nextIcon = String(item.payload?.icon || '');
      if (nextIcon !== String(post.myReaction || '')) {
        post.reactionCounts = adjustReactionCounts(post.reactionCounts, post.myReaction, nextIcon);
        post.myReaction = nextIcon;
      }
      continue;
    }

    if (item.kind === 'bookmark_toggle' && item.status !== 'failed') {
      post.isBookmarked = Boolean(item.payload?.desiredState);
      continue;
    }

    if (item.kind === 'comment_add') {
      const resolvedId = resolveMappedId(item.tempId, idMap);
      const resolvedParent = item.meta?.parentCommentId
        ? resolveMappedId(item.meta.parentCommentId, idMap)
        : '';
      const existingIdx = comments.findIndex(
        (c) => c.id === resolvedId || (item.tempId && c.id === item.tempId)
      );

      if (existingIdx >= 0) {
        comments[existingIdx] = {
          ...comments[existingIdx],
          id: resolvedId,
          parentCommentId: resolvedParent || comments[existingIdx].parentCommentId || '',
          syncStatus: item.status,
          syncError: item.lastError || '',
          mutationId: item.id,
        };
      } else {
        const shouldRenderSentFallback =
          item.status === 'sent' && Date.now() - (item.settledAt || 0) < 15000;
        if (MUTATION_ONLY_TYPES.has(item.status) || shouldRenderSentFallback) {
          comments.push({
            id: resolvedId,
            tempId: item.tempId,
            mutationId: item.id,
            parentCommentId: resolvedParent,
            content: item.meta?.content || '',
            authorLabel: item.meta?.authorLabel || 'Bạn',
            authorAvatarColor: item.meta?.authorAvatarColor || '#D66885',
            isAnonAuthorReply: Boolean(item.meta?.isAnonAuthorReply),
            isMine: true,
            createdAt: item.createdAt,
            syncStatus: item.status,
            syncError: item.lastError || '',
          });
          commentCount += 1;
        }
      }
      continue;
    }

    if (item.kind === 'comment_edit') {
      const targetId = resolveMappedId(item.meta?.commentId || item.payload?.commentId, idMap);
      const idx = comments.findIndex((c) => c.id === targetId);
      if (idx >= 0) {
        if (item.status === 'failed') {
          comments[idx] = {
            ...comments[idx],
            editError: item.lastError || 'Không thể lưu chỉnh sửa.',
            failedEditText: item.meta?.content || '',
            editMutationId: item.id,
          };
        } else {
          comments[idx] = {
            ...comments[idx],
            content: item.meta?.content ?? comments[idx].content,
            syncStatus: item.status,
            syncError: '',
            editMutationId: item.id,
          };
        }
      }
      continue;
    }

    if (item.kind === 'comment_delete') {
      const targetId = resolveMappedId(item.meta?.commentId || item.payload?.commentId, idMap);
      if (item.status === 'failed') {
        const idx = comments.findIndex((c) => c.id === targetId);
        if (idx >= 0) {
          comments[idx] = {
            ...comments[idx],
            deleteError: item.lastError || 'Không thể xóa bình luận.',
            deleteMutationId: item.id,
          };
        }
      } else {
        const hadIdx = comments.findIndex((c) => c.id === targetId);
        if (hadIdx >= 0) {
          comments = comments.filter((c) => c.id !== targetId);
          commentCount = Math.max(0, commentCount - 1);
        }
      }
      continue;
    }

    if (item.kind === 'encouragement_add') {
      // Strictly ONLY visible to the current signed-in sender (never expose across users)
      if (!currentUserId || item.ownerUserId !== currentUserId) continue;
      const resolvedEncId = resolveMappedId(item.tempId, idMap);
      const existingIdx = privateEncouragements.findIndex(
        (pm) => pm.id === resolvedEncId || (item.tempId && pm.id === item.tempId)
      );
      if (existingIdx >= 0) {
        privateEncouragements[existingIdx] = {
          ...privateEncouragements[existingIdx],
          id: resolvedEncId,
          syncStatus: item.status,
          syncError: item.lastError || '',
          mutationId: item.id,
        };
      } else if (
        MUTATION_ONLY_TYPES.has(item.status) ||
        (item.status === 'sent' && Date.now() - (item.settledAt || 0) < 15000)
      ) {
        privateEncouragements.push({
          id: resolvedEncId,
          tempId: item.tempId,
          mutationId: item.id,
          message: item.meta?.message || '',
          hideSenderName: Boolean(item.meta?.hideSenderName),
          senderLabel: 'Bạn đã gửi',
          isFromMe: true,
          createdAt: item.createdAt,
          syncStatus: item.status,
          syncError: item.lastError || '',
        });
      }
      continue;
    }

    if (item.kind === 'prayer_update_add') {
      const resolvedUpdId = resolveMappedId(item.tempId, idMap);
      const existingIdx = updates.findIndex(
        (u) => u.updateId === resolvedUpdId || (item.tempId && u.updateId === item.tempId)
      );
      if (existingIdx >= 0) {
        updates[existingIdx] = {
          ...updates[existingIdx],
          updateId: resolvedUpdId,
          syncStatus: item.status,
          syncError: item.lastError || '',
          mutationId: item.id,
        };
      } else if (
        MUTATION_ONLY_TYPES.has(item.status) ||
        (item.status === 'sent' && Date.now() - (item.settledAt || 0) < 15000)
      ) {
        updates.push({
          updateId: resolvedUpdId,
          mutationId: item.id,
          eventType: 'progress',
          content: item.meta?.content || '',
          milestoneAt: item.createdAt,
          createdAt: item.createdAt,
          syncStatus: item.status,
          syncError: item.lastError || '',
        });
      }
      continue;
    }

    if (item.kind === 'prayer_status_change' && item.status !== 'failed') {
      if (item.meta?.tempThanksPostId === basePost.postId) {
        postSyncBadge = {
          status: item.status,
          label: item.status === 'sent' ? 'Đã lưu ✓' : 'Đang đồng bộ...',
          mutationId: item.id,
        };
      } else {
        post.status = item.payload?.status || post.status;
        if (post.status === 'answered') {
          post.answeredAt = item.payload?.answeredAt || item.createdAt;
        }
        if (item.status !== 'sent' && !updates.some((u) => u.mutationId === item.id)) {
          const ev =
            post.status === 'answered'
              ? 'answered'
              : post.status === 'closed'
              ? 'closed'
              : 'progress';
          updates.push({
            updateId: `opt_st_${item.id}`,
            mutationId: item.id,
            eventType: ev,
            content: item.meta?.note || (ev === 'answered' ? 'Chúa đã nhậm lời cầu nguyện!' : 'Cập nhật trạng thái.'),
            milestoneAt: post.answeredAt || item.createdAt,
            createdAt: item.createdAt,
            syncStatus: item.status,
          });
        }
        postSyncBadge = {
          status: item.status,
          label: item.status === 'sent' ? 'Đã cập nhật ✓' : 'Đang đồng bộ trạng thái...',
          mutationId: item.id,
        };
      }
    }
  }

  if (deletedPostOptimistic) return null;

  comments.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  updates.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));

  return {
    ...post,
    comments,
    commentCount,
    privateEncouragements,
    updates,
    _syncBadge: postSyncBadge,
  };
}

/**
 * Extracts optimistic posts created in the current session queue that match filters
 * and are not yet present in `existingPosts`.
 */
export function getOptimisticPostsFromQueue(
  queueItems = [],
  idMap = {},
  currentUserId = '',
  existingPostIds = new Set(),
  matcher = null
) {
  const result = [];
  for (let i = queueItems.length - 1; i >= 0; i -= 1) {
    const item = queueItems[i];
    if (currentUserId && item.ownerUserId !== currentUserId) continue;
    if (item.kind === 'post_create' && item.meta?.optimisticPost) {
      const resolvedId = resolveMappedId(item.tempId, idMap);
      if (existingPostIds.has(resolvedId) || existingPostIds.has(item.tempId)) continue;
      if (item.status === 'sent' && Date.now() - (item.settledAt || 0) >= 15000) continue;
      const base = { ...item.meta.optimisticPost, postId: resolvedId };
      const resolved = resolvePostWithQueue(base, queueItems, idMap, currentUserId);
      if (resolved && (!matcher || matcher(resolved))) {
        result.push(resolved);
      }
    } else if (
      item.kind === 'prayer_status_change' &&
      item.meta?.optimisticThanksPost &&
      item.status !== 'failed'
    ) {
      const resolvedId = resolveMappedId(item.meta.tempThanksPostId, idMap);
      if (existingPostIds.has(resolvedId)) continue;
      if (item.status === 'sent' && Date.now() - (item.settledAt || 0) >= 15000) continue;
      const base = { ...item.meta.optimisticThanksPost, postId: resolvedId };
      const resolved = resolvePostWithQueue(base, queueItems, idMap, currentUserId);
      if (resolved && (!matcher || matcher(resolved))) {
        result.push(resolved);
      }
    }
  }
  return result;
}

/**
 * Overlays active queued/pending/failed check-in onto confirmed checkIns array.
 */
export function resolveCheckInsWithQueue(baseCheckIns = [], queueItems = [], todayKey = '', currentUserId = '') {
  if (!currentUserId || !Array.isArray(queueItems) || queueItems.length === 0) {
    return { checkIns: baseCheckIns, checkInMutation: null };
  }
  const myCheckInMut = [...queueItems]
    .reverse()
    .find(
      (item) =>
        item.ownerUserId === currentUserId &&
        item.kind === 'checkin' &&
        (MUTATION_ONLY_TYPES.has(item.status) ||
          (item.status === 'sent' && Date.now() - (item.settledAt || 0) < SENT_BADGE_TTL_MS))
    );

  if (!myCheckInMut) return { checkIns: baseCheckIns, checkInMutation: null };
  if (myCheckInMut.status === 'failed' || myCheckInMut.status === 'sent') {
    return { checkIns: baseCheckIns, checkInMutation: myCheckInMut };
  }

  const dk = todayKey || myCheckInMut.meta?.dateKey || '';
  const idx = baseCheckIns.findIndex((c) => c.userId === currentUserId && c.dateKey === dk);
  const optItem = {
    checkInId: idx >= 0 ? baseCheckIns[idx].checkInId : myCheckInMut.tempId || 'opt_ci',
    userId: currentUserId,
    dateKey: dk,
    mood: myCheckInMut.payload?.mood || '',
    note: String(myCheckInMut.payload?.note || '').trim(),
    checkedInAt: idx >= 0 ? baseCheckIns[idx].checkedInAt : myCheckInMut.createdAt,
  };
  const next =
    idx >= 0
      ? baseCheckIns.map((c, i) => (i === idx ? optItem : c))
      : [optItem, ...baseCheckIns];
  return { checkIns: next, checkInMutation: myCheckInMut };
}

function isRetryableNetworkOrLockError(err) {
  const code = String(err?.code || '').toUpperCase();
  if (
    code === 'FORBIDDEN' ||
    code === 'UNAUTHORIZED' ||
    code === 'VALIDATION_ERROR' ||
    code === 'NOT_FOUND' ||
    code === 'IDEMPOTENCY_CONFLICT' ||
    code === 'FEATURE_DISABLED'
  ) {
    return false;
  }
  return (
    code === 'BUSY' ||
    code === 'TIMEOUT' ||
    code === 'NETWORK_HTTP_ERROR' ||
    err?.name === 'TypeError' ||
    /quá lâu|đang bận|Failed to fetch|NetworkError|thử lại/i.test(String(err?.message || ''))
  );
}

/**
 * Creates a bounded-concurrency, per-scope-serialized, session-isolated mutation queue manager.
 */
export function createMutationQueueManager({
  executeRpc,
  onChange,
  onSettled,
  onFailed,
  onUnauthorized,
  maxConcurrent = 2,
  maxRetries = 2,
}) {
  let items = [];
  let idMap = {};
  let mutationServerIdMap = {};
  let inFlightCount = 0;
  let activeSessionGen = 0;
  const activeLanes = new Set();
  const timers = new Set();
  let disposed = false;

  function emitChange() {
    if (!disposed && onChange) {
      onChange({
        items: items.slice(),
        idMap: { ...idMap },
        mutationServerIdMap: { ...mutationServerIdMap },
      });
    }
  }

  function effectiveScopeKey(item) {
    if (item.targetPostId) {
      return `post:${resolveMappedId(item.targetPostId, idMap)}`;
    }
    return item.scopeKey || 'global';
  }

  function findItem(id) {
    return items.find((x) => x.id === id) || null;
  }

  function scheduleRetryOrPump(delayMs, fn) {
    if (disposed) return;
    const t = setTimeout(() => {
      timers.delete(t);
      if (!disposed) fn();
    }, delayMs);
    timers.add(t);
  }

  function pruneOldSentItems() {
    const cutoff = Date.now() - 20000;
    const before = items.length;
    items = items.filter((x) => !(x.status === 'sent' && x.settledAt && x.settledAt < cutoff));
    if (items.length !== before) emitChange();
  }

  function prepareDispatchPayload(item) {
    const resolvedPostId = item.targetPostId ? resolveMappedId(item.targetPostId, idMap) : '';
    const payload = { ...(item.payload || {}), clientMutationId: item.clientMutationId };

    if (resolvedPostId && payload.postId !== undefined) {
      payload.postId = resolvedPostId;
    }

    if (item.kind === 'comment_add' && item.meta?.parentCommentId) {
      const resolvedParent = resolveMappedId(item.meta.parentCommentId, idMap);
      if (isTempId(resolvedParent)) {
        return {
          blockedError: 'Bình luận gốc chưa được đồng bộ. Vui lòng thử lại bình luận gốc trước.',
        };
      }
      payload.parentCommentId = resolvedParent;
    }

    if ((item.kind === 'comment_edit' || item.kind === 'comment_delete') && item.meta?.commentId) {
      const resolvedCmtId = resolveMappedId(item.meta.commentId, idMap);
      if (isTempId(resolvedCmtId)) {
        return {
          blockedError: 'Bình luận gốc chưa lưu xong trên máy chủ.',
        };
      }
      payload.commentId = resolvedCmtId;
    }

    if (resolvedPostId && isTempId(resolvedPostId) && item.kind !== 'post_create') {
      return {
        blockedError: 'Bài đăng gốc chưa đồng bộ lên máy chủ.',
      };
    }

    return { payload };
  }

  async function runItem(item, laneKey) {
    const startGen = item.sessionGen;
    item.status = item.attempts > 0 ? 'retrying' : 'pending';
    item.updatedAt = new Date().toISOString();
    emitChange();

    const prep = prepareDispatchPayload(item);
    if (prep.blockedError) {
      inFlightCount = Math.max(0, inFlightCount - 1);
      activeLanes.delete(laneKey);
      item.status = 'failed';
      item.lastError = prep.blockedError;
      item.updatedAt = new Date().toISOString();
      emitChange();
      if (onFailed) onFailed(item, new Error(prep.blockedError));
      pump();
      return;
    }

    try {
      item.attempts += 1;
      const res = await executeRpc(item.action, prep.payload, {
        sessionGen: startGen,
        mutationId: item.id,
      });

      if (disposed || startGen !== activeSessionGen) {
        return;
      }

      // Map temporary IDs -> official canonical server IDs deterministically
      if (item.tempId) {
        let serverEntityId = '';
        if (item.kind === 'comment_add') {
          serverEntityId = res.createdCommentId || '';
          if (!serverEntityId && Array.isArray(res.post?.comments)) {
            const mine = [...res.post.comments]
              .reverse()
              .find((c) => c.isMine && c.content === item.meta?.content);
            if (mine?.id) serverEntityId = mine.id;
          }
        } else if (item.kind === 'encouragement_add') {
          serverEntityId = res.createdEncouragementId || '';
          if (!serverEntityId && Array.isArray(res.post?.privateEncouragements)) {
            const mine = [...res.post.privateEncouragements]
              .reverse()
              .find((pm) => pm.isFromMe && pm.message === item.meta?.message);
            if (mine?.id) serverEntityId = mine.id;
          }
        } else if (item.kind === 'prayer_update_add') {
          serverEntityId = res.createdUpdateId || '';
          if (!serverEntityId && Array.isArray(res.post?.updates)) {
            const last = [...res.post.updates]
              .reverse()
              .find((u) => u.content === item.meta?.content);
            if (last?.updateId) serverEntityId = last.updateId;
          }
        } else if (item.kind === 'post_create') {
          serverEntityId = res.post?.postId || '';
        }

        if (serverEntityId) {
          idMap[item.tempId] = serverEntityId;
          mutationServerIdMap[item.id] = serverEntityId;
        }
      }

      if (item.kind === 'prayer_status_change' && item.meta?.tempThanksPostId && res.linkedThanksgivingId) {
        idMap[item.meta.tempThanksPostId] = res.linkedThanksgivingId;
      }

      item.status = 'sent';
      item.lastError = '';
      item.settledAt = Date.now();
      item.serverResult = res;
      item.updatedAt = new Date().toISOString();
      inFlightCount = Math.max(0, inFlightCount - 1);
      activeLanes.delete(laneKey);

      if (onSettled) onSettled(item, res);
      emitChange();
      scheduleRetryOrPump(SENT_BADGE_TTL_MS + 100, pruneOldSentItems);
      pump();
    } catch (err) {
      if (disposed || startGen !== activeSessionGen) return;

      const msg = String(err?.message || 'Không thể kết nối máy chủ.');
      if (err?.code === 'UNAUTHORIZED' || /Phiên đăng nhập|chưa đăng nhập|tạm ngưng/i.test(msg)) {
        inFlightCount = Math.max(0, inFlightCount - 1);
        activeLanes.delete(laneKey);
        item.status = 'failed';
        item.lastError = msg;
        emitChange();
        if (onUnauthorized) onUnauthorized(msg);
        return;
      }

      // Automatic jittered backoff retry (reusing SAME clientMutationId!) on BUSY / transient network
      if (item.attempts <= maxRetries && isRetryableNetworkOrLockError(err)) {
        item.status = 'retrying';
        item.lastError = msg;
        item.updatedAt = new Date().toISOString();
        emitChange();
        const delay = (item.attempts === 1 ? 850 : 1900) + Math.floor(Math.random() * 550);
        scheduleRetryOrPump(delay, () => {
          if (startGen !== activeSessionGen) {
            inFlightCount = Math.max(0, inFlightCount - 1);
            activeLanes.delete(laneKey);
            return;
          }
          // Release lane cleanly & re-queue next attempt cleanly on the lane
          inFlightCount = Math.max(0, inFlightCount - 1);
          activeLanes.delete(laneKey);
          if (item.status === 'retrying') {
            item.status = 'queued';
            emitChange();
          }
          pump();
        });
        return;
      }

      inFlightCount = Math.max(0, inFlightCount - 1);
      activeLanes.delete(laneKey);
      item.status = 'failed';
      item.lastError = msg;
      item.updatedAt = new Date().toISOString();
      emitChange();
      if (onFailed) onFailed(item, err);
      pump();
    }
  }

  function pump() {
    if (disposed) return;
    while (inFlightCount < maxConcurrent) {
      const candidate = items.find((item) => {
        if (item.status !== 'queued') return false;
        if (item.sessionGen !== activeSessionGen) return false;
        const lane = effectiveScopeKey(item);
        if (activeLanes.has(lane)) return false;

        // Wait if parent dependency is queued/pending/retrying;
        // if parent failed, allow this item to run prep & fail gracefully WITHOUT stalling independent items!
        if (item.dependsOnMutationId) {
          const dep = findItem(item.dependsOnMutationId);
          if (dep && (dep.status === 'queued' || dep.status === 'pending' || dep.status === 'retrying')) {
            return false;
          }
        }
        return true;
      });

      if (!candidate) break;
      const laneKey = effectiveScopeKey(candidate);
      inFlightCount += 1;
      activeLanes.add(laneKey);
      runItem(candidate, laneKey);
    }
  }

  return {
    setSessionGen(gen) {
      activeSessionGen = Number(gen || 0);
    },

    enqueue(spec) {
      const scopeKey =
        spec.scopeKey || (spec.targetPostId ? `post:${spec.targetPostId}` : 'global');

      // Coalesce unstarted queued desired-state toggles so rapid multi-clicks don't spam GAS
      if (COALESCEABLE_KINDS.has(spec.kind)) {
        const queuedIdx = items.findIndex(
          (x) =>
            x.status === 'queued' &&
            x.sessionGen === activeSessionGen &&
            x.ownerUserId === spec.ownerUserId &&
            x.kind === spec.kind &&
            effectiveScopeKey(x) === (spec.targetPostId ? `post:${resolveMappedId(spec.targetPostId, idMap)}` : scopeKey)
        );
        if (queuedIdx >= 0) {
          const updatedItem = {
            ...items[queuedIdx],
            clientMutationId: spec.clientMutationId,
            payload: { ...(spec.payload || {}), clientMutationId: spec.clientMutationId },
            meta: { ...(items[queuedIdx].meta || {}), ...(spec.meta || {}) },
            updatedAt: new Date().toISOString(),
          };
          items[queuedIdx] = updatedItem;
          emitChange();
          pump();
          return updatedItem;
        }
      }

      const item = {
        id: spec.clientMutationId,
        clientMutationId: spec.clientMutationId,
        ownerUserId: spec.ownerUserId,
        sessionGen: activeSessionGen,
        action: spec.action,
        kind: spec.kind,
        scopeKey,
        targetPostId: spec.targetPostId || '',
        tempId: spec.tempId || '',
        dependsOnMutationId: spec.dependsOnMutationId || '',
        payload: { ...(spec.payload || {}), clientMutationId: spec.clientMutationId },
        meta: { ...(spec.meta || {}) },
        status: 'queued',
        attempts: 0,
        lastError: '',
        createdAt: spec.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        settledAt: 0,
        serverResult: null,
      };
      items = [...items, item];
      emitChange();
      pump();
      return item;
    },

    retryItem(mutationId, editPatch = null) {
      const target = findItem(mutationId);
      if (!target || target.status !== 'failed') return null;

      if (editPatch) {
        // Content changed -> mint fresh clientMutationId to avoid IDEMPOTENCY_CONFLICT!
        const nextMutId = editPatch.clientMutationId || `${target.clientMutationId}_e${Date.now().toString(36)}`;
        target.clientMutationId = nextMutId;
        target.payload = {
          ...(target.payload || {}),
          ...(editPatch.payloadPatch || {}),
          clientMutationId: nextMutId,
        };
        target.meta = { ...(target.meta || {}), ...(editPatch.metaPatch || {}) };
      }
      // If unchanged: reuse exact target.clientMutationId so GAS MutationLedger prevents duplicates!
      target.status = 'queued';
      target.attempts = 0;
      target.lastError = '';
      target.updatedAt = new Date().toISOString();

      // Also auto-retry any dependent children that failed solely because this parent failed
      for (const child of items) {
        if (child.dependsOnMutationId === target.id && child.status === 'failed') {
          child.status = 'queued';
          child.attempts = 0;
          child.lastError = '';
        }
      }

      emitChange();
      pump();
      return target;
    },

    cancelItem(mutationId) {
      const target = findItem(mutationId);
      if (!target) return false;
      // Remove cancelled failed/queued item and any uncommitted dependents
      items = items.filter((x) => x.id !== mutationId && x.dependsOnMutationId !== mutationId);
      emitChange();
      return true;
    },

    reconcileFromServer(reconciledMap = {}) {
      if (!reconciledMap || typeof reconciledMap !== 'object') return false;
      let changed = false;
      for (const item of items) {
        if (item.status === 'sent') continue;
        const rec = reconciledMap[item.clientMutationId];
        if (rec?.ok) {
          if (item.tempId && rec.serverId) {
            idMap[item.tempId] = rec.serverId;
            mutationServerIdMap[item.id] = rec.serverId;
          }
          item.status = 'sent';
          item.lastError = '';
          item.settledAt = Date.now();
          changed = true;
        }
      }
      if (changed) {
        emitChange();
        scheduleRetryOrPump(SENT_BADGE_TTL_MS + 100, pruneOldSentItems);
        pump();
      }
      return changed;
    },

    clearSession(nextGen = activeSessionGen + 1) {
      activeSessionGen = Number(nextGen);
      for (const t of timers) clearTimeout(t);
      timers.clear();
      inFlightCount = 0;
      activeLanes.clear();
      items = [];
      idMap = {};
      mutationServerIdMap = {};
      emitChange();
    },

    hasUnsynced(ownerUserId) {
      const matching = items.filter(
        (x) =>
          (!ownerUserId || x.ownerUserId === ownerUserId) &&
          (x.status === 'queued' ||
            x.status === 'pending' ||
            x.status === 'retrying' ||
            x.status === 'failed')
      );
      return {
        total: matching.length,
        pendingCount: matching.filter((x) => x.status !== 'failed').length,
        failedCount: matching.filter((x) => x.status === 'failed').length,
        items: matching,
      };
    },

    getSnapshot() {
      return { items: items.slice(), idMap: { ...idMap }, mutationServerIdMap: { ...mutationServerIdMap } };
    },

    dispose() {
      disposed = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
  };
}
