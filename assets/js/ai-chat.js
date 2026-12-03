/**
 * Trợ lý AI Sư phạm gợi mở ngoại tuyến (phủ đủ 4 chủ đề, lưu lịch sử theo chủ đề).
 * Tuyệt đối tuân thủ nguyên tắc SKKN: không giải sẵn đáp án, chỉ dẫn vị trí SGK/Tư liệu
 * và đặt câu hỏi gợi ý cho học sinh tự suy luận.
 */

import { renderBadgeIcon, svgIcon } from './icons.js';
import { escapeHtml, slugifyGroupKey } from './utils.js';

export function createAiChatRuntime() {
  return {
    isOpen: false,
    historyByTopic: {}
  };
}

export function updateAiFloatingTrigger(state) {
  const topic = (state.topics || []).find(t => t.id === state.currentTopicId) || state.topics?.[0];
  const avatarEl = document.getElementById('ai-floating-avatar');
  const nameEl = document.getElementById('ai-floating-name');
  if (avatarEl && topic) {
    avatarEl.innerHTML = renderBadgeIcon(topic.aiPersona?.avatar, topic.id, 'icon-sm');
  }
  if (nameEl && topic) {
    nameEl.textContent = topic.aiPersona?.name || 'Trợ lý AI';
  }
}

export function renderAiChatWindow(state) {
  const topic = (state.topics || []).find(t => t.id === state.currentTopicId) || state.topics?.[0];
  if (!topic) return;

  const headerName = document.getElementById('ai-header-name');
  const messagesBox = document.getElementById('ai-messages-container');
  const quickPromptsBox = document.getElementById('ai-quick-prompts');

  if (headerName) {
    headerName.textContent = topic.aiPersona?.name || 'Trợ lý gợi mở';
  }

  if (!state.aiRuntime.historyByTopic[topic.id]) {
    state.aiRuntime.historyByTopic[topic.id] = [
      { role: 'bot', text: topic.aiPersona?.welcomeMsg || 'Chào các bạn lớp 5A2, cần gợi ý mục nào thì nhắn cho mình nhé.' }
    ];
  }

  const messages = state.aiRuntime.historyByTopic[topic.id];
  if (messagesBox) {
    messagesBox.innerHTML = messages.map(m => {
      if (m.role === 'user') {
        return `
          <div class="chat-row is-user">
            <div class="chat-bubble is-user">${escapeHtml(m.text)}</div>
          </div>
        `;
      }
      return `
        <div class="chat-row is-bot">
          <span class="chat-avatar" aria-hidden="true">${renderBadgeIcon(topic.aiPersona?.avatar, topic.id, 'icon-sm')}</span>
          <div class="chat-bubble is-bot">${escapeHtml(m.text)}</div>
        </div>
      `;
    }).join('');
    messagesBox.scrollTop = messagesBox.scrollHeight;
  }

  const prompts = topic.aiPersona?.quickPrompts || [];
  if (quickPromptsBox) {
    quickPromptsBox.innerHTML = prompts.map((p, idx) => `
      <button type="button" class="ai-prompt-btn" data-action="ai-quick-prompt" data-prompt-idx="${idx}">
        ${svgIcon('chat', 'icon-sm')}
        <span>${escapeHtml(p)}</span>
      </button>
    `).join('');
  }
}

export function handleSendAiMessage(state, rawText) {
  const text = String(rawText || '').trim();
  if (!text) return;

  const topic = (state.topics || []).find(t => t.id === state.currentTopicId) || state.topics?.[0];
  if (!topic) return;

  if (!state.aiRuntime.historyByTopic[topic.id]) {
    state.aiRuntime.historyByTopic[topic.id] = [
      { role: 'bot', text: topic.aiPersona?.welcomeMsg || '' }
    ];
  }

  state.aiRuntime.historyByTopic[topic.id].push({ role: 'user', text });
  const inputEl = document.getElementById('input-ai-msg');
  if (inputEl) inputEl.value = '';
  renderAiChatWindow(state);

  setTimeout(() => {
    const reply = generateSocraticHint(topic, text);
    state.aiRuntime.historyByTopic[topic.id].push({ role: 'bot', text: reply });
    renderAiChatWindow(state);
  }, 350);
}

function generateSocraticHint(topic, questionText) {
  const normalizedQ = slugifyGroupKey(questionText);
  const hints = topic.aiPersona?.offlineHints || [];

  for (const h of hints) {
    const matched = (h.keywords || []).some(kw => normalizedQ.includes(slugifyGroupKey(kw)));
    if (matched) return h.reply;
  }

  return `Câu hỏi hay đấy. Để tự tìm ra lời giải cho phần "${topic.number}: ${topic.title}", nhóm em hãy mở bước "4. Tư liệu" để xem hình ảnh gốc và đọc lại gợi ý trong bước "2. Nhiệm vụ", rồi nói ngắn gọn theo ý hiểu của nhóm mình nhé.`;
}
