/**
 * ==================================================
 * MOODY AI — Admin Frontend Controller
 * ==================================================
 * Talks ONLY to our own backend (POST /api/ai/chat).
 * Never touches Gemini directly — no API key exists in
 * this file or anywhere in the browser.
 *
 * Expected existing markup (not created here — this file
 * only wires behavior onto IDs that already exist in the
 * admin AI section):
 *
 *   #aiInput        - <textarea> or <input> for the prompt
 *   #sendAI         - send button
 *   #aiChat         - message list container
 *   #aiTyping       - typing indicator element (hidden by default)
 *   #promptHistory  - container to list past prompts (latest first)
 *   #aiRequests     - counter element (session request count)
 *   #aiTokens       - counter element (session token count)
 *
 * Optional, wired automatically if present:
 *   Any element with [data-ai-insight] + [data-ai-prompt] triggers
 *   a chat request whose reply is written into the element whose
 *   id matches the data-ai-insight value (e.g. data-ai-insight="salesInsight"
 *   writes into #salesInsight). Covers #salesInsight, #stockInsight,
 *   #reviewsInsight, #customerInsight once those buttons exist.
 * ==================================================
 */

(() => {
  // Single-initialization guard — prevents duplicated listeners if this
  // script is accidentally included/executed more than once.
  if (window.__moodyAiInitialized) return;
  window.__moodyAiInitialized = true;

  const API_BASE = window.MOODY_AI_API_BASE || "/api/ai";
  const HISTORY_KEY = "moody_ai_prompt_history_v1";
  const MAX_HISTORY = 20;
  const REQUEST_TIMEOUT_MS = 30000;

  function qs(id) {
    return document.getElementById(id);
  }

  function el(tag, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return node;
  }

  /*==================================================
    STATE
  ==================================================*/

  const state = {
    sending: false,
    requests: 0,
    tokens: 0,
    // conversation turns sent as context on every request
    turns: [] // { role: "user" | "assistant", text }
  };

  /*==================================================
    PROMPT HISTORY (localStorage, latest first, capped)
  ==================================================*/

  function loadHistory() {
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistory(list) {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
    } catch {
      // storage unavailable — history just won't persist across reloads
    }
  }

  function pushHistory(prompt) {
    const list = loadHistory();
    list.unshift({ text: prompt, at: new Date().toISOString() });
    const trimmed = list.slice(0, MAX_HISTORY);
    saveHistory(trimmed);
    renderHistory(trimmed);
  }

  function renderHistory(list) {
    const host = qs("promptHistory");
    if (!host) return;
    host.innerHTML = "";

    if (!list.length) return;

    list.forEach((item) => {
      const entry = el("button", "ai-history-item");
      entry.type = "button";
      entry.textContent = item.text;
      entry.title = item.text;
      entry.addEventListener("click", () => {
        const input = qs("aiInput");
        if (!input) return;
        input.value = item.text;
        input.focus();
      });
      host.appendChild(entry);
    });
  }

  /*==================================================
    UI HELPERS
  ==================================================*/

  function scrollChatToBottom() {
    const chat = qs("aiChat");
    if (chat) chat.scrollTop = chat.scrollHeight;
  }

  function appendMessage(role, text) {
    const chat = qs("aiChat");
    if (!chat) return;

    const msg = el("div", "ai-msg " + (role === "user" ? "user" : "bot"));
    const bubble = el("div", "ai-bubble");
    bubble.textContent = text;
    msg.appendChild(bubble);
    chat.appendChild(msg);
    scrollChatToBottom();
  }

  function appendErrorMessage(text) {
    const chat = qs("aiChat");
    if (!chat) return;
    const msg = el("div", "ai-msg bot ai-msg-error");
    const bubble = el("div", "ai-bubble");
    bubble.textContent = text;
    msg.appendChild(bubble);
    chat.appendChild(msg);
    scrollChatToBottom();
  }

  function setTyping(visible) {
    const typing = qs("aiTyping");
    if (!typing) return;
    typing.hidden = !visible;
    typing.style.display = visible ? "" : "none";
    if (visible) scrollChatToBottom();
  }

  function setSending(isSending) {
    state.sending = isSending;
    const btn = qs("sendAI");
    const input = qs("aiInput");
    if (btn) btn.disabled = isSending;
    if (input) input.disabled = isSending;
  }

  function bumpCounters(tokens) {
    state.requests += 1;
    state.tokens += Number(tokens) || 0;

    const reqEl = qs("aiRequests");
    if (reqEl) reqEl.textContent = String(state.requests);

    const tokEl = qs("aiTokens");
    if (tokEl) tokEl.textContent = String(state.tokens);
  }

  /*==================================================
    ERROR MESSAGES (Arabic, user-facing)
  ==================================================*/

  const ERROR_TEXT = {
    EMPTY_PROMPT: "اكتب سؤال قبل الإرسال.",
    RATE_LIMIT: "MOODY AI مشغول شوية دلوقتي، جرب تاني بعد لحظات.",
    TIMEOUT: "استغرق الرد وقت طويل، جرب تاني.",
    NETWORK_ERROR: "في مشكلة في الاتصال، اتأكد من النت وجرب تاني.",
    SERVER_ERROR: "حصل خطأ غير متوقع، جرب تاني."
  };

  /*==================================================
    NETWORK
  ==================================================*/

  async function requestChat(message) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(API_BASE + "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history: state.turns }),
        signal: controller.signal
      });

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!res.ok) {
        const code = data?.error || (res.status === 429 ? "RATE_LIMIT" : "SERVER_ERROR");
        const error = new Error(data?.message || ERROR_TEXT[code] || ERROR_TEXT.SERVER_ERROR);
        error.code = code;
        throw error;
      }

      return data; // { reply, usage: { totalTokens } }
    } catch (err) {
      if (err.name === "AbortError") {
        const timeoutErr = new Error(ERROR_TEXT.TIMEOUT);
        timeoutErr.code = "TIMEOUT";
        throw timeoutErr;
      }
      if (err.code) throw err; // already a mapped error from above
      const netErr = new Error(ERROR_TEXT.NETWORK_ERROR);
      netErr.code = "NETWORK_ERROR";
      throw netErr;
    } finally {
      window.clearTimeout(timer);
    }
  }

  /*==================================================
    SEND FLOW
  ==================================================*/

  async function sendPrompt(rawMessage, { renderToChat = true, targetElId = null } = {}) {
    const message = String(rawMessage || "").trim();
    if (!message) {
      if (renderToChat) appendErrorMessage(ERROR_TEXT.EMPTY_PROMPT);
      return;
    }
    if (state.sending) return; // prevent duplicate/parallel requests

    if (renderToChat) appendMessage("user", message);
    pushHistory(message);

    setSending(true);
    if (renderToChat) setTyping(true);

    try {
      const data = await requestChat(message);
      const reply = data?.reply || "";

      state.turns.push({ role: "user", text: message });
      state.turns.push({ role: "assistant", text: reply });
      // keep only the last 20 turns of context, same cap as the server
      if (state.turns.length > 40) state.turns = state.turns.slice(-40);

      bumpCounters(data?.usage?.totalTokens);

      if (renderToChat) {
        appendMessage("bot", reply);
      } else if (targetElId) {
        const target = qs(targetElId);
        if (target) target.textContent = reply;
      }
    } catch (err) {
      const text = ERROR_TEXT[err.code] || err.message || ERROR_TEXT.SERVER_ERROR;
      if (renderToChat) {
        appendErrorMessage(text);
      } else if (targetElId) {
        const target = qs(targetElId);
        if (target) target.textContent = text;
      }
    } finally {
      setSending(false);
      if (renderToChat) setTyping(false);
    }
  }

  /*==================================================
    INPUT WIRING (Enter / Shift+Enter / Escape, debounce)
  ==================================================*/

  function wireChatForm() {
    const input = qs("aiInput");
    const sendBtn = qs("sendAI");
    if (!input && !sendBtn) return; // admin AI markup not present on this page

    let debounceTimer = null;

    function submit() {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        const value = input ? input.value : "";
        sendPrompt(value);
        if (input) input.value = "";
      }, 120);
    }

    sendBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      submit();
    });

    input?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submit();
        return;
      }
      if (e.key === "Escape") {
        input.value = "";
      }
      // Shift+Enter: let the browser insert a newline naturally (textarea only)
    });
  }

  /*==================================================
    OPTIONAL INSIGHT BUTTONS
    [data-ai-insight="salesInsight"][data-ai-prompt="..."]
  ==================================================*/

  function wireInsightButtons() {
    const buttons = document.querySelectorAll("[data-ai-insight][data-ai-prompt]");
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetElId = btn.getAttribute("data-ai-insight");
        const prompt = btn.getAttribute("data-ai-prompt");
        const target = qs(targetElId);
        if (target) target.textContent = "...جاري التحليل";
        sendPrompt(prompt, { renderToChat: false, targetElId });
      });
    });
  }

  /*==================================================
    INIT
  ==================================================*/

  function init() {
    renderHistory(loadHistory());
    wireChatForm();
    wireInsightButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
