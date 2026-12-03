/**
 * Giao diện Trang chủ (Portal):
 * Áp dụng bố cục "The printed annual / editorial-report" với trục dọc 42%,
 * Hero "View with two cards in the corner", dải 4 chỉ số phẳng và ảnh tư liệu thật.
 */

import { renderBadgeIcon, svgIcon } from './icons.js';
import { escapeHtml, sanitizeUrl } from './utils.js';

export function renderPortalView(state) {
  const container = document.getElementById('view-portal');
  if (!container) return;

  const cfg = state.siteConfig || {};
  const hero = cfg.hero || {};
  const sections = cfg.sections || {};
  const guide = cfg.guide || {};
  const topics = state.topics || [];
  const primaryTopicId = hero.primaryTargetTopicId || topics[0]?.id || 'topic-02-quoc-gia-co';

  const cornerTopics = topics.slice(0, 2);
  const heroImg = sanitizeUrl(hero.heroImage) || 'assets/03-mekong-river-vietnam-nx-04990.jpg';
  const heroAlt = escapeHtml(hero.heroImageAlt || 'Dòng sông Cửu Long tại Đồng bằng sông Cửu Long');

  container.innerHTML = `
    <section class="hero-band" aria-label="Giới thiệu hành trình học tập">
      <img
        src="${heroImg}"
        alt="${heroAlt}"
        width="1280"
        height="853"
        fetchpriority="high"
        decoding="async"
        class="hero-media"
      />
      <div class="hero-scrim" aria-hidden="true"></div>

      <div class="hero-inner wrap">
        <div class="hero-copy">
          <p class="hero-place lines" id="ui-hero-tagline" data-rise style="--i:0">${escapeHtml(hero.tagline || '')}</p>
          <h1 id="ui-hero-heading" class="hero-title lines">
            <span class="line"><span data-line style="--i:0">${escapeHtml(hero.mainHeading || 'Hành trình Sử Địa 5A2')}</span></span>
          </h1>
          <p id="ui-hero-desc" class="hero-lead" data-rise style="--i:1">${escapeHtml(hero.description || '')}</p>
          <div class="hero-actions" data-rise style="--i:2">
            <button type="button" id="ui-hero-btn-primary" class="btn btn-accent btn-lg" data-action="go-topic" data-topic-id="${escapeHtml(primaryTopicId)}">
              <span>${escapeHtml(hero.primaryBtnText || 'Mở Chủ đề 2')}</span>
              ${svgIcon('arrowRight')}
            </button>
            <button type="button" id="ui-hero-btn-secondary" class="btn btn-light-outline btn-lg" data-action="go-submission">
              ${svgIcon('upload')}
              <span>${escapeHtml(hero.secondaryBtnText || 'Nộp sản phẩm của nhóm')}</span>
            </button>
          </div>
        </div>

        ${cornerTopics.length ? `
          <div class="hero-corner-cards" aria-label="Chọn nhanh chủ đề đang học">
            ${cornerTopics.map((t, idx) => `
              <button
                type="button"
                class="corner-card"
                data-action="go-topic"
                data-topic-id="${escapeHtml(t.id)}"
                data-rise
                style="--i:${idx + 2}"
              >
                <div class="corner-card-media">
                  <img
                    src="${sanitizeUrl(t.coverImage) || 'assets/hoanghabronzedrum.jpg'}"
                    alt="${escapeHtml(t.coverAlt || t.title)}"
                    width="640"
                    height="426"
                    decoding="async"
                  />
                </div>
                <div class="corner-card-bar">
                  <span class="corner-card-title">${escapeHtml(t.number)}: ${escapeHtml(t.badge || t.title)}</span>
                  ${svgIcon('arrowRight', 'icon-sm')}
                </div>
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </section>

    <section class="stats-section wrap" aria-label="Thông số lớp học" data-reveal>
      <div class="editorial-axis-grid">
        <div class="axis-aside">
          <h2 class="stats-aside-title">Lớp 5A2 thực nghiệm</h2>
          <p class="muted small">Thông số chung do giáo viên cập nhật trực tiếp trong bảng cài đặt.</p>
        </div>
        <div class="stats-strip nums" id="ui-stats-grid">
          ${renderStatsStrip(cfg, state)}
        </div>
      </div>
    </section>

    <section class="topics-section wrap" aria-labelledby="portal-topics-heading">
      <div class="editorial-axis-grid section-head-row" data-reveal>
        <div class="axis-aside">
          <h2 id="portal-topics-heading" class="section-head">${escapeHtml(sections.topicsHeading || 'Bốn chủ đề khám phá')}</h2>
        </div>
        <div class="axis-main">
          <p class="section-lead" id="portal-topics-sub">${escapeHtml(sections.topicsSubheading || '')}</p>
        </div>
      </div>

      <div class="topics-editorial-list" id="portal-topics-grid">
        ${topics.map((topic, idx) => renderTopicBand(topic, idx)).join('')}
      </div>
    </section>

    <section class="guide-band" aria-labelledby="ui-guide-heading" data-reveal>
      <div class="wrap">
        <div class="editorial-axis-grid guide-head">
          <div class="axis-aside">
            <h2 id="ui-guide-heading" class="section-head">${escapeHtml(guide.heading || sections.guideHeading || 'Ba bước nộp bài đơn giản cho học sinh lớp 5')}</h2>
          </div>
          <div class="axis-main guide-steps-row">
            <div class="guide-step-item" data-reveal>
              <span class="guide-step-word">Bước một</span>
              <h3 id="ui-guide-step1-title" class="guide-step-title">${escapeHtml(guide.step1Title || '')}</h3>
              <p id="ui-guide-step1-desc" class="guide-step-desc">${escapeHtml(guide.step1Desc || '')}</p>
            </div>
            <div class="guide-step-item" data-reveal>
              <span class="guide-step-word">Bước hai</span>
              <h3 id="ui-guide-step2-title" class="guide-step-title">${escapeHtml(guide.step2Title || '')}</h3>
              <p id="ui-guide-step2-desc" class="guide-step-desc">${escapeHtml(guide.step2Desc || '')}</p>
            </div>
            <div class="guide-step-item" data-reveal>
              <span class="guide-step-word">Bước ba</span>
              <h3 id="ui-guide-step3-title" class="guide-step-title">${escapeHtml(guide.step3Title || '')}</h3>
              <p id="ui-guide-step3-desc" class="guide-step-desc">${escapeHtml(guide.step3Desc || '')}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="heritage-strip-section" aria-label="Tư liệu ảnh di sản và lời mời nộp bài" data-reveal>
      <div class="heritage-three-photos">
        <figure class="shutter" data-reveal>
          <img src="assets/po-nagar-cham-towers-facade-14636082242.jpg" alt="Tháp Chăm Pô Nagar cổ kính xây bằng gạch nung" width="1280" height="857" loading="lazy" decoding="async" />
        </figure>
        <figure class="shutter" data-reveal>
          <img src="assets/palacio-de-la-reunificacion-ciudad-ho-chi.jpg" alt="Dinh Độc Lập - địa danh lịch sử ngày 30 tháng 4 năm 1975" width="1280" height="545" loading="lazy" decoding="async" />
        </figure>
        <figure class="shutter" data-reveal>
          <img src="assets/parthenon-from-west.jpg" alt="Đền Parthenon tiêu biểu cho văn minh Hy Lạp cổ đại" width="1280" height="960" loading="lazy" decoding="async" />
        </figure>
      </div>

      <div class="cta-field">
        <div class="wrap editorial-axis-grid cta-field-inner">
          <div class="axis-aside">
            <h2 class="cta-field-title">Hoàn thành bài nhóm và chia sẻ với cả lớp 5A2</h2>
          </div>
          <div class="axis-main cta-field-actions">
            <p class="cta-field-copy">Ảnh chụp vở ghi, bản thu âm lời bình hoặc phương án chọn đều được lưu trực tiếp vào hồ sơ lớp học.</p>
            <div class="cta-links-row">
              <button type="button" class="btn btn-light-solid btn-lg" data-action="go-submission">
                ${svgIcon('camera')}
                <span>Nộp bài ngay</span>
              </button>
              <button type="button" class="btn btn-light-outline btn-lg" data-action="go-showcase">
                ${svgIcon('award')}
                <span>Xem Bảng Vinh danh</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderStatsStrip(cfg, state) {
  const stats = cfg.stats || [];
  return stats.map((item, idx) => {
    let displayValue = item.value || '';
    if (idx === 0 && item.autoCountTopics) {
      displayValue = String((state.topics || []).length);
    } else if (idx === 1 && item.autoCountStudents) {
      displayValue = String((cfg.students || []).length);
    }
    return `
      <div class="stat-cell" data-reveal>
        <div class="stat-val">${escapeHtml(displayValue)}</div>
        <div class="stat-lbl">${escapeHtml(item.label || '')}</div>
      </div>
    `;
  }).join('');
}

function renderTopicBand(topic, idx) {
  const isReversed = idx % 2 === 1;
  const coverUrl = sanitizeUrl(topic.coverImage) || 'assets/hoanghabronzedrum.jpg';
  const coverAlt = escapeHtml(topic.coverAlt || topic.title);
  const bg = topic.bgColor || '#ECEFF4';
  const accent = topic.themeColor || '#2E4057';

  return `
    <article class="topic-band ${isReversed ? 'is-reversed' : ''}" data-reveal>
      <div class="topic-band-media shutter" data-reveal>
        <img
          src="${coverUrl}"
          alt="${coverAlt}"
          width="1280"
          height="853"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div class="topic-band-body" style="background-color: ${escapeHtml(bg)};">
        <div>
          <h3 class="topic-band-title">${escapeHtml(topic.title)}</h3>
          <p class="topic-band-sub"><strong>${escapeHtml(topic.number)}:</strong> ${escapeHtml(topic.subtitle)}${topic.badge ? ` (${escapeHtml(topic.badge)})` : ''}</p>
        </div>

        <div class="topic-persona-note">
          <span class="persona-badge-avatar" style="background-color: ${escapeHtml(accent)}; color: #ffffff;" aria-hidden="true">
            ${renderBadgeIcon(topic.aiPersona?.avatar, topic.id, 'icon-sm')}
          </span>
          <div>
            <strong class="persona-note-name">${escapeHtml(topic.aiPersona?.name || 'Trợ lý gợi mở')}</strong>
            <span class="persona-note-role">${escapeHtml(topic.aiPersona?.role || '')}</span>
          </div>
        </div>

        <div class="topic-band-actions">
          <button
            type="button"
            class="btn btn-primary"
            style="background-color: ${escapeHtml(accent)};"
            data-action="go-topic"
            data-topic-id="${escapeHtml(topic.id)}"
          >
            <span>Khám phá bài học</span>
            ${svgIcon('arrowRight')}
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="go-submission"
            data-topic-id="${escapeHtml(topic.id)}"
          >
            ${svgIcon('upload')}
            <span>Nộp bài</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="open-topic-ai"
            data-topic-id="${escapeHtml(topic.id)}"
          >
            ${svgIcon('chat')}
            <span>Hỏi gợi ý</span>
          </button>
        </div>
      </div>
    </article>
  `;
}
