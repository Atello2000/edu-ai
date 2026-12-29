import { apiFetch } from '../utils/apiFetch';
import Dessin from './Dessin.jsx';
import { getLang } from '../utils/lang';
import toast from '../utils/toast';
import eventBus from '../utils/eventBus';
import JetonIcon from './JetonIcon.jsx';
// Coûts par défaut (fallback si les coûts dynamiques ne sont pas encore chargés)
const DEFAULT_COSTS = {
  summarize: 3, quiz: 2, flashcards: 2, chat: 1,
  'exam-sheet': 3, glossary: 2, mindmap: 2, session: 7,
  socratic: 1, predict: 2, 'study-plan': 1, 'error-analysis': 1,
};

// Taille chunk par défaut
const DEFAULT_CHUNK_SIZE = 80_000;

const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

function chunkCount(textLen, chunkSize = DEFAULT_CHUNK_SIZE) {
  const size = chunkSize || DEFAULT_CHUNK_SIZE;
  return Math.max(1, Math.ceil(textLen / size));
}

function chunkCost(base, chunks) {
  return chunks <= 1 ? base : base + (chunks - 1) * 2;
}

// Coût estimé pour une action chunckée sur un ensemble de fichiers
function estimateCost(base, files, chunkSize = DEFAULT_CHUNK_SIZE) {
  if (!files || !files.length) return base;
  return files.reduce((sum, f) => {
    const c = chunkCount((f.text || '').length, chunkSize);
    return sum + chunkCost(base, c);
  }, 0);
}

// Session = résumé + quiz + flashcards (coûts cumulés par fichier)
function estimateSessionCost(files, costs, chunkSizes = {}) {
  const s = (costs ?? DEFAULT_COSTS).summarize   ?? 3;
  const q = (costs ?? DEFAULT_COSTS).quiz        ?? 2;
  const f = (costs ?? DEFAULT_COSTS).flashcards  ?? 2;
  const sizeS = chunkSizes?.summarize || DEFAULT_CHUNK_SIZE;
  const sizeQ = chunkSizes?.quiz || DEFAULT_CHUNK_SIZE;
  const sizeF = chunkSizes?.flashcards || DEFAULT_CHUNK_SIZE;

  if (!files || !files.length) return s + q + f;
  return files.reduce((sum, file) => {
    const len = (file.text || '').length;
    const cS = chunkCount(len, sizeS);
    const cQ = chunkCount(len, sizeQ);
    const cF = chunkCount(len, sizeF);
    return sum + chunkCost(s, cS) + chunkCost(q, cQ) + chunkCost(f, cF);
  }, 0);
}

function jetonColor(cost) {
  if (cost <= 1) return 'teal';
  if (cost <= 3) return 'gold';
  if (cost <= 6) return 'purple';
  return 'rose';
}

function JetonBadge({ cost, baseCost }) {
  const isEstimate = baseCost !== undefined && cost !== baseCost;
  const color = jetonColor(cost);
  return (
    <span
      className={`jeton-badge jeton-badge-${color}`}
      title={isEstimate ? `Estimation basée sur la taille du document (coût de base : ${baseCost} jeton${baseCost > 1 ? 's' : ''})` : undefined}
    >
      <JetonIcon size={11} style={{ display: 'block' }} />
      {isEstimate ? '~' : ''}{cost} jeton{cost > 1 ? 's' : ''}
      {isEstimate && <span style={{ fontSize: '.68em', opacity: .75, marginLeft: '.2em' }}>volumineux</span>}
    </span>
  );
}

function Badge({ action, dynCosts, hasFiles }) {
  return (
    <JetonBadge cost={dynCosts[action].cost} baseCost={hasFiles ? dynCosts[action].base : undefined} />
  );
}

function Groupe({ ton, dessin, titre, texte, children }) {
  return (
    <section className={`groupe ${ton}`}>
      <Dessin type={dessin} className="groupe-dessin" />
      <h3>{titre}</h3>
      <p>{texte}</p>
      <div className="groupe-feuille">{children}</div>
    </section>
  );
}

/** Une ligne d'outil. `verrou` : réservé au plan Pro, le bouton ouvre les plans. */
function Outil({ nom, texte, badge, reglages, regen, verrou, children }) {
  return (
    <div className="outil">
      <div className="outil-corps">
        <strong>{nom}</strong>
        {texte && <span>{texte}</span>}
        {reglages && <div className="outil-reglages">{reglages}</div>}
        <div className="outil-pied">
          {badge}
          {regen && <button className="regen-link" id={regen.id} onClick={regen.onClick}>Refaire</button>}
        </div>
      </div>
      {verrou
        ? <button className="act-btn verrou" onClick={() => eventBus.emit('plans:open')}>Plan Pro</button>
        : children}
    </div>
  );
}

export default function ActionsPanel({
  user,
  jetonCosts,
  chunkSizes = {},
  hasFiles,
  uploadedFiles = [],
  onGoUpload,
  summaryResults,
  examMd,
  questions,
  decks,
  quizLoading,
  examLoading,
  fcLoading,
  glossaryTerms,
  glossaryLoading,
  onSummarize,
  onSummaryRegen,
  onExamSheet,
  onExamRegen,
  onQuiz,
  onFlashcards,
  onOpenChat,
  onGlossary,
  onPrepareSession,
  prepLoading,
  sessionGoal,
  onSocratic,
  onPredict,
  onStudyPlan,
  onJMoins1,
  onErrorAnalysis,
  predictLoading,
  predictResults,
  // ── Sélection de fichiers (levé dans AppPage) ─────────────────────────────
  selectedFileIds,         // Set | null (null = tous sélectionnés)
  onSelectionChange,       // (Set | null) => void
  // ── Paramètres quiz / flashcards (levés dans AppPage) ─────────────────────
  quizCount,
  onQuizCountChange,
  quizDifficulty,
  onQuizDiffChange,
  fcCount,
  onFcCountChange,
  examMode,
  onExamModeChange,
  examMins,
  onExamMinsChange,
  // ── Loader mindmap (piloté par React state dans AppPage) ──────────────────
  onMindmapLoading,         // (loading: boolean) => void
  mindmapMd,
  onMindmapChange,
  saveSession,
}) {
  const isPro = user?.plan === 'pro' || user?.plan === 'max';

  // ── Coûts dynamiques basés sur la taille réelle des fichiers sélectionnés ──
  const activeFiles = uploadedFiles.length === 0 ? [] :
    (!selectedFileIds || selectedFileIds.size === uploadedFiles.length)
      ? uploadedFiles
      : uploadedFiles.filter(f => selectedFileIds?.has(f.id));

  const base = action => (jetonCosts ?? DEFAULT_COSTS)[action] ?? DEFAULT_COSTS[action] ?? 1;
  const dynCosts = {
    session:        { cost: estimateSessionCost(activeFiles, jetonCosts, chunkSizes), base: base('session') },
    summarize:      { cost: estimateCost(base('summarize'),   activeFiles, chunkSizes?.summarize), base: base('summarize') },
    quiz:           { cost: estimateCost(base('quiz'),        activeFiles, chunkSizes?.quiz), base: base('quiz') },
    flashcards:     { cost: estimateCost(base('flashcards'),  activeFiles, chunkSizes?.flashcards), base: base('flashcards') },
    'exam-sheet':   { cost: estimateCost(base('exam-sheet'),  activeFiles, chunkSizes?.['exam-sheet']), base: base('exam-sheet') },
    mindmap:        { cost: estimateCost(base('mindmap'),     activeFiles.slice(0,1), chunkSizes?.mindmap), base: base('mindmap') },
    glossary:       { cost: estimateCost(base('glossary'),    activeFiles, chunkSizes?.glossary), base: base('glossary') },
    predict:        { cost: estimateCost(base('predict'),     activeFiles, chunkSizes?.predict), base: base('predict') },
    chat:           { cost: base('chat'),           base: base('chat') },
    socratic:       { cost: base('socratic'),       base: base('socratic') },
    'study-plan':   { cost: base('study-plan'),    base: base('study-plan') },
    'error-analysis':{ cost: base('error-analysis'), base: base('error-analysis') },
  };


  // ── Sélection de fichiers ─────────────────────────────────────────────────
  const allSelected = uploadedFiles.length > 0 && (
    selectedFileIds === null || selectedFileIds.size === uploadedFiles.length
  );

  function toggleAll(checked) {
    onSelectionChange?.(checked ? null : new Set());
  }

  function toggleOne(id, checked) {
    const current = selectedFileIds === null
      ? new Set(uploadedFiles.map(f => f.id))
      : new Set(selectedFileIds);
    if (checked) current.add(id); else current.delete(id);
    onSelectionChange?.(current);
  }

  // ── Mindmap (inline, sans bridge window) ─────────────────────────────────
  async function handleMindmap() {
    const files = !selectedFileIds || selectedFileIds.size === uploadedFiles.length
      ? uploadedFiles
      : uploadedFiles.filter(f => selectedFileIds?.has(f.id));

    if (!files.length) { toast.warn('Sélectionnez au moins un fichier.'); return; }

    if (mindmapMd) {
      eventBus.emit('mindmap:open', { name: files[0].name, markdown: mindmapMd });
      return;
    }

    onMindmapLoading?.(true);

    try {
      const file = files[0];
      // lang aligné sur le résumé → permet la dérivation locale (0 jeton) si déjà résumé
      const res  = await apiFetch('/api/mindmap', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file, lang: getLang() }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Erreur serveur');
      onMindmapChange?.(data.markdown);
      saveSession?.({ mindmap: data.markdown });
      eventBus.emit('mindmap:open', { name: file.name, markdown: data.markdown });
    } catch (err) { toast.error(err.message); }
    finally { onMindmapLoading?.(false); }
  }

  async function handleMindmapRegen(e) {
    e.stopPropagation();
    const files = !selectedFileIds || selectedFileIds.size === uploadedFiles.length
      ? uploadedFiles
      : uploadedFiles.filter(f => selectedFileIds?.has(f.id));

    if (!files.length) { toast.warn('Sélectionnez au moins un fichier.'); return; }

    onMindmapLoading?.(true);

    try {
      const file = files[0];
      // Régénération explicite → force l'IA (ignore la dérivation depuis le cache résumé)
      const res  = await apiFetch('/api/mindmap', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file, lang: getLang(), force: true }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Erreur serveur');
      onMindmapChange?.(data.markdown);
      saveSession?.({ mindmap: data.markdown });
      eventBus.emit('mindmap:open', { name: file.name, markdown: data.markdown });
    } catch (err) { toast.error(err.message); }
    finally { onMindmapLoading?.(false); }
  }

  const badge = action => <Badge action={action} dynCosts={dynCosts} hasFiles={hasFiles} />;

  return (
    <>
      <h2 className="panel-title">Que voulez-vous faire de ce cours ?</h2>

      {/* Avertissement si aucun fichier en mémoire */}
      <div className={`no-files-notice${hasFiles ? ' hidden' : ''}`} id="no-files-notice">
        <span className="no-files-icon">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
            <line x1="9" y1="13" x2="15" y2="13"/>
          </svg>
        </span>
        <div>
          <strong>Aucun fichier en mémoire</strong>
          <p>Les fichiers de la session précédente ne sont plus disponibles. Rechargez votre cours pour utiliser ces actions.</p>
        </div>
        <button className="act-btn" id="no-files-upload-btn" onClick={onGoUpload}>
          Charger un fichier
        </button>
      </div>

      {/* Liste des fichiers chargés */}
      <div className={`file-select-area${!hasFiles ? ' hidden' : ''}`}>
        <div className="fsa-header">
          <span>Fichiers chargés</span>
          <label className="sel-all">
            <input
              type="checkbox"
              id="select-all"
              checked={allSelected}
              onChange={e => toggleAll(e.target.checked)}
            />
            Tout sélectionner
          </label>
        </div>
        <div>
          {uploadedFiles.map(f => (
            <div key={f.id} className="file-checkbox">
              <input
                type="checkbox"
                value={f.id}
                checked={selectedFileIds === null || selectedFileIds.has(f.id)}
                onChange={e => toggleOne(f.id, e.target.checked)}
              />
              <span className="file-ext">{f.name.split('.').pop().toUpperCase()}</span>
              <span className="file-item-name">{f.name}</span>
              {f.truncated && (
                <span className="file-truncated-badge" title="Fichier très volumineux — seuls les 200 000 premiers caractères ont été traités">
                  ⚠ tronqué
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      <section className="prepa">
        <div>
          <h3>Préparer ma session</h3>
          <p>
            Résumé, quiz et cartes en une seule fois.
            {sessionGoal && ` Objectif : ${{ exam: 'examen demain', understand: 'comprendre', memorize: 'mémoriser' }[sessionGoal] || "s'entraîner"}.`}
          </p>
          <Badge action="session" dynCosts={dynCosts} hasFiles={hasFiles} />
        </div>
        <button className="act-btn large" disabled={!hasFiles || prepLoading} onClick={onPrepareSession}>
          {prepLoading ? 'En cours…' : 'Lancer la session'}
        </button>
      </section>

      <div className="outils">
        <Groupe ton="or" dessin="mortier" titre="La fiche" texte="Pour comprendre et relire vite.">
          <Outil nom="Résumé" texte="L'essentiel du cours en 5 parties" badge={badge('summarize')}
            regen={summaryResults.length > 0 && { id: 'summarize-regen-btn', onClick: onSummaryRegen }}>
            <button className="act-btn" id="summarize-btn" disabled={!hasFiles} onClick={onSummarize}>{summaryResults.length > 0 ? 'Voir' : 'Créer'}</button>
          </Outil>
          <Outil nom="Fiche d'examen" texte="Définitions, pièges et tableaux" badge={badge('exam-sheet')}
            regen={examMd && { id: 'exam-sheet-regen-btn', onClick: onExamRegen }}>
            <button className="act-btn" id="exam-sheet-btn" disabled={!hasFiles} onClick={onExamSheet}>{examLoading ? 'En cours…' : examMd ? 'Voir' : 'Créer'}</button>
          </Outil>
          <Outil nom="Glossaire" texte="Les termes clés et leur définition" badge={badge('glossary')}>
            <button className="act-btn" disabled={!hasFiles} onClick={onGlossary}>{glossaryLoading ? 'En cours…' : glossaryTerms?.length > 0 ? 'Voir' : 'Créer'}</button>
          </Outil>
          <Outil nom="Carte mentale" texte="Le cours sous forme d'arbre" badge={badge('mindmap')}
            regen={mindmapMd && { id: 'mindmap-regen-btn', onClick: handleMindmapRegen }}>
            <button className="act-btn" id="mindmap-action-btn" disabled={!hasFiles} onClick={handleMindmap}>{mindmapMd ? 'Voir' : 'Créer'}</button>
          </Outil>
        </Groupe>

        <Groupe ton="violet" dessin="gelule" titre="L'entraînement" texte="Pour retenir, une question à la fois.">
          <Outil nom="Quiz" badge={badge('quiz')} reglages={
            <>
              <label><input type="number" id="quiz-count" value={quizCount} min="1" max="20" onChange={e => onQuizCountChange?.(parseInt(e.target.value) || 5)} /> questions</label>
              <select id="quiz-difficulty" aria-label="Difficulté" value={quizDifficulty} onChange={e => onQuizDiffChange?.(e.target.value)}>
                <option value="facile">Facile</option>
                <option value="moyen">Moyen</option>
                <option value="difficile">Difficile</option>
              </select>
              <label><input type="checkbox" id="exam-mode-cb" checked={examMode} onChange={e => onExamModeChange?.(e.target.checked)} /> Chronométré</label>
              {examMode && (
                <select id="exam-duration" aria-label="Durée" value={examMins} onChange={e => onExamMinsChange?.(parseInt(e.target.value) || 10)}>
                  {[5, 10, 15, 20, 30].map(m => <option key={m} value={m}>{m} min</option>)}
                </select>
              )}
            </>
          }>
            <button className="act-btn" id="quiz-btn" disabled={!hasFiles} onClick={onQuiz}>{quizLoading ? 'En cours…' : questions.length > 0 ? 'Voir' : 'Lancer'}</button>
          </Outil>
          <Outil nom="Cartes" badge={badge('flashcards')} reglages={
            <label><input type="number" id="fc-count" value={fcCount} min="3" max="30" onChange={e => onFcCountChange?.(parseInt(e.target.value) || 10)} /> cartes à retourner</label>
          }>
            <button className="act-btn" id="flashcard-btn" disabled={!hasFiles} onClick={onFlashcards}>{fcLoading ? 'En cours…' : decks.length > 0 ? 'Voir' : 'Lancer'}</button>
          </Outil>
          <Outil nom="Mes erreurs" texte="Ce que vous confondez d'un quiz à l'autre" badge={badge('error-analysis')} verrou={!isPro}>
            <button className="act-btn" onClick={onErrorAnalysis}>Analyser</button>
          </Outil>
        </Groupe>

        <Groupe ton="vert" dessin="fiole" titre="Le tuteur" texte="Pour poser vos questions, ou en recevoir.">
          <Outil nom="Poser une question" texte="Il répond à partir de vos fichiers" badge={badge('chat')}>
            <button className="act-btn" id="chat-open-btn" disabled={!isLocal && !hasFiles} onClick={onOpenChat}>Ouvrir</button>
          </Outil>
          <Outil nom="Se faire interroger" texte="Il questionne comme un examinateur" badge={badge('socratic')} verrou={!isPro}>
            <button className="act-btn" disabled={!hasFiles} onClick={onSocratic}>Démarrer</button>
          </Outil>
        </Groupe>

        <Groupe ton="rose" dessin="coeur" titre="L'examen" texte="Pour arriver prêt le jour J.">
          <Outil nom="Plan de révision" texte="Jour par jour jusqu'à la date" badge={badge('study-plan')} verrou={!isPro}>
            <button className="act-btn" onClick={onStudyPlan}>Planifier</button>
          </Outil>
          {onJMoins1 && hasFiles && (
            <Outil nom="C'est demain" texte="Un plan d'urgence sur un jour" verrou={!isPro}>
              <button className="act-btn" onClick={onJMoins1}>Lancer</button>
            </Outil>
          )}
          <Outil nom="Questions probables" texte="Ce qui a des chances de tomber" badge={badge('predict')} verrou={!isPro}>
            <button className="act-btn" disabled={!hasFiles} onClick={onPredict}>{predictLoading ? 'En cours…' : predictResults?.length > 0 ? 'Voir' : 'Analyser'}</button>
          </Outil>
        </Groupe>
      </div>
    </>
  );
}
