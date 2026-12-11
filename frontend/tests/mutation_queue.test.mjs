import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMutationQueueManager,
  mergeServerPost,
  resolveCheckInsWithQueue,
  resolvePostWithQueue,
} from '../src/services/mutationQueue.js';
import { createGasTestSandbox } from './gasTestSandbox.mjs';

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

test('Queue: 10 consecutive comments execute in lane order without blocking UI & preserve chronological projection', async () => {
  const dispatched = [];
  let maxSimultaneousSamePost = 0;
  let currentOnPost = 0;
  let seq = 0;

  let latestSnap = { items: [], idMap: {}, mutationServerIdMap: {} };
  const serverComments = [];
  let canonicalPost = {
    postId: 'ltr_1',
    postType: 'prayer',
    subjectScope: 'group',
    anonymous: false,
    isMine: true,
    commentCount: 0,
    comments: [],
    privateEncouragements: [],
    updates: [],
  };

  const mgr = createMutationQueueManager({
    maxConcurrent: 2,
    maxRetries: 1,
    executeRpc: async (action, payload) => {
      currentOnPost += 1;
      maxSimultaneousSamePost = Math.max(maxSimultaneousSamePost, currentOnPost);
      dispatched.push({ action, payload });
      await delay(15);
      seq += 1;
      const newCmtId = `cmt_srv_${seq}`;
      serverComments.push({
        id: newCmtId,
        parentCommentId: payload.parentCommentId || '',
        content: payload.content,
        authorLabel: 'User A',
        isMine: true,
        createdAt: new Date(Date.now() + seq).toISOString(),
      });
      canonicalPost = {
        ...canonicalPost,
        commentCount: serverComments.length,
        comments: serverComments.slice(-3), // GAS feed slice(-3)!
        hasMoreComments: serverComments.length > 3,
      };
      currentOnPost -= 1;
      return { ok: true, post: canonicalPost, createdCommentId: newCmtId };
    },
    onChange: (snap) => {
      latestSnap = snap;
    },
    onSettled: () => {},
    onFailed: () => {},
  });

  mgr.setSessionGen(1);

  const t0 = performance.now();
  const baseSeed = { ...canonicalPost };
  for (let i = 1; i <= 10; i += 1) {
    mgr.enqueue({
      clientMutationId: `mut_c_${i}`,
      ownerUserId: 'u1',
      action: 'addComment',
      kind: 'comment_add',
      targetPostId: 'ltr_1',
      tempId: `opt_cmt_${i}`,
      payload: { postId: 'ltr_1', content: `Comment #${i}`, parentCommentId: '' },
      meta: { content: `Comment #${i}`, authorLabel: 'User A' },
      createdAt: new Date(Date.now() + i).toISOString(),
    });
  }
  const enqueue10Ms = performance.now() - t0;

  assert.ok(enqueue10Ms < 25, `Enqueueing 10 items took too long: ${enqueue10Ms}ms`);

  // Immediately before backend confirms ANY item, UI sees ALL 10 comments optimistically!
  const immediateView = resolvePostWithQueue(baseSeed, latestSnap.items, latestSnap.idMap, 'u1');
  assert.equal(immediateView.comments.length, 10);
  assert.equal(immediateView.commentCount, 10);

  // Wait for all 10 serialized background RPCs to finish
  for (let k = 0; k < 50; k += 1) {
    if (latestSnap.items.every((x) => x.status === 'sent')) break;
    await delay(15);
  }

  assert.equal(maxSimultaneousSamePost, 1, 'Same-post comments MUST serialize 1 at a time');
  assert.equal(dispatched.length, 10);
  assert.equal(latestSnap.items.every((x) => x.status === 'sent'), true);

  // Union merge keeps all 10 confirmed comments even though GAS returned slice(-3)
  let mergedCanon = baseSeed;
  for (let i = 0; i < 10; i += 1) {
    mergedCanon = mergeServerPost(mergedCanon, {
      ...baseSeed,
      commentCount: i + 1,
      comments: serverComments.slice(0, i + 1).slice(-3),
    });
  }
  assert.equal(mergedCanon.comments.length, 10);
});

test('Queue: Failure isolation, dependent reply blocking, unchanged clientMutationId retry & edited retry', async () => {
  let latestSnap = { items: [], idMap: {} };
  const calls = [];
  let failMutA = true;

  const mgr = createMutationQueueManager({
    maxConcurrent: 2,
    maxRetries: 0,
    executeRpc: async (action, payload) => {
      calls.push({ action, payload });
      await delay(10);
      if (action === 'addComment' && payload.content === 'Comment A' && failMutA) {
        const err = new Error('Simulated Validation or Hard Failure');
        err.code = 'VALIDATION_ERROR';
        throw err;
      }
      if (action === 'addComment') {
        const sid = payload.clientMutationId === 'mut_A' ? 'cmt_srv_A' : `cmt_srv_${calls.length}`;
        return {
          ok: true,
          createdCommentId: sid,
          post: {
            postId: 'ltr_2',
            commentCount: 1,
            comments: [
              {
                id: sid,
                parentCommentId: payload.parentCommentId || '',
                content: payload.content,
                authorLabel: 'User 1',
                isMine: true,
                createdAt: new Date().toISOString(),
              },
            ],
            privateEncouragements: [],
            updates: [],
          },
        };
      }
      return { ok: true };
    },
    onChange: (snap) => {
      latestSnap = snap;
    },
  });
  mgr.setSessionGen(1);

  // Enqueue Comment A (will fail), Reply D depending on A, and independent Comment B + Reaction
  mgr.enqueue({
    clientMutationId: 'mut_A',
    ownerUserId: 'u1',
    action: 'addComment',
    kind: 'comment_add',
    targetPostId: 'ltr_2',
    tempId: 'opt_cmt_A',
    payload: { postId: 'ltr_2', content: 'Comment A', parentCommentId: '' },
    meta: { content: 'Comment A', authorLabel: 'User 1' },
  });
  mgr.enqueue({
    clientMutationId: 'mut_Reply_D',
    ownerUserId: 'u1',
    action: 'addComment',
    kind: 'comment_add',
    targetPostId: 'ltr_2',
    tempId: 'opt_cmt_D',
    dependsOnMutationId: 'mut_A',
    payload: { postId: 'ltr_2', content: 'Reply D', parentCommentId: 'opt_cmt_A' },
    meta: { content: 'Reply D', parentCommentId: 'opt_cmt_A', authorLabel: 'User 1' },
  });
  mgr.enqueue({
    clientMutationId: 'mut_B',
    ownerUserId: 'u1',
    action: 'addComment',
    kind: 'comment_add',
    targetPostId: 'ltr_2',
    tempId: 'opt_cmt_B',
    payload: { postId: 'ltr_2', content: 'Comment B', parentCommentId: '' },
    meta: { content: 'Comment B', authorLabel: 'User 1' },
  });

  for (let k = 0; k < 40; k += 1) {
    const a = latestSnap.items.find((x) => x.id === 'mut_A');
    const b = latestSnap.items.find((x) => x.id === 'mut_B');
    const d = latestSnap.items.find((x) => x.id === 'mut_Reply_D');
    if (a?.status === 'failed' && d?.status === 'failed' && b?.status === 'sent') break;
    await delay(10);
  }

  // Verify Reply D NEVER sent an invalid temp parent ID `opt_cmt_A` to backend!
  assert.equal(calls.some((c) => c.payload.parentCommentId === 'opt_cmt_A'), false);
  // Independent Comment B succeeded despite Comment A failing!
  assert.equal(latestSnap.items.find((x) => x.id === 'mut_B').status, 'sent');
  assert.equal(latestSnap.items.find((x) => x.id === 'mut_A').status, 'failed');
  assert.equal(latestSnap.items.find((x) => x.id === 'mut_Reply_D').status, 'failed');

  // Now retry Comment A UNCHANGED -> MUST reuse exact clientMutationId 'mut_A', AND auto-re-dispatch Reply D with resolved 'cmt_srv_A'!
  failMutA = false;
  mgr.retryItem('mut_A', null);

  for (let k = 0; k < 40; k += 1) {
    if (latestSnap.items.every((x) => x.status === 'sent')) break;
    await delay(10);
  }

  const retriedA = calls.filter((c) => c.payload.content === 'Comment A').pop();
  const sentReplyD = calls.find((c) => c.payload.content === 'Reply D');
  assert.equal(retriedA.payload.clientMutationId, 'mut_A');
  assert.equal(sentReplyD.payload.parentCommentId, 'cmt_srv_A');

  // Edited retry mints a NEW clientMutationId while untouched retry keeps original ID
  let sentEditCid = '';
  const mgr2 = createMutationQueueManager({
    maxRetries: 0,
    executeRpc: async (_action, payload) => {
      sentEditCid = payload.clientMutationId;
      throw Object.assign(new Error('Validation fail'), { code: 'VALIDATION_ERROR' });
    },
    onChange: (snap) => {
      latestSnap = snap;
    },
  });
  mgr2.setSessionGen(1);
  mgr2.enqueue({
    clientMutationId: 'orig_mut_1',
    ownerUserId: 'u1',
    action: 'addComment',
    kind: 'comment_add',
    targetPostId: 'ltr_9',
    tempId: 'opt_9',
    payload: { postId: 'ltr_9', content: 'old text' },
    meta: { content: 'old text' },
  });
  await delay(20);
  mgr2.retryItem('orig_mut_1', {
    clientMutationId: 'edited_mut_2',
    payloadPatch: { content: 'new edited text' },
    metaPatch: { content: 'new edited text' },
  });
  await delay(20);
  assert.equal(sentEditCid, 'edited_mut_2');
});

test('Queue + GAS Sandbox: Silent disconnect reconciliation via retry AND syncDelta reconciledMutations (0 duplicates)', async () => {
  const { callDoPost } = createGasTestSandbox();
  const l1 = callDoPost('login', '', { username: 'vochiduc', password: '123456' });
  const m1Token = l1.token;
  const boot = callDoPost('bootstrap', m1Token, { limit: 15 });
  const created = callDoPost('savePost', m1Token, {
    postType: 'prayer',
    subjectScope: 'group',
    anonymous: false,
    title: 'Test reconciliation post',
    content: 'Testing disconnect reconciliation on GAS Sandbox',
    clientMutationId: 'seed_recon_1',
  });
  const targetPost = created.post;

  let latestSnap = { items: [], idMap: {} };
  let simulateDropResponse = true;

  const mgr = createMutationQueueManager({
    maxRetries: 0,
    executeRpc: async (action, payload) => {
      // Backend actually EXECUTES & COMMITS cleanly, but simulate Wi-Fi drop before HTTP response arrives!
      const serverRes = callDoPost(action, m1Token, payload);
      if (simulateDropResponse) {
        const netErr = new Error('Simulated dropped connection after server write');
        netErr.code = 'TIMEOUT';
        throw netErr;
      }
      return serverRes;
    },
    onChange: (snap) => {
      latestSnap = snap;
    },
  });
  mgr.setSessionGen(1);

  mgr.enqueue({
    clientMutationId: 'drop_mut_1',
    ownerUserId: boot.user.userId,
    action: 'addComment',
    kind: 'comment_add',
    targetPostId: targetPost.postId,
    tempId: 'opt_drop_1',
    payload: { postId: targetPost.postId, content: 'Amen! Saved before drop', parentCommentId: '' },
    meta: { content: 'Amen! Saved before drop', authorLabel: boot.user.displayName },
  });

  for (let k = 0; k < 30; k += 1) {
    if (latestSnap.items[0]?.status === 'failed') break;
    await delay(10);
  }
  assert.equal(latestSnap.items[0].status, 'failed');

  // Reconnect & run syncDelta with pendingClientMutations (BEFORE even clicking Retry!)
  const deltaRes = callDoPost('syncDelta', m1Token, {
    sinceRevisions: boot.revisions,
    loadedPostLimit: 15,
    pendingClientMutations: [{ clientMutationId: 'drop_mut_1', action: 'addComment' }],
  });
  assert.equal(deltaRes.ok, true);
  assert.ok(deltaRes.reconciledMutations?.drop_mut_1?.ok);
  const officialCommentId = deltaRes.reconciledMutations.drop_mut_1.serverId;
  assert.ok(officialCommentId.startsWith('cmt_'));

  mgr.reconcileFromServer(deltaRes.reconciledMutations);
  assert.equal(latestSnap.items[0].status, 'sent');
  assert.equal(latestSnap.idMap.opt_drop_1, officialCommentId);

  // Even if retried manually on GAS, MutationLedger prevents duplicates and returns exact count
  simulateDropResponse = false;
  const replayRes = callDoPost('addComment', m1Token, {
    postId: targetPost.postId,
    content: 'Amen! Saved before drop',
    parentCommentId: '',
    clientMutationId: 'drop_mut_1',
  });
  assert.equal(replayRes.createdCommentId, officialCommentId);
  const matchingComments = replayRes.post.comments.filter((c) => c.content === 'Amen! Saved before drop');
  assert.equal(matchingComments.length, 1);
});

test('Security & Coalescing: Account logout wipes queue, private encouragements never leak cross-user, rapid toggles coalesce', async () => {
  let rpcCount = 0;
  let lastIcon = '';
  let latestSnap = { items: [], idMap: {} };

  const mgr = createMutationQueueManager({
    maxConcurrent: 2,
    maxRetries: 0,
    executeRpc: async (_action, payload) => {
      rpcCount += 1;
      lastIcon = payload.icon;
      await delay(25);
      return { ok: true, post: { postId: 'ltr_3', myReaction: payload.icon, reactionCounts: payload.icon ? { [payload.icon]: 1 } : {}, comments: [], privateEncouragements: [], updates: [] } };
    },
    onChange: (snap) => {
      latestSnap = snap;
    },
  });
  mgr.setSessionGen(1);

  // Rapidly click ❤️ -> 🙏 -> 🤗 -> '' within synchronous tick
  mgr.enqueue({ clientMutationId: 'r1', ownerUserId: 'usr_a', action: 'setReaction', kind: 'reaction_set', targetPostId: 'ltr_3', payload: { postId: 'ltr_3', icon: '❤️' } });
  mgr.enqueue({ clientMutationId: 'r2', ownerUserId: 'usr_a', action: 'setReaction', kind: 'reaction_set', targetPostId: 'ltr_3', payload: { postId: 'ltr_3', icon: '🙏' } });
  mgr.enqueue({ clientMutationId: 'r3', ownerUserId: 'usr_a', action: 'setReaction', kind: 'reaction_set', targetPostId: 'ltr_3', payload: { postId: 'ltr_3', icon: '🤗' } });

  // First call started synchronously (`r1`), queued `r2` coalesced directly into `r3`!
  await delay(80);
  assert.equal(rpcCount, 2, 'Should coalesce queued reaction clicks instead of firing 3 requests');
  assert.equal(lastIcon, '🤗');

  // Strict cross-user isolation on optimistic Private Encouragement projection
  mgr.enqueue({
    clientMutationId: 'enc_priv_1',
    ownerUserId: 'usr_a',
    action: 'sendEncouragement',
    kind: 'encouragement_add',
    targetPostId: 'ltr_3',
    tempId: 'opt_enc_1',
    payload: { postId: 'ltr_3', message: 'Secret encouragement from A', hideSenderName: true },
    meta: { message: 'Secret encouragement from A', hideSenderName: true },
  });

  const basePost = { postId: 'ltr_3', comments: [], privateEncouragements: [], updates: [] };
  const viewUserA = resolvePostWithQueue(basePost, latestSnap.items, latestSnap.idMap, 'usr_a');
  const viewUserB = resolvePostWithQueue(basePost, latestSnap.items, latestSnap.idMap, 'usr_b');
  assert.equal(viewUserA.privateEncouragements.length, 1);
  assert.equal(viewUserB.privateEncouragements.length, 0, 'Optimistic private encouragement MUST NOT appear for another user');

  // CheckIn projection parity
  const ciProj = resolveCheckInsWithQueue([], [
    {
      ownerUserId: 'usr_a',
      kind: 'checkin',
      status: 'pending',
      tempId: 'opt_ci_1',
      payload: { mood: '🌸 Bình an', note: 'Morning' },
      meta: { dateKey: '2026-12-11' },
      createdAt: new Date().toISOString(),
    },
  ], '2026-12-11', 'usr_a');
  assert.equal(ciProj.checkIns.length, 1);
  assert.equal(ciProj.checkIns[0].mood, '🌸 Bình an');

  // Session clear on logout drops all items cleanly
  mgr.clearSession(2);
  assert.equal(mgr.getSnapshot().items.length, 0);
});
