/**
 * Cài đặt Giáo viên (Admin Studio) theo chuẩn App Screen ("framed-sheet"):
 * - Bảo mật 0đ: xác thực mã PIN qua Google Apps Script (PropertiesService SHA-256 + Session Token).
 * - Không chứa mã PIN mẫu trong mã nguồn máy khách và giữ nguyên việc loại bỏ mục Đổi mã PIN.
 * - Quản lý toàn bộ nội dung Web (Đầu trang, Điều hướng, Hero, 4 chỉ số, Chủ đề, Nhóm, 35 HS, Chân trang, Chấm Thông tư 27, QR Ngoại tuyến).
 */

import { svgIcon } from './icons.js';
import { renderQrSvg } from './qr.js';
import { renderRemoteStatusBadgeHtml } from './storage.js';
import { downloadTextFile, escapeHtml, sanitizeUrl, showToast } from './utils.js';

export function createAdminRuntime() {
  return {
    isOpen: false,
    isUnlocked: false,
    localPreviewMode: false,
    activeTab: 'content',
    editingTopicId: null,
    topicDraft: null,
    gradeFilter: 'all',
    rosterFilterGroup: 'all',
    qrTopicId: 'portal'
  };
}

export function renderAdminModal(state) {
  const modal = document.getElementById('admin-modal');
  const root = document.getElementById('admin-modal-root');
  if (!modal || !root) return;

  const rt = state.adminRuntime;
  const hasToken = Boolean(state.storage?.adminToken);
  const canEnter = hasToken || (rt.localPreviewMode && !state.storage?.hasRemoteBackend());

  if (!rt.isUnlocked && !canEnter) {
    rt.isUnlocked = false;
  } else if (hasToken) {
    rt.isUnlocked = true;
  }

  if (!rt.isUnlocked) {
    root.innerHTML = renderAuthScreen(state);
    return;
  }

  root.innerHTML = renderUnlockedStudio(state);
}

function renderAuthScreen(state) {
  const hasRemote = state.storage?.hasRemoteBackend();
  const savedUrl = state.storage?.appsScriptUrl || '';

  return `
    <div class="admin-auth-shell" data-ui="admin-studio">
      <div class="admin-topbar">
        <div class="admin-topbar-title">
          ${svgIcon('lock', 'icon-sm')}
          <h2>Cổng Cài đặt Giáo viên</h2>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="close-admin" aria-label="Đóng cửa sổ cài đặt">
          ${svgIcon('close', 'icon-sm')}
          <span>Đóng</span>
        </button>
      </div>

      <div class="admin-auth-body">
        <div class="admin-auth-card">
          <h3>Mở khóa quản trị lớp 5A2</h3>
          <p class="muted">
            Mã PIN quản trị được lưu an toàn trên Google Apps Script của giáo viên (không lưu trong mã nguồn công khai).
          </p>

          <form id="admin-login-form" class="admin-pin-form">
            <div class="admin-field">
              <label for="admin-pin-input">Mã PIN giáo viên</label>
              <input
                type="password"
                id="admin-pin-input"
                class="field-input"
                autocomplete="current-password"
                placeholder="Nhập mã PIN đã cài trên Apps Script..."
                ${hasRemote ? '' : 'aria-describedby="no-backend-hint"'}
              />
            </div>

            <div class="admin-auth-actions">
              <button type="submit" id="btn-admin-login" class="btn btn-primary" ${hasRemote ? '' : 'disabled'}>
                ${svgIcon('lock', 'icon-sm')}
                <span>Xác thực với máy chủ &amp; Mở khóa</span>
              </button>
            </div>
          </form>

          ${!hasRemote ? `
            <div id="no-backend-hint" class="admin-notice-box">
              <strong>Trang chưa gắn máy chủ Google Apps Script trên trình duyệt này.</strong>
              <p class="small">
                Nếu bạn đang kiểm tra nhanh giao diện hoặc dùng thử ngoại tuyến trước khi dán URL Apps Script, bấm nút bên dưới để sửa tạm trên trình duyệt:
              </p>
              <button type="button" class="btn btn-secondary btn-sm" data-action="admin-local-preview">
                <span>Mở chế độ Xem thử Cục bộ (chưa gắn máy chủ)</span>
              </button>
            </div>
          ` : ''}

          <details class="admin-setup-details" ${!hasRemote ? 'open' : ''}>
            <summary>Cài đặt địa chỉ máy chủ Google Apps Script (/exec)</summary>
            <div class="admin-setup-inner">
              <label class="small" for="admin-setup-apps-url">Dán URL Web App từ Google Apps Script (kết thúc bằng /exec):</label>
              <div class="admin-inline-group">
                <input
                  type="url"
                  id="admin-setup-apps-url"
                  class="field-input"
                  placeholder="https://script.google.com/macros/s/.../exec"
                  value="${escapeHtml(savedUrl)}"
                />
                <button type="button" class="btn btn-secondary" data-action="admin-save-auth-url">
                  ${svgIcon('refresh', 'icon-sm')}
                  <span>Lưu &amp; Kiểm tra</span>
                </button>
              </div>
              ${savedUrl ? `
                <button type="button" class="btn-link-danger small" data-action="admin-clear-auth-url">
                  Ngắt liên kết máy chủ trên máy này
                </button>
              ` : ''}
            </div>
          </details>
        </div>
      </div>
    </div>
  `;
}

function renderUnlockedStudio(state) {
  const rt = state.adminRuntime;
  const tabs = [
    { key: 'content', label: 'Giao diện & Văn bản', icon: 'edit' },
    { key: 'topics', label: 'Chủ đề & AI', icon: 'book' },
    { key: 'class', label: 'Nhóm & 35 Học sinh', icon: 'list' },
    { key: 'sync', label: 'Máy chủ, QR & Sao lưu', icon: 'qr' },
    { key: 'grades', label: 'Chấm Thông tư 27', icon: 'award' }
  ];

  let tabBody = '';
  if (rt.activeTab === 'content') tabBody = renderTabContent(state);
  else if (rt.activeTab === 'topics') tabBody = renderTabTopics(state);
  else if (rt.activeTab === 'class') tabBody = renderTabClass(state);
  else if (rt.activeTab === 'sync') tabBody = renderTabSync(state);
  else tabBody = renderTabGrades(state);

  return `
    <div class="admin-studio-shell" data-ui="admin-studio">
      <div class="admin-topbar">
        <div class="admin-topbar-left">
          <div class="admin-topbar-title">
            ${svgIcon('settings', 'icon-sm')}
            <h2>Cài đặt &amp; Quản trị WebQuest 5A2</h2>
          </div>
          <div class="admin-status-wrap">
            ${renderRemoteStatusBadgeHtml(state.storage)}
          </div>
        </div>
        <div class="admin-topbar-right">
          <button type="button" class="btn btn-secondary btn-sm" data-action="admin-logout">
            ${svgIcon('lock', 'icon-sm')}
            <span>Khóa lại</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="close-admin">
            ${svgIcon('close', 'icon-sm')}
            <span>Đóng</span>
          </button>
        </div>
      </div>

      <div class="admin-tabs-bar" role="tablist" aria-label="Các mục cài đặt giáo viên">
        ${tabs.map(t => `
          <button
            type="button"
            role="tab"
            aria-selected="${rt.activeTab === t.key ? 'true' : 'false'}"
            class="admin-tab-btn ${rt.activeTab === t.key ? 'is-active' : ''}"
            data-action="admin-switch-tab"
            data-tab="${t.key}"
          >
            ${svgIcon(t.icon, 'icon-sm')}
            <span>${escapeHtml(t.label)}</span>
          </button>
        `).join('')}
      </div>

      <div class="admin-workspace-body">
        ${tabBody}
      </div>
    </div>
  `;
}

// =========================================================================
// TAB 1: CHỈNH SỬA TOÀN BỘ VĂN BẢN, ĐẦU TRANG, HERO, 4 CHỈ SỐ, CHÂN TRANG
// =========================================================================

function renderTabContent(state) {
  const cfg = state.siteConfig || {};
  const header = cfg.header || {};
  const nav = cfg.nav || {};
  const hero = cfg.hero || {};
  const stats = cfg.stats || [];
  const sections = cfg.sections || {};
  const guide = cfg.guide || {};
  const footer = cfg.footer || {};
  const topics = state.topics || [];

  return `
    <form id="admin-content-form" class="admin-form-stack">
      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Đầu trang (Header) &amp; Thanh điều hướng</h3>
          <span class="muted small">Áp dụng ngay trên thanh tiêu đề toàn trang</span>
        </div>
        <div class="admin-grid-3">
          <div class="admin-field">
            <label for="cfg-header-school">Tên trường</label>
            <input id="cfg-header-school" type="text" class="field-input" value="${escapeHtml(header.schoolName)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-header-badge">Tên lớp / Ký hiệu</label>
            <input id="cfg-header-badge" type="text" class="field-input" value="${escapeHtml(header.classBadge)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-header-title">Tên ứng dụng WebQuest</label>
            <input id="cfg-header-title" type="text" class="field-input" value="${escapeHtml(header.siteTitle)}" />
          </div>
        </div>
        <div class="admin-grid-4">
          <div class="admin-field">
            <label for="cfg-nav-portal">Nút Trang chủ</label>
            <input id="cfg-nav-portal" type="text" class="field-input" value="${escapeHtml(nav.portal)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-nav-submission">Nút Nộp bài</label>
            <input id="cfg-nav-submission" type="text" class="field-input" value="${escapeHtml(nav.submission)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-nav-showcase">Nút Bảng Vinh danh</label>
            <input id="cfg-nav-showcase" type="text" class="field-input" value="${escapeHtml(nav.showcase)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-nav-admin">Nút Cài đặt GV</label>
            <input id="cfg-nav-admin" type="text" class="field-input" value="${escapeHtml(nav.admin)}" />
          </div>
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Khu vực Mở đầu (Hero) &amp; Nút hành động chính</h3>
          <span class="muted small">Toàn bộ dòng chữ và nút mở bài ngay đầu Trang chủ</span>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field">
            <label for="cfg-hero-tagline">Dòng định vị lớp / trường</label>
            <input id="cfg-hero-tagline" type="text" class="field-input" value="${escapeHtml(hero.tagline)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-hero-heading">Tiêu đề chính Hero</label>
            <input id="cfg-hero-heading" type="text" class="field-input" value="${escapeHtml(hero.mainHeading)}" />
          </div>
        </div>
        <div class="admin-field">
          <label for="cfg-hero-desc">Đoạn mô tả dưới tiêu đề</label>
          <textarea id="cfg-hero-desc" rows="2" class="field-input">${escapeHtml(hero.description)}</textarea>
        </div>
        <div class="admin-grid-3">
          <div class="admin-field">
            <label for="cfg-hero-primary-btn">Chữ nút chính</label>
            <input id="cfg-hero-primary-btn" type="text" class="field-input" value="${escapeHtml(hero.primaryBtnText)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-hero-primary-target">Nút chính mở thẳng Chủ đề nào?</label>
            <select id="cfg-hero-primary-target" class="field-input">
              ${topics.map(t => `
                <option value="${escapeHtml(t.id)}" ${hero.primaryTargetTopicId === t.id ? 'selected' : ''}>
                  ${escapeHtml(t.number)}: ${escapeHtml(t.title)}
                </option>
              `).join('')}
            </select>
          </div>
          <div class="admin-field">
            <label for="cfg-hero-secondary-btn">Chữ nút phụ</label>
            <input id="cfg-hero-secondary-btn" type="text" class="field-input" value="${escapeHtml(hero.secondaryBtnText)}" />
          </div>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field">
            <label for="cfg-hero-image">Đường dẫn ảnh nền Hero (assets/... hoặc https://...)</label>
            <input id="cfg-hero-image" type="text" class="field-input" value="${escapeHtml(hero.heroImage)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-hero-image-alt">Chú thích mô tả ảnh (hỗ trợ tiếp cận)</label>
            <input id="cfg-hero-image-alt" type="text" class="field-input" value="${escapeHtml(hero.heroImageAlt)}" />
          </div>
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Dải 4 chỉ số nổi bật</h3>
          <span class="muted small">Có thể tự đếm số chủ đề/sĩ số hoặc điền tay số liệu lớp học</span>
        </div>
        <div class="admin-grid-2">
          ${[0, 1, 2, 3].map(idx => {
            const st = stats[idx] || { value: '', label: '' };
            return `
              <div class="admin-stat-editor-box">
                <div class="admin-grid-2">
                  <div class="admin-field">
                    <label for="cfg-stat-val-${idx}">Số / Từ khóa nổi bật</label>
                    <input id="cfg-stat-val-${idx}" type="text" class="field-input nums" value="${escapeHtml(st.value)}" />
                  </div>
                  <div class="admin-field">
                    <label for="cfg-stat-lbl-${idx}">Nhãn diễn giải</label>
                    <input id="cfg-stat-lbl-${idx}" type="text" class="field-input" value="${escapeHtml(st.label)}" />
                  </div>
                </div>
                ${idx === 0 ? `
                  <label class="admin-check-label small">
                    <input type="checkbox" id="cfg-stat-auto-topics" ${st.autoCountTopics ? 'checked' : ''} />
                    <span>Tự động lấy số lượng theo danh sách Chủ đề hiện có</span>
                  </label>
                ` : ''}
                ${idx === 1 ? `
                  <label class="admin-check-label small">
                    <input type="checkbox" id="cfg-stat-auto-students" ${st.autoCountStudents ? 'checked' : ''} />
                    <span>Tự động đếm sĩ số theo danh sách học sinh trong Tab Nhóm &amp; HS</span>
                  </label>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Tiêu đề các mục &amp; Hướng dẫn 3 bước cho học sinh</h3>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field">
            <label for="cfg-sec-topics-head">Tiêu đề mục Chủ đề</label>
            <input id="cfg-sec-topics-head" type="text" class="field-input" value="${escapeHtml(sections.topicsHeading)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-sec-topics-sub">Mô tả mục Chủ đề</label>
            <input id="cfg-sec-topics-sub" type="text" class="field-input" value="${escapeHtml(sections.topicsSubheading)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-sec-showcase-head">Tiêu đề Bảng Vinh danh</label>
            <input id="cfg-sec-showcase-head" type="text" class="field-input" value="${escapeHtml(sections.showcaseHeading)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-sec-showcase-sub">Mô tả Bảng Vinh danh</label>
            <input id="cfg-sec-showcase-sub" type="text" class="field-input" value="${escapeHtml(sections.showcaseSubheading)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-sec-sub-head">Tiêu đề Trang Nộp bài</label>
            <input id="cfg-sec-sub-head" type="text" class="field-input" value="${escapeHtml(sections.submissionHeading)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-sec-sub-sub">Hướng dẫn đầu Trang Nộp bài</label>
            <input id="cfg-sec-sub-sub" type="text" class="field-input" value="${escapeHtml(sections.submissionSubheading)}" />
          </div>
        </div>

        <div class="admin-field">
          <label for="cfg-guide-head">Tiêu đề khối 3 bước hướng dẫn ở Trang chủ</label>
          <input id="cfg-guide-head" type="text" class="field-input" value="${escapeHtml(guide.heading)}" />
        </div>
        <div class="admin-grid-3">
          <div class="admin-subcard">
            <div class="admin-field">
              <label for="cfg-guide-s1-t">Tên bước 1</label>
              <input id="cfg-guide-s1-t" type="text" class="field-input" value="${escapeHtml(guide.step1Title)}" />
            </div>
            <div class="admin-field">
              <label for="cfg-guide-s1-d">Nội dung bước 1</label>
              <textarea id="cfg-guide-s1-d" rows="2" class="field-input">${escapeHtml(guide.step1Desc)}</textarea>
            </div>
          </div>
          <div class="admin-subcard">
            <div class="admin-field">
              <label for="cfg-guide-s2-t">Tên bước 2</label>
              <input id="cfg-guide-s2-t" type="text" class="field-input" value="${escapeHtml(guide.step2Title)}" />
            </div>
            <div class="admin-field">
              <label for="cfg-guide-s2-d">Nội dung bước 2</label>
              <textarea id="cfg-guide-s2-d" rows="2" class="field-input">${escapeHtml(guide.step2Desc)}</textarea>
            </div>
          </div>
          <div class="admin-subcard">
            <div class="admin-field">
              <label for="cfg-guide-s3-t">Tên bước 3</label>
              <input id="cfg-guide-s3-t" type="text" class="field-input" value="${escapeHtml(guide.step3Title)}" />
            </div>
            <div class="admin-field">
              <label for="cfg-guide-s3-d">Nội dung bước 3</label>
              <textarea id="cfg-guide-s3-d" rows="2" class="field-input">${escapeHtml(guide.step3Desc)}</textarea>
            </div>
          </div>
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Chân trang (Footer) &amp; Thông tin Đề tài SKKN</h3>
        </div>
        <div class="admin-field">
          <label for="cfg-footer-org">Đơn vị công tác / Trường</label>
          <input id="cfg-footer-org" type="text" class="field-input" value="${escapeHtml(footer.orgName)}" />
        </div>
        <div class="admin-field">
          <label for="cfg-footer-info">Tên đề tài Sáng kiến kinh nghiệm &amp; Năm học</label>
          <textarea id="cfg-footer-info" rows="2" class="field-input">${escapeHtml(footer.initiativeInfo)}</textarea>
        </div>
        <div class="admin-field">
          <label for="cfg-footer-copy">Dòng bản quyền &amp; Ghi chú kỹ thuật</label>
          <input id="cfg-footer-copy" type="text" class="field-input" value="${escapeHtml(footer.copyright)}" />
        </div>
      </section>

      <div class="admin-sticky-save">
        <button type="submit" class="btn btn-primary btn-lg">
          ${svgIcon('check', 'icon-sm')}
          <span>Lưu toàn bộ nội dung trang web</span>
        </button>
      </div>
    </form>
  `;
}

// =========================================================================
// TAB 2: QUẢN LÝ CHỦ ĐỀ WEBQUEST, NHIỆM VỤ 4 NHÓM, QUIZ & TRỢ LÝ AI
// =========================================================================

function renderTabTopics(state) {
  const rt = state.adminRuntime;
  const topics = state.topics || [];

  if (rt.topicDraft) {
    return renderTopicEditor(rt.topicDraft);
  }

  return `
    <div class="admin-form-stack">
      <div class="admin-row-between">
        <div>
          <h3>Danh sách các Chủ đề WebQuest (${topics.length} chủ đề)</h3>
          <p class="muted small">Bấm Sửa để thay đổi nhiệm vụ 4 nhóm, tài nguyên, câu hỏi 1 chạm hoặc gợi ý Trợ lý AI.</p>
        </div>
        <button type="button" class="btn btn-primary" data-action="admin-add-topic">
          ${svgIcon('plus', 'icon-sm')}
          <span>Thêm chủ đề mới</span>
        </button>
      </div>

      <div class="admin-topics-list">
        ${topics.map(t => `
          <div class="admin-list-row">
            <div class="admin-list-main">
              <div class="admin-topic-badges">
                <span class="topic-num-pill" style="background-color: ${escapeHtml(t.themeColor || '#2E4057')}; color: #ffffff;">${escapeHtml(t.number)}</span>
                <span class="muted small">${escapeHtml(t.badge || '')}</span>
              </div>
              <h4>${escapeHtml(t.title)}</h4>
              <p class="muted small">${escapeHtml(t.subtitle)}</p>
              <p class="small">Nhân vật AI: <strong>${escapeHtml(t.aiPersona?.name || '')}</strong> • Nhiệm vụ: ${(t.steps?.task?.groups || []).length} nhóm • Tư liệu: ${(t.steps?.resources?.items || []).length} mục</p>
            </div>
            <div class="admin-list-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="admin-edit-topic" data-topic-id="${escapeHtml(t.id)}">
                ${svgIcon('edit', 'icon-sm')}
                <span>Chỉnh sửa</span>
              </button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-action="admin-delete-topic" data-topic-id="${escapeHtml(t.id)}">
                ${svgIcon('trash', 'icon-sm')}
                <span>Xóa</span>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderTopicEditor(draft) {
  const persona = draft.aiPersona || {};
  const quiz = draft.quickQuiz || { question: '', options: [] };
  const steps = draft.steps || {};
  const intro = steps.introduction || {};
  const task = steps.task || { heading: '', content: '', groups: [] };
  const proc = steps.process || { heading: '', stages: [] };
  const res = steps.resources || { heading: '', items: [] };
  const evalStep = steps.evaluation || { heading: '', criteria: [] };
  const concl = steps.conclusion || {};

  const opts = quiz.options || [];
  const optA = opts[0] || { key: 'A', label: '', detail: '' };
  const optB = opts[1] || { key: 'B', label: '', detail: '' };
  const optC = opts[2] || { key: 'C', label: '', detail: '' };

  return `
    <form id="admin-topic-form" class="admin-form-stack">
      <div class="admin-row-between">
        <h3>Biên tập Chủ đề: ${escapeHtml(draft.number || 'Mới')} (${escapeHtml(draft.title || '')})</h3>
        <button type="button" class="btn btn-secondary btn-sm" data-action="admin-cancel-topic">Quay lại danh sách</button>
      </div>

      <section class="admin-panel-card">
        <h3>Thông tin chung &amp; Màu sắc chủ đề</h3>
        <div class="admin-grid-4">
          <div class="admin-field">
            <label for="top-number">Số thứ tự (VD: Chủ đề 2)</label>
            <input id="top-number" type="text" class="field-input" required value="${escapeHtml(draft.number)}" />
          </div>
          <div class="admin-field">
            <label for="top-badge">Nhãn thể loại</label>
            <input id="top-badge" type="text" class="field-input" value="${escapeHtml(draft.badge)}" />
          </div>
          <div class="admin-field">
            <label for="top-theme-color">Màu nhấn đậm (chữ trắng)</label>
            <input id="top-theme-color" type="text" class="field-input" value="${escapeHtml(draft.themeColor || '#2E4057')}" />
          </div>
          <div class="admin-field">
            <label for="top-bg-color">Màu nền thẻ pastel dịu</label>
            <input id="top-bg-color" type="text" class="field-input" value="${escapeHtml(draft.bgColor || '#ECEFF4')}" />
          </div>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field">
            <label for="top-title">Tên chủ đề (theo SGK Kết nối tri thức)</label>
            <input id="top-title" type="text" class="field-input" required value="${escapeHtml(draft.title)}" />
          </div>
          <div class="admin-field">
            <label for="top-subtitle">Mô tả ngắn</label>
            <input id="top-subtitle" type="text" class="field-input" value="${escapeHtml(draft.subtitle)}" />
          </div>
          <div class="admin-field">
            <label for="top-cover-img">Ảnh bìa (assets/... hoặc https://...)</label>
            <input id="top-cover-img" type="text" class="field-input" value="${escapeHtml(draft.coverImage)}" />
          </div>
          <div class="admin-field">
            <label for="top-cover-alt">Mô tả ảnh bìa</label>
            <input id="top-cover-alt" type="text" class="field-input" value="${escapeHtml(draft.coverAlt)}" />
          </div>
        </div>
      </section>

      <section class="admin-panel-card">
        <h3>Trợ lý AI gợi mở theo chủ đề</h3>
        <div class="admin-grid-3">
          <div class="admin-field">
            <label for="top-ai-name">Tên nhân vật</label>
            <input id="top-ai-name" type="text" class="field-input" value="${escapeHtml(persona.name)}" />
          </div>
          <div class="admin-field">
            <label for="top-ai-avatar">Biểu tượng nhỏ</label>
            <input id="top-ai-avatar" type="text" class="field-input" value="${escapeHtml(persona.avatar)}" />
          </div>
          <div class="admin-field">
            <label for="top-ai-role">Vai trò</label>
            <input id="top-ai-role" type="text" class="field-input" value="${escapeHtml(persona.role)}" />
          </div>
        </div>
        <div class="admin-field">
          <label for="top-ai-welcome">Lời chào đầu tiên khi học sinh mở khung chat</label>
          <textarea id="top-ai-welcome" rows="2" class="field-input">${escapeHtml(persona.welcomeMsg)}</textarea>
        </div>
        <div class="admin-field">
          <label for="top-ai-prompts">Ba câu hỏi gợi ý bấm nhanh (mỗi dòng 1 câu)</label>
          <textarea id="top-ai-prompts" rows="3" class="field-input">${escapeHtml((persona.quickPrompts || []).join('\n'))}</textarea>
        </div>
        <div class="admin-field">
          <label for="top-ai-hints">Từ khóa &amp; Câu trả lời gợi mở ngoại tuyến (định dạng JSON, giữ nguyên nếu chỉ sửa văn bản)</label>
          <textarea id="top-ai-hints" rows="4" class="field-input code-field">${escapeHtml(JSON.stringify(persona.offlineHints || [], null, 2))}</textarea>
        </div>
      </section>

      <section class="admin-panel-card">
        <h3>Câu hỏi Chọn phương án 1 chạm (A, B, C) trong mục Nộp bài</h3>
        <div class="admin-field">
          <label for="top-quiz-q">Câu hỏi tình huống / thảo luận của nhóm</label>
          <input id="top-quiz-q" type="text" class="field-input" value="${escapeHtml(quiz.question)}" />
        </div>
        <div class="admin-grid-3">
          ${[['A', optA], ['B', optB], ['C', optC]].map(([k, opt]) => `
            <div class="admin-subcard">
              <div class="admin-field">
                <label for="top-quiz-${k}-label">Phương án ${k}: Tiêu đề ngắn</label>
                <input id="top-quiz-${k}-label" type="text" class="field-input" value="${escapeHtml(opt.label)}" />
              </div>
              <div class="admin-field">
                <label for="top-quiz-${k}-detail">Giải thích ngắn</label>
                <input id="top-quiz-${k}-detail" type="text" class="field-input" value="${escapeHtml(opt.detail)}" />
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="admin-panel-card">
        <h3>Bước Mở đầu &amp; Bước Kết luận</h3>
        <div class="admin-field">
          <label for="top-intro-h">Tiêu đề Bước Mở đầu</label>
          <input id="top-intro-h" type="text" class="field-input" value="${escapeHtml(intro.heading)}" />
        </div>
        <div class="admin-field">
          <label for="top-intro-c">Nội dung tình huống nhập vai</label>
          <textarea id="top-intro-c" rows="4" class="field-input">${escapeHtml(intro.content)}</textarea>
        </div>
        <div class="admin-field">
          <label for="top-intro-q">Thông điệp nổi bật</label>
          <input id="top-intro-q" type="text" class="field-input" value="${escapeHtml(intro.quote)}" />
        </div>
        <div class="admin-grid-2">
          <div class="admin-field">
            <label for="top-concl-h">Tiêu đề Bước Kết luận</label>
            <input id="top-concl-h" type="text" class="field-input" value="${escapeHtml(concl.heading)}" />
          </div>
          <div class="admin-field">
            <label for="top-concl-badge">Tên Huy hiệu tặng học sinh khi hoàn thành</label>
            <input id="top-concl-badge" type="text" class="field-input" value="${escapeHtml(concl.badge)}" />
          </div>
        </div>
        <div class="admin-field">
          <label for="top-concl-c">Lời dặn dò tổng kết</label>
          <textarea id="top-concl-c" rows="2" class="field-input">${escapeHtml(concl.content)}</textarea>
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-row-between">
          <h3>Bước Nhiệm vụ theo từng Nhóm</h3>
          <button type="button" class="btn btn-secondary btn-sm" data-action="admin-topic-add-task">Thêm nhóm nhiệm vụ</button>
        </div>
        <div class="admin-grid-2">
          <div class="admin-field">
            <label for="top-task-h">Tiêu đề Bước Nhiệm vụ</label>
            <input id="top-task-h" type="text" class="field-input" value="${escapeHtml(task.heading)}" />
          </div>
          <div class="admin-field">
            <label for="top-task-c">Hướng dẫn chung</label>
            <input id="top-task-c" type="text" class="field-input" value="${escapeHtml(task.content)}" />
          </div>
        </div>
        <div class="admin-dynamic-list">
          ${(task.groups || []).map((g, i) => `
            <div class="admin-subcard admin-array-row" data-array="task" data-idx="${i}">
              <div class="admin-row-between">
                <strong>Nhiệm vụ số ${i + 1}</strong>
                <button type="button" class="btn-link-danger small" data-action="admin-topic-del-row" data-array="task" data-idx="${i}">Xóa dòng</button>
              </div>
              <div class="admin-field">
                <label>Tên nhóm (khớp với Tab Nhóm &amp; Học sinh)</label>
                <input type="text" class="field-input js-task-name" value="${escapeHtml(g.name)}" />
              </div>
              <div class="admin-grid-2">
                <div class="admin-field">
                  <label>Nhiệm vụ tìm hiểu</label>
                  <textarea rows="2" class="field-input js-task-mission">${escapeHtml(g.mission)}</textarea>
                </div>
                <div class="admin-field">
                  <label>Sản phẩm cần nộp</label>
                  <textarea rows="2" class="field-input js-task-deliv">${escapeHtml(g.deliverable)}</textarea>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-row-between">
          <h3>Bước Tiến trình thực hiện</h3>
          <button type="button" class="btn btn-secondary btn-sm" data-action="admin-topic-add-stage">Thêm chặng</button>
        </div>
        <div class="admin-field">
          <label for="top-proc-h">Tiêu đề Tiến trình</label>
          <input id="top-proc-h" type="text" class="field-input" value="${escapeHtml(proc.heading)}" />
        </div>
        <div class="admin-dynamic-list">
          ${(proc.stages || []).map((st, i) => `
            <div class="admin-subcard admin-array-row" data-array="process" data-idx="${i}">
              <div class="admin-row-between">
                <div class="admin-field admin-flex-1">
                  <label>Tên chặng &amp; thời lượng</label>
                  <input type="text" class="field-input js-proc-step" value="${escapeHtml(st.step)}" />
                </div>
                <button type="button" class="btn-link-danger small" data-action="admin-topic-del-row" data-array="process" data-idx="${i}">Xóa</button>
              </div>
              <div class="admin-field">
                <label>Hướng dẫn chi tiết chặng</label>
                <textarea rows="2" class="field-input js-proc-desc">${escapeHtml(st.desc)}</textarea>
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-row-between">
          <h3>Bước Tư liệu tham khảo (Bấm mở được)</h3>
          <button type="button" class="btn btn-secondary btn-sm" data-action="admin-topic-add-res">Thêm tư liệu</button>
        </div>
        <div class="admin-field">
          <label for="top-res-h">Tiêu đề mục Tư liệu</label>
          <input id="top-res-h" type="text" class="field-input" value="${escapeHtml(res.heading)}" />
        </div>
        <div class="admin-dynamic-list">
          ${(res.items || []).map((it, i) => `
            <div class="admin-subcard admin-array-row" data-array="resources" data-idx="${i}">
              <div class="admin-row-between">
                <strong>Tư liệu số ${i + 1}</strong>
                <button type="button" class="btn-link-danger small" data-action="admin-topic-del-row" data-array="resources" data-idx="${i}">Xóa</button>
              </div>
              <div class="admin-grid-3">
                <div class="admin-field">
                  <label>Tiêu đề tư liệu</label>
                  <input type="text" class="field-input js-res-title" value="${escapeHtml(it.title)}" />
                </div>
                <div class="admin-field">
                  <label>Thẻ loại</label>
                  <input type="text" class="field-input js-res-tag" value="${escapeHtml(it.tag)}" />
                </div>
                <div class="admin-field">
                  <label>Đường dẫn ảnh (assets/...) hoặc Web (https://...)</label>
                  <input type="text" class="field-input js-res-url" value="${escapeHtml(it.url)}" />
                </div>
              </div>
              <div class="admin-field">
                <label>Mô tả cách xem</label>
                <input type="text" class="field-input js-res-desc" value="${escapeHtml(it.desc)}" />
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-row-between">
          <h3>Tiêu chí đánh giá Thông tư 27</h3>
          <button type="button" class="btn btn-secondary btn-sm" data-action="admin-topic-add-crit">Thêm tiêu chí</button>
        </div>
        <div class="admin-field">
          <label for="top-eval-h">Tiêu đề Bảng đánh giá</label>
          <input id="top-eval-h" type="text" class="field-input" value="${escapeHtml(evalStep.heading)}" />
        </div>
        <div class="admin-dynamic-list">
          ${(evalStep.criteria || []).map((cr, i) => `
            <div class="admin-subcard admin-array-row" data-array="eval" data-idx="${i}">
              <div class="admin-row-between">
                <div class="admin-field admin-flex-1">
                  <label>Tên tiêu chí</label>
                  <input type="text" class="field-input js-eval-name" value="${escapeHtml(cr.name)}" />
                </div>
                <button type="button" class="btn-link-danger small" data-action="admin-topic-del-row" data-array="eval" data-idx="${i}">Xóa</button>
              </div>
              <div class="admin-grid-3">
                <div class="admin-field">
                  <label>Mức Hoàn thành tốt</label>
                  <textarea rows="2" class="field-input js-eval-good">${escapeHtml(cr.good)}</textarea>
                </div>
                <div class="admin-field">
                  <label>Mức Hoàn thành</label>
                  <textarea rows="2" class="field-input js-eval-med">${escapeHtml(cr.medium)}</textarea>
                </div>
                <div class="admin-field">
                  <label>Mức Cần cố gắng</label>
                  <textarea rows="2" class="field-input js-eval-poor">${escapeHtml(cr.poor)}</textarea>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <div class="admin-sticky-save">
        <button type="button" class="btn btn-secondary" data-action="admin-cancel-topic">Hủy thay đổi</button>
        <button type="submit" class="btn btn-primary btn-lg">
          ${svgIcon('check', 'icon-sm')}
          <span>Lưu Chủ đề này</span>
        </button>
      </div>
    </form>
  `;
}

// =========================================================================
// TAB 3: QUẢN LÝ NHÓM VÀ DANH SÁCH 35 HỌC SINH (1 CHẠM KHÔNG CẦN GÕ)
// =========================================================================

function renderTabClass(state) {
  const cfg = state.siteConfig || {};
  const groups = cfg.groups || [];
  const students = cfg.students || [];
  const filterGroup = state.adminRuntime.rosterFilterGroup || 'all';
  const filteredStudents = filterGroup === 'all'
    ? students
    : students.filter(s => s.groupId === filterGroup);

  return `
    <div class="admin-form-stack">
      <section class="admin-panel-card">
        <div class="admin-row-between">
          <div>
            <h3>Danh sách Tổ / Nhóm học tập (${groups.length} nhóm)</h3>
            <p class="muted small">Tên nhóm ở đây hiện trực tiếp thành nút chọn nhanh trên màn hình Nộp bài.</p>
          </div>
        </div>

        <div class="admin-dynamic-list" id="admin-groups-editor">
          ${groups.map(g => `
            <div class="admin-roster-row" data-group-id="${escapeHtml(g.id)}">
              <input type="text" class="field-input admin-icon-input js-grp-icon" value="${escapeHtml(g.icon || '')}" aria-label="Biểu tượng nhóm" />
              <input type="text" class="field-input js-grp-name" value="${escapeHtml(g.name)}" aria-label="Tên nhóm" />
              <button type="button" class="btn btn-danger-outline btn-sm" data-action="admin-del-group" data-group-id="${escapeHtml(g.id)}">
                ${svgIcon('trash', 'icon-sm')}
              </button>
            </div>
          `).join('')}
        </div>

        <div class="admin-inline-group">
          <input type="text" id="new-group-icon" class="field-input admin-icon-input" placeholder="Ký hiệu" value="" />
          <input type="text" id="new-group-name" class="field-input" placeholder="Nhập tên nhóm mới (VD: Nhóm 5: Bình Minh)" />
          <button type="button" class="btn btn-secondary" data-action="admin-add-group">
            ${svgIcon('plus', 'icon-sm')}
            <span>Thêm nhóm</span>
          </button>
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-row-between">
          <div>
            <h3>Danh sách học sinh lớp 5A2 (<span class="nums">${students.length}</span> em)</h3>
            <p class="muted small">Học sinh bấm chọn tên bằng một chạm khi nộp bài, không cần nhớ tài khoản hay gõ tên chậm.</p>
          </div>
          <div class="admin-filter-inline">
            <label for="admin-roster-filter" class="small">Lọc nhóm:</label>
            <select id="admin-roster-filter" class="field-input">
              <option value="all">Tất cả (${students.length})</option>
              ${groups.map(g => `<option value="${escapeHtml(g.id)}" ${filterGroup === g.id ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="admin-roster-grid" id="admin-students-editor">
          ${filteredStudents.map(st => `
            <div class="admin-roster-row" data-student-id="${escapeHtml(st.id)}">
              <input type="text" class="field-input js-stu-name" value="${escapeHtml(st.name)}" aria-label="Họ tên học sinh" />
              <select class="field-input js-stu-group" aria-label="Nhóm của học sinh">
                ${groups.map(g => `<option value="${escapeHtml(g.id)}" ${st.groupId === g.id ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-danger-outline btn-sm" data-action="admin-del-student" data-student-id="${escapeHtml(st.id)}">
                ${svgIcon('trash', 'icon-sm')}
              </button>
            </div>
          `).join('')}
        </div>

        <div class="admin-inline-group admin-add-stu-bar">
          <input type="text" id="new-student-name" class="field-input" placeholder="Họ tên học sinh mới..." />
          <select id="new-student-group" class="field-input">
            ${groups.map(g => `<option value="${escapeHtml(g.id)}">${escapeHtml(g.name)}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-secondary" data-action="admin-add-student">
            ${svgIcon('plus', 'icon-sm')}
            <span>Thêm 1 học sinh</span>
          </button>
        </div>

        <details class="admin-setup-details">
          <summary>Nhập nhanh nhiều học sinh một lúc (từ danh sách Excel)</summary>
          <div class="admin-setup-inner">
            <label class="small" for="bulk-students-text">Dán danh sách mỗi em một dòng (hệ thống tự xếp vào nhóm đang chọn bên dưới nếu không chỉ định):</label>
            <textarea id="bulk-students-text" rows="4" class="field-input" placeholder="Nguyễn Văn An&#10;Trần Thị Bình"></textarea>
            <div class="admin-inline-group">
              <select id="bulk-students-group" class="field-input">
                ${groups.map(g => `<option value="${escapeHtml(g.id)}">${escapeHtml(g.name)}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-secondary" data-action="admin-bulk-students">Thêm vào danh sách lớp</button>
            </div>
          </div>
        </details>
      </section>

      <div class="admin-sticky-save">
        <button type="button" class="btn btn-primary btn-lg" data-action="admin-save-roster">
          ${svgIcon('check', 'icon-sm')}
          <span>Lưu danh sách Nhóm &amp; Học sinh</span>
        </button>
      </div>
    </div>
  `;
}

// =========================================================================
// TAB 4: MÁY CHỦ APPS SCRIPT, MÃ QR NGOẠI TUYẾN & XUẤT SAO LƯU
// =========================================================================

function renderTabSync(state) {
  const cfg = state.siteConfig || {};
  const integ = cfg.integration || {};
  const topics = state.topics || [];
  const qrTopicId = state.adminRuntime.qrTopicId || 'portal';
  const baseHref = window.location.origin + window.location.pathname;
  const qrTargetUrl = qrTopicId === 'portal'
    ? baseHref
    : `${baseHref}?topic=${encodeURIComponent(qrTopicId)}`;
  const qrSvg = renderQrSvg(qrTargetUrl, 176);

  return `
    <div class="admin-form-stack">
      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Kho lưu trữ trực tuyến 0 đồng (Google Apps Script + Sheets + Drive)</h3>
          <span class="muted small">Lưu chung bài nộp, ảnh, âm thanh và nội dung dạy học qua mạng trường</span>
        </div>
        <div class="admin-field">
          <label for="admin-sync-apps-url">Địa chỉ Google Apps Script Web App (/exec)</label>
          <input
            id="admin-sync-apps-url"
            type="url"
            class="field-input"
            placeholder="https://script.google.com/macros/s/.../exec"
            value="${escapeHtml(state.storage?.appsScriptUrl || integ.appsScriptUrl || '')}"
          />
        </div>
        <div class="admin-btn-wrap-row">
          <button type="button" class="btn btn-primary" data-action="admin-test-sync">
            ${svgIcon('refresh', 'icon-sm')}
            <span>Lưu URL &amp; Kiểm tra kết nối</span>
          </button>
          <button type="button" class="btn btn-secondary" data-action="admin-seed-remote">
            <span>Đẩy dữ liệu mặc định lên Sheet (lần đầu)</span>
          </button>
          <button type="button" class="btn btn-secondary" data-action="admin-pull-remote">
            <span>Nạp lại dữ liệu từ máy chủ</span>
          </button>
        </div>
        <p class="muted small">
          Lưu ý bảo mật: Để đổi mã PIN giáo viên, bạn mở trình soạn thảo Google Apps Script và chạy hàm <code>updateAdminPinFromScript('PIN_MOI')</code> một lần. Giao diện web không lưu và không hiển thị mã PIN.
        </p>
      </section>

      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Tạo mã QR truy cập nhanh cho học sinh (100% Ngoại tuyến)</h3>
          <span class="muted small">Xuất tệp SVG sắc nét để in lên phiếu học tập hoặc đưa vào hồ sơ SKKN</span>
        </div>
        <div class="admin-qr-layout">
          <div class="admin-qr-controls">
            <div class="admin-field">
              <label for="admin-qr-topic-select">Chọn trang muốn tạo mã QR</label>
              <select id="admin-qr-topic-select" class="field-input">
                <option value="portal" ${qrTopicId === 'portal' ? 'selected' : ''}>Trang chủ hành trình lớp 5A2</option>
                ${topics.map(t => `<option value="${escapeHtml(t.id)}" ${qrTopicId === t.id ? 'selected' : ''}>${escapeHtml(t.number)}: ${escapeHtml(t.title)}</option>`).join('')}
              </select>
            </div>
            <p class="small muted">Đích đến của mã QR:</p>
            <code class="admin-qr-url-box">${escapeHtml(qrTargetUrl)}</code>
            <div>
              <button type="button" class="btn btn-secondary" data-action="admin-download-qr">
                ${svgIcon('download', 'icon-sm')}
                <span>Tải ảnh mã QR (SVG)</span>
              </button>
            </div>
          </div>
          <div class="admin-qr-preview-box" id="admin-qr-svg-wrap">
            ${qrSvg}
          </div>
        </div>
      </section>

      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Liên kết mở rộng tùy chọn (Azota / Padlet / Google Biểu mẫu)</h3>
        </div>
        <form id="admin-links-form" class="admin-grid-3">
          <div class="admin-field">
            <label for="cfg-link-azota">Đường dẫn Azota</label>
            <input id="cfg-link-azota" type="url" class="field-input" placeholder="https://azota.vn/..." value="${escapeHtml(integ.azotaUrl)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-link-padlet">Đường dẫn Padlet</label>
            <input id="cfg-link-padlet" type="url" class="field-input" placeholder="https://padlet.com/..." value="${escapeHtml(integ.padletUrl)}" />
          </div>
          <div class="admin-field">
            <label for="cfg-link-form">Google Biểu mẫu</label>
            <input id="cfg-link-form" type="url" class="field-input" placeholder="https://forms.gle/..." value="${escapeHtml(integ.googleFormUrl)}" />
          </div>
          <div class="admin-full-span">
            <button type="submit" class="btn btn-secondary">Lưu liên kết mở rộng</button>
          </div>
        </form>
      </section>

      <section class="admin-panel-card">
        <div class="admin-panel-head">
          <h3>Xuất sổ theo dõi (Excel CSV) &amp; Sao lưu dữ liệu</h3>
        </div>
        <div class="admin-btn-wrap-row">
          <button type="button" class="btn btn-primary" data-action="admin-export-csv">
            ${svgIcon('download', 'icon-sm')}
            <span>Xuất bảng bài nộp &amp; nhận xét TT27 (.CSV)</span>
          </button>
          <button type="button" class="btn btn-secondary" data-action="admin-export-json">
            <span>Tải bản sao lưu toàn hệ thống (.JSON)</span>
          </button>
          <label class="btn btn-secondary file-upload-label">
            <span>Khôi phục từ tệp .JSON</span>
            <input type="file" id="admin-import-json-input" accept="application/json,.json" class="sr-only" />
          </label>
          <button type="button" class="btn btn-danger-outline" data-action="admin-reset-defaults">
            <span>Xóa cache cục bộ &amp; nạp lại mặc định</span>
          </button>
        </div>
      </section>
    </div>
  `;
}

// =========================================================================
// TAB 5: CHẤM BÀI & NHẬN XÉT THEO THÔNG TƯ 27
// =========================================================================

function renderTabGrades(state) {
  const subs = state.submissions || [];
  const filter = state.adminRuntime.gradeFilter || 'all';

  const totalCount = subs.length;
  const ungradedCount = subs.filter(s => !s.levelTT27 || s.levelTT27 === 'Chờ giáo viên nhận xét').length;
  const httCount = subs.filter(s => s.levelTT27 === 'Hoàn thành tốt').length;
  const visibleCount = subs.filter(s => s.visible !== false).length;

  const list = subs.filter(s => {
    if (filter === 'ungraded') return !s.levelTT27 || s.levelTT27 === 'Chờ giáo viên nhận xét';
    if (filter === 'hidden') return s.visible === false;
    return true;
  });

  return `
    <div class="admin-form-stack">
      <div class="admin-kpi-strip nums" aria-label="Thống kê bài nộp lớp 5A2">
        <div class="admin-kpi-cell">
          <span class="admin-kpi-num">${totalCount}</span>
          <span class="admin-kpi-lbl">Tổng bài nộp</span>
        </div>
        <div class="admin-kpi-cell">
          <span class="admin-kpi-num">${ungradedCount}</span>
          <span class="admin-kpi-lbl">Chờ nhận xét</span>
        </div>
        <div class="admin-kpi-cell">
          <span class="admin-kpi-num">${httCount}</span>
          <span class="admin-kpi-lbl">Hoàn thành tốt</span>
        </div>
        <div class="admin-kpi-cell">
          <span class="admin-kpi-num">${visibleCount}</span>
          <span class="admin-kpi-lbl">Đang hiện Bảng Vinh danh</span>
        </div>
      </div>

      <div class="admin-row-between">
        <h3>Chấm sản phẩm học sinh theo Thông tư 27</h3>
        <div class="admin-filter-inline">
          <label for="admin-grade-filter" class="small">Hiển thị:</label>
          <select id="admin-grade-filter" class="field-input">
            <option value="all" ${filter === 'all' ? 'selected' : ''}>Tất cả (${totalCount})</option>
            <option value="ungraded" ${filter === 'ungraded' ? 'selected' : ''}>Chưa nhận xét (${ungradedCount})</option>
            <option value="hidden" ${filter === 'hidden' ? 'selected' : ''}>Đang ẩn (${subs.filter(s => s.visible === false).length})</option>
          </select>
        </div>
      </div>

      ${list.length ? `
        <div class="admin-grades-list">
          ${list.map(s => renderGradeRow(s)).join('')}
        </div>
      ` : `
        <div class="empty-state-box">
          <h3>Không có bài nào trong mục lọc này</h3>
          <p>Học sinh nộp bài sẽ xuất hiện tự động tại đây để giáo viên đánh giá và phản hồi.</p>
        </div>
      `}
    </div>
  `;
}

function renderGradeRow(sub) {
  const isVisible = sub.visible !== false;
  const level = sub.levelTT27 || 'Chờ giáo viên nhận xét';

  return `
    <div class="admin-grade-card" data-sub-id="${escapeHtml(sub.id)}">
      <div class="admin-grade-head">
        <div>
          <strong>${escapeHtml(sub.groupName)}</strong>
          ${sub.studentNames ? `<span> (${escapeHtml(sub.studentNames)})</span>` : ''}
          <div class="muted small">${escapeHtml(sub.topicTitle)} • Hình thức: ${escapeHtml(sub.type)} • <span class="nums">${escapeHtml(sub.submittedAt)}</span></div>
        </div>
        <span class="tt27-pill ${isVisible ? 'pill-htt' : 'pill-ccg'}">
          ${isVisible ? 'Đang hiện' : 'Đang ẩn'}
        </span>
      </div>

      <div class="admin-grade-preview">
        <div class="admin-grade-title">${escapeHtml(sub.title)}</div>
        ${sub.content ? `<p class="small">${escapeHtml(sub.content)}</p>` : ''}
        ${sub.type === 'image' && sub.mediaUrl ? `
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-lightbox" data-img-src="${escapeHtml(sub.mediaUrl)}" data-img-title="${escapeHtml(sub.title)}">
            ${svgIcon('eye', 'icon-sm')}
            <span>Xem ảnh bài nộp</span>
          </button>
        ` : ''}
      </div>

      <div class="admin-grid-3">
        <div class="admin-field">
          <label>Mức đạt (Thông tư 27)</label>
          <select class="field-input js-grade-level">
            <option value="Chờ giáo viên nhận xét" ${level === 'Chờ giáo viên nhận xét' ? 'selected' : ''}>Chờ giáo viên nhận xét</option>
            <option value="Hoàn thành tốt" ${level === 'Hoàn thành tốt' ? 'selected' : ''}>Hoàn thành tốt</option>
            <option value="Hoàn thành" ${level === 'Hoàn thành' ? 'selected' : ''}>Hoàn thành</option>
            <option value="Cần cố gắng" ${level === 'Cần cố gắng' ? 'selected' : ''}>Cần cố gắng</option>
          </select>
        </div>
        <div class="admin-field">
          <label>Huy hiệu khen thưởng</label>
          <input type="text" class="field-input js-grade-badge" value="${escapeHtml(sub.badge || 'Học sinh tích cực 5A2')}" />
        </div>
        <div class="admin-field">
          <label>Trạng thái hiển thị</label>
          <label class="admin-check-label">
            <input type="checkbox" class="js-grade-visible" ${isVisible ? 'checked' : ''} />
            <span>Hiện công khai trên Bảng Vinh danh</span>
          </label>
        </div>
      </div>

      <div class="admin-field">
        <label>Lời nhận xét khuyến khích của thầy cô</label>
        <textarea rows="2" class="field-input js-grade-feedback" placeholder="Ví dụ: Nhóm quan sát đúng hiện vật lịch sử và phân công trình bày rõ ràng...">${escapeHtml(sub.teacherFeedback || '')}</textarea>
      </div>

      <div class="admin-row-between">
        <button type="button" class="btn btn-danger-outline btn-sm" data-action="admin-delete-sub" data-sub-id="${escapeHtml(sub.id)}">
          ${svgIcon('trash', 'icon-sm')}
          <span>Xóa bài này</span>
        </button>
        <button type="button" class="btn btn-primary btn-sm" data-action="admin-save-grade" data-sub-id="${escapeHtml(sub.id)}">
          ${svgIcon('check', 'icon-sm')}
          <span>Lưu nhận xét Thông tư 27</span>
        </button>
      </div>
    </div>
  `;
}

// =========================================================================
// CÁC HÀM XỬ LÝ LOGIC QUẢN TRỊ (ĐƯỢC GỌI TỪ APP.JS)
// =========================================================================

export async function handleAdminUnlock(state, pinValue) {
  const cleanPin = String(pinValue || '').trim();
  if (!cleanPin) {
    showToast('Vui lòng nhập mã PIN giáo viên.', 'warn');
    return;
  }
  const btn = document.getElementById('btn-admin-login');
  if (btn) btn.disabled = true;
  try {
    const res = await state.storage.loginAdmin(cleanPin);
    if (res && res.ok) {
      state.adminRuntime.isUnlocked = true;
      state.adminRuntime.localPreviewMode = false;
      renderAdminModal(state);
      showToast('Đã xác thực với máy chủ Google Apps Script.', 'ok');
    } else {
      showToast(res?.error || 'Mã PIN chưa khớp với máy chủ.', 'warn');
    }
  } catch (err) {
    showToast('Không kết nối được tới Google Apps Script: ' + err.message, 'warn');
  } finally {
    if (btn) btn.disabled = false;
  }
}

export function handleAdminEnableLocalPreview(state) {
  if (state.storage?.hasRemoteBackend()) {
    showToast('Đã có máy chủ Apps Script, vui lòng nhập mã PIN để mở khóa.', 'warn');
    return;
  }
  state.adminRuntime.localPreviewMode = true;
  state.adminRuntime.isUnlocked = true;
  renderAdminModal(state);
  showToast('Đang mở ở chế độ Xem thử Cục bộ (lưu trên trình duyệt này).', 'ok');
}

export async function handleAdminLogout(state) {
  await state.storage.logoutAdmin();
  state.adminRuntime.isUnlocked = false;
  state.adminRuntime.localPreviewMode = false;
  state.adminRuntime.topicDraft = null;
  renderAdminModal(state);
  showToast('Đã khóa quyền quản trị giáo viên.', 'ok');
}

export function handleAdminSwitchTab(state, tabKey) {
  state.adminRuntime.activeTab = tabKey || 'content';
  state.adminRuntime.topicDraft = null;
  renderAdminModal(state);
}

export async function handleAdminSaveContent(state, formEl, onUpdated) {
  if (!formEl) return;
  const val = (id) => (formEl.querySelector(`#${id}`)?.value || '').trim();
  const checked = (id) => Boolean(formEl.querySelector(`#${id}`)?.checked);

  const nextCfg = JSON.parse(JSON.stringify(state.siteConfig || {}));
  nextCfg.header = {
    schoolName: val('cfg-header-school') || 'Trường Tiểu học Trung Nhứt',
    classBadge: val('cfg-header-badge') || '5A2',
    siteTitle: val('cfg-header-title') || 'WebQuest Lịch sử & Địa lí 5'
  };
  nextCfg.nav = {
    portal: val('cfg-nav-portal') || 'Trang chủ',
    submission: val('cfg-nav-submission') || 'Nộp bài',
    showcase: val('cfg-nav-showcase') || 'Bảng Vinh danh',
    admin: val('cfg-nav-admin') || 'Cài đặt GV'
  };
  nextCfg.hero = {
    tagline: val('cfg-hero-tagline'),
    mainHeading: val('cfg-hero-heading'),
    description: val('cfg-hero-desc'),
    primaryBtnText: val('cfg-hero-primary-btn'),
    primaryTargetTopicId: val('cfg-hero-primary-target'),
    secondaryBtnText: val('cfg-hero-secondary-btn'),
    heroImage: val('cfg-hero-image') || 'assets/03-mekong-river-vietnam-nx-04990.jpg',
    heroImageAlt: val('cfg-hero-image-alt')
  };
  nextCfg.stats = [0, 1, 2, 3].map(idx => {
    const item = {
      value: val(`cfg-stat-val-${idx}`),
      label: val(`cfg-stat-lbl-${idx}`)
    };
    if (idx === 0) item.autoCountTopics = checked('cfg-stat-auto-topics');
    if (idx === 1) item.autoCountStudents = checked('cfg-stat-auto-students');
    return item;
  });
  nextCfg.sections = {
    topicsHeading: val('cfg-sec-topics-head'),
    topicsSubheading: val('cfg-sec-topics-sub'),
    guideHeading: val('cfg-guide-head'),
    showcaseHeading: val('cfg-sec-showcase-head'),
    showcaseSubheading: val('cfg-sec-showcase-sub'),
    submissionHeading: val('cfg-sec-sub-head'),
    submissionSubheading: val('cfg-sec-sub-sub')
  };
  nextCfg.guide = {
    heading: val('cfg-guide-head'),
    step1Title: val('cfg-guide-s1-t'),
    step1Desc: val('cfg-guide-s1-d'),
    step2Title: val('cfg-guide-s2-t'),
    step2Desc: val('cfg-guide-s2-d'),
    step3Title: val('cfg-guide-s3-t'),
    step3Desc: val('cfg-guide-s3-d')
  };
  nextCfg.footer = {
    orgName: val('cfg-footer-org'),
    initiativeInfo: val('cfg-footer-info'),
    copyright: val('cfg-footer-copy')
  };

  try {
    state.siteConfig = nextCfg;
    const res = await state.storage.saveSiteConfig(nextCfg);
    if (onUpdated) onUpdated();
    showToast(res.remote ? 'Đã lưu toàn bộ nội dung lên Google Sheets.' : 'Đã lưu toàn bộ nội dung trên trình duyệt.', 'ok');
  } catch (err) {
    showToast('Lỗi khi lưu cấu hình: ' + err.message, 'warn');
  }
}

export function handleAdminEditTopic(state, topicId) {
  const found = (state.topics || []).find(t => t.id === topicId);
  if (!found) return;
  state.adminRuntime.editingTopicId = topicId;
  state.adminRuntime.topicDraft = JSON.parse(JSON.stringify(found));
  renderAdminModal(state);
}

export function handleAdminNewTopic(state) {
  const newId = 'topic-moi-' + Date.now();
  const baseGroups = (state.siteConfig?.groups || []).map(g => ({
    name: g.name,
    mission: 'Nội dung nhiệm vụ của ' + g.name,
    deliverable: 'Chụp ảnh sơ đồ hoặc ghi âm 1 phút giải thích kết quả.'
  }));
  state.adminRuntime.editingTopicId = null;
  state.adminRuntime.topicDraft = {
    id: newId,
    number: 'Chủ đề mới',
    title: 'Tên chủ đề Lịch sử / Địa lí mới',
    subtitle: 'Mô tả ngắn gọn hành trình khám phá',
    badge: 'Khám phá 5A2',
    coverImage: 'assets/03-mekong-river-vietnam-nx-04990.jpg',
    coverAlt: 'Ảnh minh họa chủ đề mới',
    themeColor: '#2E4057',
    bgColor: '#EDF4FA',
    aiPersona: {
      name: 'Cô Giáo Hướng Dẫn 5A2',
      avatar: '5A2',
      role: 'Người đồng hành gợi ý tư liệu',
      welcomeMsg: 'Chào các bạn lớp 5A2, cần gợi ý mục nào em hãy hỏi nhé.',
      quickPrompts: ['Gợi ý giúp em ý chính bài học', 'Xem tư liệu ở đâu?'],
      offlineHints: []
    },
    quickQuiz: {
      question: 'Nhóm em chọn giải pháp hoặc nhận định nào phù hợp nhất?',
      options: [
        { key: 'A', label: 'Phương án A', detail: 'Giải thích ngắn cho phương án A' },
        { key: 'B', label: 'Phương án B', detail: 'Giải thích ngắn cho phương án B' },
        { key: 'C', label: 'Phương án C', detail: 'Giải thích ngắn cho phương án C' }
      ]
    },
    steps: {
      introduction: { heading: 'Tình huống khởi đầu', content: '', quote: '' },
      task: { heading: 'Nhiệm vụ bốn nhóm', content: 'Các nhóm phân vai và hoàn thành đúng sản phẩm.', groups: baseGroups },
      process: { heading: 'Tiến trình thực hiện', stages: [{ step: 'Chặng 1', desc: 'Đọc tư liệu SGK Kết nối tri thức.' }] },
      resources: { heading: 'Tư liệu gợi ý', items: [] },
      evaluation: { heading: 'Đánh giá Thông tư 27', criteria: [] },
      conclusion: { heading: 'Tổng kết bài học', content: '', badge: 'Nhà Khám Phá 5A2' }
    }
  };
  renderAdminModal(state);
}

export function syncTopicDraftFromForm(state, formEl) {
  const draft = state.adminRuntime.topicDraft;
  if (!draft || !formEl) return draft;
  const val = (id) => (formEl.querySelector(`#${id}`)?.value || '').trim();

  draft.number = val('top-number');
  draft.badge = val('top-badge');
  draft.themeColor = val('top-theme-color') || '#2E4057';
  draft.bgColor = val('top-bg-color') || '#EDF4FA';
  draft.title = val('top-title');
  draft.subtitle = val('top-subtitle');
  draft.coverImage = val('top-cover-img');
  draft.coverAlt = val('top-cover-alt');

  let parsedHints = draft.aiPersona?.offlineHints || [];
  try {
    const rawHints = formEl.querySelector('#top-ai-hints')?.value || '[]';
    const candidate = JSON.parse(rawHints);
    if (Array.isArray(candidate)) parsedHints = candidate;
  } catch (e) {}

  draft.aiPersona = {
    ...(draft.aiPersona || {}),
    name: val('top-ai-name'),
    avatar: val('top-ai-avatar') || '5A2',
    role: val('top-ai-role'),
    welcomeMsg: val('top-ai-welcome'),
    quickPrompts: (formEl.querySelector('#top-ai-prompts')?.value || '').split(/\n+/).map(s => s.trim()).filter(Boolean),
    offlineHints: parsedHints
  };

  draft.quickQuiz = {
    question: val('top-quiz-q'),
    options: ['A', 'B', 'C'].map(k => ({
      key: k,
      label: val(`top-quiz-${k}-label`),
      detail: val(`top-quiz-${k}-detail`)
    }))
  };

  const taskRows = Array.from(formEl.querySelectorAll('.admin-array-row[data-array="task"]')).map(row => ({
    name: (row.querySelector('.js-task-name')?.value || '').trim(),
    mission: (row.querySelector('.js-task-mission')?.value || '').trim(),
    deliverable: (row.querySelector('.js-task-deliv')?.value || '').trim()
  }));

  const procRows = Array.from(formEl.querySelectorAll('.admin-array-row[data-array="process"]')).map(row => ({
    step: (row.querySelector('.js-proc-step')?.value || '').trim(),
    desc: (row.querySelector('.js-proc-desc')?.value || '').trim()
  }));

  const resRows = Array.from(formEl.querySelectorAll('.admin-array-row[data-array="resources"]')).map(row => ({
    title: (row.querySelector('.js-res-title')?.value || '').trim(),
    tag: (row.querySelector('.js-res-tag')?.value || '').trim(),
    url: (row.querySelector('.js-res-url')?.value || '').trim(),
    desc: (row.querySelector('.js-res-desc')?.value || '').trim()
  }));

  const evalRows = Array.from(formEl.querySelectorAll('.admin-array-row[data-array="eval"]')).map(row => ({
    name: (row.querySelector('.js-eval-name')?.value || '').trim(),
    good: (row.querySelector('.js-eval-good')?.value || '').trim(),
    medium: (row.querySelector('.js-eval-med')?.value || '').trim(),
    poor: (row.querySelector('.js-eval-poor')?.value || '').trim()
  }));

  draft.steps = {
    introduction: {
      heading: val('top-intro-h'),
      content: val('top-intro-c'),
      quote: val('top-intro-q')
    },
    task: {
      heading: val('top-task-h'),
      content: val('top-task-c'),
      groups: taskRows
    },
    process: {
      heading: val('top-proc-h'),
      stages: procRows
    },
    resources: {
      heading: val('top-res-h'),
      items: resRows
    },
    evaluation: {
      heading: val('top-eval-h'),
      criteria: evalRows
    },
    conclusion: {
      heading: val('top-concl-h'),
      content: val('top-concl-c'),
      badge: val('top-concl-badge')
    }
  };
  return draft;
}

export async function handleAdminSaveTopic(state, formEl, onUpdated) {
  const draft = syncTopicDraftFromForm(state, formEl);
  if (!draft) return;

  const list = [...(state.topics || [])];
  const idx = list.findIndex(t => t.id === draft.id);
  if (idx >= 0) list[idx] = draft;
  else list.push(draft);

  try {
    state.topics = list;
    const res = await state.storage.saveTopics(list);
    state.adminRuntime.topicDraft = null;
    state.adminRuntime.editingTopicId = null;
    if (onUpdated) onUpdated();
    renderAdminModal(state);
    showToast(res.remote ? 'Đã lưu chủ đề lên Google Sheets.' : 'Đã lưu chủ đề.', 'ok');
  } catch (err) {
    showToast('Lỗi khi lưu chủ đề: ' + err.message, 'warn');
  }
}

export async function handleAdminDeleteTopic(state, topicId, onUpdated) {
  if ((state.topics || []).length <= 1) {
    showToast('Cần giữ lại ít nhất 1 chủ đề học tập.', 'warn');
    return;
  }
  const next = state.topics.filter(t => t.id !== topicId);
  try {
    state.topics = next;
    if (state.currentTopicId === topicId) state.currentTopicId = next[0].id;
    await state.storage.saveTopics(next);
    if (onUpdated) onUpdated();
    renderAdminModal(state);
    showToast('Đã xóa chủ đề khỏi danh sách.', 'ok');
  } catch (err) {
    showToast('Lỗi khi xóa chủ đề: ' + err.message, 'warn');
  }
}

export function readRosterDomIntoConfig(state) {
  const cfg = state.siteConfig;
  const grpRows = document.querySelectorAll('#admin-groups-editor .admin-roster-row');
  if (grpRows.length) {
    cfg.groups = Array.from(grpRows).map(row => ({
      id: row.dataset.groupId,
      icon: (row.querySelector('.js-grp-icon')?.value || '').trim(),
      name: (row.querySelector('.js-grp-name')?.value || '').trim()
    })).filter(g => g.name);
  }

  const stuRows = document.querySelectorAll('#admin-students-editor .admin-roster-row');
  if (stuRows.length) {
    const editedMap = new Map();
    stuRows.forEach(row => {
      const id = row.dataset.studentId;
      const name = (row.querySelector('.js-stu-name')?.value || '').trim();
      const groupId = row.querySelector('.js-stu-group')?.value || '';
      if (id && name) editedMap.set(id, { id, name, groupId });
    });
    cfg.students = (cfg.students || []).map(st => editedMap.get(st.id) || st);
  }
}

export async function handleAdminSaveRoster(state, onUpdated) {
  readRosterDomIntoConfig(state);
  try {
    const res = await state.storage.saveSiteConfig(state.siteConfig);
    if (onUpdated) onUpdated();
    renderAdminModal(state);
    showToast(res.remote ? 'Đã lưu danh sách Nhóm & Học sinh lên Google Sheets.' : 'Đã lưu danh sách Nhóm & Học sinh.', 'ok');
  } catch (err) {
    showToast('Lỗi khi lưu danh sách lớp: ' + err.message, 'warn');
  }
}

export function handleAdminAddGroup(state) {
  readRosterDomIntoConfig(state);
  const nameInput = document.getElementById('new-group-name');
  const iconInput = document.getElementById('new-group-icon');
  const name = (nameInput?.value || '').trim();
  const icon = (iconInput?.value || '').trim() || '⭐';
  if (!name) {
    showToast('Vui lòng nhập tên nhóm mới.', 'warn');
    return;
  }
  state.siteConfig.groups = state.siteConfig.groups || [];
  state.siteConfig.groups.push({ id: 'grp-' + Date.now(), name, icon });
  renderAdminModal(state);
}

export function handleAdminDeleteGroup(state, groupId) {
  readRosterDomIntoConfig(state);
  state.siteConfig.groups = (state.siteConfig.groups || []).filter(g => g.id !== groupId);
  renderAdminModal(state);
}

export function handleAdminAddStudent(state) {
  readRosterDomIntoConfig(state);
  const nameInput = document.getElementById('new-student-name');
  const groupSelect = document.getElementById('new-student-group');
  const name = (nameInput?.value || '').trim();
  const groupId = groupSelect?.value || state.siteConfig.groups?.[0]?.id || 'grp-1';
  if (!name) {
    showToast('Vui lòng nhập họ tên học sinh.', 'warn');
    return;
  }
  state.siteConfig.students = state.siteConfig.students || [];
  state.siteConfig.students.push({ id: 'hs-' + Date.now(), name, groupId });
  renderAdminModal(state);
}

export function handleAdminBulkStudents(state) {
  readRosterDomIntoConfig(state);
  const raw = document.getElementById('bulk-students-text')?.value || '';
  const groupId = document.getElementById('bulk-students-group')?.value || state.siteConfig.groups?.[0]?.id || 'grp-1';
  const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) {
    showToast('Chưa có tên học sinh nào trong ô nhập nhanh.', 'warn');
    return;
  }
  state.siteConfig.students = state.siteConfig.students || [];
  lines.forEach((name, idx) => {
    state.siteConfig.students.push({ id: `hs-${Date.now()}-${idx}`, name, groupId });
  });
  renderAdminModal(state);
  showToast(`Đã thêm ${lines.length} học sinh vào danh sách tạm. Nhớ bấm nút Lưu bên dưới nhé.`, 'ok');
}

export function handleAdminDeleteStudent(state, studentId) {
  readRosterDomIntoConfig(state);
  state.siteConfig.students = (state.siteConfig.students || []).filter(s => s.id !== studentId);
  renderAdminModal(state);
}

// =========================================================================
// TAB 4: ĐỒNG BỘ APPS SCRIPT, MÃ QR & SAO LƯU
// =========================================================================

export async function handleAdminTestSync(state, customUrl, onUpdated) {
  const url = String(customUrl || '').trim();
  if (!url.startsWith('https://script.google.com/')) {
    showToast('URL phải bắt đầu bằng https://script.google.com/... và kết thúc bằng /exec', 'warn');
    return;
  }
  try {
    const res = await state.storage.pingRemote(url);
    if (res && res.ok) {
      state.storage.setAppsScriptUrl(url);
      if (state.siteConfig) {
        state.siteConfig.integration = { ...(state.siteConfig.integration || {}), appsScriptUrl: url };
      }
      renderAdminModal(state);
      if (onUpdated) onUpdated();
      showToast('Kết nối thành công tới Google Apps Script của giáo viên!', 'ok');
    } else {
      showToast('Máy chủ phản hồi lỗi: ' + (res?.error || 'Không rõ'), 'warn');
    }
  } catch (err) {
    showToast('Không kết nối được: ' + err.message, 'warn');
  }
}

export async function handleAdminSeedRemote(state) {
  if (!state.storage.adminToken) {
    showToast('Hãy mở khóa bằng mã PIN trên máy chủ trước khi đẩy dữ liệu.', 'warn');
    return;
  }
  try {
    const res = await state.storage.seedDefaultsToRemote(state.siteConfig, state.topics, state.submissions);
    if (res && res.ok) {
      showToast('Đã khởi tạo dữ liệu mẫu trên Google Sheets!', 'ok');
    } else {
      showToast(res?.error || 'Không thể ghi dữ liệu mẫu.', 'warn');
    }
  } catch (err) {
    showToast('Lỗi đồng bộ: ' + err.message, 'warn');
  }
}

export async function handleAdminSaveLinks(state, formEl, onUpdated) {
  if (!formEl) return;
  const integ = { ...(state.siteConfig.integration || {}) };
  integ.azotaUrl = sanitizeUrl(formEl.querySelector('#cfg-link-azota')?.value || '');
  integ.padletUrl = sanitizeUrl(formEl.querySelector('#cfg-link-padlet')?.value || '');
  integ.googleFormUrl = sanitizeUrl(formEl.querySelector('#cfg-link-form')?.value || '');
  state.siteConfig.integration = integ;
  try {
    await state.storage.saveSiteConfig(state.siteConfig);
    if (onUpdated) onUpdated();
    showToast('Đã lưu các liên kết Azota / Padlet / Google Biểu mẫu.', 'ok');
  } catch (err) {
    showToast('Lỗi lưu liên kết: ' + err.message, 'warn');
  }
}

export function handleAdminDownloadQr(state) {
  const wrap = document.getElementById('admin-qr-svg-wrap');
  const svgEl = wrap?.querySelector('svg');
  if (!svgEl) {
    showToast('Đường dẫn quá dài để đóng gói mã QR gọn; hãy dùng nút Sao chép đường dẫn.', 'warn');
    return;
  }
  const xml = new XMLSerializer().serializeToString(svgEl);
  const name = `ma-qr-${state.adminRuntime.qrTopicId || 'portal'}.svg`;
  downloadTextFile(name, xml, 'image/svg+xml;charset=utf-8');
  showToast('Đã tải về tệp mã QR (.svg) sắc nét để in.', 'ok');
}

export function handleAdminExportCsv(state) {
  const csv = state.storage.buildSubmissionsCsv(state.submissions || []);
  downloadTextFile('webquest-5a2-thong-tu-27.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
  showToast('Đã xuất tệp CSV (mở trực tiếp bằng Excel không lỗi tiếng Việt).', 'ok');
}

export function handleAdminExportJson(state) {
  const cleanCfg = JSON.parse(JSON.stringify(state.siteConfig || {}));
  delete cleanCfg.adminPin;
  const bundle = {
    exportedAt: new Date().toISOString(),
    siteConfig: cleanCfg,
    topics: state.topics || [],
    submissions: state.submissions || []
  };
  downloadTextFile('webquest-5a2-saoluu.json', JSON.stringify(bundle, null, 2), 'application/json;charset=utf-8');
  showToast('Đã tải tệp sao lưu JSON toàn hệ thống.', 'ok');
}

export function handleAdminImportJson(state, file, onUpdated) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result || '{}'));
      if (!parsed.siteConfig || !Array.isArray(parsed.topics)) {
        throw new Error('Tệp không đúng cấu trúc WebQuest 5A2.');
      }
      delete parsed.siteConfig.adminPin;
      state.siteConfig = parsed.siteConfig;
      state.topics = parsed.topics;
      if (Array.isArray(parsed.submissions)) state.submissions = parsed.submissions;
      await state.storage.saveSiteConfig(state.siteConfig);
      await state.storage.saveTopics(state.topics);
      if (onUpdated) onUpdated();
      renderAdminModal(state);
      showToast('Đã khôi phục toàn bộ dữ liệu từ tệp JSON.', 'ok');
    } catch (err) {
      showToast('Không thể nhập tệp: ' + err.message, 'warn');
    }
  };
  reader.readAsText(file);
}

// =========================================================================
// TAB 5: CHẤM BÀI & NHẬN XÉT THÔNG TƯ 27
// =========================================================================

export async function handleAdminSaveGrade(state, subId, cardEl, onUpdated) {
  const sub = (state.submissions || []).find(s => s.id === subId);
  if (!sub || !cardEl) return;

  const levelTT27 = cardEl.querySelector('.js-grade-level')?.value || 'Hoàn thành';
  const badge = (cardEl.querySelector('.js-grade-badge')?.value || '').trim() || 'Học sinh tích cực 5A2';
  const visible = Boolean(cardEl.querySelector('.js-grade-visible')?.checked);
  const teacherFeedback = (cardEl.querySelector('.js-grade-feedback')?.value || '').trim();
  const scoreMap = {
    'Hoàn thành tốt': 'HTT',
    'Hoàn thành': 'HT',
    'Cần cố gắng': 'CCG',
    'Chờ giáo viên nhận xét': ''
  };

  sub.levelTT27 = levelTT27;
  sub.score = scoreMap[levelTT27] || '';
  sub.badge = badge;
  sub.visible = visible;
  sub.teacherFeedback = teacherFeedback;

  try {
    await state.storage.gradeSubmission({
      id: subId,
      levelTT27,
      score: sub.score,
      badge,
      visible,
      teacherFeedback
    }, state.submissions);
    if (onUpdated) onUpdated();
    renderAdminModal(state);
    showToast('Đã lưu nhận xét theo Thông tư 27.', 'ok');
  } catch (err) {
    showToast('Lỗi khi lưu nhận xét: ' + err.message, 'warn');
  }
}

export async function handleAdminDeleteSubmission(state, subId, onUpdated) {
  const next = (state.submissions || []).filter(s => s.id !== subId);
  state.submissions = next;
  try {
    await state.storage.deleteSubmission(subId, next);
    if (onUpdated) onUpdated();
    renderAdminModal(state);
    showToast('Đã xóa bài nộp.', 'ok');
  } catch (err) {
    showToast('Lỗi khi xóa bài nộp: ' + err.message, 'warn');
  }
}
