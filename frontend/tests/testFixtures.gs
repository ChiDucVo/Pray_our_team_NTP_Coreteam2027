/**
 * Automated Test & Sandbox Fixtures (Node GAS Sandbox ONLY — NEVER deployed to Production Apps Script).
 */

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
