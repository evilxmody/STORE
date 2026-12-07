/**
 * ==================================================
 * MOODY AI — Gemini Service
 * ==================================================
 * Sole boundary between our backend and Google's Gemini API.
 * The controller never talks to Gemini directly — it always
 * goes through `askMoodyAI()` below, so swapping providers
 * later (or adding store-data grounding) only touches this file.
 *
 * Prompt copy lives in services/prompts.js — nothing is
 * hardcoded here.
 *
 * SECURITY: GEMINI_API_KEY is read from process.env only.
 * It is never sent to, or readable by, the frontend.
 * ==================================================
 */

import { GoogleGenAI } from "@google/genai";
import { SYSTEM_PROMPT, PRODUCT_PROMPT, SEARCH_PROMPT } from "./prompts.js";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_MS || 25000);

let client = null;

function getClient() {
  if (client) return client;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured on the server.");
    err.code = "CONFIG_ERROR";
    throw err;
  }
  client = new GoogleGenAI({ apiKey });
  return client;
}

/**
 * Turns our internal chat history shape into Gemini's `contents` shape.
 * history: [{ role: "user" | "assistant", text: string }, ...]
 */
function toGeminiContents(history, message) {
  const turns = Array.isArray(history) ? history : [];
  const contents = turns
    .filter((turn) => turn && typeof turn.text === "string" && turn.text.trim())
    .map((turn) => ({
      role: turn.role === "assistant" ? "model" : "user",
      parts: [{ text: turn.text.trim() }]
    }));

  contents.push({ role: "user", parts: [{ text: message }] });
  return contents;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error("Gemini request timed out.");
      err.code = "TIMEOUT";
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Builds the full system instruction sent to Gemini: the base
 * MOODY AI persona, plus (when available) the real product
 * catalog so the model can only recommend/mention products that
 * actually exist — it is never allowed to invent one.
 *
 * @param {object|null} context - { products?: Array, message?: string }
 */
function buildSystemInstruction(context) {
  let instruction = SYSTEM_PROMPT;
  if (!context) return instruction;

  if (Array.isArray(context.products) && context.products.length) {
    instruction += PRODUCT_PROMPT(context.products);
  }
  if (context.message) {
    instruction += SEARCH_PROMPT(context.message);
  }
  return instruction;
}

/**
 * @param {string} message - the user's latest prompt (already validated, non-empty)
 * @param {Array<{role: string, text: string}>} history - prior turns, oldest first
 * @param {object} [context] - optional real store data to ground the answer in,
 *   shaped as { products: Array<object> }. Pass null to skip grounding.
 * @returns {Promise<{ reply: string, usage: { totalTokens: number|null } }>}
 */
export async function askMoodyAI(message, history = [], context = null) {
  const ai = getClient();

  let response;
  try {
    response = await withTimeout(
      ai.models.generateContent({
        model: MODEL,
        contents: toGeminiContents(history, message),
        config: {
          systemInstruction: buildSystemInstruction(context),
          temperature: 0.6,
          maxOutputTokens: 700
        }
      }),
      TIMEOUT_MS
    );
  } catch (err) {
    if (err.code === "TIMEOUT") throw err;

    const status = err?.status ?? err?.response?.status;
    if (status === 429) {
      const rateErr = new Error("Gemini rate limit reached.");
      rateErr.code = "RATE_LIMIT";
      throw rateErr;
    }
    if (status && status >= 500) {
      const upstreamErr = new Error("Gemini upstream server error.");
      upstreamErr.code = "SERVER_ERROR";
      throw upstreamErr;
    }
    if (err?.name === "TypeError" || err?.cause?.code === "ENOTFOUND" || err?.cause?.code === "ECONNREFUSED") {
      const netErr = new Error("Could not reach Gemini API.");
      netErr.code = "NETWORK_ERROR";
      throw netErr;
    }

    const genericErr = new Error(err?.message || "Unknown Gemini error.");
    genericErr.code = "SERVER_ERROR";
    throw genericErr;
  }

  const reply = (response?.text || "").trim();
  if (!reply) {
    const emptyErr = new Error("Gemini returned an empty response.");
    emptyErr.code = "SERVER_ERROR";
    throw emptyErr;
  }

  const totalTokens = response?.usageMetadata?.totalTokenCount ?? null;
  return { reply, usage: { totalTokens } };
}
