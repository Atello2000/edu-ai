/**
 * services/santeBank.js — banque de questions de l'Espace santé.
 *
 * Les questions sont livrées avec le code (content/sante/questions.json).
 * La relecture par un pharmacien est en base (table sante_reviews).
 * Un article (type « article ») a son titre dans `question` et son texte dans `reponse`.
 * Tout est servi sans attendre la relecture, sauf ce que le pharmacien a jeté.
 * `relu` dit si le contenu affiché est celui qu'il a gardé ou corrigé
 * (version = empreinte du contenu).
 */
const crypto = require('crypto');
const data   = require('../content/sante/questions.json');

const LETTRES = ['A', 'B', 'C', 'D', 'E'];

function versionOf(q) {
  return crypto.createHash('sha256').update(JSON.stringify(q)).digest('hex').slice(0, 16);
}

const QUESTIONS = data.questions.map(q => ({ ...q, version: versionOf(q) }));
// Recherche : sans accents ni majuscules, tous les mots doivent être présents.
const simple = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase();
const TEXTES = new Map(QUESTIONS.map(q => [q.id, simple([q.theme, q.cas, q.question, ...(q.options || [])].join(' '))]));
const motsDe = q => simple(typeof q === 'string' ? q.slice(0, 100) : '').split(/[^a-z0-9]+/).filter(m => m.length > 1);
const contient = (q, mots) => mots.every(m => TEXTES.get(q.id).includes(m));

const BY_ID     = new Map(QUESTIONS.map(q => [q.id, q]));

// « a, c » → ['A','C'] ; null si une lettre n'existe pas dans la question
function parseLettres(texte, q) {
  const brut = String(texte || '').toUpperCase().split(/[\s,;+]+/).filter(Boolean);
  const dispo = LETTRES.slice(0, q.options.length);
  if (!brut.length || brut.some(l => !dispo.includes(l))) return null;
  return [...new Set(brut)].sort();
}

function etatOf(q, review) {
  if (!review || review.version !== q.version) return 'a_relire';
  return review.verdict; // garder | corriger | jeter
}

function relu(q, review) {
  const etat = etatOf(q, review);
  return etat === 'garder' || etat === 'corriger';
}

// Jetée ou corrigée sur une ancienne version : cachée jusqu'à une nouvelle relecture,
// pour ne pas remettre en ligne une réponse que le pharmacien a refusée.
function visible(q, review) {
  return !review || review.verdict === 'garder' || relu(q, review);
}

// Applique la correction du pharmacien à la réponse affichée
function present(q, review) {
  const out = { ...q, etat: etatOf(q, review), relu: relu(q, review) };
  if (out.etat === 'corriger' && review.correction) {
    out.reponse = q.type === 'qcm' ? parseLettres(review.correction, q) : review.correction;
  }
  return out;
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

module.exports = { QUESTIONS, BY_ID, CREDIT: data.credit, motsDe, contient, parseLettres, etatOf, visible, present, shuffle };
