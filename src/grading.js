import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-4-6";
const KEY_STORAGE = "ielts-app-anthropic-key";

// There is no server: each person uses their own API key, which stays in
// their browser and is sent only to Anthropic. Never put a key in this file.
const listeners = new Set();
let memoryKey = "";
try { memoryKey = localStorage.getItem(KEY_STORAGE) || ""; } catch (e) { /* storage blocked */ }

export const getApiKey = () => memoryKey;
export function setApiKey(key) {
  memoryKey = key.trim();
  try {
    if (memoryKey) localStorage.setItem(KEY_STORAGE, memoryKey);
    else localStorage.removeItem(KEY_STORAGE);
  } catch (e) { /* storage blocked: key lasts until the page closes */ }
  listeners.forEach((l) => l());
}
export function subscribeApiKey(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function friendlyError(e) {
  if (e instanceof Anthropic.AuthenticationError) return "Your API key wasn't accepted. Check it in Settings, then try again.";
  if (e instanceof Anthropic.RateLimitError) return "Too many scoring requests right now. Wait a minute, then try again.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the scoring service. Check your connection, then try again.";
  if (e instanceof Anthropic.APIError) return `The scoring service returned an error: ${e.error?.error?.message || e.message}`;
  return "Something went wrong while scoring. Please try again.";
}

export async function gradeWithClaude(promptText) {
  if (!memoryKey) {
    throw new Error("AI scoring needs a Claude API key. Add one in Settings (top right), then submit again. Your answer is still here.");
  }
  let message;
  try {
    const client = new Anthropic({ apiKey: memoryKey, dangerouslyAllowBrowser: true });
    message = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      messages: [{ role: "user", content: promptText }],
    });
  } catch (e) {
    throw new Error(friendlyError(e));
  }
  const text = message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  let parsed;
  try {
    parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
  } catch (e) {
    throw new Error("Could not read the scoring result. Please try again.");
  }
  if (!parsed || !parsed.criteria) throw new Error("Scoring result was incomplete. Please try again.");
  return parsed;
}
