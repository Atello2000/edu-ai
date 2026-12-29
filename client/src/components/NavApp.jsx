import { useState, useEffect } from 'react';
import eventBus from '../utils/eventBus';
import { useT } from '../i18n';

const Icone = ({ children }) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

/* Panneaux regroupés sous « Mes cours » (voir OngletsCours). */
const PANNEAUX_COURS = ['library-panel', 'folders-panel', 'history-panel'];

const SECTIONS = [
  ['summary-section', 'summary'],
  ['exam-sheet-section', 'sheet'],
  ['glossary-section', 'glossary'],
  ['quiz-section', 'quiz'],
  ['flashcard-section', 'cards'],
  ['chat-section', 'chat'],
];

/**
 * NavApp — navigation de l'application : colonne à gauche sur grand écran,
 * barre en bas sur téléphone. Quand un cours est ouvert, ses outils et ce qui
 * a déjà été généré apparaissent dans « Cours ouvert ».
 */
export default function NavApp({ hasFiles, activePanel, santeVisible, onNavigate }) {
  const { t } = useT();
  const [generees, setGenerees] = useState(new Set());

  useEffect(() => eventBus.on('nav:section', id => {
    setGenerees(prev => (prev.has(id) ? prev : new Set([...prev, id])));
  }), []);

  const lien = (id, libelle, icone, actif = activePanel === id) => (
    <button key={id} type="button" className="napp-lien" aria-current={actif ? 'page' : undefined} onClick={() => onNavigate(id)}>
      {icone}<span>{libelle}</span>
    </button>
  );

  const ouvertes = SECTIONS.filter(([id]) => generees.has(id));

  return (
    <>
      <nav className="napp" aria-label={t('app.nav.main')}>
        <button type="button" className="napp-ajout" onClick={() => onNavigate('upload-section')}>
          <Icone><path d="M12 5v14M5 12h14" /></Icone><span>{t('app.nav.add')}</span>
        </button>
        {lien('dashboard-panel', t('app.nav.today'), <Icone><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></Icone>)}
        {lien('library-panel', t('app.nav.courses'), <Icone><path d="M5 4h13v16H7a2 2 0 0 1-2-2V4z" /><path d="M5 18a2 2 0 0 1 2-2h11" /></Icone>, PANNEAUX_COURS.includes(activePanel))}
        {santeVisible && lien('sante-panel', <><span className="long">{t('app.nav.health')}</span><span className="court">{t('app.nav.healthShort')}</span></>, <Icone><path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7z" /><path d="m7 10 7 7" /></Icone>)}
        {lien('stats-panel', t('app.nav.progress'), <Icone><path d="M5 20v-7M12 20V5M19 20v-10" /></Icone>)}
      </nav>
      {(hasFiles || ouvertes.length > 0) && (
        <nav className="napp-cours" aria-label={t('app.nav.open')}>
          <p>{t('app.nav.open')}</p>
          {lien('actions-section', t('app.nav.tools'), null)}
          {ouvertes.map(([id, cle]) => lien(id, t(`app.nav.${cle}`), null))}
        </nav>
      )}
    </>
  );
}
