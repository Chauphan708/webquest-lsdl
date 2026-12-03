/**
 * Giao diện Bảng Vinh danh Lớp 5A2:
 * Lọc theo Chủ đề/Nhóm, biểu đồ bình chọn phương án A/B/C trên lớp,
 * hiển thị tên học sinh, Lightbox xem ảnh lớn, phát audio Drive đa trình duyệt
 * và Chế độ Trình chiếu Tivi lớp học.
 */

import { svgIcon } from './icons.js';
import { escapeHtml, sanitizeUrl } from './utils.js';

export function renderShowcaseView(state) {
  const container = document.getElementById('view-showcase');
  if (!container) return;

  const cfg = state.siteConfig || {};
  const sections = cfg.sections || {};
  const topics = state.topics || [];
  const groups = cfg.groups || [];
  const filterTopic = state.showcaseFilterTopic || 'all';
  const filterGroup = state.showcaseFilterGroup || 'all';

  const visibleSubmissions = (state.submissions || []).filter(s => s.visible !== false);
  const filtered = visibleSubmissions.filter(s => {
    const matchTopic = filterTopic === 'all' || s.topicId === filterTopic;
    const matchGroup = filterGroup === 'all' || s.groupName === filterGroup;
    return matchTopic && matchGroup;
  });

  const activeTopicForChart = filterTopic !== 'all'
    ? topics.find(t => t.id === filterTopic)
    : topics.find(t => t.quickQuiz && visibleSubmissions.some(s => s.topicId === t.id && s.quizChoice));

  container.innerHTML = `
    <div class="wrap showcase-wrap ${state.isTvMode ? 'tv-mode-active' : ''}">
      <div class="showcase-head">
        <div>
          <h1 class="section-head">${escapeHtml(sections.showcaseHeading || 'Bảng Vinh danh Lớp 5A2')}</h1>
          <p class="section-lead">${escapeHtml(sections.showcaseSubheading || '')}</p>
        </div>
        <div class="showcase-head-actions">
          <button type="button" class="btn btn-secondary" data-action="toggle-tv-mode" aria-pressed="${state.isTvMode ? 'true' : 'false'}">
            ${svgIcon('tv', 'icon-sm')}
            <span>${state.isTvMode ? 'Thoát chế độ Tivi' : 'Trình chiếu Tivi lớp'}</span>
          </button>
          <button type="button" class="btn btn-primary" data-action="go-submission">
            ${svgIcon('upload', 'icon-sm')}
            <span>Nộp thêm bài mới</span>
          </button>
        </div>
      </div>

      <div class="showcase-filters" data-ui="showcase-filters">
        <div class="filter-field">
          <label for="filter-showcase-topic">Lọc theo chủ đề</label>
          <select id="filter-showcase-topic" class="field-input">
            <option value="all">Tất cả chủ đề (${visibleSubmissions.length} bài)</option>
            ${topics.map(t => `
              <option value="${escapeHtml(t.id)}" ${filterTopic === t.id ? 'selected' : ''}>${escapeHtml(t.number)}: ${escapeHtml(t.title)}</option>
            `).join('')}
          </select>
        </div>

        <div class="filter-field">
          <label for="filter-showcase-group">Lọc theo nhóm</label>
          <select id="filter-showcase-group" class="field-input">
            <option value="all">Tất cả nhóm</option>
            ${groups.map(g => `
              <option value="${escapeHtml(g.name)}" ${filterGroup === g.name ? 'selected' : ''}>${escapeHtml(g.name)}</option>
            `).join('')}
          </select>
        </div>

        <button type="button" class="btn btn-secondary" data-action="refresh-remote">
          ${svgIcon('refresh', 'icon-sm')}
          <span>Tải bài mới nhất</span>
        </button>
      </div>

      ${activeTopicForChart ? renderQuizSummaryChart(activeTopicForChart, visibleSubmissions) : ''}

      ${filtered.length ? `
        <div class="showcase-grid" id="showcase-grid">
          ${filtered.map(sub => renderSubmissionCard(sub)).join('')}
        </div>
      ` : `
        <div class="empty-state-box">
          <h3>Chưa có bài nộp nào trong mục lọc này</h3>
          <p>Các nhóm hãy chọn nút Nộp thêm bài mới hoặc chuyển bộ lọc về Tất cả để xem bài của lớp nhé.</p>
          <button type="button" class="btn btn-primary" data-action="go-submission">Nộp bài đầu tiên</button>
        </div>
      `}
    </div>
  `;
}

function renderQuizSummaryChart(topic, submissions) {
  const quiz = topic.quickQuiz;
  if (!quiz || !Array.isArray(quiz.options)) return '';

  const topicQuizSubs = submissions.filter(s => s.topicId === topic.id && s.quizChoice);
  if (!topicQuizSubs.length) return '';

  const counts = { A: 0, B: 0, C: 0 };
  topicQuizSubs.forEach(s => {
    const k = String(s.quizChoice || '').toUpperCase();
    if (k in counts) counts[k]++;
  });
  const total = topicQuizSubs.length;

  return `
    <div class="quiz-chart-panel" data-ui="quiz-summary">
      <div class="quiz-chart-head">
        <h3>Tổng hợp Chọn phương án 1 chạm: ${escapeHtml(topic.number)}</h3>
        <span class="nums muted">${total} lượt nhóm đã chọn</span>
      </div>
      <p class="quiz-chart-q">${escapeHtml(quiz.question)}</p>
      <div class="quiz-bars">
        ${quiz.options.map(opt => {
          const c = counts[opt.key] || 0;
          const pct = total > 0 ? Math.round((c / total) * 100) : 0;
          return `
            <div class="quiz-bar-row">
              <div class="quiz-bar-label">
                <span><strong>Phương án ${escapeHtml(opt.key)}:</strong> ${escapeHtml(opt.label)}</span>
                <span class="nums">${c} nhóm (${pct}%)</span>
              </div>
              <div class="quiz-bar-track">
                <div class="quiz-bar-fill" style="width: ${pct}%; background-color: ${escapeHtml(topic.themeColor || '#2E4057')};"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderSubmissionCard(sub) {
  const safeMediaUrl = sub.mediaUrl && (sub.mediaUrl.startsWith('data:image/') || sanitizeUrl(sub.mediaUrl))
    ? sub.mediaUrl
    : '';

  const level = sub.levelTT27 || '';
  const isGraded = Boolean(level && level !== 'Chờ giáo viên nhận xét');
  const levelClass = level === 'Hoàn thành tốt' ? 'pill-htt' : level === 'Hoàn thành' ? 'pill-ht' : 'pill-ccg';

  return `
    <article class="showcase-card">
      <div class="showcase-card-top">
        <span class="showcase-group-tag">${escapeHtml(sub.groupName)}</span>
        <span class="showcase-time nums">${escapeHtml(sub.submittedAt || '')}</span>
      </div>

      <h3 class="showcase-title">${escapeHtml(sub.title)}</h3>
      <p class="showcase-meta">
        <span>${escapeHtml(sub.topicTitle)}</span>
        ${sub.studentNames ? `<span> • Thành viên: <strong>${escapeHtml(sub.studentNames)}</strong></span>` : ''}
      </p>

      ${sub.type === 'image' && safeMediaUrl ? `
        <button
          type="button"
          class="showcase-media-btn"
          data-action="open-lightbox"
          data-img-src="${escapeHtml(safeMediaUrl)}"
          data-img-title="${escapeHtml(sub.title + ' (' + sub.groupName + ')')}"
          aria-label="Phóng to ảnh bài nộp"
        >
          <img src="${escapeHtml(safeMediaUrl)}" alt="Ảnh bài nộp của ${escapeHtml(sub.groupName)}" width="640" height="420" loading="lazy" decoding="async" />
        </button>
      ` : ''}

      ${sub.type === 'audio' ? `
        <div class="showcase-audio-wrap">
          <audio
            controls
            preload="metadata"
            class="audio-player-full"
            data-audio-file-id="${escapeHtml(sub.mediaFileId || '')}"
            src="${escapeHtml(safeMediaUrl)}"
          ></audio>
          ${sub.mediaFileId ? `
            <button type="button" class="btn btn-secondary btn-sm audio-fallback-btn" data-action="load-audio-fallback" data-file-id="${escapeHtml(sub.mediaFileId)}">
              ${svgIcon('volume', 'icon-sm')}
              <span>Nạp bản nghe dự phòng (nếu trình duyệt chặn)</span>
            </button>
          ` : ''}
        </div>
      ` : ''}

      ${sub.content ? `<p class="showcase-body-text">${escapeHtml(sub.content)}</p>` : ''}

      <div class="showcase-card-foot">
        <div class="showcase-badges-row">
          <span class="showcase-badge-pill">
            ${svgIcon('award', 'icon-sm')}
            <span>${escapeHtml(sub.badge || 'Học sinh tích cực 5A2')}</span>
          </span>
          ${isGraded ? `<span class="tt27-pill ${levelClass}">${escapeHtml(level)}</span>` : `<span class="tt27-pill pill-pending">Đã gửi</span>`}
        </div>
        ${sub.teacherFeedback ? `
          <p class="teacher-feedback-note">
            <strong>Nhận xét của thầy cô:</strong> ${escapeHtml(sub.teacherFeedback)}
          </p>
        ` : ''}
      </div>
    </article>
  `;
}
