/* Illustrations de pharmacie (viewBox 0 0 120 90), une par famille de cours.
   Contenu fixe écrit ici : aucun texte venant d'un cours n'y entre. */
export const DESSINS = {
  gelule: ['#e4dafc', '<g transform="rotate(-28 60 46)"><rect x="18" y="33" width="84" height="34" rx="17" fill="#5b21b6"/><rect x="18" y="28" width="84" height="34" rx="17" fill="#fff"/><path d="M60 28h25a17 17 0 0 1 0 34H60z" fill="#7c3aed"/><path d="M31 37h17" stroke="#e4dafc" stroke-width="5"/><path d="M69 37h15" stroke="#fff" stroke-width="5" opacity=".55"/></g><circle cx="22" cy="74" r="9" fill="#f1cf7a"/><path d="M17 74h10" stroke="#94701f" stroke-width="2.5"/><circle cx="100" cy="16" r="6" fill="#f472a0"/>'],
  mortier: ['#f5e6bf', '<path d="M84 8 66 40" stroke="#94701f" stroke-width="13"/><path d="M82 7 65 38" stroke="#fff" stroke-width="8"/><path d="M22 38h76c0 22-10 34-24 36H46C32 72 22 60 22 38z" fill="#94701f"/><path d="M22 34h76c0 21-10 33-24 35H46C32 67 22 55 22 34z" fill="#fff"/><rect x="17" y="30" width="86" height="10" rx="5" fill="#d4a94c"/><path d="M42 69h36l4 10H38z" fill="#d4a94c"/><path d="M33 48c2 6 5 10 9 12" stroke="#f1cf7a" stroke-width="4"/>'],
  moustique: ['#ffd9c2', '<ellipse cx="42" cy="28" rx="25" ry="9" transform="rotate(28 42 28)" fill="#fff"/><ellipse cx="80" cy="27" rx="25" ry="9" transform="rotate(-30 80 27)" fill="#fff"/><path d="M50 50 30 58l-6 20M56 56 46 68l2 16M70 50l20 8 6 20M66 56l9 12-2 16" stroke="#7c2d12" stroke-width="3"/><ellipse cx="60" cy="58" rx="9" ry="22" fill="#c2410c"/><path d="M52 56h16M52 64h16M55 72h10" stroke="#ffd9c2" stroke-width="3"/><circle cx="60" cy="32" r="10" fill="#7c2d12"/><circle cx="56" cy="30" r="3" fill="#fff"/><circle cx="64" cy="30" r="3" fill="#fff"/><path d="M60 23V7" stroke="#7c2d12" stroke-width="3"/>'],
  sang: ['#fbd9e0', '<path d="M60 8c14 20 26 32 26 47a26 26 0 0 1-52 0C34 40 46 28 60 8z" fill="#860d2b"/><path d="M60 5c14 20 26 31 26 46a26 26 0 0 1-52 0C34 36 46 25 60 5z" fill="#e11d48"/><path d="M45 52a15 15 0 0 0 10 14" stroke="#fff" stroke-width="5" opacity=".75"/><ellipse cx="100" cy="68" rx="11" ry="8" fill="#e11d48"/><ellipse cx="100" cy="68" rx="5" ry="3" fill="#fbd9e0"/><ellipse cx="20" cy="26" rx="10" ry="7" fill="#e11d48"/><ellipse cx="20" cy="26" rx="4.500" ry="2.500" fill="#fbd9e0"/>'],
  coeur: ['#fbd9e0', '<path d="M60 82C30 62 18 48 18 32a20 20 0 0 1 42-9 20 20 0 0 1 42 9c0 16-12 30-42 50z" fill="#860d2b"/><path d="M60 77C30 57 18 44 18 28a20 20 0 0 1 42-8 20 20 0 0 1 42 8c0 16-12 29-42 49z" fill="#e11d48"/><path d="M22 42h22l6-13 11 27 8-18 4 4h25" stroke="#fff" stroke-width="5"/>'],
  microbe: ['#cfeae6', '<path d="M60 10v12M60 68v12M25 45h12M83 45h12M35 20l9 9M76 61l9 9M85 20l-9 9M44 61l-9 9" stroke="#0a4f49" stroke-width="5"/><g fill="#0d9488"><circle cx="60" cy="9" r="5"/><circle cx="60" cy="81" r="5"/><circle cx="24" cy="45" r="5"/><circle cx="96" cy="45" r="5"/><circle cx="34" cy="19" r="5"/><circle cx="86" cy="71" r="5"/><circle cx="86" cy="19" r="5"/><circle cx="34" cy="71" r="5"/></g><circle cx="60" cy="47" r="26" fill="#0a4f49"/><circle cx="60" cy="44" r="26" fill="#0d9488"/><circle cx="51" cy="37" r="6" fill="#cfeae6"/><circle cx="69" cy="48" r="8" fill="#f1cf7a"/><circle cx="53" cy="55" r="4" fill="#cfeae6"/>'],
  fiole: ['#d3dffb', '<path d="M50 10v24L26 70c-4 7 0 14 8 14h52c8 0 12-7 8-14L70 34V10z" fill="#1742a8"/><path d="M50 8v24L26 67c-4 7 0 13 8 13h52c8 0 12-6 8-13L70 32V8z" fill="#fff"/><path d="M39 49h42l12 19c4 7 0 11-7 11H34c-7 0-11-4-7-11z" fill="#2563eb"/><rect x="44" y="4" width="32" height="8" rx="4" fill="#1742a8"/><circle cx="50" cy="66" r="5" fill="#d3dffb"/><circle cx="66" cy="59" r="3.500" fill="#d3dffb"/><circle cx="74" cy="70" r="4" fill="#f1cf7a"/><circle cx="96" cy="26" r="5" fill="#2563eb"/>'],
  plante: ['#d9ecc9', '<path d="M60 84V38" stroke="#3f6212" stroke-width="5"/><path d="M60 62C36 64 22 52 20 32c22-2 38 8 40 30z" fill="#65a30d"/><path d="M60 50c0-24 14-38 38-40 2 24-12 40-38 40z" fill="#4d7c0f"/><path d="M28 39c12 4 22 11 30 21M91 17C80 24 70 34 62 47" stroke="#d9ecc9" stroke-width="3"/><circle cx="60" cy="24" r="7" fill="#f1cf7a"/>'],
  plaquette: ['#d3dffb', '<g transform="rotate(-10 60 45)"><rect x="18" y="19" width="84" height="58" rx="9" fill="#1742a8"/><rect x="18" y="14" width="84" height="58" rx="9" fill="#a9c0f7"/><g fill="#fff"><circle cx="37" cy="31" r="9"/><circle cx="60" cy="31" r="9"/><circle cx="37" cy="55" r="9"/><circle cx="83" cy="55" r="9"/></g><circle cx="83" cy="31" r="9" fill="#d4a94c"/><circle cx="60" cy="55" r="9" fill="none" stroke="#1742a8" stroke-width="2.500" stroke-dasharray="4 5"/></g>'],
  seringue: ['#cfeae6', '<g transform="rotate(-38 60 45)"><path d="M100 45h18" stroke="#0a4f49" stroke-width="3"/><rect x="28" y="33" width="64" height="26" rx="6" fill="#0a4f49"/><rect x="28" y="30" width="64" height="26" rx="6" fill="#fff"/><path d="M56 30h30a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H56z" fill="#0d9488"/><path d="M42 30v8M52 30v8M64 30v8M76 30v8" stroke="#0a4f49" stroke-width="2.500"/><rect x="92" y="38" width="9" height="10" fill="#d4a94c"/><path d="M28 43H8M8 32v22" stroke="#0a4f49" stroke-width="6"/></g>'],
  cellule: ['#cfeae6', '<path d="M22 50c-4-22 14-38 38-38s46 12 42 38c-3 22-20 32-44 32S25 70 22 50z" fill="#0a4f49"/><path d="M22 46c-4-22 14-38 38-38s46 12 42 38c-3 22-20 32-44 32S25 66 22 46z" fill="#fff"/><circle cx="56" cy="42" r="17" fill="#0d9488"/><circle cx="61" cy="38" r="6" fill="#0a4f49"/><rect x="77" y="26" width="17" height="10" rx="5" fill="#d4a94c"/><rect x="34" y="64" width="19" height="9" rx="4" fill="#d4a94c"/><path d="M80 48q8 3 12-1M77 56q8 3 12-1" stroke="#0d9488" stroke-width="4"/>'],
  adn: ['#e4dafc', '<path d="M32 24h30M38 33h44M56 57h28M38 66h44" stroke="#d4a94c" stroke-width="5"/><path d="M88 8C88 34 32 56 32 82" stroke="#7c3aed" stroke-width="8"/><path d="M32 8c0 26 56 48 56 74" stroke="#5b21b6" stroke-width="8"/>'],
};
for (const k of Object.keys(DESSINS)) DESSINS[k][1] = DESSINS[k][1].replaceAll('.500', '.5');

const MOTS = [
  ['moustique', /palud|parasit|malaria|moustiqu|dengue|vecteur|tropical|animale|zoolog/],
  ['sang', /h[eé]mato|sang|dr[eé]pano|thalass|coagul|an[eé]mi/],
  ['coeur', /cardi|secour|c[oœ]e?ur|hta|hypertens|tension|anatom|physiolog/],
  ['adn', /g[eé]n[eé]ti|adn|chromosom|mol[eé]culaire/],
  ['cellule', /cellul|histo|embryo|cytolog|cancer/],
  ['microbe', /microb|bact[eé]r|infect|tubercul|vih|virus|virol|h[eé]patit|antibio|immun|mycolog|champign/],
  ['mortier', /gal[eé]n|forme|pr[eé]parat|officin|formul|dermo|cosm[eé]t/],
  ['plante', /botan|v[eé]g[eé]tal|plante|phyto|pharmacogn|nature|nutri|aliment/],
  ['seringue', /diab|insul|endocri|vaccin|inject|h[oô]pital|sant[eé] publique/],
  ['fiole', /chim|analy|biophys|toxic|intox|dosage|calcul|labo|statisti|\beau\b/],
  ['plaquette', /nerv|neuro|douleur|inflam|psych|respir|digest|estomac|migrain|patholog|femme|contracep/],
  ['gelule', /pharmac|m[eé]dic|thyro|diarrh|sujet [aâ]g[eé]/],
];

/** Choisit le dessin d'après le nom du cours ; toujours le même pour un même nom. */
export function dessinPour(nom = '') {
  const n = nom.toLowerCase();
  const trouve = MOTS.find(([, r]) => r.test(n));
  if (trouve) return trouve[0];
  const cles = Object.keys(DESSINS).slice(0, 10); // les dix premiers : les noms déjà tirés gardent leur dessin
  let h = 0;
  for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return cles[h % cles.length];
}
