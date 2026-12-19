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

// Modèles réellement appelés par l'app (garder en phase avec services/ai.js
// et services/aiConfig.js). La 1re entrée sert à tester chaque clé ; les
// suivantes ne sont testées qu'avec la première clé.
const OPENAI_COMPAT = [
  { provider: 'groq',     label: 'Groq',          envKeys: ['GROQ_API_KEY', 'GROQ_API_KEY_1', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3'],
    baseURL: 'https://api.groq.com/openai/v1',
    models: [
      { id: 'openai/gpt-oss-120b', usedFor: 'actions standard et secours' },
      { id: 'openai/gpt-oss-20b',  usedFor: 'génération rapide (aiCompleteFast : sujets, fiche d\'examen)' },
    ] },
  { provider: 'gemini',   label: 'Gemini',        envKeys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'], firstOnly: true,
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    models: [
      { id: 'gemini-2.5-flash', usedFor: '1er choix des actions, très longs cours, OCR, images de documents (retiré le 01/12/2026, redirigé par Google)' },
      // Candidats de remplacement (stables et gratuits d'après la doc Google,
      // 19/12/2026) : testés ici avant de basculer l'app dessus.
      // 3.8 Flash et Helium dépassaient 20 s le 19/12/2026 : modèles qui
      // réfléchissent → réflexion au minimum et délai plus long.
      { id: 'gemini-3.8-flash',      usedFor: 'candidat : remplaçant principal (images, 1M tokens)',
        extra: { reasoning_effort: 'low' }, timeoutMs: 45_000 },
      { id: 'gemini-3.5-flash-lite', usedFor: 'candidat : remplaçant léger (cible de la redirection Google)' },
      { id: 'gemini-helium',         usedFor: 'candidat : alternative recommandée par Google',
        extra: { reasoning_effort: 'low' }, timeoutMs: 45_000 },
    ] },
  { provider: 'mistral',  label: 'Mistral',       envKeys: ['MISTRAL_API_KEY'],
    baseURL: 'https://api.mistral.ai/v1',
    models: [{ id: 'mistral-small-latest', usedFor: 'config par défaut et dernier secours' }] },
  { provider: 'deepseek', label: 'DeepSeek',      envKeys: ['DEEPSEEK_API_KEY'],
    baseURL: 'https://api.deepseek.com/v1',
    models: [{ id: 'deepseek-flash', usedFor: 'seulement si choisi en admin' }] },
  // 3e secours gratuit. URL propre au compte ; modèle surchargeable par
  // CLOUDFLARE_MODEL (même défaut que services/ai.js).
  { provider: 'cloudflare', label: 'Cloudflare Workers AI', envKeys: ['CLOUDFLARE_API_TOKEN'],
    alsoRequires: ['CLOUDFLARE_ACCOUNT_ID'],
    baseURLFor: env => `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`,
    modelsFor: env => [{ id: env.CLOUDFLARE_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast', usedFor: '3e secours (après Gemini et Groq)' }] },
];

const ANTHROPIC_MODELS = [{ id: 'claude-haiku-4-5-20251001', usedFor: 'images dans le chat (aucun secours)' }];

// Ajoute le modèle choisi dans la page admin s'il n'est pas déjà testé.
function withAdminModel(provider, models, adminConfig) {
  if (!adminConfig || adminConfig.provider !== provider || !adminConfig.model) return models;
  if (models.some(m => m.id === adminConfig.model)) {
    return models.map(m => m.id === adminConfig.model ? { ...m, usedFor: `${m.usedFor} · choix admin` } : m);
  }
  return [...models, { id: adminConfig.model, usedFor: 'choix admin' }];
}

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

// Un appel « réussi » ne suffit pas : un service fermé peut répondre 200 avec
// un simple texte (« OK »), que le SDK renvoie sans lever d'erreur. On exige
// la forme d'une vraie réponse de modèle. Le texte lui-même peut être vide
// (1 token, ou modèle qui raisonne d'abord) : seule la forme compte.
function isChatCompletion(r) {
  return !!r && typeof r === 'object' && Array.isArray(r.choices) && r.choices.length > 0
    && !!r.choices[0] && typeof r.choices[0] === 'object';
}

function isAnthropicMessage(r) {
  return !!r && typeof r === 'object' && r.type === 'message' && Array.isArray(r.content);
}

function describeBody(r) {
  if (typeof r === 'string') return `réponse texte au lieu de JSON : « ${r.trim().slice(0, 40)} »`;
  if (r && typeof r === 'object') return `réponse JSON inattendue (clés : ${Object.keys(r).slice(0, 5).join(', ') || 'aucune'})`;
  return `réponse vide (${typeof r})`;
}

async function timed(fn, isValid) {
  const start = Date.now();
  try {
    const r = await fn();
    const ms = Date.now() - start;
    if (isValid && !isValid(r)) {
      return { status: 'bad_response', ms, message: safeMessage({ message: describeBody(r) }) };
    }
    return { status: 'ok', ms };
  } catch (err) {
    return { ...classifyError(err), ms: Date.now() - start, message: safeMessage(err) };
  }
}

function presentKeys(def, env) {
  const keys = def.envKeys.filter(k => env[k]);
  return def.firstOnly ? keys.slice(0, 1) : keys;
}

// Une ligne par (clé, modèle) : chaque clé avec le 1er modèle, puis les
// autres modèles avec la 1re clé seulement (inutile de payer N×M requêtes).
function plan(keys, models) {
  return [
    ...keys.map(envKey => ({ envKey, model: models[0] })),
    ...models.slice(1).map(model => ({ envKey: keys[0], model })),
  ];
}

async function checkOpenAICompat(def, env, deps, adminConfig) {
  const keys = presentKeys(def, env);
  const base = { provider: def.provider, label: def.label };
  if (!keys.length) return [{ ...base, envKey: def.envKeys[0], status: 'not_configured' }];
  const missing = (def.alsoRequires || []).filter(k => !env[k]);
  if (missing.length) return [{ ...base, envKey: def.envKeys[0], status: 'not_configured', missing }];
  const baseURL = def.baseURLFor ? def.baseURLFor(env) : def.baseURL;
  const models = withAdminModel(def.provider, def.modelsFor ? def.modelsFor(env) : def.models, adminConfig);
  return Promise.all(plan(keys, models).map(async ({ envKey, model }) => {
    const client = new deps.OpenAI({ apiKey: env[envKey], baseURL, maxRetries: 0, timeout: model.timeoutMs || TIMEOUT_MS });
    const body = { model: model.id, max_tokens: 1, messages: PING, ...(model.extra || {}) };
    const r = await timed(() => client.chat.completions.create(body), isChatCompletion);
    return { ...base, envKey, model: model.id, usedFor: model.usedFor, ...r };
  }));
}

async function checkAnthropic(env, deps, adminConfig) {
  const base = { provider: 'anthropic', label: 'Anthropic', envKey: 'ANTHROPIC_API_KEY' };
  const models = withAdminModel('anthropic', ANTHROPIC_MODELS, adminConfig);
  if (!env.ANTHROPIC_API_KEY) return [{ ...base, status: 'not_configured', usedFor: models.map(m => m.usedFor).join(' ; ') }];
  const client = new deps.Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: TIMEOUT_MS });
  return Promise.all(models.map(async model => {
    const r = await timed(() => client.messages.create({ model: model.id, max_tokens: 1, messages: PING }), isAnthropicMessage);
    return { ...base, model: model.id, usedFor: model.usedFor, ...r };
  }));
}

// Liste gratuite des modèles qu'une clé peut appeler (aucun token consommé).
const MAX_MODELS = 200;

async function listModels(def, env, deps) {
  const keys = presentKeys(def, env);
  if (!keys.length) return null;
  const envKey = keys[0];
  if ((def.alsoRequires || []).some(k => !env[k])) return null;
  try {
    let ids = [];
    if (def.provider === 'cloudflare') {
      // Pas de /models compatible OpenAI : catalogue Cloudflare (génération de texte).
      const url = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/models/search?task=Text%20Generation&per_page=${MAX_MODELS}`;
      const res = await deps.fetch(url, {
        headers: { Authorization: `Bearer ${env[envKey]}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
      const body = await res.json().catch(() => { throw new Error('Catalogue Cloudflare illisible (réponse non JSON)'); });
      ids = (body?.result || []).map(m => m.name).filter(Boolean);
    } else {
      const client = new deps.OpenAI({ apiKey: env[envKey], baseURL: def.baseURL, maxRetries: 0, timeout: TIMEOUT_MS });
      for await (const m of client.models.list()) {
        if (m?.id) ids.push(m.id);
        if (ids.length >= MAX_MODELS) break;
      }
    }
    ids = [...new Set(ids.map(id => String(id).replace(/^models\//, '')))].sort();
    return { envKey, count: ids.length, models: ids };
  } catch (err) {
    return { envKey, ...classifyError(err), message: safeMessage(err) };
  }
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

async function runKeyHealth({ env = process.env, deps = {}, adminConfig = null } = {}) {
  const d = { OpenAI, Anthropic, fetch: globalThis.fetch, ...deps };
  const [compat, anthropic, resend, lists] = await Promise.all([
    Promise.all(OPENAI_COMPAT.map(def => checkOpenAICompat(def, env, d, adminConfig))).then(r => r.flat()),
    checkAnthropic(env, d, adminConfig),
    checkResend(env, d),
    Promise.all(OPENAI_COMPAT.map(async def => [def.provider, await listModels(def, env, d)])),
  ]);
  const availableModels = Object.fromEntries(lists.filter(([, v]) => v));
  const results = [
    ...compat,
    ...anthropic,
    resend,
    presenceOnly('paytech', 'PayTech', ['PAYTECH_API_KEY', 'PAYTECH_API_SECRET'], env,
      'Présence seulement : aucun appel, pour ne pas créer de paiement.'),
    presenceOnly('google_oauth', 'Google (connexion)', ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'], env,
      'Présence seulement : la connexion Google se teste en se connectant.'),
  ];
  const failing = results.filter(r => !['ok', 'configured', 'not_configured'].includes(r.status));
  return {
    checkedAt: new Date().toISOString(),
    allOk: failing.length === 0,
    adminConfig: adminConfig ? { provider: adminConfig.provider, model: adminConfig.model } : null,
    results,
    availableModels,
  };
}

module.exports = { runKeyHealth, classifyError, safeMessage };
