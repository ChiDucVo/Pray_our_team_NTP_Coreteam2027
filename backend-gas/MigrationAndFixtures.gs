/**
 * Migration (Additive v1 -> v2) & Synthetic Test Fixtures
 * Run `runMigrationDryRun()` first on a copied/TEST spreadsheet before running `runMigrationExecute()`.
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

  // 4. Ensure default settings, seed accounts (only if Users empty), and SyncRevisions
  if (!dryRun) {
    seedDefaultSettingsV2_(ctx);
    seedInitialAccountsIfEmpty_(ctx);
    seedRevisionsIfMissing_(ctx);
  }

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

function seedInitialAccountsIfEmpty_(ctx) {
  var users = readTable_(ctx, 'Users');
  if (users.length > 0) return;

  var now = new Date().toISOString();
  var seeds = [
    {
      userId: 'usr_admin',
      username: 'admin',
      fullName: 'Người quan sát',
      passwordHash: hashPasswordV2_('123456'),
      displayName: 'Người quan sát',
      needsNicknameSetup: false,
      isDefaultPassword: true,
      role: 'admin',
      avatarColor: '#A67B38',
      createdAt: now,
      lastSeenAt: '',
      isActive: true,
      passwordAlgoVersion: '2',
    },
    {
      userId: 'usr_vochiduc',
      username: 'vochiduc',
      fullName: 'Võ Chí Đức',
      passwordHash: hashPasswordV2_('123456'),
      displayName: '',
      needsNicknameSetup: true,
      isDefaultPassword: true,
      role: 'member',
      avatarColor: '#D66885',
      createdAt: now,
      lastSeenAt: '',
      isActive: true,
      passwordAlgoVersion: '2',
    },
    {
      userId: 'usr_tranlamphuongnhi',
      username: 'tranlamphuongnhi',
      fullName: 'Trần Lâm Phương Nhi',
      passwordHash: hashPasswordV2_('123456'),
      displayName: '',
      needsNicknameSetup: true,
      isDefaultPassword: true,
      role: 'member',
      avatarColor: '#74649B',
      createdAt: now,
      lastSeenAt: '',
      isActive: true,
      passwordAlgoVersion: '2',
    },
  ];
  seeds.forEach(function (u) {
    appendRecord_(ctx, 'Users', u);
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

/**
 * Generates multi-year SYNTHETIC test data ONLY on an explicitly flagged TEST spreadsheet.
 * Refuses to run if `IS_TEST_ENVIRONMENT` ScriptProperty is not set to 'true'.
 */
function seedSyntheticTestDataset(yearsCount) {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('IS_TEST_ENVIRONMENT') !== 'true') {
    throw new Error(
      'An toàn: Không chạy seed dữ liệu giả lập trên môi trường không phải TEST! Hãy đặt Script Property IS_TEST_ENVIRONMENT=true trên dự án TEST.'
    );
  }
  var ctx = createRequestContext_();
  migrateSchemaV2Internal_(false);

  var years = Math.min(5, Math.max(1, Number(yearsCount || 3)));
  var nowYear = Number(getTodayDateKey_().slice(0, 4));
  var testUsers = [];
  for (var i = 1; i <= 10; i++) {
    var uid = 'usr_test_' + i;
    testUsers.push(uid);
    if (!findById_(ctx, 'Users', 'userId', uid)) {
      appendRecord_(ctx, 'Users', {
        userId: uid,
        username: 'testmember' + i,
        fullName: 'Thành viên Test ' + i,
        passwordHash: hashPasswordV2_('test1234'),
        displayName: 'Test ' + i + ' 🌸',
        needsNicknameSetup: false,
        isDefaultPassword: false,
        role: 'member',
        avatarColor: '#D66885',
        createdAt: new Date().toISOString(),
        lastSeenAt: '',
        isActive: true,
        passwordAlgoVersion: '2',
      });
    }
  }

  var lettersSheet = getSpreadsheet_(ctx).getSheetByName('Letters');
  var rowsToAdd = [];
  for (var yOff = 0; yOff < years; yOff++) {
    var yr = nowYear - yOff;
    for (var m = 1; m <= 12; m += 2) {
      var mm = String(m).padStart(2, '0');
      var author = testUsers[(yOff + m) % testUsers.length];
      var isAnon = m % 4 === 1;
      var status = m % 3 === 0 ? 'answered' : 'praying';
      var iso = yr + '-' + mm + '-15T09:00:00.000Z';
      var title = 'Nan đề thử nghiệm ' + mm + '/' + yr;
      var content = 'Nội dung thử nghiệm cầu nguyện cho học tập và sức khỏe tháng ' + mm + ' năm ' + yr;
      rowsToAdd.push([
        'ltr_syn_' + yr + '_' + mm + '_' + Utilities.getUuid().slice(0, 6),
        author,
        isAnon ? 'personal' : 'group',
        title,
        content,
        JSON.stringify(['Học tập / Công việc', 'Sức khỏe']),
        m === 1,
        status,
        false,
        iso,
        iso,
        m % 5 === 0 ? 'thanksgiving' : 'prayer',
        isAnon,
        'team',
        status === 'answered' ? yr + '-' + mm + '-22T10:00:00.000Z' : '',
        '',
        '',
        '',
        1,
        normalizeVietnameseSearch_(title + ' ' + content),
        '',
      ]);
    }
  }

  if (rowsToAdd.length > 0) {
    lettersSheet
      .getRange(lettersSheet.getLastRow() + 1, 1, rowsToAdd.length, SHEET_SCHEMAS.Letters.length)
      .setValues(rowsToAdd);
  }
  bumpRevision_(ctx, ['posts', 'members']);
  return { seededPosts: rowsToAdd.length, years: years };
}
