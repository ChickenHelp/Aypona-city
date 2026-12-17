/**
 * chat.js — chat UI: messages, presets, typing indicator, submit flow.
 */

import { ask } from "./ai.js";

export function initChat({ state, onAskComplete }) {
  const messagesEl = document.getElementById("chat-messages");
  const form       = document.getElementById("chat-form");
  const input      = document.getElementById("chat-input");
  const presets    = document.querySelectorAll(".preset");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    await sendMessage({ message: text });
  });

  presets.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const preset = btn.dataset.preset;
      const label  = btn.querySelector(".preset__text").textContent;
      // Snazzy click feedback
      btn.classList.add("is-flash");
      setTimeout(() => btn.classList.remove("is-flash"), 200);
      await sendMessage({ message: label, preset });
    });
  });

  async function sendMessage({ message, preset }) {
    appendUserMessage(message);
    const typingEl = appendTyping();

    try {
      const response = await ask({
        message,
        preset,
        profile: state.profile,
        apiKey: state.apiKey,
      });
      typingEl.remove();
      appendAiMessage(response.html);
      onAskComplete?.();
    } catch (err) {
      typingEl.remove();
      appendAiMessage(`<p class="msg__intro">// ERROR</p><p>${escapeHtml(err.message || "Coach failed.")}</p>`);
    }
  }

  function appendUserMessage(text) {
    const msg = document.createElement("div");
    msg.className = "msg msg--user";
    msg.innerHTML = `
      <div class="msg__avatar">YOU</div>
      <div class="msg__bubble">${escapeHtml(text)}</div>
    `;
    messagesEl.appendChild(msg);
    scrollToBottom();
  }

  function appendAiMessage(html) {
    const msg = document.createElement("div");
    msg.className = "msg msg--ai";
    msg.innerHTML = `
      <div class="msg__avatar">AI</div>
      <div class="msg__bubble">${html}</div>
    `;
    messagesEl.appendChild(msg);
    scrollToBottom();
  }

  function appendTyping() {
    const el = document.createElement("div");
    el.className = "msg msg--ai msg--typing";
    el.innerHTML = `
      <div class="msg__avatar">AI</div>
      <div class="msg__bubble">
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
      </div>
    `;
    messagesEl.appendChild(el);
    scrollToBottom();
    return el;
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  return { sendMessage };
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
