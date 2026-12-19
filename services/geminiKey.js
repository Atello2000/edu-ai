// Modèle Gemini utilisé partout (actions, longs cours, OCR, images).
// gemini-2.5-flash est retiré depuis le 01/12/2026 et seulement redirigé par
// Google vers 3.5 Flash-Lite : on l'appelle directement (vérifié avec
// /api/admin/key-health le 19/12/2026).
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_GENERATE_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
}

function hasGeminiApiKey() {
  return !!getGeminiApiKey();
}

let cooldownUntil = 0;
const DEFAULT_COOLDOWN_MS = 60_000;

function isGeminiCoolingDown() {
  return Date.now() < cooldownUntil;
}

function getGeminiCooldownMs() {
  return Math.max(0, cooldownUntil - Date.now());
}

function markGeminiRateLimited(ms = DEFAULT_COOLDOWN_MS) {
  cooldownUntil = Math.max(cooldownUntil, Date.now() + ms);
}

function hasUsableGeminiApiKey() {
  return hasGeminiApiKey() && !isGeminiCoolingDown();
}

module.exports = {
  GEMINI_MODEL,
  GEMINI_GENERATE_URL,
  getGeminiApiKey,
  hasGeminiApiKey,
  hasUsableGeminiApiKey,
  isGeminiCoolingDown,
  getGeminiCooldownMs,
  markGeminiRateLimited,
};
