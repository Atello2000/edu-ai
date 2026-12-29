import DashboardStats from './DashboardStats.jsx';
import Dessin from './Dessin.jsx';
import ForYouSection from './ForYouSection.jsx';
import ActivitySection from './ActivitySection.jsx';
import TopicStatsWidget from './TopicStatsWidget.jsx';
import eventBus from '../utils/eventBus';

const MOTS_DU_JOUR = [
  'dix minutes, et le dimanche est à vous', 'on commence la semaine en douceur ?', 'une question par jour, ça compte',
  'à mi-chemin, on ne lâche pas', 'encore un petit effort', 'on boucle la semaine ?', 'un quiz avant de souffler ?',
];

/**
 * DashboardPanel — « Aujourd'hui » : la révision du jour d'abord, puis reprendre,
 * les questions de pharmacie, l'ajout d'un cours et la progression.
 * Le wrapper `.panel` (visibilité) reste géré par AppPage.
 */
export default function DashboardPanel({
  greeting, user, lastSession, activityKey, santeVisible, santeThemes, onSanteSerie,
  onUpload, onContinue, onSante, onLastSession, onOpenSession, onSRSReview,
}) {
  return (
    <>
      <h1 className="jour-titre">{greeting}{user ? ` ${user.name.split(' ')[0]}` : ''}</h1>
      <p className="jour-mot">{MOTS_DU_JOUR[new Date().getDay()]}</p>
      <ForYouSection onOpenSession={onOpenSession} onUpload={onUpload} onSRSReview={onSRSReview} santeThemes={santeThemes} onSanteSerie={onSanteSerie} />
      <div className="jour-tuiles">
        {lastSession && (
          <button type="button" className="tuile or" onClick={onContinue}>
            <Dessin nom={lastSession.files?.[0]} /><strong>Reprendre</strong><span>{lastSession.files?.[0] || 'Votre dernière session'}</span>
          </button>
        )}
        {santeVisible && (
          <button type="button" className="tuile vert" onClick={onSante}>
            <Dessin type="seringue" /><strong>Questions de pharmacie</strong><span>Vérifiées, avec leurs sources, sans jeton</span>
          </button>
        )}
      </div>
      <section className="bloc">
        <div className="panel-header">
          <h2 className="bloc-titre">Où vous en êtes</h2>
          <button className="ghost-btn" onClick={() => eventBus.emit('dashboard:refresh')}>Actualiser</button>
        </div>
        <DashboardStats onLastSession={onLastSession} />
        <TopicStatsWidget />
      </section>
      <ActivitySection refreshKey={activityKey} />
    </>
  );
}
