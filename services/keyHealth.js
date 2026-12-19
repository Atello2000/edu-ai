// Diagnostic des clés API (admin uniquement) — vérifie que chaque clé
// configurée est réellement acceptée par son fournisseur.
//
// - Fournisseurs IA : une requête de 1 token de sortie par clé (coût
//   négligeable), sans cascade de fallback, pour voir la panne réelle.
// - Resend : lecture de la liste des domaines (aucun e-mail envoyé).
// - PayTech, Google OAuth : présence seulement (pas d'appel sans effet de bord).
//
// Aucune clé n'est jamais renvoyée : seulement le nom de la variable
// d'environnement et un statut.

const { OpenAI } = require('openai');
const Anthropic  = require('@anthropic-ai/sdk');

const TIMEOUT_MS = 20_000;
const PING = [{ role: 'user', content: 'ping' }];

const OPENAI_COMPAT = [
  { provider: 'groq',     label: 'Groq',          envKeys: ['GROQ_API_KEY', 'GROQ_API_KEY_1', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3'],
    baseURL: 'https://api.groq.com/openai/v1',                        model: 'llama-3.1-8b-instant' },
  { provider: 'gemini',   label: 'Gemini',        envKeys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'], firstOnly: true,
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/', model: 'gemini-2.5-flash' },
  { provider: 'mistral',  label: 'Mistral',       envKeys: ['MISTRAL_API_KEY'],
    baseURL: 'https://api.mistral.ai/v1',                             model: 'mistral-small-latest' },
  { provider: 'deepseek', label: 'DeepSeek',      envKeys: ['DEEPSEEK_API_KEY'],
    baseURL: 'https://api.deepseek.com/v1',                           model: 'deepseek-chat' },
  { provider: 'github',   label: 'GitHub Models', envKeys: ['GITHUB_TOKEN'],
    baseURL: 'https://models.github.ai/inference',                    model: 'gpt-4o-mini' },
];

const ANTHROPIC_MODEL = 'claude-haiku-4-5-20251001';

// Statut lisible à partir d'une erreur SDK / HTTP.
function classifyError(err) {
  const status = err?.status ?? err?.statusCode ?? null;
  if (status === 401 || status === 403) return { status: 'invalid',   httpStatus: status };
  if (status === 429)                   return { status: 'quota',     httpStatus: status };
  if (status === 402)                   return { status: 'no_credit', httpStatus: status };
  if (status === 400 || status === 404) return { status: 'model_error', httpStatus: status };
  if (status && status >= 500)          return { status: 'provider_down', httpStatus: status };
  if (/timeout|timed out/i.test(err?.message || '')) return { status: 'timeout', httpStatus: null };
  return { status: 'error', httpStatus: status };
}

// Message d'erreur court, sans rien qui ressemble à une clé.
function safeMessage(err) {
  return String(err?.error?.message || err?.message || 'Erreur inconnue')
    .replace(/(sk|gsk|ghp|github_pat|re|AIza)[-_A-Za-z0-9]{8,}/g, '[masqué]')
    .slice(0, 200);
}

async function timed(fn) {
  const start = Date.now();
  try {
    await fn();
    return { status: 'ok', ms: Date.now() - start };
  } catch (err) {
    return { ...classifyError(err), ms: Date.now() - start, message: safeMessage(err) };
  }
}

function presentKeys(def, env) {
  const keys = def.envKeys.filter(k => env[k]);
  return def.firstOnly ? keys.slice(0, 1) : keys;
}

async function checkOpenAICompat(def, env, deps) {
  const keys = presentKeys(def, env);
  if (!keys.length) return [{ provider: def.provider, label: def.label, envKey: def.envKeys[0], status: 'not_configured' }];
  return Promise.all(keys.map(async envKey => {
    const client = new deps.OpenAI({ apiKey: env[envKey], baseURL: def.baseURL, maxRetries: 0, timeout: TIMEOUT_MS });
    const r = await timed(() => client.chat.completions.create({ model: def.model, max_tokens: 1, messages: PING }));
    return { provider: def.provider, label: def.label, envKey, model: def.model, ...r };
  }));
}

async function checkAnthropic(env, deps) {
  if (!env.ANTHROPIC_API_KEY) return { provider: 'anthropic', label: 'Anthropic', envKey: 'ANTHROPIC_API_KEY', status: 'not_configured' };
  const client = new deps.Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: TIMEOUT_MS });
  const r = await timed(() => client.messages.create({ model: ANTHROPIC_MODEL, max_tokens: 1, messages: PING }));
  return { provider: 'anthropic', label: 'Anthropic', envKey: 'ANTHROPIC_API_KEY', model: ANTHROPIC_MODEL, ...r };
}

async function checkResend(env, deps) {
  const base = { provider: 'resend', label: 'Resend (e-mails)', envKey: 'RESEND_API_KEY' };
  if (!env.RESEND_API_KEY) return { ...base, status: 'not_configured' };
  const start = Date.now();
  try {
    const res = await deps.fetch('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const ms = Date.now() - start;
    if (res.ok) return { ...base, status: 'ok', ms };
    const body = await res.json().catch(() => ({}));
    // Clé « envoi seulement » : valide, mais ne peut pas lire les domaines.
    if (res.status === 401 && body?.name === 'restricted_api_key') {
      return { ...base, status: 'ok', ms, note: 'Clé limitée à l\'envoi (normal).' };
    }
    return { ...base, ...classifyError({ status: res.status }), ms, message: safeMessage({ message: body?.message || `HTTP ${res.status}` }) };
  } catch (err) {
    return { ...base, ...classifyError(err), ms: Date.now() - start, message: safeMessage(err) };
  }
}

function presenceOnly(provider, label, envKeys, env, note) {
  const missing = envKeys.filter(k => !env[k]);
  return {
    provider, label, envKey: envKeys.join(' + '),
    status: missing.length ? 'not_configured' : 'configured',
    ...(missing.length ? { missing } : {}),
    note,
  };
}

async function runKeyHealth({ env = process.env, deps = {} } = {}) {
  const d = { OpenAI, Anthropic, fetch: globalThis.fetch, ...deps };
  const [compat, anthropic, resend] = await Promise.all([
    Promise.all(OPENAI_COMPAT.map(def => checkOpenAICompat(def, env, d))).then(r => r.flat()),
    checkAnthropic(env, d),
    checkResend(env, d),
  ]);
  const results = [
    ...compat,
    anthropic,
    resend,
    presenceOnly('paytech', 'PayTech', ['PAYTECH_API_KEY', 'PAYTECH_API_SECRET'], env,
      'Présence seulement : aucun appel, pour ne pas créer de paiement.'),
    presenceOnly('google_oauth', 'Google (connexion)', ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'], env,
      'Présence seulement : la connexion Google se teste en se connectant.'),
  ];
  const failing = results.filter(r => !['ok', 'configured', 'not_configured'].includes(r.status));
  return { checkedAt: new Date().toISOString(), allOk: failing.length === 0, results };
}

module.exports = { runKeyHealth, classifyError, safeMessage };
