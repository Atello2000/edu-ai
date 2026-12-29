/**
 * helpers.js — utilitaires partagés entre toutes les routes IA
 */
const { extractText } = require('../../services/text');

const VALID_LANGS = ['fr', 'en', 'ar'];

function langLabel(lang) {
  return { fr: 'en français', en: 'in English', ar: 'باللغة العربية' }[lang] || 'en français';
}

// Jangpharma est réservé à la pharmacie : ce cadre précède tous les prompts.
const CADRE_PHARMA = "[Cadre : Jangpharma est réservé aux étudiants et aux professionnels de la pharmacie, surtout au Sénégal et en Afrique de l'Ouest. Prends tes exemples dans la pharmacie. Appuie-toi uniquement sur le cours fourni : n'ajoute aucun fait, chiffre ou source qui n'y figure pas, et si une information manque, dis-le. N'invente jamais une posologie : si une dose n'est pas dans le cours, invite à la vérifier dans le protocole national ou la notice.]\n\n";

// À ajouter quand l'étudiant choisit librement son sujet (sans cours à l'appui).
const PERIMETRE_PHARMA = "la pharmacie (pharmacologie, thérapeutique, toxicologie, galénique, chimie du médicament, pharmacognosie, biologie médicale, officine, hôpital, industrie, réglementation…) et les matières utiles à ces études (biologie, maladies et leur traitement, chimie, physique, statistiques, santé publique, anglais médical, droit et gestion pharmaceutiques…)";

// Anciens choix d'inscription hors santé : gardés en base, ignorés dans les prompts.
const DOMAINES_HORS_SANTE = new Set(['informatique', 'droit', 'économie', 'langues', 'ingénierie', 'histoire']);

function userContext(user) {
  return CADRE_PHARMA + profil(user);
}

function profil(user) {
  if (!user?.level && !user?.domains && !user?.specialty) return '';
  const levelLabels = {
    licence:       'étudiant en Licence (Bac+3)',
    master:        'étudiant en Master (Bac+5)',
    doctorat:      'étudiant ou diplômé en doctorat',
    professionnel: 'professionnel en activité',
    autre:         'apprenant',
  };
  const level = levelLabels[user.level] || (user.level ? `niveau : ${user.level}` : '');
  let domains = [];
  try {
    const raw = user.domains;
    domains = Array.isArray(raw) ? raw : JSON.parse(raw || '[]');
  } catch {}
  const sante     = domains.filter(d => !DOMAINES_HORS_SANTE.has(d));
  const domStr    = sante.join(', ');
  // Une spécialité rattachée à un ancien domaine hors santé n'a plus de sens ici.
  const specialty = domains.length && !sante.length ? '' : (user.specialty?.trim() || '');
  if (!level && !domStr && !specialty) return '';
  const parts = [
    level,
    domStr    ? `spécialisé en ${domStr}` : '',
    specialty ? `avec une spécialité en ${specialty}` : '',
  ].filter(Boolean).join(', ');
  return `[Profil : ${parts}. Adapte ton vocabulaire, tes exemples et ton niveau d'explication en conséquence.]\n\n`;
}

async function getFileText(file) {
  if (file.text) return file.text;
  const err = new Error(`Contenu du fichier "${file.name}" indisponible. Veuillez le re-charger.`);
  err.expose = true; // message destiné à l'utilisateur — safe à renvoyer tel quel
  throw err;
}

/**
 * Message d'erreur à renvoyer au client (SSE ou JSON).
 * En production, les erreurs internes (providers IA, réseau, parsing) ne sont
 * jamais exposées telles quelles : elles fuient des détails d'infrastructure.
 * Seules les erreurs marquées `err.expose = true` passent.
 */
function clientErrorMessage(err) {
  if (err?.expose) return err.message;
  if (err?.status === 429) return 'Le service IA est temporairement saturé. Patientez un instant puis réessayez.';
  if (err?.status === 503) return 'Le service IA est temporairement indisponible. Veuillez réessayer dans quelques instants.';
  if (err?.status === 504 || err?.code === 'ETIMEDOUT' || err?.name === 'APIConnectionTimeoutError')
    return 'Le service IA a dépassé le délai de réponse. Veuillez réessayer.';
  if (process.env.NODE_ENV !== 'production') return err?.message || 'Erreur inconnue';
  return 'Une erreur est survenue pendant la génération. Veuillez réessayer.';
}

/** Extrait le premier objet JSON d'une réponse brute du modèle. */
function parseJsonResponse(raw, fallback) {
  try {
    // Strip markdown code fences (```json ... ``` or ``` ... ```)
    const stripped = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    const match = stripped.match(/\{[\s\S]*\}/);
    return JSON.parse(match ? match[0] : stripped);
  } catch { return fallback; }
}

/**
 * Configure les headers SSE, active le nodelay TCP et retourne une fonction `send`.
 * Remplace les 7 lignes de boilerplate répétées dans chaque route SSE.
 *
 * Usage : const send = sseSetup(req, res);
 */
function sseSetup(req, res) {
  req.socket?.setNoDelay(true);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  return (data) => { res.write(`data: ${JSON.stringify(data)}\n\n`); res.flush?.(); };
}

module.exports = { VALID_LANGS, langLabel, PERIMETRE_PHARMA, userContext, getFileText, parseJsonResponse, sseSetup, clientErrorMessage };
