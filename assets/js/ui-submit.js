/**
 * Giao diện Nộp bài siêu tối giản cho học sinh lớp 5 (Máy bàn phòng máy + Điện thoại/Tablet).
 * Sửa triệt để lỗi blob URL mất sau F5, ngắt track micro, nén ảnh JPEG 1280px,
 * hỗ trợ chọn tên 1 chạm trong danh sách 35 HS và thêm Chọn phương án 1 chạm A/B/C.
 */

import { renderBadgeIcon, svgIcon } from './icons.js';
import {
  compressImageSource,
  escapeHtml,
  formatDuration,
  readFileAsImageDataUrl,
  showToast
} from './utils.js';

const MAX_RECORD_SECONDS = 120;

export function createSubmissionRuntime() {
  return {
    activeSubMode: 'image',
    selectedGroupName: '',
    selectedStudentNames: [],
    capturedPhotoData: null,
    recordedAudioBlob: null,
    recordedAudioPreviewUrl: '',
    selectedQuizChoice: '',
    cameraStream: null,
    micStream: null,
    mediaRecorder: null,
    audioChunks: [],
    recordSeconds: 0,
    recordTimerInterval: null
  };
}

export function renderSubmissionView(state) {
  const container = document.getElementById('view-submission');
  if (!container) return;

  const cfg = state.siteConfig || {};
  const sections = cfg.sections || {};
  const topics = state.topics || [];
  const groups = cfg.groups || [];
  const subRt = state.subRuntime;

  const currentTopic = topics.find(t => t.id === state.currentTopicId) || topics[0];
  const quiz = currentTopic?.quickQuiz || null;

  container.innerHTML = `
    <div class="wrap submission-wrap" data-ui="submission-form">
      <div class="submit-shell">
        <div class="submit-head">
          <h1 class="submit-h1">${escapeHtml(sections.submissionHeading || 'Gửi bài làm của nhóm')}</h1>
          <p class="submit-sub">${escapeHtml(sections.submissionSubheading || '')}</p>
        </div>

        <form id="student-submission-form" class="submit-form">
          <div class="form-block">
            <label class="form-label" for="sub-topic-id">Chọn chủ đề bài học</label>
            <select id="sub-topic-id" class="field-input">
              ${topics.map(t => `
                <option value="${escapeHtml(t.id)}" ${t.id === state.currentTopicId ? 'selected' : ''}>
                  ${escapeHtml(t.number)}: ${escapeHtml(t.title)}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-block">
            <span class="form-label">Chọn nhóm của em (bấm 1 chạm)</span>
            <div class="group-picker-grid" role="radiogroup" aria-label="Chọn nhóm lớp 5A2">
              ${groups.map(g => {
                const isSelected = subRt.selectedGroupName === g.name;
                return `
                  <button
                    type="button"
                    role="radio"
                    aria-checked="${isSelected ? 'true' : 'false'}"
                    class="group-pick-btn ${isSelected ? 'is-selected' : ''}"
                    data-action="select-group"
                    data-group-name="${escapeHtml(g.name)}"
                    data-group-id="${escapeHtml(g.id || '')}"
                  >
                    <span class="group-pick-icon" aria-hidden="true">${renderBadgeIcon(g.icon, g.id, 'icon-sm')}</span>
                    <span class="group-pick-name">${escapeHtml(g.name)}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <input type="hidden" id="sub-group-name" value="${escapeHtml(subRt.selectedGroupName)}">
          </div>

          <div class="form-block" id="student-roster-picker-wrap">
            ${renderStudentPicker(cfg, subRt)}
          </div>

          <div class="form-block">
            <span class="form-label">Chọn hình thức gửi sản phẩm</span>
            <div class="sub-mode-tabs" role="tablist">
              <button type="button" role="tab" aria-selected="${subRt.activeSubMode === 'image' ? 'true' : 'false'}" class="sub-mode-btn ${subRt.activeSubMode === 'image' ? 'is-active' : ''}" data-action="switch-sub-mode" data-mode="image">
                ${svgIcon('camera', 'icon-sm')}
                <span>Ảnh / Chụp bài</span>
              </button>
              <button type="button" role="tab" aria-selected="${subRt.activeSubMode === 'voice' ? 'true' : 'false'}" class="sub-mode-btn ${subRt.activeSubMode === 'voice' ? 'is-active' : ''}" data-action="switch-sub-mode" data-mode="voice">
                ${svgIcon('mic', 'icon-sm')}
                <span>Ghi âm (2 phút)</span>
              </button>
              <button type="button" role="tab" aria-selected="${subRt.activeSubMode === 'quiz' ? 'true' : 'false'}" class="sub-mode-btn ${subRt.activeSubMode === 'quiz' ? 'is-active' : ''}" data-action="switch-sub-mode" data-mode="quiz">
                ${svgIcon('checkSquare', 'icon-sm')}
                <span>Chọn A, B, C</span>
              </button>
              <button type="button" role="tab" aria-selected="${subRt.activeSubMode === 'text' ? 'true' : 'false'}" class="sub-mode-btn ${subRt.activeSubMode === 'text' ? 'is-active' : ''}" data-action="switch-sub-mode" data-mode="text">
                ${svgIcon('edit', 'icon-sm')}
                <span>Viết chữ / Link</span>
              </button>
            </div>

            <div id="sub-mode-image" class="${subRt.activeSubMode === 'image' ? '' : 'hidden'} mode-panel">
              <div class="camera-stage">
                <video id="camera-video" autoplay playsinline class="hidden"></video>
                <img id="camera-preview" class="${subRt.capturedPhotoData ? '' : 'hidden'}" src="${subRt.capturedPhotoData || ''}" alt="Xem trước ảnh bài làm của nhóm">
                <div id="camera-placeholder" class="${subRt.capturedPhotoData ? 'hidden' : 'camera-empty'}">
                  ${svgIcon('camera', 'icon-lg')}
                  <p>Chọn ảnh có sẵn từ máy tính, hoặc bấm Bật Camera để chụp trực tiếp trang vở.</p>
                </div>
              </div>

              <div class="camera-controls">
                <label class="btn btn-secondary file-upload-label">
                  ${svgIcon('upload', 'icon-sm')}
                  <span>Chọn ảnh từ máy / điện thoại</span>
                  <input type="file" id="sub-file-input" accept="image/*" capture="environment" class="sr-only">
                </label>
                <button type="button" id="btn-start-camera" class="btn btn-secondary" data-action="start-camera">
                  ${svgIcon('camera', 'icon-sm')}
                  <span>Chụp trực tiếp</span>
                </button>
                <button type="button" id="btn-take-photo" class="btn btn-primary hidden" data-action="capture-photo">
                  <span>Bấm chụp ngay</span>
                </button>
                <button type="button" id="btn-clear-photo" class="btn btn-secondary ${subRt.capturedPhotoData ? '' : 'hidden'}" data-action="clear-photo">
                  <span>Chọn ảnh khác</span>
                </button>
              </div>
            </div>

            <div id="sub-mode-voice" class="${subRt.activeSubMode === 'voice' ? '' : 'hidden'} mode-panel">
              <div class="voice-box">
                <div id="recorder-idle" class="${subRt.recordedAudioPreviewUrl ? 'hidden' : 'voice-state'}">
                  ${svgIcon('mic', 'icon-lg')}
                  <p>Nhấn nút bên dưới rồi đọc rõ câu trả lời (tối đa 2 phút).</p>
                  <button type="button" class="btn btn-danger btn-lg" data-action="start-recording">
                    <span>Bắt đầu ghi âm</span>
                  </button>
                </div>

                <div id="recorder-active" class="hidden voice-state">
                  <div class="record-live-badge">Đang thu âm</div>
                  <div class="record-clock nums" id="record-timer">00:00</div>
                  <p class="muted small">Hệ thống tự động dừng sau 02:00 để âm thanh rõ và nhẹ.</p>
                  <button type="button" class="btn btn-primary" data-action="stop-recording">
                    <span>Dừng ghi âm và Nghe thử</span>
                  </button>
                </div>

                <div id="recorder-done" class="${subRt.recordedAudioPreviewUrl ? 'voice-state' : 'hidden'}">
                  <p class="voice-done-msg">Đã thu âm xong. Em bấm nút Play để nghe lại trước khi gửi.</p>
                  <audio id="audio-playback" controls class="audio-player-full" src="${subRt.recordedAudioPreviewUrl || ''}"></audio>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="reset-recording">
                    <span>Ghi âm lại</span>
                  </button>
                </div>
              </div>
            </div>

            <div id="sub-mode-quiz" class="${subRt.activeSubMode === 'quiz' ? '' : 'hidden'} mode-panel">
              ${quiz ? `
                <div class="quiz-box">
                  <p class="quiz-question">${escapeHtml(quiz.question)}</p>
                  <div class="quiz-options-grid" role="radiogroup" aria-label="Chọn phương án trả lời">
                    ${(quiz.options || []).map(opt => {
                      const chosen = subRt.selectedQuizChoice === opt.key;
                      return `
                        <button
                          type="button"
                          role="radio"
                          aria-checked="${chosen ? 'true' : 'false'}"
                          class="quiz-opt-card ${chosen ? 'is-selected' : ''}"
                          data-action="select-quiz"
                          data-quiz-key="${escapeHtml(opt.key)}"
                        >
                          <span class="quiz-opt-letter">${escapeHtml(opt.key)}</span>
                          <div class="quiz-opt-copy">
                            <strong>${escapeHtml(opt.label)}</strong>
                            <span>${escapeHtml(opt.detail || '')}</span>
                          </div>
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              ` : `<div class="empty-state-box"><p>Chủ đề này chưa cài câu hỏi chọn nhanh A, B, C.</p></div>`}
            </div>

            <div id="sub-mode-text" class="${subRt.activeSubMode === 'text' ? '' : 'hidden'} mode-panel text-fields-stack">
              <div>
                <label class="form-sub-label" for="sub-title">Tiêu đề ngắn cho bài làm (không bắt buộc)</label>
                <input type="text" id="sub-title" class="field-input" placeholder="Ví dụ: Bảng so sánh kênh rạch Thốt Nốt của Nhóm 4">
              </div>
              <div>
                <label class="form-sub-label" for="sub-content">Ghi chú thêm hoặc đường dẫn sản phẩm (nếu có)</label>
                <textarea id="sub-content" rows="4" class="field-input" placeholder="Viết câu trả lời ngắn của nhóm em hoặc dán đường dẫn bài làm..."></textarea>
              </div>
            </div>
          </div>

          <div class="submit-footer">
            <button type="submit" id="btn-submit-work" class="btn btn-primary btn-lg submit-main-btn">
              ${svgIcon('send')}
              <span>Gửi bài và nhận Huy hiệu</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderStudentPicker(cfg, subRt) {
  const groups = cfg.groups || [];
  const students = cfg.students || [];
  const matchedGroup = groups.find(g => g.name === subRt.selectedGroupName);
  const groupStudents = matchedGroup
    ? students.filter(s => s.groupId === matchedGroup.id)
    : [];

  return `
    <span class="form-label">Chạm chọn tên em hoặc các bạn cùng làm (không cần gõ)</span>
    ${groupStudents.length ? `
      <div class="student-chips-grid">
        ${groupStudents.map(st => {
          const picked = subRt.selectedStudentNames.includes(st.name);
          return `
            <button
              type="button"
              class="student-chip-btn ${picked ? 'is-selected' : ''}"
              aria-pressed="${picked ? 'true' : 'false'}"
              data-action="toggle-student-name"
              data-student-name="${escapeHtml(st.name)}"
            >
              <span>${escapeHtml(st.name)}</span>
            </button>
          `;
        }).join('')}
      </div>
    ` : `
      <p class="muted small">Hãy chọn nhóm ở trên để hiện danh sách học sinh của nhóm đó.</p>
    `}
    <div class="student-extra-row">
      <label class="form-sub-label" for="sub-students-extra">Hoặc gõ thêm tên bạn khác (nếu chưa có trong danh sách):</label>
      <input
        type="text"
        id="sub-students-extra"
        class="field-input"
        placeholder="Để trống nếu đã chạm chọn tên ở trên"
        value="${escapeHtml(subRt.selectedStudentNames.join(', '))}"
      >
    </div>
  `;
}

export async function handleStartCamera(state) {
  stopMediaStreams(state.subRuntime);
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('Máy chưa có camera. Em bấm "Chọn ảnh từ máy / điện thoại" để tải ảnh lên nhé.', 'warn');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    state.subRuntime.cameraStream = stream;
    const video = document.getElementById('camera-video');
    if (video) {
      video.srcObject = stream;
      video.classList.remove('hidden');
    }
    document.getElementById('camera-placeholder')?.classList.add('hidden');
    document.getElementById('camera-preview')?.classList.add('hidden');
    document.getElementById('btn-start-camera')?.classList.add('hidden');
    document.getElementById('btn-take-photo')?.classList.remove('hidden');
  } catch (err) {
    showToast('Chưa bật được máy ảnh. Em hãy bấm "Cho phép" ở góc trình duyệt, hoặc chọn nút "Chọn ảnh từ máy".', 'warn');
  }
}

export async function handleCapturePhoto(state) {
  const video = document.getElementById('camera-video');
  const preview = document.getElementById('camera-preview');
  if (!video) return;

  try {
    const compressedUrl = await compressImageSource(video, 1280, 0.75);
    state.subRuntime.capturedPhotoData = compressedUrl;
    if (preview) {
      preview.src = compressedUrl;
      preview.classList.remove('hidden');
    }
    video.classList.add('hidden');
    document.getElementById('btn-take-photo')?.classList.add('hidden');
    document.getElementById('btn-clear-photo')?.classList.remove('hidden');
    stopCameraOnly(state.subRuntime);
  } catch (err) {
    showToast('Chưa chụp được ảnh. Em thử chọn ảnh từ máy nhé.', 'warn');
  }
}

export async function handleFileInputSelected(file, state) {
  if (!file) return;
  try {
    const compressedUrl = await readFileAsImageDataUrl(file, 1280, 0.75);
    state.subRuntime.capturedPhotoData = compressedUrl;
    stopCameraOnly(state.subRuntime);
    const preview = document.getElementById('camera-preview');
    if (preview) {
      preview.src = compressedUrl;
      preview.classList.remove('hidden');
    }
    document.getElementById('camera-placeholder')?.classList.add('hidden');
    document.getElementById('camera-video')?.classList.add('hidden');
    document.getElementById('btn-take-photo')?.classList.add('hidden');
    document.getElementById('btn-start-camera')?.classList.remove('hidden');
    document.getElementById('btn-clear-photo')?.classList.remove('hidden');
    showToast('Đã chọn và nén ảnh gọn nhẹ, sẵn sàng gửi bài.', 'ok');
  } catch (err) {
    showToast('Tệp vừa chọn không phải ảnh hợp lệ. Em chọn lại tệp ảnh nhé.', 'warn');
  }
}

export function clearCapturedPhoto(state) {
  stopCameraOnly(state.subRuntime);
  state.subRuntime.capturedPhotoData = null;
  document.getElementById('camera-preview')?.classList.add('hidden');
  document.getElementById('camera-placeholder')?.classList.remove('hidden');
  document.getElementById('btn-clear-photo')?.classList.add('hidden');
  document.getElementById('btn-start-camera')?.classList.remove('hidden');
}

export async function handleStartRecording(state) {
  stopMediaStreams(state.subRuntime);
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('Máy bàn hiện không có Micro. Em chuyển sang tab "Chọn A, B, C" hoặc "Chọn ảnh từ máy" nhé.', 'warn');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.subRuntime.micStream = stream;

    const mimeCandidates = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
    const supportedMime = mimeCandidates.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    const options = supportedMime ? { mimeType: supportedMime, audioBitsPerSecond: 32000 } : {};

    const recorder = new MediaRecorder(stream, options);
    state.subRuntime.mediaRecorder = recorder;
    state.subRuntime.audioChunks = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) state.subRuntime.audioChunks.push(ev.data);
    };

    recorder.onstop = () => {
      const mimeType = recorder.mimeType || supportedMime || 'audio/webm';
      const audioBlob = new Blob(state.subRuntime.audioChunks, { type: mimeType });
      if (state.subRuntime.recordedAudioPreviewUrl) {
        URL.revokeObjectURL(state.subRuntime.recordedAudioPreviewUrl);
      }
      const previewUrl = URL.createObjectURL(audioBlob);
      state.subRuntime.recordedAudioBlob = audioBlob;
      state.subRuntime.recordedAudioPreviewUrl = previewUrl;

      const audioPlayback = document.getElementById('audio-playback');
      if (audioPlayback) audioPlayback.src = previewUrl;

      document.getElementById('recorder-active')?.classList.add('hidden');
      document.getElementById('recorder-done')?.classList.remove('hidden');
      stopMicHardware(state.subRuntime);
    };

    recorder.start();
    document.getElementById('recorder-idle')?.classList.add('hidden');
    document.getElementById('recorder-active')?.classList.remove('hidden');

    state.subRuntime.recordSeconds = 0;
    const timerEl = document.getElementById('record-timer');
    if (timerEl) timerEl.textContent = '00:00';

    state.subRuntime.recordTimerInterval = setInterval(() => {
      state.subRuntime.recordSeconds++;
      if (timerEl) timerEl.textContent = formatDuration(state.subRuntime.recordSeconds);
      if (state.subRuntime.recordSeconds >= MAX_RECORD_SECONDS) {
        showToast('Đã đủ 2 phút ghi âm. Hệ thống tự động dừng để em nghe lại.', 'ok');
        handleStopRecording(state);
      }
    }, 1000);
  } catch (err) {
    showToast('Chưa mở được Micro. Em bấm "Cho phép" Micro trên trình duyệt hoặc chọn cách nộp khác nhé.', 'warn');
  }
}

export function handleStopRecording(state) {
  clearInterval(state.subRuntime.recordTimerInterval);
  state.subRuntime.recordTimerInterval = null;
  if (state.subRuntime.mediaRecorder && state.subRuntime.mediaRecorder.state !== 'inactive') {
    state.subRuntime.mediaRecorder.stop();
  } else {
    stopMicHardware(state.subRuntime);
  }
}

export function handleResetRecording(state) {
  handleStopRecording(state);
  if (state.subRuntime.recordedAudioPreviewUrl) {
    URL.revokeObjectURL(state.subRuntime.recordedAudioPreviewUrl);
  }
  state.subRuntime.recordedAudioBlob = null;
  state.subRuntime.recordedAudioPreviewUrl = '';
  document.getElementById('recorder-done')?.classList.add('hidden');
  document.getElementById('recorder-idle')?.classList.remove('hidden');
}

export function stopCameraOnly(subRt) {
  if (subRt.cameraStream) {
    subRt.cameraStream.getTracks().forEach(t => t.stop());
    subRt.cameraStream = null;
  }
}

export function stopMicHardware(subRt) {
  clearInterval(subRt.recordTimerInterval);
  subRt.recordTimerInterval = null;
  if (subRt.micStream) {
    subRt.micStream.getTracks().forEach(t => t.stop());
    subRt.micStream = null;
  }
}

export function stopMediaStreams(subRt) {
  stopCameraOnly(subRt);
  if (subRt.mediaRecorder && subRt.mediaRecorder.state !== 'inactive') {
    subRt.mediaRecorder.stop();
  }
  stopMicHardware(subRt);
}

export function resetSubmissionRuntimeAfterSubmit(subRt) {
  stopMediaStreams(subRt);
  subRt.capturedPhotoData = null;
  subRt.recordedAudioBlob = null;
  if (subRt.recordedAudioPreviewUrl) {
    URL.revokeObjectURL(subRt.recordedAudioPreviewUrl);
  }
  subRt.recordedAudioPreviewUrl = '';
  subRt.selectedQuizChoice = '';
  subRt.selectedStudentNames = [];
}
