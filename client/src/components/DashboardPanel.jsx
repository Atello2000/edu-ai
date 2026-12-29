import DashboardStats from './DashboardStats.jsx';
import ForYouSection from './ForYouSection.jsx';
import ActivitySection from './ActivitySection.jsx';
import TopicStatsWidget from './TopicStatsWidget.jsx';
import eventBus from '../utils/eventBus';

/**
 * DashboardPanel — « Aujourd'hui » : la révision du jour d'abord, puis reprendre,
 * l'Espace santé, l'ajout d'un cours et la progression.
 * Le wrapper `.panel` (visibilité) reste géré par AppPage.
 */
export default function DashboardPanel({
  greeting, user, lastSession, activityKey, santeVisible,
  onUpload, onContinue, onSante, onLastSession, onActivity, onSRSReview,
}) {
  return (
    <>
      <h1 className="jour-titre">{greeting}{user ? ` ${user.name.split(' ')[0]}` : ''}</h1>
      <ForYouSection onActivity={onActivity} onUpload={onUpload} onSRSReview={onSRSReview} />
      <div className="jour-tuiles">
        {lastSession && (
          <button type="button" className="tuile or" onClick={onContinue}>
            <strong>Reprendre</strong><span>{lastSession.files?.[0] || 'Votre dernière session'}</span>
          </button>
        )}
        {santeVisible && (
          <button type="button" className="tuile vert" onClick={onSante}>
            <strong>Espace santé</strong><span>Questions de pharmacie avec leurs sources</span>
          </button>
        )}
        <button type="button" className="tuile violet" onClick={onUpload}>
          <strong>Ajouter un cours</strong><span>PDF, PowerPoint ou Word</span>
        </button>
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
