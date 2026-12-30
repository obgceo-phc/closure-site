/* =====================================================================
   신청서를 구글 시트에 저장하는 코드

   설치 방법 (처음 한 번만)
   1. 구글 드라이브에서 새 스프레드시트를 만듭니다.
   2. 메뉴에서 [확장 프로그램] → [Apps Script]를 누릅니다.
   3. 원래 있던 코드를 모두 지우고, 이 파일 내용을 전부 붙여 넣은 뒤 저장합니다.
   4. 위쪽 함수 목록에서 setup을 고르고 [실행]을 누릅니다.
      권한을 물으면 허용합니다. 시트에 탭 4개가 생기면 성공입니다.
   5. [배포] → [새 배포] → 유형 [웹 앱]
      - 다음 사용자 인증 정보로 실행: 나
      - 액세스 권한이 있는 사용자: 모든 사용자
   6. 나온 주소(https://script.google.com/macros/s/.../exec)를 복사해
      js/config.js의 FORM_URL 따옴표 사이에 붙여 넣습니다.

   이 코드를 나중에 고쳤다면
   [배포] → [배포 관리] → 연필 모양 → 버전 [새 버전] → [배포]를 눌러야 적용됩니다.
   이렇게 하면 주소가 바뀌지 않습니다.

   신청 내용에는 개인정보가 있으니 스프레드시트를 "링크가 있는 모든 사용자"에게
   공유하지 마세요.
   ===================================================================== */

// 새 신청이 오면 메일로 알림을 받을 주소. 비워 두면 메일을 보내지 않습니다.
// 이메일 주소는 Apps Script 화면에서만 적고, 깃허브에 올리는 파일에는 적지 마세요.
// 주소를 적은 뒤에는 setup을 한 번 더 실행해 메일 권한을 허용하세요.
var NOTIFY_EMAIL = '';

// 신청서 종류별 시트 이름과 칸. [신청서의 칸 이름, 시트에 표시할 제목, 필수 여부]
var FORMS = {
  apply: { sheet: '폐업지원신청', columns: [
    ['name', '이름/상호', true], ['phone', '휴대폰', true], ['region', '지역', true],
    ['business', '업종', true], ['area', '점포면적(평)'], ['close_date', '폐업(예정)일'],
    ['topics', '궁금한 것'], ['message', '문의 내용']
  ]},
  demolition: { sheet: '파트너_철거업체', columns: [
    ['company', '회사명', true], ['name', '담당자', true], ['phone', '연락처', true],
    ['email', '이메일', true], ['region', '가능지역', true], ['message', '소개']
  ]},
  consultant: { sheet: '파트너_컨설턴트', columns: [
    ['name', '이름', true], ['phone', '연락처', true], ['email', '이메일', true],
    ['fields', '분야'], ['region', '활동지역', true], ['message', '소개']
  ]},
  alarm: { sheet: '공고알림', columns: [
    ['name', '이름', true], ['phone', '휴대폰', true]
  ]}
};

// 처음 한 번 실행: 시트 탭과 제목 줄 만들기
function setup() {
  Object.keys(FORMS).forEach(function (type) { getSheet_(FORMS[type]); });
  if (NOTIFY_EMAIL) MailApp.getRemainingDailyQuota(); // 메일 권한 확인용
}

// 사이트에서 신청서를 보내면 실행됩니다.
function doPost(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.hp_check) return reply_({ ok: true }); // 숨은 칸이 채워짐 = 스팸. 저장하지 않음

    var form = FORMS.hasOwnProperty(p.form_type) ? FORMS[p.form_type] : null;
    if (!form) return reply_({ ok: false, error: '알 수 없는 신청서' });
    if (p.agree !== '동의') return reply_({ ok: false, error: '개인정보 동의 없음' });

    var missing = form.columns.some(function (c) { return c[2] && !clean_(p[c[0]]); });
    if (missing) return reply_({ ok: false, error: '필수 항목 누락' });

    var now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    var row = [now].concat(form.columns.map(function (c) { return clean_(p[c[0]]); }), ['동의', '']);

    // 동시에 여러 명이 신청해도 줄이 겹치지 않게 순서대로 저장
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var sheet = getSheet_(form);
      var range = sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length);
      range.setNumberFormat('@'); // 글자로 저장해야 전화번호 앞의 0이 남습니다
      range.setValues([row]);
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }

    notify_(form);
    return reply_({ ok: true });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: '저장 실패' });
  }
}

// 배포 주소를 브라우저로 열었을 때 보이는 확인용 문구
function doGet() {
  return ContentService.createTextOutput('신청서 저장 기능이 켜져 있습니다.');
}

function getSheet_(form) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(form.sheet);
  if (!sheet) {
    sheet = book.insertSheet(form.sheet);
    var titles = ['접수일시'].concat(form.columns.map(function (c) { return c[1]; }), ['개인정보 동의', '처리 메모']);
    sheet.getRange(1, 1, 1, titles.length).setValues([titles]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// 너무 긴 글은 자르고, 수식으로 실행될 수 있는 글자(=, +, -, @)는 일반 글자로 저장
function clean_(v) {
  var s = String(v || '').trim().slice(0, 2000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

// 알림 메일에는 개인정보를 넣지 않고, 새 신청이 있다는 사실만 알립니다.
function notify_(form) {
  if (!NOTIFY_EMAIL) return;
  try {
    MailApp.sendEmail(NOTIFY_EMAIL, '[폐업지원] 새 접수: ' + form.sheet,
      '새 신청이 접수되었습니다. 스프레드시트에서 확인하세요.\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
  } catch (err) {
    console.error(err); // 메일이 실패해도 접수는 정상 처리
  }
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
