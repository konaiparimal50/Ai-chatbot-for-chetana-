/**
 * script.js — Chetana Shiksha Niketan AI Chatbot
 * Handles: UI state, message rendering, API calls to backend, auto-resize input
 *
 * ⚙️  Configuration: Change BACKEND_URL to your deployed Render URL in production.
 */

'use strict';

// ── Config ────────────────────────────────────────────────────
const BACKEND_URL = 'https://csn-chatbot.onrender.com'; // Change to Render URL in production: e.g. https://csn-chatbot.onrender.com

// ── DOM References ────────────────────────────────────────────
const launcher     = document.getElementById('chat-launcher');
const chatWindow   = document.getElementById('chat-window');
const closeBtn     = document.getElementById('chat-close-btn');
const messagesEl   = document.getElementById('chat-messages');
const inputEl      = document.getElementById('chat-input');
const sendBtn      = document.getElementById('send-btn');
const suggestionsEl= document.getElementById('chat-suggestions');
const launcherBadge= document.getElementById('launcher-badge');

// ── State ─────────────────────────────────────────────────────
let isOpen        = false;
let isWaiting     = false; // Prevent sending while bot is typing
let suggestionsHidden = false;

// ── Greeting message (shown on first open) ────────────────────
const GREETING = `👋 নমস্কার! I'm the **CSN Assistant** for **Chetana Shiksha Niketan**.

I can help you with:
• Courses & subjects (Class I–XII)
• Admission process & eligibility
• Class timings & schedule
• Fee structure
• Faculty information
• Location & contact details

How can I help you today?`;

// ── Utility: Format timestamp ─────────────────────────────────
function getTime() {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// ── Utility: Scroll to latest message ────────────────────────
function scrollToBottom() {
  // requestAnimationFrame ensures DOM has painted before scrolling
  requestAnimationFrame(() => {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  });
}

// ── Utility: Parse simple markdown (bold, line breaks) ────────
/**
 * Converts minimal markdown to safe HTML for display.
 * Supports: **bold**, newlines → <br>, bullet points
 * Does NOT use innerHTML with untrusted content — text is sanitized first.
 */
function parseMarkdown(text) {
  // Sanitize: escape HTML entities first to prevent XSS
  const safe = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return safe
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') // **bold**
    .replace(/\n/g, '<br/>');                          // line breaks
}

// ── Render a message bubble ───────────────────────────────────
/**
 * @param {'bot'|'user'} role
 * @param {string} text   Message text (may contain simple markdown for bot)
 * @param {boolean} isError  Show error styling
 */
function appendMessage(role, text, isError = false) {
  const wrapper = document.createElement('div');
  wrapper.className = `message ${role}`;

  // Bot avatar icon
  if (role === 'bot') {
    const avatarEl = document.createElement('div');
    avatarEl.className = 'msg-avatar';
    avatarEl.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
           stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4"/>
        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
      </svg>`;
    wrapper.appendChild(avatarEl);
  }

  // Message content (bubble + timestamp)
  const contentEl = document.createElement('div');
  contentEl.className = 'msg-content';

  const bubbleEl = document.createElement('div');
  bubbleEl.className = `msg-bubble${isError ? ' error' : ''}`;

  if (role === 'bot') {
    bubbleEl.innerHTML = parseMarkdown(text);
  } else {
    // User text: only escape HTML, no markdown
    bubbleEl.textContent = text;
  }

  const timeEl = document.createElement('p');
  timeEl.className = 'msg-time';
  timeEl.textContent = getTime();

  contentEl.appendChild(bubbleEl);
  contentEl.appendChild(timeEl);
  wrapper.appendChild(contentEl);
  messagesEl.appendChild(wrapper);
  scrollToBottom();
}

// ── Show / remove typing indicator ───────────────────────────
function showTypingIndicator() {
  const indicator = document.createElement('div');
  indicator.className = 'typing-indicator';
  indicator.id = 'typing-indicator';
  indicator.setAttribute('aria-label', 'Assistant is typing');
  indicator.innerHTML = `
    <div class="msg-avatar">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
           stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4"/>
        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
      </svg>
    </div>
    <div class="typing-dots" aria-hidden="true">
      <span></span><span></span><span></span>
    </div>`;
  messagesEl.appendChild(indicator);
  scrollToBottom();
}

function removeTypingIndicator() {
  const indicator = document.getElementById('typing-indicator');
  if (indicator) indicator.remove();
}

// ── Hide suggestion chips after first user message ────────────
function hideSuggestions() {
  if (!suggestionsHidden) {
    suggestionsEl.classList.add('hidden');
    suggestionsHidden = true;
  }
}

// ── Open / Close Chat Window ──────────────────────────────────
function openChat() {
  isOpen = true;
  chatWindow.classList.add('open');
  launcher.setAttribute('aria-expanded', 'true');

  // Hide notification badge
  launcherBadge.classList.add('hidden');

  // Focus input for accessibility
  setTimeout(() => inputEl.focus(), 300);
}

function closeChat() {
  isOpen = false;
  chatWindow.classList.remove('open');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.focus();
}

function toggleChat() {
  isOpen ? closeChat() : openChat();
}

// ── Send message flow ─────────────────────────────────────────
async function sendMessage(text) {
  const trimmed = text.trim();
  if (!trimmed || isWaiting) return;

  // Lock UI
  isWaiting = true;
  sendBtn.disabled = true;
  inputEl.value = '';
  autoResizeInput();
  hideSuggestions();

  // Show user message
  appendMessage('user', trimmed);

  // Show typing indicator
  showTypingIndicator();

  try {
    const response = await fetch(`${BACKEND_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: trimmed }),
    });

    removeTypingIndicator();

    if (!response.ok) {
      // Try to parse error from server
      let errMsg = 'Something went wrong. Please try again.';
      try {
        const errData = await response.json();
        if (errData.error) errMsg = errData.error;
      } catch { /* ignore parse error */ }
      appendMessage('bot', errMsg, true);
    } else {
      const data = await response.json();
      appendMessage('bot', data.reply || 'I could not find an answer. Please contact us directly.');
    }

  } catch (networkErr) {
    // Network failure (backend offline, CORS, etc.)
    removeTypingIndicator();
    appendMessage(
      'bot',
      '⚠️ Could not connect to the server. Please check your internet connection or try again later.',
      true
    );
    console.error('[CSN Chatbot] Network error:', networkErr);
  }

  // Unlock UI
  isWaiting = false;
  inputEl.focus();
}

// ── Auto-resize textarea as user types ───────────────────────
function autoResizeInput() {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 100) + 'px';
}

// ── Enable/disable send button based on input ─────────────────
function updateSendBtn() {
  sendBtn.disabled = inputEl.value.trim().length === 0 || isWaiting;
}

// ── Keyboard: Enter sends, Shift+Enter adds newline ───────────
function handleInputKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!sendBtn.disabled) sendMessage(inputEl.value);
  }
}

// ── Close on Escape key ───────────────────────────────────────
function handleGlobalKeydown(e) {
  if (e.key === 'Escape' && isOpen) closeChat();
}

// ── Initialise widget ─────────────────────────────────────────
function init() {
  // Wire up events
  launcher.addEventListener('click', toggleChat);
  closeBtn.addEventListener('click', closeChat);
  sendBtn.addEventListener('click', () => sendMessage(inputEl.value));
  inputEl.addEventListener('input', () => { autoResizeInput(); updateSendBtn(); });
  inputEl.addEventListener('keydown', handleInputKeydown);
  document.addEventListener('keydown', handleGlobalKeydown);

  // Suggestion chips
  suggestionsEl.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const query = chip.dataset.query;
      if (query && !isWaiting) {
        openChat(); // Ensure window is open
        sendMessage(query);
      }
    });
  });

  // Show greeting message (slight delay feels more natural)
  setTimeout(() => {
    appendMessage('bot', GREETING);
  }, 400);
}

// Run after DOM is ready
document.addEventListener('DOMContentLoaded', init);
