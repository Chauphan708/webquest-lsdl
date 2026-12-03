/**
 * Tiện ích dùng chung: chống XSS, định dạng thời gian, nén ảnh, TTS và thông báo Toast.
 */

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('assets/') || trimmed.startsWith('./assets/')) return trimmed;
  try {
    const parsed = new URL(trimmed, window.location.href);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch (e) {
    return '';
  }
  return '';
}

export function formatTwoDigits(num) {
  const n = Math.max(0, Math.floor(Number(num) || 0));
  return n < 10 ? `0${n}` : String(n);
}

export function formatDuration(seconds) {
  const mins = Math.floor((seconds || 0) / 60);
  const secs = Math.floor((seconds || 0) % 60);
  return `${formatTwoDigits(mins)}:${formatTwoDigits(secs)}`;
}

export function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Nén ảnh chụp từ Video hoặc File Upload về tối đa 1280px (JPEG 0.75)
 * để tải nhanh trên mạng 3G/4G trường học và nhẹ dung lượng Google Drive.
 */
export function compressImageSource(source, maxWidth = 1280, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const isVideo = source instanceof HTMLVideoElement;
    const rawW = isVideo ? (source.videoWidth || 640) : (source.naturalWidth || source.width || 800);
    const rawH = isVideo ? (source.videoHeight || 480) : (source.naturalHeight || source.height || 600);

    const scale = rawW > maxWidth ? maxWidth / rawW : 1;
    const targetW = Math.max(1, Math.round(rawW * scale));
    const targetH = Math.max(1, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
      return;
    }
    ctx.drawImage(source, 0, 0, targetW, targetH);
    resolve(canvas.toDataURL('image/jpeg', quality));
  });
}

export function readFileAsImageDataUrl(file, maxWidth = 1280, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        compressImageSource(img, maxWidth, quality).then(resolve).catch(reject);
      };
      img.onerror = () => reject(new Error('Không thể đọc tệp ảnh này.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Lỗi khi mở tệp từ máy.'));
    reader.readAsDataURL(file);
  });
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể mã hóa dữ liệu âm thanh.'));
    reader.readAsDataURL(blob);
  });
}

export function showToast(message, tone = 'neutral') {
  const host = document.getElementById('toast-container');
  if (!host) return;
  const item = document.createElement('div');
  item.className = `toast-item toast-${tone}`;
  item.setAttribute('role', 'status');
  item.textContent = message;
  host.appendChild(item);
  setTimeout(() => {
    item.classList.add('is-leaving');
    setTimeout(() => item.remove(), 220);
  }, 3400);
}

/**
 * Đọc văn bản bằng giọng tiếng Việt (Web Speech API) hỗ trợ học sinh đọc chậm.
 */
export function speakVietnameseText(text) {
  if (!('speechSynthesis' in window)) {
    showToast('Trình duyệt hiện tại chưa hỗ trợ đọc thành tiếng.', 'warn');
    return false;
  }
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    return false;
  }
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'vi-VN';
  utter.rate = 0.94;
  window.speechSynthesis.speak(utter);
  return true;
}

export function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugifyGroupKey(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}
