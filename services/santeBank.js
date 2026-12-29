/**
 * services/santeBank.js — banque de questions de l'Espace santé.
 *
 * Les questions sont livrées avec le code (content/sante/questions.json).
 * La relecture par un pharmacien est en base (table sante_reviews).
 * Une question n'est servie aux étudiants que si elle a été gardée ou corrigée,
 * et si son contenu n'a pas changé depuis (version = empreinte du contenu).
 */
const crypto = require('crypto');
const data   = require('../content/sante/questions.json');

const LETTRES = ['A', 'B', 'C', 'D', 'E'];

function versionOf(q) {
  return crypto.createHash('sha256').update(JSON.stringify(q)).digest('hex').slice(0, 16);
}

const QUESTIONS = data.questions.map(q => ({ ...q, version: versionOf(q) }));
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

function visible(q, review) {
  const etat = etatOf(q, review);
  return etat === 'garder' || etat === 'corriger';
}

// Applique la correction du pharmacien à la réponse affichée
function present(q, review) {
  const out = { ...q, etat: etatOf(q, review) };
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

module.exports = { QUESTIONS, BY_ID, CREDIT: data.credit, parseLettres, etatOf, visible, present, shuffle };
