/**
 * Điểm khởi chạy chính (ES Module Entry) cho WebQuest Lịch sử và Địa lí 5 - Trường Tiểu học Trung Nhứt.
 * Điều phối trạng thái ứng dụng, lắng nghe sự kiện ủy quyền (zero inline onclick),
 * đồng bộ trực tuyến Google Apps Script / ngoại tuyến và điều khiển các module UI.
 */

import {
  createAiChatRuntime,
  handleSendAiMessage,
  renderAiChatWindow,
  updateAiFloatingTrigger
} from './ai-chat.js';
import { fireConfetti, initConfettiCanvas, observeRevealElements } from './motion.js';
import { StorageAdapter, renderRemoteStatusBadgeHtml } from './storage.js';
import {
  createAdminRuntime,
  handleAdminAddGroup,
  handleAdminAddStudent,
  handleAdminBulkStudents,
  handleAdminDeleteGroup,
  handleAdminDeleteStudent,
  handleAdminDeleteSubmission,
  handleAdminDeleteTopic,
  handleAdminDownloadQr,
  handleAdminEditTopic,
  handleAdminEnableLocalPreview,
  handleAdminExportCsv,
  handleAdminExportJson,
  handleAdminImportJson,
  handleAdminLogout,
  handleAdminNewTopic,
  handleAdminSaveContent,
  handleAdminSaveGrade,
  handleAdminSaveLinks,
  handleAdminSaveRoster,
  handleAdminSaveTopic,
  handleAdminSeedRemote,
  handleAdminSwitchTab,
  handleAdminTestSync,
  handleAdminUnlock,
  renderAdminModal,
  syncTopicDraftFromForm
} from './ui-admin.js';
import { renderPortalView } from './ui-portal.js';
import { renderShowcaseView } from './ui-showcase.js';
import {
  clearCapturedPhoto,
  createSubmissionRuntime,
  handleCapturePhoto,
  handleFileInputSelected,
  handleResetRecording,
  handleStartCamera,
  handleStartRecording,
  handleStopRecording,
  renderStudentPicker,
  renderSubmissionView,
  resetSubmissionRuntimeAfterSubmit,
  stopCameraOnly,
  stopMediaStreams,
  stopMicHardware
} from './ui-submit.js';
import { renderTopicView } from './ui-topic.js';
import { escapeHtml, showToast, speakVietnameseText } from './utils.js';

const AppState = {
  storage: new StorageAdapter(),
  siteConfig: null,
  topics: [],
  submissions: [],
  credits: [],
  pendingCount: 0,
  currentView: 'portal',
  currentTopicId: 'topic-02-quoc-gia-co',
  currentStep: 'introduction',
  showcaseFilterTopic: 'all',
  showcaseFilterGroup: 'all',
  isTvMode: false,
  subRuntime: createSubmissionRuntime(),
  aiRuntime: createAiChatRuntime(),
  adminRuntime: createAdminRuntime(),
  selfEvalChecks: loadSavedSelfEval()
};

function loadSavedSelfEval() {
  try {
    const raw = localStorage.getItem('wq_self_eval_all_v1');
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

async function initApp() {
  initConfettiCanvas();
  bindDelegatedEvents();

  const [initial, creditsData] = await Promise.all([
    AppState.storage.loadInitialData(),
    fetchCreditsSafe()
  ]);

  AppState.siteConfig = initial.siteConfig;
  AppState.topics = initial.topics;
  AppState.submissions = initial.submissions;
  AppState.pendingCount = initial.pendingCount || 0;
  AppState.credits = creditsData;

  if (AppState.topics.length && !AppState.topics.some(t => t.id === AppState.currentTopicId)) {
    AppState.currentTopicId = AppState.topics[0].id;
  }

  // Nếu siteConfig mặc định có gắn sẵn URL Apps Script mà trình duyệt chưa lưu
  if (!AppState.storage.appsScriptUrl && AppState.siteConfig?.integration?.appsScriptUrl) {
    AppState.storage.setAppsScriptUrl(AppState.siteConfig.integration.appsScriptUrl);
  }

  applyUrlParams();
  renderChromeText();
  switchView(AppState.currentView, { skipScroll: true });
  updateAiFloatingTrigger(AppState);

  if (AppState.pendingCount > 0 && AppState.storage.hasRemoteBackend()) {
    tryFlushPendingQueue();
  }
}

async function fetchCreditsSafe() {
  try {
    const res = await fetch('assets/credits.json', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

function applyUrlParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const topicParam = params.get('topic');
    const viewParam = params.get('view');

    if (topicParam && AppState.topics.some(t => t.id === topicParam)) {
      AppState.currentTopicId = topicParam;
      AppState.currentView = viewParam === 'submission' ? 'submission' : 'topic';
      return;
    }
    if (viewParam && ['portal', 'topic', 'submission', 'showcase'].includes(viewParam)) {
      AppState.currentView = viewParam;
    }
  } catch (e) {}
}

function renderChromeText() {
  const cfg = AppState.siteConfig || {};
  const hdr = cfg.header || {};
  const nav = cfg.nav || {};
  const ftr = cfg.footer || {};

  const setText = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt || '';
  };

  document.title = `${hdr.siteTitle || 'WebQuest Lịch sử & Địa lí 5'} - ${hdr.schoolName || 'Trường Tiểu học Trung Nhứt'}`;
  setText('hdr-school-name', hdr.schoolName || 'Trường Tiểu học Trung Nhứt');
  setText('hdr-class-badge', hdr.classBadge || '5A2');
  setText('hdr-site-title', hdr.siteTitle || 'WebQuest Lịch sử & Địa lí 5');

  setText('nav-lbl-portal', nav.portal || 'Trang chủ');
  setText('nav-lbl-submission', nav.submission || 'Nộp bài');
  setText('nav-lbl-showcase', nav.showcase || 'Bảng Vinh danh');
  setText('nav-lbl-admin', nav.admin || 'Cài đặt GV');

  setText('mnav-lbl-portal', nav.portal || 'Trang chủ');
  setText('mnav-lbl-submission', nav.submission || 'Nộp bài');
  setText('mnav-lbl-showcase', nav.showcase || 'Bảng Vinh danh');
  setText('mnav-lbl-admin', nav.admin || 'Cài đặt');

  setText('footer-org-name', ftr.orgName || 'Trường Tiểu học Trung Nhứt, quận Thốt Nốt, TP. Cần Thơ');
  setText('footer-initiative-info', ftr.initiativeInfo || '');
  setText('footer-copyright', ftr.copyright || '');

  const syncPillWrap = document.getElementById('footer-sync-pill');
  if (syncPillWrap) {
    syncPillWrap.innerHTML = renderRemoteStatusBadgeHtml(AppState.storage);
  }

  const creditsBox = document.getElementById('footer-image-credits');
  if (creditsBox && AppState.credits.length) {
    creditsBox.innerHTML = `
      <p class="footer-credits-heading">Nguồn ảnh tư liệu (giấy phép mở Wikimedia Commons):</p>
      <p class="footer-credits-list">${AppState.credits.map(c => {
        if (!c.creditHtml) return escapeHtml(c.title || c.file || '');
        return c.creditHtml;
      }).join(' • ')}</p>
    `;
  }

  const pendingBanner = document.getElementById('offline-sync-banner');
  const pendingQueueLen = AppState.storage.getPendingQueue().length;
  if (pendingBanner) {
    if (pendingQueueLen > 0) {
      pendingBanner.classList.remove('hidden');
      const countEl = document.getElementById('offline-pending-count');
      if (countEl) countEl.textContent = String(pendingQueueLen);
    } else {
      pendingBanner.classList.add('hidden');
    }
  }
}

function switchView(viewName, options = {}) {
  if (AppState.currentView === 'submission' && viewName !== 'submission') {
    stopMediaStreams(AppState.subRuntime);
  }

  AppState.currentView = viewName;
  if (viewName !== 'showcase' && AppState.isTvMode) {
    AppState.isTvMode = false;
    document.body.classList.remove('is-tv-mode');
  }

  const views = ['portal', 'topic', 'submission', 'showcase'];
  views.forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== viewName);
  });

  document.querySelectorAll('[data-nav-view]').forEach(btn => {
    const isMatch = btn.dataset.navView === viewName || (viewName === 'topic' && btn.dataset.navView === 'portal');
    btn.classList.toggle('is-active', isMatch);
    btn.setAttribute('aria-current', isMatch ? 'page' : 'false');
  });

  if (viewName === 'portal') renderPortalView(AppState);
  else if (viewName === 'topic') renderTopicView(AppState);
  else if (viewName === 'submission') renderSubmissionView(AppState);
  else if (viewName === 'showcase') renderShowcaseView(AppState);

  updateAiFloatingTrigger(AppState);
  if (AppState.aiRuntime.isOpen) renderAiChatWindow(AppState);

  observeRevealElements();
  if (!options.skipScroll) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function refreshAllViewsAfterMutation() {
  renderChromeText();
  if (AppState.currentView === 'portal') renderPortalView(AppState);
  else if (AppState.currentView === 'topic') renderTopicView(AppState);
  else if (AppState.currentView === 'submission') renderSubmissionView(AppState);
  else if (AppState.currentView === 'showcase') renderShowcaseView(AppState);
  updateAiFloatingTrigger(AppState);
  observeRevealElements();
}

async function tryFlushPendingQueue() {
  try {
    const synced = await AppState.storage.flushPendingQueue();
    if (synced > 0) {
      const fresh = await AppState.storage.loadInitialData();
      AppState.submissions = fresh.submissions;
      refreshAllViewsAfterMutation();
      showToast(`Đã tự động đồng bộ ${synced} bài nộp từ bộ nhớ ngoại tuyến lên Google Drive.`, 'ok');
    }
  } catch (e) {}
}

function openLightbox(src, title) {
  const modal = document.getElementById('lightbox-modal');
  const img = document.getElementById('lightbox-img');
  const cap = document.getElementById('lightbox-caption');
  if (!modal || !img) return;
  img.src = src;
  img.alt = title || 'Xem ảnh tư liệu';
  if (cap) cap.textContent = title || '';
  modal.classList.remove('hidden');
  document.body.classList.add('modal-open');
}

function closeLightbox() {
  const modal = document.getElementById('lightbox-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  syncBodyModalLock();
}

function openBadgeCelebration(badgeName, subTitle, savedRemote) {
  const modal = document.getElementById('badge-modal');
  const titleEl = document.getElementById('badge-modal-name');
  const descEl = document.getElementById('badge-modal-desc');
  if (!modal) return;
  if (titleEl) titleEl.textContent = badgeName || 'Huy hiệu: Nhà Khám Phá 5A2';
  if (descEl) {
    descEl.textContent = savedRemote
      ? `Bài "${subTitle}" đã được gửi lên kho lưu trữ lớp 5A2 và hiện ngay trên Bảng Vinh danh.`
      : `Bài "${subTitle}" đã được lưu trên máy và hiện trên Bảng Vinh danh.`;
  }
  modal.classList.remove('hidden');
  document.body.classList.add('modal-open');
  fireConfetti();
}

function closeBadgeCelebration() {
  const modal = document.getElementById('badge-modal');
  if (modal) modal.classList.add('hidden');
  syncBodyModalLock();
}

function openAdminModal() {
  const modal = document.getElementById('admin-modal');
  if (!modal) return;
  AppState.adminRuntime.isOpen = true;
  renderAdminModal(AppState);
  modal.classList.remove('hidden');
  document.body.classList.add('modal-open');
}

function closeAdminModal() {
  const modal = document.getElementById('admin-modal');
  if (!modal) return;
  AppState.adminRuntime.isOpen = false;
  modal.classList.add('hidden');
  syncBodyModalLock();
}

function syncBodyModalLock() {
  const anyOpen = ['admin-modal', 'lightbox-modal', 'badge-modal'].some(id => {
    const el = document.getElementById(id);
    return el && !el.classList.contains('hidden');
  });
  document.body.classList.toggle('modal-open', anyOpen);
}

function bindDelegatedEvents() {
  document.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;

    const action = actionBtn.dataset.action;

    if (action === 'go-portal') {
      switchView('portal');
    } else if (action === 'go-topic') {
      const topicId = actionBtn.dataset.topicId;
      if (topicId) AppState.currentTopicId = topicId;
      AppState.currentStep = 'introduction';
      switchView('topic');
    } else if (action === 'go-submission') {
      const topicId = actionBtn.dataset.topicId;
      if (topicId) AppState.currentTopicId = topicId;
      switchView('submission');
    } else if (action === 'go-showcase') {
      closeBadgeCelebration();
      switchView('showcase');
    } else if (action === 'switch-step') {
      const stepKey = actionBtn.dataset.step;
      if (stepKey) {
        AppState.currentStep = stepKey;
        renderTopicView(AppState);
        observeRevealElements();
        const navEl = document.querySelector('.topic-steps-nav');
        if (navEl) navEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } else if (action === 'tts-read') {
      speakVietnameseText(actionBtn.dataset.ttsText || '');
    } else if (action === 'open-lightbox') {
      const src = actionBtn.dataset.imgSrc;
      const title = actionBtn.dataset.imgTitle || '';
      if (src) openLightbox(src, title);
    } else if (action === 'close-lightbox') {
      closeLightbox();
    } else if (action === 'close-badge-modal') {
      closeBadgeCelebration();
    } else if (action === 'open-admin') {
      openAdminModal();
    } else if (action === 'close-admin') {
      closeAdminModal();
    } else if (action === 'flush-offline-queue') {
      tryFlushPendingQueue();
    }

    // --- Submission Actions ---
    else if (action === 'select-group') {
      const groupName = actionBtn.dataset.groupName || '';
      AppState.subRuntime.selectedGroupName = groupName;
      AppState.subRuntime.selectedStudentNames = [];
      const hidden = document.getElementById('sub-group-name');
      if (hidden) hidden.value = groupName;

      document.querySelectorAll('.group-pick-btn').forEach(btn => {
        const match = btn.dataset.groupName === groupName;
        btn.classList.toggle('is-selected', match);
        btn.setAttribute('aria-checked', match ? 'true' : 'false');
      });

      const pickerWrap = document.getElementById('student-roster-picker-wrap');
      if (pickerWrap) {
        pickerWrap.innerHTML = renderStudentPicker(AppState.siteConfig, AppState.subRuntime);
      }
    } else if (action === 'toggle-student-name') {
      const studentName = actionBtn.dataset.studentName || '';
      if (!studentName) return;
      const picked = AppState.subRuntime.selectedStudentNames;
      const idx = picked.indexOf(studentName);
      if (idx >= 0) picked.splice(idx, 1);
      else picked.push(studentName);

      actionBtn.classList.toggle('is-selected', idx < 0);
      actionBtn.setAttribute('aria-pressed', idx < 0 ? 'true' : 'false');

      const extraInput = document.getElementById('sub-students-extra');
      if (extraInput) {
        extraInput.value = picked.join(', ');
      }
    } else if (action === 'switch-sub-mode') {
      const mode = actionBtn.dataset.mode || 'image';
      if (mode !== 'image') stopCameraOnly(AppState.subRuntime);
      if (mode !== 'voice' && AppState.subRuntime.mediaRecorder && AppState.subRuntime.mediaRecorder.state !== 'inactive') {
        handleStopRecording(AppState);
      } else if (mode !== 'voice') {
        stopMicHardware(AppState.subRuntime);
      }

      AppState.subRuntime.activeSubMode = mode;
      document.querySelectorAll('.sub-mode-btn').forEach(btn => {
        const match = btn.dataset.mode === mode;
        btn.classList.toggle('is-active', match);
        btn.setAttribute('aria-selected', match ? 'true' : 'false');
      });
      ['image', 'voice', 'quiz', 'text'].forEach(m => {
        document.getElementById(`sub-mode-${m}`)?.classList.toggle('hidden', m !== mode);
      });
    } else if (action === 'select-quiz') {
      const key = actionBtn.dataset.quizKey || '';
      AppState.subRuntime.selectedQuizChoice = key;
      document.querySelectorAll('.quiz-opt-card').forEach(btn => {
        const match = btn.dataset.quizKey === key;
        btn.classList.toggle('is-selected', match);
        btn.setAttribute('aria-checked', match ? 'true' : 'false');
      });
    } else if (action === 'start-camera') {
      handleStartCamera(AppState);
    } else if (action === 'capture-photo') {
      handleCapturePhoto(AppState);
    } else if (action === 'clear-photo') {
      clearCapturedPhoto(AppState);
    } else if (action === 'start-recording') {
      handleStartRecording(AppState);
    } else if (action === 'stop-recording') {
      handleStopRecording(AppState);
    } else if (action === 'reset-recording') {
      handleResetRecording(AppState);
    }

    // --- Showcase Actions ---
    else if (action === 'toggle-tv-mode') {
      AppState.isTvMode = !AppState.isTvMode;
      document.body.classList.toggle('is-tv-mode', AppState.isTvMode);
      renderShowcaseView(AppState);
    } else if (action === 'refresh-remote') {
      handleRefreshRemoteData();
    } else if (action === 'load-audio-fallback') {
      const fileId = actionBtn.dataset.fileId;
      handleAudioFallbackLoad(actionBtn, fileId);
    }

    // --- AI Chat Actions ---
    else if (action === 'open-topic-ai') {
      const topicId = actionBtn.dataset.topicId;
      if (topicId) AppState.currentTopicId = topicId;
      AppState.aiRuntime.isOpen = true;
      updateAiFloatingTrigger(AppState);
      const win = document.getElementById('ai-chat-window');
      if (win) win.classList.remove('hidden');
      renderAiChatWindow(AppState);
    } else if (action === 'toggle-ai-chat') {
      AppState.aiRuntime.isOpen = !AppState.aiRuntime.isOpen;
      const win = document.getElementById('ai-chat-window');
      if (win) win.classList.toggle('hidden', !AppState.aiRuntime.isOpen);
      if (AppState.aiRuntime.isOpen) renderAiChatWindow(AppState);
    } else if (action === 'close-ai-chat') {
      AppState.aiRuntime.isOpen = false;
      document.getElementById('ai-chat-window')?.classList.add('hidden');
    } else if (action === 'ai-quick-prompt') {
      const idx = Number(actionBtn.dataset.promptIdx);
      const topic = AppState.topics.find(t => t.id === AppState.currentTopicId) || AppState.topics[0];
      const promptText = topic?.aiPersona?.quickPrompts?.[idx];
      if (promptText) handleSendAiMessage(AppState, promptText);
    }

    // --- Admin Studio Actions ---
    else if (action === 'admin-local-preview') {
      handleAdminEnableLocalPreview(AppState);
    } else if (action === 'admin-logout') {
      handleAdminLogout(AppState);
    } else if (action === 'admin-switch-tab') {
      handleAdminSwitchTab(AppState, actionBtn.dataset.tab);
    } else if (action === 'admin-save-auth-url') {
      const urlVal = document.getElementById('admin-setup-apps-url')?.value || '';
      handleAdminTestSync(AppState, urlVal, refreshAllViewsAfterMutation);
    } else if (action === 'admin-clear-auth-url') {
      AppState.storage.setAppsScriptUrl('');
      AppState.storage.setAdminToken('');
      if (AppState.siteConfig?.integration) AppState.siteConfig.integration.appsScriptUrl = '';
      renderAdminModal(AppState);
      refreshAllViewsAfterMutation();
      showToast('Đã gỡ liên kết Apps Script trên trình duyệt này.', 'ok');
    } else if (action === 'admin-edit-topic') {
      handleAdminEditTopic(AppState, actionBtn.dataset.topicId);
    } else if (action === 'admin-add-topic') {
      handleAdminNewTopic(AppState);
    } else if (action === 'admin-cancel-topic') {
      AppState.adminRuntime.topicDraft = null;
      renderAdminModal(AppState);
    } else if (action === 'admin-delete-topic') {
      handleAdminDeleteTopic(AppState, actionBtn.dataset.topicId, refreshAllViewsAfterMutation);
    } else if (action === 'admin-topic-add-task') {
      const form = document.getElementById('admin-topic-form');
      const draft = syncTopicDraftFromForm(AppState, form);
      draft.steps.task.groups.push({ name: 'Nhóm mới', mission: '', deliverable: '' });
      renderAdminModal(AppState);
    } else if (action === 'admin-topic-add-stage') {
      const form = document.getElementById('admin-topic-form');
      const draft = syncTopicDraftFromForm(AppState, form);
      draft.steps.process.stages.push({ step: 'Chặng mới', desc: '' });
      renderAdminModal(AppState);
    } else if (action === 'admin-topic-add-res') {
      const form = document.getElementById('admin-topic-form');
      const draft = syncTopicDraftFromForm(AppState, form);
      draft.steps.resources.items.push({ title: 'Tài liệu mới', tag: 'Tham khảo', desc: '', url: '' });
      renderAdminModal(AppState);
    } else if (action === 'admin-topic-add-crit') {
      const form = document.getElementById('admin-topic-form');
      const draft = syncTopicDraftFromForm(AppState, form);
      draft.steps.evaluation.criteria.push({ name: 'Tiêu chí mới', good: '', medium: '', poor: '' });
      renderAdminModal(AppState);
    } else if (action === 'admin-topic-del-row') {
      const form = document.getElementById('admin-topic-form');
      const draft = syncTopicDraftFromForm(AppState, form);
      const arrKey = actionBtn.dataset.array;
      const idx = Number(actionBtn.dataset.idx);
      if (arrKey === 'task') draft.steps.task.groups.splice(idx, 1);
      else if (arrKey === 'process') draft.steps.process.stages.splice(idx, 1);
      else if (arrKey === 'resources') draft.steps.resources.items.splice(idx, 1);
      else if (arrKey === 'eval') draft.steps.evaluation.criteria.splice(idx, 1);
      renderAdminModal(AppState);
    } else if (action === 'admin-add-group') {
      handleAdminAddGroup(AppState);
    } else if (action === 'admin-del-group') {
      handleAdminDeleteGroup(AppState, actionBtn.dataset.groupId);
    } else if (action === 'admin-add-student') {
      handleAdminAddStudent(AppState);
    } else if (action === 'admin-bulk-students') {
      handleAdminBulkStudents(AppState);
    } else if (action === 'admin-del-student') {
      handleAdminDeleteStudent(AppState, actionBtn.dataset.studentId);
    } else if (action === 'admin-save-roster') {
      handleAdminSaveRoster(AppState, refreshAllViewsAfterMutation);
    } else if (action === 'admin-test-sync') {
      const urlVal = document.getElementById('admin-sync-apps-url')?.value || '';
      handleAdminTestSync(AppState, urlVal, refreshAllViewsAfterMutation);
    } else if (action === 'admin-seed-remote') {
      handleAdminSeedRemote(AppState);
    } else if (action === 'admin-pull-remote') {
      handleRefreshRemoteData(true);
    } else if (action === 'admin-download-qr') {
      handleAdminDownloadQr(AppState);
    } else if (action === 'admin-export-csv') {
      handleAdminExportCsv(AppState);
    } else if (action === 'admin-export-json') {
      handleAdminExportJson(AppState);
    } else if (action === 'admin-reset-defaults') {
      handleAdminResetLocalCaches();
    } else if (action === 'admin-save-grade') {
      const cardEl = actionBtn.closest('.admin-grade-card');
      handleAdminSaveGrade(AppState, actionBtn.dataset.subId, cardEl, refreshAllViewsAfterMutation);
    } else if (action === 'admin-delete-sub') {
      handleAdminDeleteSubmission(AppState, actionBtn.dataset.subId, refreshAllViewsAfterMutation);
    }
  });

  document.addEventListener('change', (e) => {
    const target = e.target;

    if (target.id === 'sub-topic-id') {
      AppState.currentTopicId = target.value;
      AppState.subRuntime.selectedQuizChoice = '';
      renderSubmissionView(AppState);
      updateAiFloatingTrigger(AppState);
    } else if (target.id === 'sub-file-input') {
      const file = target.files && target.files[0];
      if (file) handleFileInputSelected(file, AppState);
      target.value = '';
    } else if (target.id === 'filter-showcase-topic') {
      AppState.showcaseFilterTopic = target.value;
      renderShowcaseView(AppState);
    } else if (target.id === 'filter-showcase-group') {
      AppState.showcaseFilterGroup = target.value;
      renderShowcaseView(AppState);
    } else if (target.id === 'admin-roster-filter') {
      AppState.adminRuntime.rosterFilterGroup = target.value;
      renderAdminModal(AppState);
    } else if (target.id === 'admin-qr-topic-select') {
      AppState.adminRuntime.qrTopicId = target.value;
      renderAdminModal(AppState);
    } else if (target.id === 'admin-grade-filter') {
      AppState.adminRuntime.gradeFilter = target.value;
      renderAdminModal(AppState);
    } else if (target.id === 'admin-import-json-input') {
      const file = target.files && target.files[0];
      if (file) handleAdminImportJson(AppState, file, refreshAllViewsAfterMutation);
      target.value = '';
    } else if (target.classList.contains('self-eval-checkbox')) {
      const tId = target.dataset.topicId;
      const cIdx = target.dataset.idx;
      if (!AppState.selfEvalChecks[tId]) AppState.selfEvalChecks[tId] = {};
      AppState.selfEvalChecks[tId][cIdx] = target.checked;
      try {
        localStorage.setItem('wq_self_eval_all_v1', JSON.stringify(AppState.selfEvalChecks));
      } catch (err) {}
      if (target.checked) {
        showToast('Em đã tự đánh dấu tiêu chí hoàn thành rất tốt!', 'ok');
      }
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!form) return;

    if (form.id === 'student-submission-form') {
      e.preventDefault();
      handleStudentFormSubmit(form);
    } else if (form.id === 'ai-chat-form') {
      e.preventDefault();
      const input = document.getElementById('input-ai-msg');
      if (input && input.value.trim()) {
        handleSendAiMessage(AppState, input.value);
        input.value = '';
      }
    } else if (form.id === 'admin-login-form') {
      e.preventDefault();
      const pinVal = document.getElementById('admin-pin-input')?.value || '';
      handleAdminUnlock(AppState, pinVal);
    } else if (form.id === 'admin-content-form') {
      e.preventDefault();
      handleAdminSaveContent(AppState, form, refreshAllViewsAfterMutation);
    } else if (form.id === 'admin-topic-form') {
      e.preventDefault();
      handleAdminSaveTopic(AppState, form, refreshAllViewsAfterMutation);
    } else if (form.id === 'admin-links-form') {
      e.preventDefault();
      handleAdminSaveLinks(AppState, form, refreshAllViewsAfterMutation);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!document.getElementById('lightbox-modal')?.classList.contains('hidden')) {
      closeLightbox();
    } else if (!document.getElementById('badge-modal')?.classList.contains('hidden')) {
      closeBadgeCelebration();
    } else if (!document.getElementById('admin-modal')?.classList.contains('hidden')) {
      closeAdminModal();
    } else if (AppState.aiRuntime.isOpen) {
      AppState.aiRuntime.isOpen = false;
      document.getElementById('ai-chat-window')?.classList.add('hidden');
    }
  });
}

async function handleStudentFormSubmit(form) {
  const rt = AppState.subRuntime;
  const topicId = document.getElementById('sub-topic-id')?.value || AppState.currentTopicId;
  const topic = AppState.topics.find(t => t.id === topicId) || AppState.topics[0];
  const groupName = (document.getElementById('sub-group-name')?.value || rt.selectedGroupName || '').trim();

  if (!groupName) {
    showToast('Em hãy bấm chọn Nhóm của mình ở phía trên nhé!', 'warn');
    document.querySelector('.group-picker-grid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const typedNames = (document.getElementById('sub-students-extra')?.value || '').trim();
  const studentNames = typedNames || rt.selectedStudentNames.join(', ');
  const rawTitle = (document.getElementById('sub-title')?.value || '').trim();
  const rawContent = (document.getElementById('sub-content')?.value || '').trim();

  let subType = 'text';
  let finalTitle = rawTitle;
  let finalContent = rawContent;
  let mediaUrl = '';
  let audioBlob = null;
  let quizChoice = '';

  if (rt.activeSubMode === 'image') {
    if (!rt.capturedPhotoData) {
      showToast('Em hãy chọn ảnh từ máy hoặc bấm Chụp trực tiếp trước khi gửi nhé!', 'warn');
      return;
    }
    subType = 'image';
    mediaUrl = rt.capturedPhotoData;
    finalTitle = rawTitle || `Sản phẩm ảnh của ${groupName}`;
  } else if (rt.activeSubMode === 'voice') {
    if (!rt.recordedAudioBlob) {
      showToast('Em hãy bấm Bắt đầu ghi âm rồi Dừng ghi âm trước khi gửi bài!', 'warn');
      return;
    }
    subType = 'audio';
    audioBlob = rt.recordedAudioBlob;
    mediaUrl = rt.recordedAudioPreviewUrl;
    finalTitle = rawTitle || `Bản ghi âm trình bày của ${groupName}`;
  } else if (rt.activeSubMode === 'quiz') {
    if (!rt.selectedQuizChoice) {
      showToast('Em hãy chạm chọn một phương án A, B hoặc C nhé!', 'warn');
      return;
    }
    subType = 'quiz';
    quizChoice = rt.selectedQuizChoice;
    const pickedOpt = topic?.quickQuiz?.options?.find(o => o.key === quizChoice);
    finalTitle = rawTitle || `Phương án ${quizChoice}: ${pickedOpt?.label || ''}`;
    finalContent = rawContent || pickedOpt?.detail || '';
  } else {
    if (!rawTitle && !rawContent) {
      showToast('Em hãy viết ngắn gọn câu trả lời hoặc dán đường dẫn trước khi gửi!', 'warn');
      return;
    }
    subType = 'text';
    finalTitle = rawTitle || `Bài viết của ${groupName}`;
  }

  const submitBtn = document.getElementById('btn-submit-work');
  if (submitBtn) submitBtn.disabled = true;

  const badgeName = topic?.steps?.conclusion?.badge || 'Huy hiệu: Nhà Khám Phá 5A2';
  const payload = {
    topicId: topic.id,
    topicTitle: topic.title,
    groupName,
    studentNames,
    type: subType,
    title: finalTitle,
    content: finalContent,
    quizChoice,
    mediaUrl,
    badge: badgeName
  };

  try {
    const res = await AppState.storage.submitStudentWork(payload, audioBlob);
    AppState.submissions.unshift(res.submission);
    resetSubmissionRuntimeAfterSubmit(rt);
    refreshAllViewsAfterMutation();

    if (res.queuedOffline) {
      showToast('Mạng trường đang chậm: bài đã lưu an toàn vào hàng đợi máy này và vẫn hiện ngay.', 'warn');
    }
    openBadgeCelebration(badgeName, finalTitle, Boolean(res.savedRemote));
  } catch (err) {
    showToast('Có trục trặc nhỏ khi gửi bài: ' + err.message, 'warn');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

async function handleRefreshRemoteData(fromAdmin = false) {
  try {
    const fresh = await AppState.storage.loadInitialData();
    AppState.siteConfig = fresh.siteConfig;
    AppState.topics = fresh.topics;
    AppState.submissions = fresh.submissions;
    AppState.pendingCount = fresh.pendingCount || 0;
    refreshAllViewsAfterMutation();
    if (fromAdmin) renderAdminModal(AppState);
    showToast('Đã đồng bộ dữ liệu mới nhất của lớp 5A2.', 'ok');
  } catch (err) {
    showToast('Chưa nạp lại được dữ liệu mới: ' + err.message, 'warn');
  }
}

async function handleAudioFallbackLoad(btnEl, fileId) {
  if (!fileId) return;
  const wrap = btnEl.closest('.showcase-audio-wrap');
  const audioEl = wrap?.querySelector('audio');
  if (!audioEl) return;

  btnEl.disabled = true;
  try {
    const blobUrl = await AppState.storage.fetchAudioPlaybackBlobUrl(fileId);
    if (blobUrl) {
      audioEl.src = blobUrl;
      await audioEl.play().catch(() => {});
      btnEl.remove();
      showToast('Đã nạp bản nghe tương thích trình duyệt.', 'ok');
    } else {
      showToast('Chưa nạp được tệp âm thanh từ Google Drive.', 'warn');
    }
  } catch (err) {
    showToast('Lỗi nạp âm thanh dự phòng: ' + err.message, 'warn');
  } finally {
    btnEl.disabled = false;
  }
}

async function handleAdminResetLocalCaches() {
  AppState.storage.clearAllLocalCaches();
  const fresh = await AppState.storage.loadInitialData();
  AppState.siteConfig = fresh.siteConfig;
  AppState.topics = fresh.topics;
  AppState.submissions = fresh.submissions;
  refreshAllViewsAfterMutation();
  renderAdminModal(AppState);
  showToast('Đã xóa bộ nhớ đệm cục bộ và nạp lại dữ liệu chuẩn.', 'ok');
}

document.addEventListener('DOMContentLoaded', initApp);
