/**
 * Giao diện chi tiết 1 chủ đề WebQuest 6 bước:
 * Mở đầu (kèm nút Nghe đọc tiếng Việt), Nhiệm vụ đủ 4 nhóm + phân vai, Tiến trình,
 * Tài nguyên bấm mở thật + xem ảnh phóng to, Rubric Thông tư 27 (responsive mobile card), Kết luận.
 */

import { svgIcon } from './icons.js';
import { escapeHtml, sanitizeUrl } from './utils.js';

const STEPS_META = [
  { key: 'introduction', label: 'Mở đầu', icon: 'book' },
  { key: 'task', label: 'Nhiệm vụ', icon: 'target' },
  { key: 'process', label: 'Tiến trình', icon: 'compass' },
  { key: 'resources', label: 'Tư liệu', icon: 'list' },
  { key: 'evaluation', label: 'Đánh giá', icon: 'checkSquare' },
  { key: 'conclusion', label: 'Kết luận', icon: 'award' }
];

export function renderTopicView(state) {
  const container = document.getElementById('view-topic');
  if (!container) return;

  const topic = (state.topics || []).find(t => t.id === state.currentTopicId) || state.topics?.[0];
  if (!topic) {
    container.innerHTML = `<div class="wrap empty-state-box"><p>Chưa có dữ liệu chủ đề bài học.</p></div>`;
    return;
  }

  const currentStep = state.currentStep || 'introduction';
  const stepIndex = Math.max(0, STEPS_META.findIndex(s => s.key === currentStep));
  const themeColor = topic.themeColor || '#2E4057';
  const bgColor = topic.bgColor || '#ECEFF4';

  container.innerHTML = `
    <div class="wrap topic-detail-wrap">
      <div class="topic-crumb-row">
        <button type="button" class="btn btn-secondary btn-sm" data-action="go-portal">
          ${svgIcon('arrowLeft')}
          <span>Quay lại 4 chủ đề</span>
        </button>
        <span class="step-progress-text nums">Bước ${stepIndex + 1} / ${STEPS_META.length}</span>
      </div>

      <div class="topic-banner" style="background-color: ${escapeHtml(bgColor)};">
        <div class="topic-banner-text">
          <h1 class="topic-page-h1">${escapeHtml(topic.number)}: ${escapeHtml(topic.title)}</h1>
          <p class="topic-page-sub">${escapeHtml(topic.subtitle)}</p>
          <div class="topic-banner-cta">
            <button type="button" class="btn btn-primary" style="background-color: ${escapeHtml(themeColor)};" data-action="go-submission" data-topic-id="${escapeHtml(topic.id)}">
              ${svgIcon('upload')}
              <span>Nộp bài chủ đề này</span>
            </button>
            <button type="button" class="btn btn-secondary" data-action="open-topic-ai" data-topic-id="${escapeHtml(topic.id)}">
              ${svgIcon('chat')}
              <span>Hỏi ${escapeHtml(topic.aiPersona?.name || 'Trợ lý')}</span>
            </button>
          </div>
        </div>
        ${topic.coverImage ? `
          <div class="topic-banner-media">
            <img src="${sanitizeUrl(topic.coverImage)}" alt="${escapeHtml(topic.coverAlt || topic.title)}" width="1280" height="853" decoding="async" />
          </div>
        ` : ''}
      </div>

      <div class="topic-steps-nav" role="tablist" aria-label="Sáu bước WebQuest">
        ${STEPS_META.map((s, idx) => `
          <button
            type="button"
            role="tab"
            aria-selected="${currentStep === s.key ? 'true' : 'false'}"
            class="step-tab-btn ${currentStep === s.key ? 'is-active' : ''}"
            data-action="switch-step"
            data-step="${s.key}"
            style="${currentStep === s.key ? `color: ${escapeHtml(themeColor)}; --step-accent: ${escapeHtml(themeColor)};` : ''}"
          >
            ${svgIcon(s.icon, 'icon-sm')}
            <span>${idx + 1}. ${escapeHtml(s.label)}</span>
          </button>
        `).join('')}
      </div>

      <div class="topic-step-panel" id="topic-step-content">
        ${renderStepPanel(topic, currentStep, state)}
      </div>
    </div>
  `;
}

function renderStepPanel(topic, stepKey, state) {
  const steps = topic.steps || {};
  const step = steps[stepKey];
  const themeColor = topic.themeColor || '#2E4057';
  const integration = state.siteConfig?.integration || {};

  if (!step) {
    return `<div class="empty-state-box"><p>Chủ đề này chưa có nội dung cho bước đang chọn. Giáo viên có thể bổ sung trong Cài đặt.</p></div>`;
  }

  switch (stepKey) {
    case 'introduction': {
      const paragraphs = String(step.content || '').split(/\n+/).filter(Boolean);
      return `
        <div class="step-content-card">
          <div class="step-header-bar">
            <h2 class="step-h2">${escapeHtml(step.heading || 'Lời mở đầu')}</h2>
            <button type="button" class="btn btn-secondary btn-sm" data-action="tts-read" data-tts-text="${escapeHtml((step.heading || '') + '. ' + (step.content || ''))}">
              ${svgIcon('volume')}
              <span>Nghe đọc hướng dẫn</span>
            </button>
          </div>
          <div class="step-prose">
            ${paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join('')}
          </div>
          ${step.quote ? `
            <blockquote class="step-quote" style="background-color: ${escapeHtml(topic.bgColor || '#ECEFF4')};">
              ${escapeHtml(step.quote)}
            </blockquote>
          ` : ''}
          <div class="step-footer-nav">
            <span></span>
            <button type="button" class="btn btn-primary" style="background-color: ${escapeHtml(themeColor)};" data-action="switch-step" data-step="task">
              <span>Bước tiếp: Xem Nhiệm vụ 4 nhóm</span>
              ${svgIcon('arrowRight')}
            </button>
          </div>
        </div>
      `;
    }

    case 'task': {
      const groups = step.groups || [];
      return `
        <div class="step-content-card">
          <h2 class="step-h2">${escapeHtml(step.heading || 'Nhiệm vụ của bốn nhóm')}</h2>
          <p class="step-lead-desc">${escapeHtml(step.content || '')}</p>

          <div class="role-hint-bar">
            <strong>Gợi ý phân vai trong mỗi nhóm:</strong> Nhóm trưởng điều hành • Người đọc tư liệu • Người ghi chép • Người báo cáo sản phẩm.
          </div>

          ${groups.length ? `
            <div class="task-groups-grid">
              ${groups.map((grp, idx) => `
                <div class="task-group-box">
                  <div class="task-group-head">
                    <span class="task-num-tag">Phần việc ${idx + 1}</span>
                    <h3 class="task-group-title">${escapeHtml(grp.name)}</h3>
                  </div>
                  <p class="task-mission">${escapeHtml(grp.mission)}</p>
                  <div class="task-deliverable">
                    <strong>Sản phẩm cần gửi:</strong> ${escapeHtml(grp.deliverable)}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `<div class="empty-state-box"><p>Chưa có danh sách nhiệm vụ nhóm. Giáo viên hãy thêm ở mục Quản lý Chủ đề.</p></div>`}

          <div class="step-footer-nav">
            <button type="button" class="btn btn-secondary" data-action="switch-step" data-step="introduction">
              ${svgIcon('arrowLeft')}
              <span>Mở đầu</span>
            </button>
            <button type="button" class="btn btn-primary" style="background-color: ${escapeHtml(themeColor)};" data-action="switch-step" data-step="process">
              <span>Bước tiếp: Xem Tiến trình</span>
              ${svgIcon('arrowRight')}
            </button>
          </div>
        </div>
      `;
    }

    case 'process': {
      const stages = step.stages || [];
      return `
        <div class="step-content-card">
          <h2 class="step-h2">${escapeHtml(step.heading || 'Tiến trình thực hiện')}</h2>
          ${stages.length ? `
            <ol class="process-list">
              ${stages.map((stg, idx) => `
                <li class="process-item">
                  <div class="process-badge nums" style="background-color: ${escapeHtml(themeColor)};">${idx + 1}</div>
                  <div>
                    <h3 class="process-title">${escapeHtml(stg.step)}</h3>
                    <p class="process-desc">${escapeHtml(stg.desc)}</p>
                  </div>
                </li>
              `).join('')}
            </ol>
          ` : `<div class="empty-state-box"><p>Chưa có các chặng thực hiện cho chủ đề này.</p></div>`}

          <div class="step-footer-nav">
            <button type="button" class="btn btn-secondary" data-action="switch-step" data-step="task">
              ${svgIcon('arrowLeft')}
              <span>Nhiệm vụ</span>
            </button>
            <button type="button" class="btn btn-primary" style="background-color: ${escapeHtml(themeColor)};" data-action="switch-step" data-step="resources">
              <span>Bước tiếp: Mở Tư liệu chọn lọc</span>
              ${svgIcon('arrowRight')}
            </button>
          </div>
        </div>
      `;
    }

    case 'resources': {
      const items = step.items || [];
      const externalTools = [
        { label: 'Mở bài tập trên Azota', url: sanitizeUrl(integration.azotaUrl) },
        { label: 'Mở bảng chia sẻ Padlet', url: sanitizeUrl(integration.padletUrl) },
        { label: 'Mở phiếu Google Forms', url: sanitizeUrl(integration.googleFormUrl) }
      ].filter(x => x.url);

      return `
        <div class="step-content-card">
          <h2 class="step-h2">${escapeHtml(step.heading || 'Tư liệu chọn lọc')}</h2>
          <p class="step-lead-desc">Nhấp vào từng mục bên dưới để phóng to ảnh hiện vật lịch sử hoặc mở trang tư liệu đã kiểm duyệt.</p>

          ${items.length ? `
            <div class="resources-grid">
              ${items.map(res => renderResourceCard(res, topic)).join('')}
            </div>
          ` : `<div class="empty-state-box"><p>Chưa gắn tư liệu cho chủ đề này.</p></div>`}

          ${externalTools.length ? `
            <div class="external-links-bar">
              <strong>Công cụ lớp học liên kết thêm:</strong>
              <div class="external-links-btns">
                ${externalTools.map(tool => `
                  <a href="${escapeHtml(tool.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">
                    ${svgIcon('external', 'icon-sm')}
                    <span>${escapeHtml(tool.label)}</span>
                  </a>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="step-footer-nav">
            <button type="button" class="btn btn-secondary" data-action="switch-step" data-step="process">
              ${svgIcon('arrowLeft')}
              <span>Tiến trình</span>
            </button>
            <button type="button" class="btn btn-primary" style="background-color: ${escapeHtml(themeColor)};" data-action="switch-step" data-step="evaluation">
              <span>Bước tiếp: Bảng tự đánh giá</span>
              ${svgIcon('arrowRight')}
            </button>
          </div>
        </div>
      `;
    }

    case 'evaluation': {
      const criteria = step.criteria || [];
      const checks = state.selfEvalChecks?.[topic.id] || {};
      return `
        <div class="step-content-card">
          <h2 class="step-h2">${escapeHtml(step.heading || 'Bảng tự đánh giá theo Thông tư 27')}</h2>
          <p class="step-lead-desc">Nhóm em đối chiếu sản phẩm với 3 mức dưới đây rồi đánh dấu hoàn thành trước khi gửi bài:</p>

          ${criteria.length ? `
            <div class="rubric-desktop-wrap">
              <table class="rubric-table">
                <thead>
                  <tr>
                    <th>Tiêu chí năng lực</th>
                    <th class="col-htt">Hoàn thành tốt</th>
                    <th class="col-ht">Hoàn thành</th>
                    <th class="col-ccg">Cần cố gắng</th>
                    <th>Nhóm tự kiểm</th>
                  </tr>
                </thead>
                <tbody>
                  ${criteria.map((c, idx) => `
                    <tr>
                      <td class="rubric-name">${escapeHtml(c.name)}</td>
                      <td>${escapeHtml(c.good)}</td>
                      <td>${escapeHtml(c.medium)}</td>
                      <td>${escapeHtml(c.poor)}</td>
                      <td class="rubric-check-cell">
                        <label class="self-check-label">
                          <input type="checkbox" class="self-eval-checkbox" data-topic-id="${escapeHtml(topic.id)}" data-idx="${idx}" ${checks[idx] ? 'checked' : ''}>
                          <span>Đã đạt</span>
                        </label>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div class="rubric-mobile-cards">
              ${criteria.map((c, idx) => `
                <div class="rubric-mobile-card">
                  <div class="rubric-mobile-head">
                    <h3>${escapeHtml(c.name)}</h3>
                    <label class="self-check-label">
                      <input type="checkbox" class="self-eval-checkbox" data-topic-id="${escapeHtml(topic.id)}" data-idx="${idx}" ${checks[idx] ? 'checked' : ''}>
                      <span>Đã đạt</span>
                    </label>
                  </div>
                  <div class="rubric-level level-htt"><strong>Hoàn thành tốt:</strong> ${escapeHtml(c.good)}</div>
                  <div class="rubric-level level-ht"><strong>Hoàn thành:</strong> ${escapeHtml(c.medium)}</div>
                  <div class="rubric-level level-ccg"><strong>Cần cố gắng:</strong> ${escapeHtml(c.poor)}</div>
                </div>
              `).join('')}
            </div>
          ` : `<div class="empty-state-box"><p>Chưa có bảng tiêu chí đánh giá.</p></div>`}

          <div class="step-footer-nav">
            <button type="button" class="btn btn-secondary" data-action="switch-step" data-step="resources">
              ${svgIcon('arrowLeft')}
              <span>Tư liệu</span>
            </button>
            <button type="button" class="btn btn-primary" style="background-color: ${escapeHtml(themeColor)};" data-action="switch-step" data-step="conclusion">
              <span>Bước tiếp: Kết luận & Nộp bài</span>
              ${svgIcon('arrowRight')}
            </button>
          </div>
        </div>
      `;
    }

    case 'conclusion': {
      return `
        <div class="step-content-card">
          <h2 class="step-h2">${escapeHtml(step.heading || 'Kết luận bài học')}</h2>
          <div class="conclusion-box" style="background-color: ${escapeHtml(topic.bgColor || '#ECEFF4')};">
            <p class="conclusion-text">${escapeHtml(step.content || '')}</p>
            <div class="conclusion-badge">
              ${svgIcon('award')}
              <span>${escapeHtml(step.badge || 'Huy hiệu học tập lớp 5A2')}</span>
            </div>
          </div>

          <div class="step-footer-nav">
            <button type="button" class="btn btn-secondary" data-action="switch-step" data-step="evaluation">
              ${svgIcon('arrowLeft')}
              <span>Xem lại Đánh giá</span>
            </button>
            <button type="button" class="btn btn-primary btn-lg" style="background-color: ${escapeHtml(themeColor)};" data-action="go-submission" data-topic-id="${escapeHtml(topic.id)}">
              ${svgIcon('send')}
              <span>Nộp bài ngay để nhận Huy hiệu</span>
            </button>
          </div>
        </div>
      `;
    }

    default:
      return '';
  }
}

function renderResourceCard(res, topic) {
  const safeUrl = sanitizeUrl(res.url);
  const isLocalImage = safeUrl && /\.(jpg|jpeg|png|webp|gif)$/i.test(safeUrl);
  const themeColor = topic.themeColor || '#2E4057';
  const bgColor = topic.bgColor || '#ECEFF4';

  return `
    <div class="resource-card">
      <div>
        <span class="resource-tag" style="background-color: ${escapeHtml(bgColor)}; color: ${escapeHtml(themeColor)};">
          ${escapeHtml(res.tag || 'Tư liệu')}
        </span>
        <h3 class="resource-title">${escapeHtml(res.title)}</h3>
        <p class="resource-desc">${escapeHtml(res.desc)}</p>
      </div>
      <div class="resource-action">
        ${isLocalImage ? `
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-action="open-lightbox"
            data-img-src="${escapeHtml(safeUrl)}"
            data-img-title="${escapeHtml(res.title)}"
          >
            ${svgIcon('eye', 'icon-sm')}
            <span>Phóng to xem ảnh</span>
          </button>
        ` : safeUrl ? `
          <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">
            ${svgIcon('external', 'icon-sm')}
            <span>Mở tư liệu tham khảo</span>
          </a>
        ` : `
          <span class="resource-no-link">Chưa gắn đường dẫn (GV có thể thêm trong Cài đặt)</span>
        `}
      </div>
    </div>
  `;
}
