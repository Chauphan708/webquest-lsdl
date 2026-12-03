/**
 * GOOGLE APPS SCRIPT BACKEND - WEBQUEST LỊCH SỬ VÀ ĐỊA LÍ 5
 * Trường Tiểu học Trung Nhứt (Lớp 5A2, Thốt Nốt, Cần Thơ)
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH (0Đ - DÙNG TÀI KHOẢN GOOGLE CỦA GIÁO VIÊN):
 * 1. Tạo một Google Sheet mới tại sheets.new (hoặc mở script.google.com tạo Project mới).
 * 2. Vào Tiện ích mở rộng -> Apps Script, dán toàn bộ mã tệp này vào Code.gs.
 * 3. Đổi tham số trong hàm runFirstTimeSetup() bên dưới thành mã PIN riêng của Thầy/Cô
 *    rồi chọn hàm `runFirstTimeSetup` trên thanh công cụ -> bấm Chạy (Run) 1 lần duy nhất.
 *    (Xóa mã PIN vừa gõ sau khi chạy xong để đảm bảo bí mật tuyệt đối).
 * 4. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment) -> Ứng dụng web (Web app):
 *    - Thực thi dưới tên (Execute as): Tôi (Me)
 *    - Người có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 5. Sao chép URL Ứng dụng web (/exec) dán vào ô "Kết nối Máy chủ Google Sheets" trong Cài đặt GV trên website.
 */

const PROP_KEYS = {
  SPREADSHEET_ID: 'WEBQUEST_SHEET_ID',
  DRIVE_FOLDER_ID: 'WEBQUEST_DRIVE_FOLDER_ID',
  PIN_SALT: 'WEBQUEST_ADMIN_SALT',
  PIN_HASH: 'WEBQUEST_ADMIN_PIN_HASH'
};

const SHEET_NAMES = {
  CONFIG: 'SiteConfig',
  TOPICS: 'Topics',
  SUBMISSIONS: 'Submissions'
};

const SUBMISSIONS_HEADERS = [
  'id',
  'topicId',
  'topicTitle',
  'groupName',
  'studentNames',
  'type',
  'title',
  'content',
  'quizChoice',
  'mediaUrl',
  'mediaFileId',
  'mediaMimeType',
  'badge',
  'levelTT27',
  'score',
  'teacherFeedback',
  'visible',
  'submittedAt',
  'createdAtIso'
];

/**
 * HÀM KHỞI TẠO LẦN ĐẦU: Tạo Google Sheet, Thư mục Google Drive và lưu mã PIN bí mật.
 * Sau khi chạy thành công, hãy XÓA hoặc thay chữ 'NHAP_MA_PIN_MOI_CUA_THAY_CO' lại như cũ.
 */
function runFirstTimeSetup() {
  const newPin = 'NHAP_MA_PIN_MOI_CUA_THAY_CO';
  return setupInitialEnvironment(newPin);
}

/**
 * Thiết lập hạ tầng Sheet + Drive + PIN hash (chạy trong trình soạn thảo Apps Script).
 * @param {string} plainPin Mã PIN bí mật do Giáo viên tự đặt (tối thiểu 4 ký tự).
 */
function setupInitialEnvironment(plainPin) {
  if (!plainPin || plainPin === 'NHAP_MA_PIN_MOI_CUA_THAY_CO' || String(plainPin).trim().length < 4) {
    throw new Error('Vui lòng thay NHAP_MA_PIN_MOI_CUA_THAY_CO bằng mã PIN riêng của Thầy/Cô (tối thiểu 4 ký tự) trước khi chạy.');
  }

  const props = PropertiesService.getScriptProperties();

  // 1. Tạo hoặc kết nối Google Sheet
  let ss = getOrCreateSpreadsheet_(props);
  ensureSheetsSchema_(ss);

  // 2. Tạo hoặc kết nối thư mục Google Drive lưu ảnh & file ghi âm của lớp 5A2
  const folder = getOrCreateDriveFolder_(props);

  // 3. Lưu mã PIN dưới dạng muối ngẫu nhiên + SHA-256 (tuyệt đối không lưu plaintext)
  const salt = Utilities.getUuid();
  const pinHash = hashPin_(salt, String(plainPin).trim());
  props.setProperty(PROP_KEYS.PIN_SALT, salt);
  props.setProperty(PROP_KEYS.PIN_HASH, pinHash);

  Logger.log('THÀNH CÔNG!');
  Logger.log('Google Sheet URL: ' + ss.getUrl());
  Logger.log('Google Drive Folder URL: ' + folder.getUrl());
  return {
    ok: true,
    sheetUrl: ss.getUrl(),
    folderUrl: folder.getUrl()
  };
}

/**
 * Cho phép Giáo viên đặt lại mã PIN mới bất kỳ lúc nào trực tiếp trong Apps Script Editor.
 * @param {string} newPin Mã PIN mới (tối thiểu 4 ký tự).
 */
function updateAdminPinFromScript(newPin) {
  if (!newPin || String(newPin).trim().length < 4) {
    throw new Error('Mã PIN phải có ít nhất 4 ký tự.');
  }
  const props = PropertiesService.getScriptProperties();
  const salt = Utilities.getUuid();
  const pinHash = hashPin_(salt, String(newPin).trim());
  props.setProperty(PROP_KEYS.PIN_SALT, salt);
  props.setProperty(PROP_KEYS.PIN_HASH, pinHash);
  return { ok: true };
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'ping';

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        service: 'WebQuest LSDL5 Trung Nhut',
        configured: isConfigured_()
      });
    }

    if (action === 'bootstrap') {
      return handleBootstrap_(params.token || '');
    }

    if (action === 'getMedia') {
      return handleGetMedia_(params.id || '');
    }

    return jsonResponse_({ ok: false, error: 'Yeu cau GET khong hop le.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Nhan du lieu POST voi Content-Type: text/plain;charset=utf-8 de tranh loi CORS preflight tren GitHub Pages.
 */
function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(rawBody);
    const action = payload.action || '';

    if (action === 'login') {
      return handleLogin_(payload.pin);
    }

    if (action === 'logout') {
      if (payload.token) {
        CacheService.getScriptCache().remove('sess_' + payload.token);
      }
      return jsonResponse_({ ok: true });
    }

    // Thao tác ghi cần LockService để 35 học sinh lớp 5A2 nộp đồng thời không đè dòng
    const lock = LockService.getScriptLock();
    const locked = lock.tryLock(15000);
    if (!locked) {
      return jsonResponse_({ ok: false, code: 'BUSY', error: 'He thong dang ban xu ly nhieu bai nop, vui long thu lai.' });
    }

    try {
      if (action === 'submitWork') {
        return handleSubmitWork_(payload.submission || {});
      }

      // Mọi hành động quản trị đều bắt buộc kiểm tra token phiên trên Server
      if (!verifySessionToken_(payload.token)) {
        return jsonResponse_({ ok: false, code: 'UNAUTHORIZED', error: 'Phien quan tri da het han hoac chua mo khoa.' });
      }

      if (action === 'saveSiteConfig') {
        return handleSaveSiteConfig_(payload.siteConfig || {});
      }
      if (action === 'saveTopics') {
        return handleSaveTopics_(payload.topics || []);
      }
      if (action === 'gradeSubmission') {
        return handleGradeSubmission_(payload);
      }
      if (action === 'deleteSubmission') {
        return handleDeleteSubmission_(payload.id);
      }
      if (action === 'seedDefaultsIfEmpty') {
        return handleSeedDefaultsIfEmpty_(payload.siteConfig, payload.topics, payload.submissions);
      }

      return jsonResponse_({ ok: false, error: 'Hanh dong khong ho tro.' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

// =========================================================================
// XU LY XAC THUC & PHIEN LAM VIEC GIAO VIEN
// =========================================================================

function handleLogin_(inputPin) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty(PROP_KEYS.PIN_SALT);
  const storedHash = props.getProperty(PROP_KEYS.PIN_HASH);

  if (!salt || !storedHash) {
    return jsonResponse_({
      ok: false,
      code: 'PIN_NOT_CONFIGURED',
      error: 'Giao vien chua chay ham setupInitialEnvironment trong Google Apps Script.'
    });
  }

  const candidateHash = hashPin_(salt, String(inputPin || '').trim());
  if (candidateHash !== storedHash) {
    return jsonResponse_({ ok: false, code: 'INVALID_PIN', error: 'Ma PIN khong dung.' });
  }

  const token = Utilities.getUuid() + '-' + Date.now();
  CacheService.getScriptCache().put('sess_' + token, '1', 21600); // 6 gio

  return jsonResponse_({
    ok: true,
    sessionToken: token,
    expiresInSec: 21600
  });
}

function verifySessionToken_(token) {
  if (!token || typeof token !== 'string') return false;
  return CacheService.getScriptCache().get('sess_' + token) === '1';
}

function hashPin_(salt, pin) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8);
  return raw.map(function (b) {
    const hex = (b < 0 ? b + 256 : b).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

// =========================================================================
// DOC & DONG BO DU LIEU
// =========================================================================

function handleBootstrap_(token) {
  const props = PropertiesService.getScriptProperties();
  const ss = getOrCreateSpreadsheet_(props);
  ensureSheetsSchema_(ss);

  const isAdmin = verifySessionToken_(token);
  const siteConfig = readSiteConfigFromSheet_(ss);
  const topics = readTopicsFromSheet_(ss);
  const allSubmissions = readSubmissionsFromSheet_(ss);
  const submissions = isAdmin
    ? allSubmissions
    : allSubmissions.filter(function (item) {
        return item.visible !== false;
      });

  // Tuyet doi xoa truong adminPin neu lo con sot trong du lieu cu
  if (siteConfig && Object.prototype.hasOwnProperty.call(siteConfig, 'adminPin')) {
    delete siteConfig.adminPin;
  }

  return jsonResponse_({
    ok: true,
    configured: isConfigured_(),
    isAdmin: isAdmin,
    siteConfig: siteConfig,
    topics: topics,
    submissions: submissions,
    syncedAt: new Date().toISOString()
  });
}

function handleSaveSiteConfig_(siteConfig) {
  const sanitized = JSON.parse(JSON.stringify(siteConfig || {}));
  delete sanitized.adminPin;

  const props = PropertiesService.getScriptProperties();
  const ss = getOrCreateSpreadsheet_(props);
  const sheet = ss.getSheetByName(SHEET_NAMES.CONFIG);

  const entries = Object.keys(sanitized).map(function (key) {
    return [key, JSON.stringify(sanitized[key]), new Date().toISOString()];
  });

  sheet.clearContents();
  sheet.appendRow(['key', 'json', 'updatedAt']);
  if (entries.length > 0) {
    sheet.getRange(2, 1, entries.length, 3).setValues(entries);
  }
  return jsonResponse_({ ok: true, updatedAt: new Date().toISOString() });
}

function handleSaveTopics_(topics) {
  if (!Array.isArray(topics)) {
    return jsonResponse_({ ok: false, error: 'Danh sach chu de khong hop le.' });
  }
  const props = PropertiesService.getScriptProperties();
  const ss = getOrCreateSpreadsheet_(props);
  const sheet = ss.getSheetByName(SHEET_NAMES.TOPICS);

  const rows = topics.map(function (t) {
    return [t.id || ('topic-' + Date.now()), JSON.stringify(t), new Date().toISOString()];
  });

  sheet.clearContents();
  sheet.appendRow(['id', 'json', 'updatedAt']);
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, 3).setValues(rows);
  }
  return jsonResponse_({ ok: true, count: rows.length, updatedAt: new Date().toISOString() });
}

function handleSeedDefaultsIfEmpty_(siteConfig, topics, submissions) {
  const props = PropertiesService.getScriptProperties();
  const ss = getOrCreateSpreadsheet_(props);
  ensureSheetsSchema_(ss);

  if (siteConfig && !readSiteConfigFromSheet_(ss)) {
    handleSaveSiteConfig_(siteConfig);
  }
  if (Array.isArray(topics) && topics.length > 0 && !readTopicsFromSheet_(ss)) {
    handleSaveTopics_(topics);
  }
  const existingSubs = readSubmissionsFromSheet_(ss);
  if (Array.isArray(submissions) && submissions.length > 0 && existingSubs.length === 0) {
    const subSheet = ss.getSheetByName(SHEET_NAMES.SUBMISSIONS);
    submissions.forEach(function (sub) {
      subSheet.appendRow(submissionToRow_(sub));
    });
  }
  return jsonResponse_({ ok: true });
}

// =========================================================================
// NOP BAI HOC SINH & LUU MEDIA GOOGLE DRIVE
// =========================================================================

function handleSubmitWork_(sub) {
  const props = PropertiesService.getScriptProperties();
  const ss = getOrCreateSpreadsheet_(props);
  ensureSheetsSchema_(ss);

  const subId = sub.id || ('sub-' + Date.now() + '-' + Math.floor(Math.random() * 1000));
  let mediaUrl = sub.mediaUrl || '';
  let mediaFileId = '';
  let mediaMimeType = sub.mediaMimeType || '';

  // Luu file anh chup hoac ghi am vao Google Drive (khong nhet Base64 vao Google Sheet)
  if (sub.mediaBase64 && typeof sub.mediaBase64 === 'string') {
    const saved = saveBase64MediaToDrive_(props, subId, sub.type, sub.mediaBase64, mediaMimeType);
    mediaFileId = saved.fileId;
    mediaUrl = saved.publicUrl;
    mediaMimeType = saved.mimeType;
  }

  const nowIso = new Date().toISOString();
  const cleanRecord = {
    id: subId,
    topicId: String(sub.topicId || ''),
    topicTitle: String(sub.topicTitle || ''),
    groupName: String(sub.groupName || ''),
    studentNames: String(sub.studentNames || ''),
    type: String(sub.type || 'text'),
    title: String(sub.title || ''),
    content: String(sub.content || ''),
    quizChoice: String(sub.quizChoice || ''),
    mediaUrl: String(mediaUrl),
    mediaFileId: String(mediaFileId),
    mediaMimeType: String(mediaMimeType),
    badge: String(sub.badge || 'Học sinh tích cực 5A2'),
    levelTT27: 'Chờ giáo viên nhận xét',
    score: '',
    teacherFeedback: 'Thầy cô đã nhận bài làm của nhóm em.',
    visible: true,
    submittedAt: Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'HH:mm - dd/MM/yyyy'),
    createdAtIso: nowIso
  };

  const sheet = ss.getSheetByName(SHEET_NAMES.SUBMISSIONS);
  sheet.appendRow(submissionToRow_(cleanRecord));

  return jsonResponse_({
    ok: true,
    submission: cleanRecord
  });
}

function saveBase64MediaToDrive_(props, subId, type, dataUriOrBase64, hintedMime) {
  const folder = getOrCreateDriveFolder_(props);
  let mimeType = hintedMime || (type === 'audio' ? 'audio/webm' : 'image/jpeg');
  let rawBase64 = dataUriOrBase64;

  const match = dataUriOrBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    mimeType = match[1];
    rawBase64 = match[2];
  }

  let ext = 'bin';
  if (mimeType.indexOf('jpeg') >= 0 || mimeType.indexOf('jpg') >= 0) ext = 'jpg';
  else if (mimeType.indexOf('png') >= 0) ext = 'png';
  else if (mimeType.indexOf('webp') >= 0) ext = 'webp';
  else if (mimeType.indexOf('mp4') >= 0 || mimeType.indexOf('m4a') >= 0) ext = 'm4a';
  else if (mimeType.indexOf('ogg') >= 0) ext = 'ogg';
  else if (mimeType.indexOf('webm') >= 0) ext = 'webm';

  const bytes = Utilities.base64Decode(rawBase64);
  const blob = Utilities.newBlob(bytes, mimeType, subId + '.' + ext);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const fileId = file.getId();
  const publicUrl = type === 'image'
    ? ('https://lh3.googleusercontent.com/d/' + fileId)
    : ('https://drive.google.com/uc?export=open&id=' + fileId);

  return {
    fileId: fileId,
    mimeType: mimeType,
    publicUrl: publicUrl
  };
}

/**
 * Endpoint du phong tra ve Base64 am thanh/anh trong thu muc Bai Nop
 * giup phat am thanh on dinh tren moi trinh duyet (ke ca Safari iOS).
 */
function handleGetMedia_(fileId) {
  if (!fileId) return jsonResponse_({ ok: false, error: 'Thieu fileId.' });

  const props = PropertiesService.getScriptProperties();
  const allowedFolderId = props.getProperty(PROP_KEYS.DRIVE_FOLDER_ID);
  const file = DriveApp.getFileById(fileId);

  // Xac minh tep nam dung trong thu muc bai nop cua lop 5A2
  const parents = file.getParents();
  let belongsToApp = false;
  while (parents.hasNext()) {
    if (parents.next().getId() === allowedFolderId) {
      belongsToApp = true;
      break;
    }
  }
  if (!belongsToApp) {
    return jsonResponse_({ ok: false, error: 'Khong co quyen truy cap tep nay.' });
  }

  const blob = file.getBlob();
  return jsonResponse_({
    ok: true,
    name: file.getName(),
    mimeType: blob.getContentType(),
    base64: Utilities.base64Encode(blob.getBytes())
  });
}

// =========================================================================
// CHAM BAI, NHAN XET & DUYET BANG VINH DANH (ADMIN TAB 5)
// =========================================================================

function handleGradeSubmission_(payload) {
  const props = PropertiesService.getScriptProperties();
  const ss = getOrCreateSpreadsheet_(props);
  const sheet = ss.getSheetByName(SHEET_NAMES.SUBMISSIONS);
  const rows = sheet.getDataRange().getValues();

  const targetId = String(payload.id || '');
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === targetId) {
      const rowNum = i + 1;
      if (payload.badge !== undefined) sheet.getRange(rowNum, 13).setValue(String(payload.badge));
      if (payload.levelTT27 !== undefined) sheet.getRange(rowNum, 14).setValue(String(payload.levelTT27));
      if (payload.score !== undefined) sheet.getRange(rowNum, 15).setValue(String(payload.score));
      if (payload.teacherFeedback !== undefined) sheet.getRange(rowNum, 16).setValue(String(payload.teacherFeedback));
      if (payload.visible !== undefined) sheet.getRange(rowNum, 17).setValue(payload.visible === true || payload.visible === 'true');
      return jsonResponse_({ ok: true, id: targetId });
    }
  }
  return jsonResponse_({ ok: false, error: 'Khong tim thay bai nop can cham.' });
}

function handleDeleteSubmission_(id) {
  const props = PropertiesService.getScriptProperties();
  const ss = getOrCreateSpreadsheet_(props);
  const sheet = ss.getSheetByName(SHEET_NAMES.SUBMISSIONS);
  const rows = sheet.getDataRange().getValues();

  const targetId = String(id || '');
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === targetId) {
      const fileId = String(rows[i][10] || '');
      if (fileId) {
        try {
          DriveApp.getFileById(fileId).setTrashed(true);
        } catch (err) {
          // Bo qua neu tep da duoc xoa truoc do
        }
      }
      sheet.deleteRow(i + 1);
      return jsonResponse_({ ok: true, deletedId: targetId });
    }
  }
  return jsonResponse_({ ok: false, error: 'Khong tim thay bai nop de xoa.' });
}

// =========================================================================
// TIEN ICH SHEET & DRIVE
// =========================================================================

function isConfigured_() {
  const props = PropertiesService.getScriptProperties();
  return Boolean(props.getProperty(PROP_KEYS.PIN_HASH));
}

function getOrCreateSpreadsheet_(props) {
  let ssId = props.getProperty(PROP_KEYS.SPREADSHEET_ID);
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {
      // Tiep tuc tim sheet active hoac tao moi
    }
  }
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      props.setProperty(PROP_KEYS.SPREADSHEET_ID, active.getId());
      return active;
    }
  } catch (e) {}

  const created = SpreadsheetApp.create('WebQuest_LSDL5_TrungNhut_5A2_Database');
  props.setProperty(PROP_KEYS.SPREADSHEET_ID, created.getId());
  return created;
}

function getOrCreateDriveFolder_(props) {
  const folderId = props.getProperty(PROP_KEYS.DRIVE_FOLDER_ID);
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {}
  }
  const folder = DriveApp.createFolder('WebQuest_LSDL5_5A2_BaiNop');
  props.setProperty(PROP_KEYS.DRIVE_FOLDER_ID, folder.getId());
  return folder;
}

function ensureSheetsSchema_(ss) {
  let cfgSheet = ss.getSheetByName(SHEET_NAMES.CONFIG);
  if (!cfgSheet) {
    cfgSheet = ss.insertSheet(SHEET_NAMES.CONFIG);
    cfgSheet.appendRow(['key', 'json', 'updatedAt']);
  }
  let topicSheet = ss.getSheetByName(SHEET_NAMES.TOPICS);
  if (!topicSheet) {
    topicSheet = ss.insertSheet(SHEET_NAMES.TOPICS);
    topicSheet.appendRow(['id', 'json', 'updatedAt']);
  }
  let subSheet = ss.getSheetByName(SHEET_NAMES.SUBMISSIONS);
  if (!subSheet) {
    subSheet = ss.insertSheet(SHEET_NAMES.SUBMISSIONS);
    subSheet.appendRow(SUBMISSIONS_HEADERS);
  }
}

function readSiteConfigFromSheet_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.CONFIG);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const rows = sheet.getDataRange().getValues();
  const result = {};
  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || '').trim();
    const raw = String(rows[i][1] || '').trim();
    if (key && raw) {
      try {
        result[key] = JSON.parse(raw);
      } catch (e) {}
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

function readTopicsFromSheet_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.TOPICS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const rows = sheet.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < rows.length; i++) {
    const raw = String(rows[i][1] || '').trim();
    if (raw) {
      try {
        list.push(JSON.parse(raw));
      } catch (e) {}
    }
  }
  return list.length > 0 ? list : null;
}

function readSubmissionsFromSheet_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.SUBMISSIONS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const rows = sheet.getDataRange().getValues();
  const items = [];
  for (let i = rows.length - 1; i >= 1; i--) {
    const r = rows[i];
    if (!r[0]) continue;
    items.push({
      id: String(r[0]),
      topicId: String(r[1] || ''),
      topicTitle: String(r[2] || ''),
      groupName: String(r[3] || ''),
      studentNames: String(r[4] || ''),
      type: String(r[5] || 'text'),
      title: String(r[6] || ''),
      content: String(r[7] || ''),
      quizChoice: String(r[8] || ''),
      mediaUrl: String(r[9] || ''),
      mediaFileId: String(r[10] || ''),
      mediaMimeType: String(r[11] || ''),
      badge: String(r[12] || ''),
      levelTT27: String(r[13] || 'Chờ giáo viên nhận xét'),
      score: String(r[14] || ''),
      teacherFeedback: String(r[15] || ''),
      visible: r[16] === true || String(r[16]).toLowerCase() === 'true' || r[16] === '',
      submittedAt: String(r[17] || ''),
      createdAtIso: String(r[18] || '')
    });
  }
  return items;
}

function submissionToRow_(s) {
  return [
    s.id || '',
    s.topicId || '',
    s.topicTitle || '',
    s.groupName || '',
    s.studentNames || '',
    s.type || 'text',
    s.title || '',
    s.content || '',
    s.quizChoice || '',
    s.mediaUrl || '',
    s.mediaFileId || '',
    s.mediaMimeType || '',
    s.badge || '',
    s.levelTT27 || 'Chờ giáo viên nhận xét',
    s.score || '',
    s.teacherFeedback || '',
    s.visible !== false,
    s.submittedAt || '',
    s.createdAtIso || new Date().toISOString()
  ];
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
