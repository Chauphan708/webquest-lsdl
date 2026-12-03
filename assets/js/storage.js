/**
 * Lớp giao tiếp dữ liệu lai (Online Google Apps Script + Offline Queue + LocalStorage Cache).
 * Hỗ trợ retry có trễ ngẫu nhiên (jittered backoff) khi 35 học sinh nộp bài cùng lúc.
 */

import { blobToDataUrl, escapeHtml, formatTwoDigits } from './utils.js';

const STORAGE_KEYS = {
  SITE_CONFIG: 'webquest_site_config_v2',
  TOPICS: 'webquest_topics_v2',
  SUBMISSIONS: 'webquest_submissions_v2',
  PENDING_QUEUE: 'webquest_pending_queue_v2',
  APPS_SCRIPT_URL: 'webquest_apps_script_url_v1',
  ADMIN_TOKEN: 'webquest_admin_token_v1'
};

const AUDIO_BLOB_CACHE = new Map();

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export class StorageAdapter {
  constructor() {
    this.appsScriptUrl = this.readAppsScriptUrl();
    this.adminToken = sessionStorage.getItem(STORAGE_KEYS.ADMIN_TOKEN) || '';
    this.isOnlineSynced = false;
    this.lastSyncAt = null;
  }

  readAppsScriptUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const apiParam = params.get('api');
      if (apiParam && apiParam.startsWith('https://script.google.com/')) {
        localStorage.setItem(STORAGE_KEYS.APPS_SCRIPT_URL, apiParam);
        return apiParam;
      }
    } catch (e) {}
    return localStorage.getItem(STORAGE_KEYS.APPS_SCRIPT_URL) || '';
  }

  setAppsScriptUrl(url) {
    const clean = (url || '').trim();
    this.appsScriptUrl = clean;
    if (clean) {
      localStorage.setItem(STORAGE_KEYS.APPS_SCRIPT_URL, clean);
    } else {
      localStorage.removeItem(STORAGE_KEYS.APPS_SCRIPT_URL);
    }
  }

  hasRemoteBackend() {
    return Boolean(this.appsScriptUrl && this.appsScriptUrl.startsWith('https://'));
  }

  setAdminToken(token) {
    this.adminToken = token || '';
    if (this.adminToken) {
      sessionStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN, this.adminToken);
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.ADMIN_TOKEN);
    }
  }

  async fetchWithRetry(url, options = {}, retries = 3) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, options);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        lastErr = err;
        if (attempt < retries) {
          const jitter = Math.floor(Math.random() * 550);
          await sleep(450 * Math.pow(2, attempt) + jitter);
        }
      }
    }
    throw lastErr;
  }

  async postAction(payload) {
    if (!this.hasRemoteBackend()) {
      throw new Error('Chưa cấu hình URL Google Apps Script.');
    }
    return this.fetchWithRetry(this.appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }

  /**
   * Nạp dữ liệu khởi tạo: ưu tiên đồng bộ từ Google Apps Script nếu đã cấu hình,
   * sau đó lưu đệm localStorage; nếu chưa nối máy chủ hoặc rớt mạng thì đọc bản cache hoặc data/*.json.
   */
  async loadInitialData() {
    const [defaultCfg, defaultTopics, defaultSubs] = await Promise.all([
      this.fetchLocalJson('data/site_config.json'),
      this.fetchLocalJson('data/topics.json'),
      this.fetchLocalJson('data/submissions.json')
    ]);

    if (!this.appsScriptUrl && defaultCfg?.integration?.appsScriptUrl) {
      this.appsScriptUrl = defaultCfg.integration.appsScriptUrl;
    }

    let siteConfig = this.readCache(STORAGE_KEYS.SITE_CONFIG) || defaultCfg;
    let topics = this.readCache(STORAGE_KEYS.TOPICS) || defaultTopics;
    let submissions = this.readCache(STORAGE_KEYS.SUBMISSIONS) || defaultSubs || [];

    if (this.hasRemoteBackend()) {
      try {
        const qs = new URLSearchParams({ action: 'bootstrap' });
        if (this.adminToken) qs.set('token', this.adminToken);
        const remote = await this.fetchWithRetry(`${this.appsScriptUrl}?${qs.toString()}`, {}, 2);
        if (remote && remote.ok) {
          this.isOnlineSynced = true;
          this.lastSyncAt = remote.syncedAt || new Date().toISOString();
          if (remote.siteConfig) siteConfig = remote.siteConfig;
          if (Array.isArray(remote.topics) && remote.topics.length > 0) topics = remote.topics;
          if (Array.isArray(remote.submissions)) submissions = remote.submissions;
          if (remote.isAdmin === false && this.adminToken) {
            this.setAdminToken('');
          }
          this.writeCache(STORAGE_KEYS.SITE_CONFIG, siteConfig);
          this.writeCache(STORAGE_KEYS.TOPICS, topics);
          this.writeCache(STORAGE_KEYS.SUBMISSIONS, submissions);
        }
      } catch (err) {
        this.isOnlineSynced = false;
      }
    }

    // Bảo đảm không lưu bất kỳ trường adminPin nào ở client cache
    if (siteConfig && Object.prototype.hasOwnProperty.call(siteConfig, 'adminPin')) {
      delete siteConfig.adminPin;
    }

    return {
      siteConfig,
      topics,
      submissions,
      pendingCount: this.getPendingQueue().length
    };
  }

  async fetchLocalJson(path) {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  }

  readCache(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  writeCache(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  async pingRemote(urlOverride = '') {
    const targetUrl = (urlOverride || this.appsScriptUrl || '').trim();
    if (!targetUrl) return { ok: false, error: 'Vui lòng nhập URL Web App (/exec).' };
    return this.fetchWithRetry(`${targetUrl}?action=ping`, {}, 1);
  }

  async loginAdmin(pin) {
    if (!this.hasRemoteBackend()) {
      return { ok: false, code: 'NO_BACKEND', error: 'Chưa kết nối máy chủ Google Apps Script.' };
    }
    const res = await this.postAction({ action: 'login', pin: String(pin || '').trim() });
    if (res && res.ok && res.sessionToken) {
      this.setAdminToken(res.sessionToken);
    }
    return res;
  }

  async logoutAdmin() {
    const oldToken = this.adminToken;
    this.setAdminToken('');
    if (oldToken && this.hasRemoteBackend()) {
      try {
        await this.postAction({ action: 'logout', token: oldToken });
      } catch (e) {}
    }
  }

  async seedDefaultsToRemote(siteConfig, topics, submissions) {
    return this.postAction({
      action: 'seedDefaultsIfEmpty',
      token: this.adminToken,
      siteConfig,
      topics,
      submissions
    });
  }

  async saveSiteConfig(siteConfig) {
    const clean = JSON.parse(JSON.stringify(siteConfig || {}));
    delete clean.adminPin;
    this.writeCache(STORAGE_KEYS.SITE_CONFIG, clean);
    if (this.hasRemoteBackend() && this.adminToken) {
      const res = await this.postAction({
        action: 'saveSiteConfig',
        token: this.adminToken,
        siteConfig: clean
      });
      if (!res || !res.ok) throw new Error(res?.error || 'Không lưu được cấu hình lên máy chủ.');
    }
    return { ok: true, remote: this.hasRemoteBackend() && Boolean(this.adminToken) };
  }

  async saveTopics(topics) {
    this.writeCache(STORAGE_KEYS.TOPICS, topics);
    if (this.hasRemoteBackend() && this.adminToken) {
      const res = await this.postAction({
        action: 'saveTopics',
        token: this.adminToken,
        topics
      });
      if (!res || !res.ok) throw new Error(res?.error || 'Không lưu được danh sách chủ đề lên máy chủ.');
    }
    return { ok: true, remote: this.hasRemoteBackend() && Boolean(this.adminToken) };
  }

  /**
   * Nộp bài học sinh: mã hóa audio/ảnh sang Base64 nếu có, gửi thẳng lên Google Apps Script + Drive.
   * Nếu rớt mạng hoặc chưa gắn backend, tự xếp hàng offline an toàn và vẫn hiện ngay trên máy hiện tại.
   */
  async submitStudentWork(submissionInput, audioBlob = null) {
    const payload = { ...submissionInput };
    if (audioBlob) {
      payload.mediaBase64 = await blobToDataUrl(audioBlob);
      payload.mediaMimeType = audioBlob.type || 'audio/webm';
    } else if (payload.type === 'image' && payload.mediaUrl && payload.mediaUrl.startsWith('data:image/')) {
      payload.mediaBase64 = payload.mediaUrl;
      payload.mediaMimeType = 'image/jpeg';
    }

    if (this.hasRemoteBackend()) {
      try {
        const remotePayload = { ...payload };
        if (remotePayload.mediaBase64) delete remotePayload.mediaUrl;
        const res = await this.postAction({ action: 'submitWork', submission: remotePayload });
        if (res && res.ok && res.submission) {
          this.prependSubmissionCache(res.submission);
          return { ok: true, remote: true, submission: res.submission };
        }
      } catch (err) {
        this.enqueuePendingSubmission(payload);
        const fallbackLocal = this.buildLocalSubmission(payload);
        this.prependSubmissionCache(fallbackLocal);
        return { ok: true, queued: true, submission: fallbackLocal };
      }
    }

    const localRecord = this.buildLocalSubmission(payload);
    this.prependSubmissionCache(localRecord);
    return { ok: true, remote: false, submission: localRecord };
  }

  buildLocalSubmission(payload) {
    const clean = { ...payload };
    if (!clean.id) {
      clean.id = `sub-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
    }
    if (!clean.submittedAt) {
      const now = new Date();
      const hh = formatTwoDigits(now.getHours());
      const mm = formatTwoDigits(now.getMinutes());
      const dd = formatTwoDigits(now.getDate());
      const mo = formatTwoDigits(now.getMonth() + 1);
      clean.submittedAt = `${hh}:${mm} (${dd}/${mo})`;
    }
    if (!clean.mediaUrl && clean.mediaBase64) {
      clean.mediaUrl = clean.mediaBase64;
    }
    delete clean.mediaBase64;
    clean.levelTT27 = clean.levelTT27 || 'Chờ giáo viên nhận xét';
    clean.visible = clean.visible !== false;
    return clean;
  }

  prependSubmissionCache(record) {
    const current = this.readCache(STORAGE_KEYS.SUBMISSIONS) || [];
    const next = [record, ...current.filter(x => x.id !== record.id)];
    this.writeCache(STORAGE_KEYS.SUBMISSIONS, next);
    return next;
  }

  async gradeSubmission(updateData, allSubmissions) {
    this.writeCache(STORAGE_KEYS.SUBMISSIONS, allSubmissions);
    if (this.hasRemoteBackend() && this.adminToken) {
      const res = await this.postAction({
        action: 'gradeSubmission',
        token: this.adminToken,
        ...updateData
      });
      if (!res || !res.ok) throw new Error(res?.error || 'Không cập nhật được điểm trên máy chủ.');
    }
    return { ok: true };
  }

  async deleteSubmission(id, allSubmissions) {
    this.writeCache(STORAGE_KEYS.SUBMISSIONS, allSubmissions);
    if (this.hasRemoteBackend() && this.adminToken) {
      const res = await this.postAction({
        action: 'deleteSubmission',
        token: this.adminToken,
        id
      });
      if (!res || !res.ok) throw new Error(res?.error || 'Không xóa được bài nộp trên máy chủ.');
    }
    return { ok: true };
  }

  getPendingQueue() {
    return this.readCache(STORAGE_KEYS.PENDING_QUEUE) || [];
  }

  enqueuePendingSubmission(payload) {
    const queue = this.getPendingQueue();
    queue.push(payload);
    this.writeCache(STORAGE_KEYS.PENDING_QUEUE, queue);
  }

  async flushPendingQueue() {
    const queue = this.getPendingQueue();
    if (!queue.length || !this.hasRemoteBackend()) return 0;
    const remaining = [];
    let synced = 0;
    for (const item of queue) {
      try {
        const res = await this.postAction({ action: 'submitWork', submission: item });
        if (res && res.ok && res.submission) {
          this.prependSubmissionCache(res.submission);
          synced++;
        } else {
          remaining.push(item);
        }
      } catch (e) {
        remaining.push(item);
      }
    }
    this.writeCache(STORAGE_KEYS.PENDING_QUEUE, remaining);
    return synced;
  }

  /**
   * Khắc phục chặn phát audio Drive trực tiếp trên Safari iOS bằng endpoint JSON Base64 dự phòng.
   */
  async fetchAudioPlaybackBlobUrl(mediaFileId) {
    if (!mediaFileId || !this.hasRemoteBackend()) return '';
    if (AUDIO_BLOB_CACHE.has(mediaFileId)) {
      return AUDIO_BLOB_CACHE.get(mediaFileId);
    }
    const qs = new URLSearchParams({ action: 'getMedia', id: mediaFileId });
    const data = await this.fetchWithRetry(`${this.appsScriptUrl}?${qs.toString()}`, {}, 1);
    if (!data || !data.ok || !data.base64) return '';
    const binary = atob(data.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: data.mimeType || 'audio/webm' });
    const objUrl = URL.createObjectURL(blob);
    AUDIO_BLOB_CACHE.set(mediaFileId, objUrl);
    return objUrl;
  }

  buildSubmissionsCsv(submissions) {
    const headers = ['MaBai', 'ChuDe', 'Nhom', 'HocSinh', 'HinhThuc', 'TieuDe', 'NoiDung', 'DapAnChon', 'MucDanhGia_TT27', 'HuyHieu', 'NhanXetGV', 'HienThi', 'ThoiGian'];
    const escapeCell = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = [headers.join(',')];
    for (const s of (submissions || [])) {
      rows.push([
        escapeCell(s.id),
        escapeCell(s.topicTitle),
        escapeCell(s.groupName),
        escapeCell(s.studentNames),
        escapeCell(s.type),
        escapeCell(s.title),
        escapeCell(s.content),
        escapeCell(s.quizChoice),
        escapeCell(s.levelTT27 || 'Chờ giáo viên nhận xét'),
        escapeCell(s.badge),
        escapeCell(s.teacherFeedback),
        escapeCell(s.visible !== false ? 'Hiển thị' : 'Đang ẩn'),
        escapeCell(s.submittedAt)
      ].join(','));
    }
    return '\uFEFF' + rows.join('\r\n');
  }

  clearAllLocalCaches() {
    localStorage.removeItem(STORAGE_KEYS.SITE_CONFIG);
    localStorage.removeItem(STORAGE_KEYS.TOPICS);
    localStorage.removeItem(STORAGE_KEYS.SUBMISSIONS);
    localStorage.removeItem(STORAGE_KEYS.PENDING_QUEUE);
  }
}

export function renderRemoteStatusBadgeHtml(adapter) {
  if (adapter.hasRemoteBackend() && adapter.isOnlineSynced) {
    return `<span class="status-pill status-online">Đã đồng bộ trực tuyến</span>`;
  }
  if (adapter.hasRemoteBackend()) {
    return `<span class="status-pill status-warn">${escapeHtml('Đã gắn máy chủ, đang chờ kết nối')}</span>`;
  }
  return `<span class="status-pill status-offline">Chế độ xem trên máy</span>`;
}
