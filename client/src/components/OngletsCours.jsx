import { useT } from '../i18n';

/** Onglets communs aux trois vues de « Mes cours ». */
export default function OngletsCours({ actif, onNavigate }) {
  const { t } = useT();
  return (
    <div className="onglets-cours">
      {[['library-panel', 'all'], ['folders-panel', 'folders'], ['history-panel', 'recent']].map(([id, cle]) => (
        <button key={id} type="button" aria-current={actif === id ? 'page' : undefined} onClick={() => onNavigate(id)}>
          {t(`app.nav.${cle}`)}
        </button>
      ))}
    </div>
  );
}
