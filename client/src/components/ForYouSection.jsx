import { useState, useEffect, useRef, useMemo } from 'react';
import { apiFetch } from '../utils/apiFetch';
import eventBus from '../utils/eventBus';
import { useAuth } from '../hooks/useAuth';
import Dessin, { Vide } from './Dessin.jsx';
import './ForYouSection.css';

const IconCards  = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="6" width="20" height="14" rx="2"/><path d="M16 2H8a2 2 0 0 0-2 2v2h12V4a2 2 0 0 0-2-2z"/></svg>;
const IconQuiz   = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><circle cx="12" cy="17" r=".5" fill="currentColor"/></svg>;
const IconSearch = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>;

const HISTORY_KEY   = 'jangalai-sessions';
const SRS_KEY       = 'jangalai-srs';
const EXAM_DATE_KEY = 'jangalai-exam-date';

// Un thème de la banque est proposé à l'accueil dès ce nombre de questions validées.
const MIN_VALIDEES = 5;

function cleanName(fileName) {
  return fileName
    .replace(/\.[^.]+$/, '')       // supprimer extension
    .replace(/[_-]+/g, ' ')        // _ et - → espace
    .replace(/\s+/g, ' ')
    .trim();
}

function timeAgo(ts) {
  const h = (Date.now() - ts) / 3600000;
  if (h < 1)   return "il y a moins d'1h";
  if (h < 24)  return `il y a ${Math.floor(h)}h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'hier';
  if (d < 7)   return `il y a ${d} jours`;
  if (d < 14)  return 'il y a 1 semaine';
  return `il y a ${Math.floor(d / 7)} semaines`;
}

/**
 * ForYouSection — la révision du jour. Rien n'est inventé ici : tout vient d'un
 * document de la personne (session enregistrée) ou de la banque relue et sourcée.
 */
export default function ForYouSection({ onUpload, onSRSReview, onOpenSession, santeThemes, onSanteSerie }) {
  const { user } = useAuth();
  const [custom, setCustom]           = useState('');
  const rechercheRef = useRef(null);
  const [activityData, setActivityData] = useState(null);
  const [examDate, setExamDate] = useState(() => localStorage.getItem(EXAM_DATE_KEY) || '');
  const activitySummaryUrl = `/api/activity/summary${examDate ? `?examDate=${encodeURIComponent(examDate)}` : ''}`;
  const [historyKey, setHistoryKey]   = useState(0); // incrémenté pour forcer un recalcul

  function clearHistory() {
    localStorage.removeItem(HISTORY_KEY);
    setHistoryKey(k => k + 1);
  }

  // ── Sujets récents depuis l'historique localStorage ───────────────
  const recentTopics = useMemo(() => {
    try {
      const sessions = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      const seen = new Set();
      const topics = [];
      for (const s of sessions) {
        for (const fname of (s.files || [])) {
          const name = cleanName(fname);
          if (name && !seen.has(name)) {
            seen.add(name);
            topics.push({ name, timestamp: s.timestamp || 0, session: s });
          }
        }
        if (topics.length >= 6) break;
      }
      return topics;
    } catch { return []; }
  }, [historyKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Charger les scores d'activité ─────────────────────────────────
  useEffect(() => {
    if (!user?.onboarding_done) return;
    const lire = () => apiFetch(activitySummaryUrl)
      .then(r => r.json())
      .then(d => setActivityData(d))
      .catch(() => {});
    lire();
    return eventBus.on('dashboard:refresh', lire);
  }, [user?.id, user?.onboarding_done, activitySummaryUrl]);

  // Meilleur score pour un topic donné
  function getBestScore(topicName) {
    if (!activityData?.bestScores?.length) return null;
    const key = topicName.toLowerCase().slice(0, 20);
    const match = activityData.bestScores.find(b =>
      b.topic.toLowerCase().includes(key) ||
      key.includes(b.topic.toLowerCase().slice(0, 15))
    );
    if (!match || !match.total) return null;
    return {
      score: match.score,
      total: match.total,
      pct: Math.round(match.best_pct * 100),
    };
  }

  if (!user?.onboarding_done) return null;
  const themes      = santeThemes || [];
  const themesRelus = themes.filter(t => t.qcm + t.ouverte >= MIN_VALIDEES);
  const nomCle      = nom => nom.toLocaleLowerCase('fr');

  // Ce qui permet de réviser un sujet : le document enregistré, sinon le thème relu.
  function source(nom) {
    const cours = recentTopics.find(t => nomCle(t.name) === nomCle(nom));
    if (cours) return () => onOpenSession(cours.session);
    const theme = themes.find(t => nomCle(t.theme) === nomCle(nom));
    if (theme) return () => onSanteSerie({ theme: theme.theme, type: theme.qcm ? 'qcm' : 'ouverte' });
    return null;
  }

  let dueCards = 0;
  try {
    dueCards = Object.values(JSON.parse(localStorage.getItem(SRS_KEY) || '{}'))
      .filter(card => card.nextReview <= Date.now() && card.front).length;
  } catch { /* stockage local illisible */ }

  const masteryTopics = activityData?.mastery || [];
  const weakestTopic = masteryTopics.find(topic => topic.mastery < 75 && source(topic.topic));
  const testedNames = new Set(masteryTopics.map(topic => topic.topic.toLocaleLowerCase('fr')));
  const untestedTopic = recentTopics.find(topic => !testedNames.has(topic.name.toLocaleLowerCase('fr')));
  const dailyPlan = activityData?.dailyPlan;
  const taches = (dailyPlan?.tasks || [])
    .map(task => ({ ...task, lancer: task.type === 'srs' ? onSRSReview : source(task.topic || '') }))
    .filter(task => task.lancer);

  let examDays = null;
  if (examDate) {
    const end = new Date(`${examDate}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    examDays = Math.max(0, Math.round((end.getTime() - today.getTime()) / 86400000));
  }

  const priority = dueCards > 0
    ? {
        eyebrow: 'Mémoire à consolider',
        title: `Réviser ${dueCards} carte${dueCards > 1 ? 's' : ''} due${dueCards > 1 ? 's' : ''}`,
        detail: 'Commencez par les notions que vous risquez d’oublier aujourd’hui.',
        action: 'Lancer la révision',
        run: onSRSReview,
      }
    : weakestTopic
      ? {
          eyebrow: 'Point faible détecté',
          title: `Retravailler ${weakestTopic.topic}`,
          detail: `Votre maîtrise est estimée à ${weakestTopic.mastery} %. Reprenez ce sujet en priorité.`,
          action: 'Reprendre ce sujet',
          run: source(weakestTopic.topic),
        }
      : untestedTopic
        ? {
            eyebrow: 'Cours pas encore testé',
            title: `Tester ${untestedTopic.name}`,
            detail: 'Ouvrez ce cours et lancez un quiz : les questions viennent de votre document.',
            action: 'Ouvrir ce cours',
            run: () => onOpenSession(untestedTopic.session),
          }
        : themes.length
          ? {
              eyebrow: 'Sans document, ça marche aussi',
              title: 'Que voulez-vous réviser ?',
              detail: 'Choisissez un thème : les questions sont relues par un pharmacien et leurs sources sont indiquées.',
              action: 'Choisir un thème',
              run: () => rechercheRef.current?.focus(),
              autre: 'Ajouter un document',
            }
          : {
              eyebrow: 'Pour commencer',
              title: 'Ajoutez votre premier document',
              detail: 'Fiches, quiz et cartes seront tirés de ce document.',
              action: 'Ajouter un document',
              run: onUpload,
            };

  function updateExamDate(value) {
    setExamDate(value);
    if (value) localStorage.setItem(EXAM_DATE_KEY, value);
    else localStorage.removeItem(EXAM_DATE_KEY);
  }

  // Recherche dans la banque relue : en haut quand il n'y a encore aucun cours.
  const recherche = themes.length > 0 && (
    <form className="foryou-search fy-banque" role="search" onSubmit={e => { e.preventDefault(); if (custom.trim()) onSanteSerie({ q: custom.trim() }); }}>
      <div className="fy-search-wrap">
        <span className="fy-search-icon"><IconSearch /></span>
        <input
          className="fy-search-input"
          ref={rechercheRef}
          type="search"
          aria-label="Chercher dans les questions de pharmacie"
          placeholder="Chercher dans les questions relues…"
          value={custom}
          onChange={e => setCustom(e.target.value)}
        />
      </div>
      <button type="submit" className="fy-card-btn fy-quiz" disabled={!custom.trim()}>Chercher</button>
    </form>
  );

  return (
    <div className="foryou-section">

      <section className="daily-priority" aria-labelledby="daily-priority-title">
        <div className="daily-priority-copy">
          <span className="daily-eyebrow">{priority.eyebrow}</span>
          <h2 id="daily-priority-title">{priority.title}</h2>
          <p>{priority.detail}</p>
          {priority.meta && <span className="daily-priority-meta">{priority.meta}</span>}
        </div>
        <button className="daily-primary-action" onClick={priority.run} disabled={!priority.run}>
          {priority.action}
        </button>
        {priority.autre && <button className="daily-autre" onClick={onUpload}>{priority.autre}</button>}
        <svg className="daily-dessin" aria-hidden="true" viewBox="0 0 250 210" width="230" height="193" fill="none" strokeLinecap="round" strokeLinejoin="round"><rect x="60" y="34" width="120" height="156" rx="16" fill="#F1CF7A" transform="rotate(-14 125 120)" /><rect x="70" y="30" width="120" height="156" rx="16" fill="#A78BFA" transform="rotate(10 125 120)" /><g transform="rotate(-2 125 120)"><rect x="64" y="34" width="124" height="160" rx="16" fill="#1742A8" /><rect x="64" y="27" width="124" height="160" rx="16" fill="#fff" /><path d="M84 52h52M84 68h36" stroke="#D3DFFB" strokeWidth="8" /><path d="M100 118l18 18 32-40" stroke="#0D9488" strokeWidth="13" /></g></svg>
      </section>

      <div className="daily-exam-row scotch">
        <div>
          <span className="daily-exam-label">Prochain examen ou formation</span>
          <span className="daily-exam-status">
            {examDays === null ? 'Ajoutez une date pour rythmer votre préparation' : examDays === 0 ? "Aujourd’hui" : `J-${examDays}`}
          </span>
        </div>
        <input
          type="date"
          value={examDate}
          min={new Date().toISOString().slice(0, 10)}
          onChange={event => updateExamDate(event.target.value)}
          aria-label="Date du prochain examen ou de la prochaine formation"
        />
      </div>

      {taches.length > 0 && (
        <div className="daily-plan" aria-label="Programme de révision du jour">
          <div className="daily-plan-header">
            <div>
              <span className="daily-plan-title">Programme du jour</span>
              <span className="daily-plan-meta">
                {dailyPlan.plannedMinutes} min planifiées · objectif {dailyPlan.targetMinutes} min
              </span>
            </div>
            {dailyPlan.examDays !== null && <span className="daily-plan-countdown">J-{dailyPlan.examDays}</span>}
          </div>
          <ol className="daily-plan-list">
            {taches.map((task, index) => (
              <li key={`${task.type}-${task.topic || index}`}>
                <span className="daily-plan-index">{index + 1}</span>
                <button onClick={task.lancer}>
                  <span className="daily-plan-task">{task.title}</span>
                  <span className="daily-plan-reason">{task.reason}</span>
                </button>
                <span className="daily-plan-minutes">{task.minutes} min</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {recentTopics.length === 0 && recherche}

      {/* Révisions secondaires */}
      <div className="foryou-header">
        <span className="foryou-title">{recentTopics.length > 0 ? 'Mes cours à réviser' : 'Des thèmes relus et sourcés'}</span>
        {recentTopics.length > 0 && (
          <button className="fy-clear-btn" onClick={clearHistory} title="Effacer l'historique">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
            </svg>
            Effacer
          </button>
        )}
      </div>

      {/* Cartes fichiers récents */}
      {recentTopics.length > 0 ? (
        <div className="fy-courses-list">
          {recentTopics.map(t => {
            const sc = getBestScore(t.name);
            const metaCls = sc ? (sc.pct >= 70 ? 'good' : 'low') : 'neutral';
            return (
              <div key={t.name} className="fy-course-card">
                <Dessin nom={t.name} fond className="fy-image" />
                <div className="fy-course-left">
                  <div className="fy-course-info">
                    <span className="fy-course-name">{t.name}</span>
                    <span className={`fy-course-meta ${metaCls}`}>
                      {sc
                        ? `${sc.score}/${sc.total} · ${sc.pct}%${sc.pct < 70 ? ' · à retravailler' : ''}`
                        : `Jamais testé · ${timeAgo(t.timestamp)}`}
                    </span>
                  </div>
                </div>
                <div className="fy-course-actions">
                  <button className="fy-card-btn fy-quiz" onClick={() => onOpenSession(t.session)}>Ouvrir ce cours</button>
                </div>
              </div>
            );
          })}
        </div>
      ) : themesRelus.length === 0 ? (
        <Vide type="mortier">Les questions relues par un pharmacien arrivent thème par thème. En attendant, révisez avec vos propres documents.</Vide>
      ) : (
        <div className="fy-courses-list">
          {themesRelus.map(t => (
            <div key={t.theme} className="fy-course-card">
              <Dessin nom={t.theme} fond className="fy-image" />
              <div className="fy-course-left">
                <span className="fy-course-name">{t.theme}</span>
                <span className="fy-origine relu">Relu par un pharmacien, sans jeton</span>
              </div>
              <div className="fy-course-actions">
                {t.ouverte > 0 && <button className="fy-card-btn fy-flash" onClick={() => onSanteSerie({ theme: t.theme, type: 'ouverte' })}><IconCards /> {t.ouverte} carte{t.ouverte > 1 ? 's' : ''}</button>}
                {t.qcm > 0 && <button className="fy-card-btn fy-quiz" onClick={() => onSanteSerie({ theme: t.theme, type: 'qcm' })}><IconQuiz /> {t.qcm} QCM</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {recentTopics.length > 0 && recherche}
    </div>
  );
}
