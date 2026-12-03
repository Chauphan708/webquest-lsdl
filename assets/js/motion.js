/**
 * Hiệu ứng xuất hiện có chủ đích (theo chuẩn motion.md của taste-skill v2)
 * và hiệu ứng pháo hoa chúc mừng tôn trọng prefers-reduced-motion.
 */

import { prefersReducedMotion } from './utils.js';

let revealObserver = null;

export function observeRevealElements() {
  const nodes = [...document.querySelectorAll('[data-reveal]')];
  if (!nodes.length) return;

  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    nodes.forEach(el => {
      el.classList.remove('reveal-pending');
      el.classList.add('is-in');
    });
    return;
  }

  if (revealObserver) {
    revealObserver.disconnect();
  }

  revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.remove('reveal-pending');
        entry.target.classList.add('is-in');
        revealObserver.unobserve(entry.target);
      }
    }
  }, { threshold: 0.05, rootMargin: '0px 0px -12px 0px' });

  nodes.forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      el.classList.remove('reveal-pending');
      el.classList.add('is-in');
    } else {
      el.classList.add('reveal-pending');
      revealObserver.observe(el);
    }
  });
}

// -------------------------------------------------------------
// PHÁO HOA CHÚC MỪNG (CHỈ CHẠY KHI KHÔNG BẬT GIẢM CHUYỂN ĐỘNG)
// -------------------------------------------------------------
let confettiCanvas = null;
let confettiCtx = null;
let confettiParticles = [];

export function initConfettiCanvas() {
  confettiCanvas = document.getElementById('confetti-canvas');
  if (!confettiCanvas) return;
  confettiCtx = confettiCanvas.getContext('2d');
  resizeConfettiCanvas();
  window.addEventListener('resize', resizeConfettiCanvas);
}

function resizeConfettiCanvas() {
  if (!confettiCanvas) return;
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
}

export function fireConfetti() {
  if (prefersReducedMotion() || !confettiCanvas || !confettiCtx) return;

  confettiCanvas.classList.remove('hidden');
  resizeConfettiCanvas();
  confettiParticles = [];
  const palette = ['#2E4057', '#7D5A38', '#8C3838', '#205493', '#2D5A46', '#236B4D'];

  for (let i = 0; i < 90; i++) {
    confettiParticles.push({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      w: Math.random() * 8 + 4,
      h: Math.random() * 8 + 4,
      color: palette[Math.floor(Math.random() * palette.length)],
      vx: (Math.random() - 0.5) * 14,
      vy: (Math.random() - 0.5) * 14 - 4,
      gravity: 0.25,
      rotation: Math.random() * 360,
      vRotation: (Math.random() - 0.5) * 9
    });
  }
  animateConfetti();
}

function animateConfetti() {
  if (!confettiCtx || !confettiCanvas) return;
  if (confettiParticles.length === 0) {
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiCanvas.classList.add('hidden');
    return;
  }

  confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

  for (let i = confettiParticles.length - 1; i >= 0; i--) {
    const p = confettiParticles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity;
    p.rotation += p.vRotation;

    confettiCtx.save();
    confettiCtx.translate(p.x, p.y);
    confettiCtx.rotate((p.rotation * Math.PI) / 180);
    confettiCtx.fillStyle = p.color;
    confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    confettiCtx.restore();

    if (p.y > window.innerHeight) {
      confettiParticles.splice(i, 1);
    }
  }

  requestAnimationFrame(animateConfetti);
}
