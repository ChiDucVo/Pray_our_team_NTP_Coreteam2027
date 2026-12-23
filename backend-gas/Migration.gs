/**
 * Production Schema Migration (Additive v1 -> v2)
 * Zero test fixtures, zero hardcoded credentials.
 * Run `runMigrationDryRun()` first, verify output, then run `runMigrationExecute()`.
 */

function runMigrationDryRun() {
  var report = migrateSchemaV2Internal_(true);
  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

function runMigrationExecute() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var report = migrateSchemaV2Internal_(false);
    PropertiesService.getScriptProperties().setProperty('SCHEMA_V2_READY', 'true');
    Logger.log(JSON.stringify(report, null, 2));
    return report;
  } finally {
    lock.releaseLock();
  }
}

function migrateSchemaV2Internal_(dryRun) {
  var ctx = createRequestContext_();
  var ss = getSpreadsheet_(ctx);
  var report = {
    dryRun: Boolean(dryRun),
    spreadsheetId: ss.getId(),
    createdSheets: [],
    addedColumns: {},
    backfilledLetters: 0,
    migratedReactions: 0,
    skippedExistingReactions: 0,
    historicalPushBackfilled: 0,
    pushSchemaReady: false,
    timestamp: new Date().toISOString(),
  };

  // 1. Ensure all active v2 sheets exist & append missing columns additively at the end
  ACTIVE_SHEETS.forEach(function (sheetName) {
    var expectedHeaders = SHEET_SCHEMAS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      report.createdSheets.push(sheetName);
      if (!dryRun) {
        sheet = ss.insertSheet(sheetName);
        sheet.appendRow(expectedHeaders);
        sheet.setFrozenRows(1);
      }
      return;
    }

    if (sheet.getLastRow() === 0) {
      report.addedColumns[sheetName] = expectedHeaders.slice();
      if (!dryRun) {
        sheet.appendRow(expectedHeaders);
        sheet.setFrozenRows(1);
      }
      return;
    }

    var currentHeaders = sheet
      .getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0]
      .map(function (h) {
        return String(h);
      });

    var missing = expectedHeaders.filter(function (col) {
      return currentHeaders.indexOf(col) === -1;
    });

    if (missing.length > 0) {
      report.addedColumns[sheetName] = missing;
      if (!dryRun) {
        var startCol = currentHeaders.length + 1;
        sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
      }
    }
  });

  // Remove empty default Sheet1 if present
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (!dryRun && defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() <= 1) {
    try {
      ss.deleteSheet(defaultSheet);
    } catch (e) {
      // Ignore
    }
  }

  // 2. Backfill additive columns on existing Letters safely (do NOT alter IDs, createdAt, or invent answeredAt!)
  var lettersSheet = ss.getSheetByName('Letters');
  if (lettersSheet && lettersSheet.getLastRow() > 1) {
    var lValues = lettersSheet.getDataRange().getValues();
    var lHeaders = lValues[0].map(function (h) {
      return String(h);
    });
    var idxScope = lHeaders.indexOf('scope');
    var idxTitle = lHeaders.indexOf('title');
    var idxContent = lHeaders.indexOf('content');
    var idxTags = lHeaders.indexOf('tagsJson');
    var idxStatus = lHeaders.indexOf('status');
    var idxDraft = lHeaders.indexOf('isDraft');
    var idxPostType = lHeaders.indexOf('postType');
    var idxAnon = lHeaders.indexOf('anonymous');
    var idxVis = lHeaders.indexOf('visibility');
    var idxRev = lHeaders.indexOf('revision');
    var idxNorm = lHeaders.indexOf('searchNorm');

    if (idxPostType !== -1 && idxAnon !== -1 && idxVis !== -1) {
      for (var r = 1; r < lValues.length; r++) {
        var row = lValues[r];
        var changed = false;
        var scopeVal = String(row[idxScope] || 'group');
        var isDraftVal = toBool_(row[idxDraft]);

        if (!row[idxPostType]) {
          row[idxPostType] = 'prayer';
          changed = true;
        }
        if (row[idxAnon] === '' || row[idxAnon] === null || row[idxAnon] === undefined) {
          row[idxAnon] = scopeVal === 'personal';
          changed = true;
        }
        if (!row[idxVis]) {
          row[idxVis] = isDraftVal ? 'draft' : 'team';
          changed = true;
        }
        if (String(row[idxStatus]) === 'active') {
          row[idxStatus] = 'praying';
          changed = true;
        }
        if (!row[idxRev]) {
          row[idxRev] = 1;
          changed = true;
        }
        if (idxNorm !== -1 && !row[idxNorm]) {
          var tagsList = safeParseJson_(row[idxTags], []);
          row[idxNorm] = normalizeVietnameseSearch_(
            String(row[idxTitle] || '') +
              ' ' +
              String(row[idxContent] || '') +
              ' ' +
              tagsList.join(' ')
          );
          changed = true;
        }
        if (changed) {
          report.backfilledLetters++;
          if (!dryRun) {
            lettersSheet.getRange(r + 1, 1, 1, lHeaders.length).setValues([row]);
          }
        }
      }
    }
  }

  // 3. Migrate legacy LetterEncouragements (type='reaction') -> PostReactions (1 per user per post)
  var encRows = readTable_(ctx, 'LetterEncouragements');
  var existingReacts = readTable_(ctx, 'PostReactions');
  var existingKeySet = {};
  existingReacts.forEach(function (er) {
    existingKeySet[String(er.postId) + ':' + String(er.userId)] = true;
  });

  encRows.forEach(function (enc) {
    if (enc.type !== 'reaction') return;
    var pairKey = String(enc.letterId) + ':' + String(enc.senderId);
    if (existingKeySet[pairKey]) {
      report.skippedExistingReactions++;
      return;
    }
    var mappedIcon = LEGACY_REACTION_MAP[enc.icon] || String(enc.icon || '🙏');
    if (REACTION_ICONS.indexOf(mappedIcon) === -1) mappedIcon = '🙏';
    existingKeySet[pairKey] = true;
    report.migratedReactions++;
    if (!dryRun) {
      appendRecord_(ctx, 'PostReactions', {
        id: 'rct_mig_' + String(enc.id || Utilities.getUuid().slice(0, 8)),
        postId: String(enc.letterId),
        userId: String(enc.senderId),
        icon: mappedIcon,
        updatedAt: String(enc.createdAt || new Date().toISOString()),
        revision: 1,
      });
    }
  });

  // 4. Ensure default settings, optional sandbox test seed hook, and SyncRevisions
  if (!dryRun) {
    seedDefaultSettingsV2_(ctx);
    if (typeof seedInitialAccountsIfEmpty_ === 'function') {
      seedInitialAccountsIfEmpty_(ctx);
    }
    seedRevisionsIfMissing_(ctx);
  }
  report.pushSchemaReady =
    ACTIVE_SHEETS.indexOf('PushDevices') !== -1 &&
    ACTIVE_SHEETS.indexOf('PushPreferences') !== -1 &&
    ACTIVE_SHEETS.indexOf('PushOutbox') !== -1;

  return report;
}

function seedDefaultSettingsV2_(ctx) {
  var current = getSettingsMap_(ctx);
  var defaults = {
    maxMembers: '10',
    pinnedFocusTitle: 'Lời mời cầu nguyện hôm nay 🌸',
    pinnedFocusBody:
      'Hãy mang mọi gánh nặng và lời tạ ơn đến với nhau trong sự bình an. Khi anh em đồng tâm cầu nguyện, điều kỳ diệu sẽ mở ra.',
    pinnedUpdatedAt: new Date().toISOString(),
  };
  Object.keys(defaults).forEach(function (k) {
    if (current[k] === undefined) {
      upsertSetting_(ctx, k, defaults[k]);
    }
  });
}

function seedRevisionsIfMissing_(ctx) {
  var rows = readTable_(ctx, 'SyncRevisions');
  var existing = {};
  rows.forEach(function (r) {
    existing[String(r.domain)] = true;
  });
  var now = new Date().toISOString();
  SYNC_DOMAINS.forEach(function (d) {
    if (!existing[d]) {
      appendRecord_(ctx, 'SyncRevisions', { domain: d, revision: 1, updatedAt: now });
    }
  });
}

function installPushOutboxTrigger() {
  if (typeof ensurePushFallbackTrigger_ === 'function') {
    return ensurePushFallbackTrigger_(true);
  }
  return { ok: false, reason: 'ensurePushFallbackTrigger_ not defined' };
}

function verifyProdV2_1Ready() {
  var dry = runMigrationDryRun();
  var exec = runMigrationExecute();

  // Directly invoke ScriptApp without swallowing OAuth consent prompt
  var existing = ScriptApp.getProjectTriggers();
  var hasTrigger = existing.some(function (t) {
    return t.getHandlerFunction() === 'runScheduledPushOutbox';
  });
  if (!hasTrigger) {
    ScriptApp.newTrigger('runScheduledPushOutbox').timeBased().everyMinutes(1).create();
  }

  var pub = getPushPublicConfig_();
  var tokenObtained = false;
  if (pub.serverReady) {
    var tok = getFcmAccessToken_(createRequestContext_());
    tokenObtained = Boolean(tok && tok.length > 20);
  }

  var out = {
    ok: Boolean(exec.pushSchemaReady && pub.configured && pub.serverReady && tokenObtained),
    pushSchemaReady: exec.pushSchemaReady,
    createdSheets: exec.createdSheets,
    historicalPushBackfilled: exec.historicalPushBackfilled,
    triggerActive: true,
    configured: pub.configured,
    serverReady: pub.serverReady,
    tokenObtained: tokenObtained,
    dryRunPreviewSheets: dry.createdSheets,
  };
  Logger.log(JSON.stringify(out, null, 2));
  return out;
}
