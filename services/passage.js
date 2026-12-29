/**
 * services/passage.js — vérifie les passages cités par l'IA.
 *
 * L'IA doit recopier l'extrait du document qui justifie chaque question ou carte.
 * On retrouve cet extrait dans le texte réel et on renvoie le texte du document,
 * jamais celui de l'IA : une citation introuvable est refusée.
 */
const MIN_MOTS = 4;
const MAX_CARACTERES = 320;
const BORD = 4; // mots de début et de fin comparés quand la copie n'est pas parfaite

const CONSIGNE = 'le passage du cours qui justifie la réponse, recopié mot pour mot (8 à 30 mots, sans "...")';

const simple = t => t.normalize('NFD').replace(/[\u0300-\u036f]|-\s+/g, '').toLowerCase();

// Un mot coupé par un tiret en fin de ligne (fréquent dans les PDF) compte pour un seul.
function motsDe(texte) {
  return [...String(texte || '').matchAll(/[\p{L}\p{N}]+(?:-[ \t]*\r?\n\s*\p{L}+)*/gu)]
    .map(m => ({ mot: simple(m[0]), debut: m.index, fin: m.index + m[0].length }));
}

function position(foin, aiguille, depuis = 0, limite = foin.length) {
  for (let i = depuis; i + aiguille.length <= limite; i++) {
    if (aiguille.every((m, k) => foin[i + k].mot === m.mot)) return i;
  }
  return -1;
}

/** Renvoie l'extrait tel qu'il figure dans `mots`/`texte`, ou null s'il n'y est pas. */
function retrouver(citation, texte, mots = motsDe(texte)) {
  const cite = motsDe(citation);
  if (cite.length < MIN_MOTS) return null;
  let debut = position(mots, cite);
  let fin = debut + cite.length - 1;
  if (debut === -1) {
    // Copie imparfaite (un mot changé ou oublié) : début et fin doivent être exacts et proches.
    if (cite.length < BORD * 2) return null;
    debut = position(mots, cite.slice(0, BORD));
    if (debut === -1) return null;
    const queue = position(mots, cite.slice(-BORD), debut + BORD, Math.min(mots.length, debut + cite.length + 6));
    if (queue === -1) return null;
    fin = queue + BORD - 1;
  }
  const extrait = texte.slice(mots[debut].debut, mots[fin].fin).replace(/(\p{L})-[ \t]*\r?\n\s*(?=\p{L})/gu, '$1').replace(/\s+/g, ' ').trim();
  return extrait.length > MAX_CARACTERES ? `${extrait.slice(0, MAX_CARACTERES).replace(/\s+\S*$/, '')}…` : extrait;
}

/** Garde les éléments dont `passage` existe dans le cours et y attache leur source. */
function avecSource(elements, texte, fichier) {
  const mots = motsDe(texte);
  return (Array.isArray(elements) ? elements : []).flatMap(e => {
    const passage = retrouver(e?.passage, texte, mots);
    return passage ? [{ ...e, passage, sourceName: fichier }] : [];
  });
}

module.exports = { CONSIGNE, retrouver, avecSource };
