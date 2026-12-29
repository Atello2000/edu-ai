import { DESSINS, dessinPour } from './dessins';

/** Illustration de pharmacie, décorative. `nom` : cours ou thème ; `type` : dessin précis. */
export default function Dessin({ nom, type, fond = false, className = '' }) {
  const [couleur, svg] = DESSINS[type || dessinPour(nom)] || DESSINS.gelule;
  return (
    <span className={`dessin ${className}`} style={fond ? { background: couleur } : undefined} aria-hidden="true">
      <svg viewBox="0 0 120 90" fill="none" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: svg }} />
    </span>
  );
}

/** Écran vide : un dessin, une phrase, et une action si utile. */
export function Vide({ type, children, action }) {
  return <div className="vide"><Dessin type={type} fond /><p>{children}</p>{action}</div>;
}

const COULEURS = ['#2563eb', '#d4a94c', '#7c3aed', '#0d9488', '#e11d48'];

/** Pluie courte de gélules et de comprimés quand on réussit. */
export function Bravo() {
  return (
    <div className="bravo" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} className={i % 3 ? '' : 'rond'} style={{ left: `${(i * 37) % 100}%`, background: COULEURS[i % 5], animationDelay: `${(i % 9) * 0.09}s`, '--dx': `${((i * 53) % 90) - 45}px`, '--r': `${(i * 97) % 540}deg` }} />
      ))}
    </div>
  );
}
