/**
 * services/santeParcours.js — parcours par niveau des questions de pharmacie.
 *
 * Chaque matière d'un niveau est une suite d'étapes d'environ 10 questions.
 * 70 % de bonnes réponses ouvrent l'étape suivante.
 *
 * Le niveau des anciennes questions est déduit ici et non écrit dans la banque :
 * y ajouter un champ changerait leur version et ferait perdre la relecture du pharmacien.
 * Il suit l'année où la matière est enseignée dans les cours de pharmacie de Dakar.
 */
const bank = require('./santeBank');

const TAILLE = 10;
const RESTE_MIN = 4; // un reste plus petit rejoint l'étape précédente
const SEUIL = 0.7;

const NIVEAUX = [
  { id: 'L1', nom: 'L1' },
  { id: 'L2', nom: 'L2' },
  { id: 'L3', nom: 'L3' },
  { id: 'M1', nom: 'M1' },
  { id: 'M2', nom: 'M2' },
  { id: 'pro', nom: 'Professionnel' },
];

// Matières utiles au comptoir : elles forment aussi le parcours des professionnels.
const PRO = new Set([
  "Conseils à l'officine", 'Réglementation sénégalaise', 'Calculs de dose', 'Intoxications', 'Coagulation',
  'Diabète', 'HTA et cœur', 'Respiratoire', 'Allergie', 'Migraine', 'Estomac', 'Paludisme', 'Infections et antibiotiques',
  'Pharmacovigilance', "Gestion de l'officine",
]);

const PAR_THEME = {
  Parasites: 'L2', Paludisme: 'L2',        // parasitologie
  'Drépanocytose et thalassémies': 'M1', 'Infections et antibiotiques': 'M1', // hématologie, pharmacothérapeutique
  'Pharmacocinétique': 'M2', 'Calculs de dose': 'M2', // pharmacocinétique, pharmacie clinique
};

// Sans niveau écrit : l'année de la matière, puis M2 pour un cas clinique et M1 pour le reste.
function niveauDe(q) {
  return q.niveau || PAR_THEME[q.theme] || (q.cas ? 'M2' : 'M1');
}

function decouper(liste) {
  const etapes = [];
  for (let i = 0; i < liste.length; i += TAILLE) etapes.push(liste.slice(i, i + TAILLE));
  if (etapes.length > 1 && etapes.at(-1).length < RESTE_MIN) etapes.at(-2).push(...etapes.pop());
  return etapes;
}

// Découpage fixe, fait sur toute la banque : jeter une question ne décale pas les étapes.
const PARCOURS = new Map(NIVEAUX.map(n => [n.id, new Map()]));
for (const q of bank.QUESTIONS) {
  if (q.type === 'article') continue;
  for (const id of [niveauDe(q), ...(PRO.has(q.theme) ? ['pro'] : [])]) {
    const themes = PARCOURS.get(id);
    if (!themes.has(q.theme)) themes.set(q.theme, []);
    themes.get(q.theme).push(q);
  }
}
for (const themes of PARCOURS.values())
  for (const [theme, liste] of themes) themes.set(theme, decouper(liste));

const cleDe = (niveau, theme, n) => `${niveau}|${theme}|${n}`;
const seuilDe = total => Math.ceil(total * SEUIL - 1e-9);

function visibles(liste, reviews) {
  return liste.filter(q => bank.visible(q, reviews.get(q.id)));
}

/** Étapes d'une matière avec leur état. `progres` : Map clé → { meilleur, total, reussie }. */
function etapesDe(niveau, theme, reviews, progres) {
  let ouverte = true;
  const out = [];
  (PARCOURS.get(niveau)?.get(theme) || []).forEach((liste, i) => {
    const total = visibles(liste, reviews).length;
    if (!total) return; // étape vidée par la relecture : on passe à la suivante
    const p = progres.get(cleDe(niveau, theme, i + 1));
    const reussie = !!p?.reussie;
    out.push({ n: i + 1, total, seuil: seuilDe(total), meilleur: p ? p.meilleur : null, surTotal: p ? p.total : null, reussie, ouverte: ouverte || reussie });
    ouverte = reussie;
  });
  return out;
}

/** Réponse juste ? Lettres pour un QCM, `true` (« Je savais ») pour une carte. */
function juste(q, reponse) {
  if (q.type !== 'qcm') return reponse === true;
  return Array.isArray(reponse) && new Set(reponse).size === q.reponse.length && q.reponse.every(l => reponse.includes(l));
}

module.exports = { NIVEAUX, PARCOURS, TAILLE, niveauDe, cleDe, seuilDe, visibles, etapesDe, juste };
