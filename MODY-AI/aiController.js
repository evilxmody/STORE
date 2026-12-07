import { askMoodyAI } from "../services/geminiService.js";
import { buildStoreContext } from "../services/productsCatalog.js";

const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_TURNS = 20;

const ERROR_RESPONSES = {
  EMPTY_PROMPT: { status: 400, message: "اكتب سؤال قبل الإرسال." },
  CONFIG_ERROR: { status: 500, message: "الخدمة غير مهيأة على السيرفر حاليًا." },
  RATE_LIMIT: { status: 429, message: "MOODY AI مشغول شوية دلوقتي، جرب تاني بعد لحظات." },
  TIMEOUT: { status: 504, message: "استغرق الرد وقت طويل، جرب تاني." },
  NETWORK_ERROR: { status: 502, message: "في مشكلة اتصال بخدمة الذكاء الاصطناعي." },
  SERVER_ERROR: { status: 500, message: "حصل خطأ غير متوقع، جرب تاني." }
};

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .filter((t) => t && typeof t.text === "string" && (t.role === "user" || t.role === "assistant"))
    .slice(-MAX_HISTORY_TURNS)
    .map((t) => ({ role: t.role, text: t.text.slice(0, MAX_MESSAGE_LENGTH) }));
}

export async function chat(req, res) {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";

  if (!message) {
    const { status, message: msg } = ERROR_RESPONSES.EMPTY_PROMPT;
    return res.status(status).json({ error: "EMPTY_PROMPT", message: msg });
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: "EMPTY_PROMPT",
      message: "الرسالة طويلة جدًا، اختصرها شوية."
    });
  }

  const history = sanitizeHistory(req.body?.history);

  // Automatically ground the answer in the real product catalog —
  // the model is never given a chance to invent a product.
  const context = { ...buildStoreContext(message), message };

  try {
    const { reply, usage } = await askMoodyAI(message, history, context);
    return res.status(200).json({ reply, usage });
  } catch (err) {
    const known = ERROR_RESPONSES[err.code] || ERROR_RESPONSES.SERVER_ERROR;
    if (err.code !== "RATE_LIMIT" && err.code !== "TIMEOUT") {
      // eslint-disable-next-line no-console
      console.error("[MOODY AI] chat error:", err.code || "UNKNOWN", err.message);
    }
    return res.status(known.status).json({ error: err.code || "SERVER_ERROR", message: known.message });
  }
}
