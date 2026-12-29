import { useState, useEffect, useCallback, useRef } from 'react';
import { lireJson } from '../utils/lireJson';
import toast from '../utils/toast';
import eventBus from '../utils/eventBus';
import { postActivity } from '../utils/activity';
import Dessin, { Bravo, Vide } from './Dessin.jsx';
import Parcours from './Parcours.jsx';
import './EspaceSante.css';

const LETTRES = ['A', 'B', 'C', 'D', 'E'];
const TAILLE = 10;

// Types de QCM, avec les mots des épreuves de l'UCAD
const GENRES = {
  election: ['Élection', 'Une seule réponse est juste.'],
  censure: ['Censure', 'Trouvez l’intrus : une seule réponse à cocher.'],
  groupage: ['Groupage', 'Choisissez la bonne combinaison.'],
  multiple: ['Réponses multiples', 'Plusieurs réponses à cocher.'],
};

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const memes = (a, b) => a.length === b.length && a.every(x => b.includes(x));

function Sources({ sources }) {
  if (!sources?.length) return null;
  return (
    <ul className="sante-sources">
      {sources.map((s, i) => (
        <li key={i}>
          {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.nom}</a> : s.nom}
          {s.date && <span> · {s.date}</span>}
        </li>
      ))}
    </ul>
  );
}

// Texte d'article : paragraphes, « ## » pour un intertitre, « - » pour une liste.
function TexteArticle({ texte }) {
  const blocs = [];
  for (const ligne of texte.split('\n').map(l => l.trim()).filter(Boolean)) {
    const dernier = blocs[blocs.length - 1];
    if (ligne.startsWith('## ')) blocs.push({ t: 'h', x: ligne.slice(3) });
    else if (!ligne.startsWith('- ')) blocs.push({ t: 'p', x: ligne });
    else if (dernier?.t === 'l') dernier.x.push(ligne.slice(2));
    else blocs.push({ t: 'l', x: [ligne.slice(2)] });
  }
  return (
    <div className="sante-article-texte">
      {blocs.map((b, i) => {
        if (b.t === 'h') return <h4 key={i}>{b.x}</h4>;
        if (b.t === 'p') return <p key={i}>{b.x}</p>;
        return <ul key={i}>{b.x.map((x, j) => <li key={j}>{x}</li>)}</ul>;
      })}
    </div>
  );
}

function Article({ a, onRetour, onExercer }) {
  const haut = useRef(null);
  useEffect(() => { haut.current?.scrollIntoView({ block: 'start' }); }, []);
  return (
    <article ref={haut} className="quiz-question sante-article">
      <div className="quiz-file-title">{a.theme}</div>
      <h3 className="sante-article-titre">{a.question}</h3>
      <TexteArticle texte={a.reponse} />
      <h4 className="sante-article-sources">Sources</h4>
      <Sources sources={a.sources} />
      <Relu q={a} />
      <div className="sante-actions">
        <button className="ghost-btn" onClick={onRetour}>Retour</button>
        {onExercer && <button className="act-btn blue" onClick={onExercer}>S&apos;entraîner sur ce thème</button>}
      </div>
    </article>
  );
}

// Dit honnêtement si un pharmacien a relu ce contenu
function Relu({ q }) {
  return (
    <p className="sante-aide">
      {q.relu ? 'Relu par un pharmacien.' : 'Préparé à partir des sources indiquées. Pas encore relu par un pharmacien.'}
    </p>
  );
}

function Enonce({ q }) {
  return (
    <>
      <div className="quiz-file-title">{[q.theme, q.niveau, GENRES[q.genre]?.[0]].filter(Boolean).join(' · ')}</div>
      {q.cas && <div className="sante-cas"><strong>Cas clinique</strong>{q.cas}</div>}
      <div className="question-text">{q.question}</div>
      {q.propositions?.length > 0 && <ol className="sante-propositions">{q.propositions.map(p => <li key={p}>{p}</li>)}</ol>}
    </>
  );
}

function Reponse({ q }) {
  return (
    <div className="quiz-review-card">
      <div className="quiz-review-title">
        {q.type === 'article' ? 'Texte' : q.type === 'qcm' ? `Réponse : ${q.reponse.join(', ')}` : 'Réponse'}
      </div>
      {q.type === 'ouverte' && <div className="sante-reponse">{q.reponse}</div>}
      {q.type === 'article' && <TexteArticle texte={q.reponse} />}
      {q.explication && <div className="explanation">{q.explication}</div>}
      {q.noteSenegal && <div className="explanation"><strong>Au Sénégal.</strong> {q.noteSenegal}</div>}
      <h4 className="sante-article-sources">Pour en savoir plus</h4>
      <Sources sources={q.sources} />
    </div>
  );
}

// ── Série de questions ───────────────────────────────────────────────────────
// Fin d'une étape ou d'une révision : le serveur corrige et dit si la suite s'ouvre.
function FinParcours({ parcours, reponses, onFin, onEtape }) {
  const [bilan, setBilan] = useState(null);
  const [erreur, setErreur] = useState('');
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    lireJson('/api/sante/parcours/resultat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...parcours, reponses }),
    })
      .then(d => { if (actif) { setBilan(d); setErreur(''); } })
      .catch(err => { if (actif) setErreur(err.message); });
    return () => { actif = false; };
  }, [parcours, reponses, essai]);

  if (erreur) {
    return (
      <div className="error-banner" role="alert">
        Votre résultat n&apos;est pas enregistré. {erreur}{' '}
        <button className="ghost-btn" onClick={() => setEssai(n => n + 1)}>Réessayer</button>{' '}
        <button className="ghost-btn" onClick={onFin}>Quitter</button>
      </div>
    );
  }
  if (!bilan) return <div className="loader-inline"><div className="spinner" style={{ width: 20, height: 20 }} /></div>;

  const { justes, total, seuil, reussie, suivante } = bilan;
  const { revision } = parcours;
  const titre = revision ? 'Révision terminée' : reussie ? 'Étape réussie' : 'Étape à refaire';
  let message;
  if (revision) message = justes === total ? 'Toutes ces questions sont sues.' : 'Les questions ratées restent dans votre liste.';
  else if (!reussie) message = `Il faut ${seuil} bonnes réponses sur ${total}. Les questions ratées sont dans votre liste à revoir.`;
  else message = suivante ? 'L’étape suivante est ouverte.' : 'Vous avez terminé cette matière.';

  return (
    <div id="quiz-score" role="status">
      {(reussie || (revision && justes === total)) && <Bravo />}
      <div className="score-number">{justes}/{total}</div>
      <div className="score-label">{titre}</div>
      <p className="score-msg">{message}</p>
      <div className="score-actions">
        <button className="ghost-btn" onClick={onFin}>Retour au parcours</button>
        {!revision && !reussie && <button className="act-btn blue" onClick={() => onEtape(parcours)}>Recommencer</button>}
        {!revision && reussie && suivante && <button className="act-btn blue" onClick={() => onEtape({ ...parcours, etape: suivante })}>Étape suivante</button>}
      </div>
    </div>
  );
}

function Serie({ questions, sujet, parcours, onFin, onEtape }) {
  const [idx, setIdx] = useState(0);
  const [choix, setChoix] = useState([]);
  const [montre, setMontre] = useState(false);
  const [justes, setJustes] = useState(0);
  const [fini, setFini] = useState(false);
  const [reponses, setReponses] = useState({}); // question → lettres, ou true / false pour une carte

  if (fini && parcours) return <FinParcours parcours={parcours} reponses={reponses} onFin={onFin} onEtape={onEtape} />;
  if (fini) {
    return (
      <div id="quiz-score">
        {justes / questions.length >= 0.7 && <Bravo />}
        <div className="score-number">{justes}/{questions.length}</div>
        <div className="score-label">Série terminée</div>
        <div className="score-actions">
          <button className="act-btn blue" onClick={onFin}>Choisir une autre série</button>
        </div>
      </div>
    );
  }

  const q = questions[idx];
  const estQcm = q.type === 'qcm';
  const correct = estQcm && memes(choix, q.reponse);

  function basculer(l) {
    if (montre) return;
    if (q.genre && q.genre !== 'multiple') { setChoix([l]); return; }
    setChoix(c => (c.includes(l) ? c.filter(x => x !== l) : [...c, l]));
  }
  function valider() {
    setMontre(true);
    if (correct) setJustes(n => n + 1);
  }
  function suivante(su = false) {
    if (su) setJustes(n => n + 1);
    setReponses(r => ({ ...r, [q.id]: estQcm ? choix : su }));
    if (idx === questions.length - 1) {
      setFini(true);
      postActivity(sujet, estQcm ? 'quiz' : 'flashcards', justes + (su ? 1 : 0), questions.length)
        .then(() => eventBus.emit('dashboard:refresh'));
      return;
    }
    setIdx(idx + 1); setChoix([]); setMontre(false);
  }

  return (
    <>
      <div className="quiz-step-header">
        <div className="quiz-step-track">
          <div className="quiz-step-fill" style={{ width: `${((idx + 1) / questions.length) * 100}%` }} />
        </div>
        <div className="quiz-step-nav">
          <button className="ghost-btn" onClick={onFin}>Quitter</button>
          <span className="quiz-step-label">{idx + 1} / {questions.length}</span>
        </div>
      </div>
      <div className="quiz-question" key={q.id}>
        <Enonce q={q} />
        {estQcm && (
          <>
            {!montre && <p className="sante-aide">{GENRES[q.genre]?.[1] || 'Une ou plusieurs réponses possibles.'}</p>}
            <div className="options-grid">
              {q.options.map((texte, i) => {
                const l = LETTRES[i];
                const pris = choix.includes(l);
                let cls = 'option sante-option';
                if (montre && q.reponse.includes(l)) cls += ' correct';
                else if (montre && pris) cls += ' wrong';
                else if (pris) cls += ' selected';
                return (
                  <button key={l} type="button" className={cls} aria-pressed={pris} disabled={montre} onClick={() => basculer(l)}>
                    <span className="option-letter">{l}</span><span>{texte}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div aria-live="polite">
          {montre && estQcm && (
            <p className={`sante-resultat ${correct ? 'ok' : 'non'}`}>{correct ? 'Bonne réponse' : 'À revoir'}</p>
          )}
          {montre && <><Reponse q={q} /><Relu q={q} /></>}
        </div>
        <div className="sante-actions">
          {!montre && estQcm && <button className="act-btn blue" disabled={!choix.length} onClick={valider}>Valider</button>}
          {!montre && !estQcm && <button className="act-btn blue" onClick={() => setMontre(true)}>Voir la réponse</button>}
          {montre && estQcm && <button className="act-btn blue" onClick={() => suivante()}>Continuer</button>}
          {montre && !estQcm && (
            <>
              <button className="ghost-btn" onClick={() => suivante()}>À revoir</button>
              <button className="act-btn teal" onClick={() => suivante(true)}>Je savais</button>
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ── Relecture par le pharmacien ──────────────────────────────────────────────
function CarteRelecture({ q, onFait }) {
  const [edition, setEdition] = useState(false);
  const [texte, setTexte] = useState(q.correction || (q.type === 'qcm' ? q.reponse.join(',') : q.reponse));
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(verdict) {
    setEnvoi(true);
    try {
      await lireJson(`/api/sante/relecture/${q.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verdict, version: q.version, correction: verdict === 'corriger' ? texte : undefined }),
      });
      onFait(q.id);
    } catch (err) {
      toast.error(err.message);
      setEnvoi(false);
    }
  }

  return (
    <div className="quiz-question">
      <Enonce q={q} />
      {q.type === 'qcm' && (
        <div className="options-grid">
          {q.options.map((t, i) => (
            <div key={i} className={`option sante-lecture${q.reponse.includes(LETTRES[i]) ? ' correct' : ''}`}>
              <span className="option-letter">{LETTRES[i]}</span><span>{t}</span>
            </div>
          ))}
        </div>
      )}
      <Reponse q={q} />
      <p className="sante-note">
        <strong>{q.verification}.</strong> {q.noteRelecteur}{q.modifiee ? " La réponse d'origine a été modifiée." : ''}
      </p>
      {edition && (
        <label className="sante-edition">
          {q.type === 'qcm' ? 'Lettres justes, par exemple A,C' : q.type === 'article' ? 'Texte corrigé (## pour un intertitre, - pour une liste)' : 'Bonne réponse'}
          <textarea rows={q.type === 'qcm' ? 1 : q.type === 'article' ? 16 : 4} maxLength={q.type === 'article' ? 8000 : 2000} value={texte} onChange={e => setTexte(e.target.value)} />
        </label>
      )}
      <div className="sante-actions">
        <button className="ghost-btn" disabled={envoi} onClick={() => envoyer('jeter')}>Jeter</button>
        {edition
          ? <button className="act-btn blue" disabled={envoi || !texte.trim()} onClick={() => envoyer('corriger')}>Enregistrer la correction</button>
          : <button className="ghost-btn" disabled={envoi} onClick={() => setEdition(true)}>Corriger</button>}
        {!edition && <button className="act-btn teal" disabled={envoi} onClick={() => envoyer('garder')}>Garder</button>}
      </div>
    </div>
  );
}

const TYPES = [['', 'Tous'], ['qcm', 'QCM'], ['ouverte', 'Cartes'], ['article', 'Articles']];
const ETATS = [['a_relire', 'À relire'], ['garder', 'Gardées'], ['corriger', 'Corrigées'], ['jeter', 'Jetées']];

function Relecture({ themes, compte, onChange }) {
  const [theme, setTheme] = useState('');
  const [type, setType] = useState('');
  const [etat, setEtat] = useState('a_relire');
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState('');

  const charger = useCallback(async () => {
    try {
      const d = await lireJson(`/api/sante/relecture?${new URLSearchParams({ etat, theme, type, n: TAILLE })}`);
      setData(d); setErreur('');
    } catch (err) { setErreur(err.message); }
  }, [etat, theme, type]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger(); }, [charger]);

  function fait(id) {
    const reste = data.questions.filter(q => q.id !== id);
    setData({ total: data.total - 1, questions: reste });
    onChange();
    if (!reste.length) charger();
  }

  return (
    <>
      <p className="sante-intro">Tout est visible dans l&apos;app, sauf ce que vous jetez. Garder ou corriger ajoute la mention « Relu par un pharmacien ».</p>
      <div className="sante-filtres">
        <label>Thème
          <select value={theme} onChange={e => setTheme(e.target.value)}>
            <option value="">Tous</option>
            {themes.map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label>Type
          <select value={type} onChange={e => setType(e.target.value)}>
            {TYPES.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
        </label>
        <label>État
          <select value={etat} onChange={e => setEtat(e.target.value)}>
            {ETATS.map(([v, nom]) => <option key={v} value={v}>{nom} ({compte?.[v] ?? 0})</option>)}
          </select>
        </label>
      </div>
      {erreur && <div className="error-banner" role="alert">{erreur}</div>}
      {data && !data.questions.length && <p className="sante-intro">Rien à afficher ici.</p>}
      {data?.questions.map(q => <CarteRelecture key={`${q.id}-${etat}`} q={q} onFait={fait} />)}
    </>
  );
}

// ── Écran principal ──────────────────────────────────────────────────────────
export default function EspaceSante({ isAdmin, demande }) {
  const [infos, setInfos] = useState(null);
  const [erreur, setErreur] = useState('');
  const [onglet, setOnglet] = useState('parcours');
  const [serie, setSerie] = useState(null);
  const [articles, setArticles] = useState([]);
  const [article, setArticle] = useState(null);

  const charger = useCallback(async () => {
    try {
      const [t, a] = await Promise.all([lireJson('/api/sante/themes'), lireJson('/api/sante/articles').catch(() => ({ articles: [] }))]);
      setInfos(t); setArticles(a.articles); setErreur('');
    }
    catch (err) { setErreur(err.message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger(); }, [charger]);

  const lancer = useCallback(async ({ theme, type, q }) => {
    try {
      const d = await lireJson(`/api/sante/questions?${new URLSearchParams(q ? { q, n: TAILLE } : { theme, type, n: TAILLE })}`);
      if (!d.questions.length) {
        setSerie(null);
        toast.warn(q ? `Aucune question sur « ${q} » pour l'instant.` : 'Aucune question disponible ici.');
        return;
      }
      setArticle(null);
      setSerie({ questions: d.questions, sujet: theme || q });
    } catch (err) { toast.error(err.message); }
  }, []);

  const lancerParcours = useCallback(async p => {
    try {
      const d = await lireJson(p.revision ? '/api/sante/parcours/revision' : `/api/sante/parcours/etape?${new URLSearchParams(p)}`);
      if (!d.questions.length) { setSerie(null); toast.warn('Rien à revoir pour l’instant.'); return; }
      setSerie({ questions: d.questions, sujet: p.theme || 'Révision', parcours: p, tour: Date.now() });
    } catch (err) { toast.error(err.message); }
  }, []);

  // Série choisie depuis l'accueil
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (demande) lancer(demande); }, [demande, lancer]);

  const themeArticle = article && infos?.themes.find(t => t.theme === article.theme);
  const rien = infos && !infos.themes.length && !articles.length;

  return (
    <>
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Questions de pharmacie</h2>
        </div>
        {!serie && !article && (
          <div className="sante-onglets" role="group" aria-label="Affichage">
            <button className="ghost-btn" aria-pressed={onglet === 'parcours'} onClick={() => setOnglet('parcours')}>Parcours</button>
            <button className="ghost-btn" aria-pressed={onglet === 'reviser'} onClick={() => { setOnglet('reviser'); charger(); }}>Par thème</button>
            {isAdmin && <button className="ghost-btn" aria-pressed={onglet === 'relire'} onClick={() => setOnglet('relire')}>Relire</button>}
          </div>
        )}
      </div>

      {erreur && <div className="error-banner" role="alert">{erreur} <button className="ghost-btn" onClick={charger}>Réessayer</button></div>}
      {!infos && !erreur && onglet !== 'parcours' && <div className="loader-inline"><div className="spinner" style={{ width: 20, height: 20 }} /></div>}

      {serie && (
        <Serie
          key={`${serie.tour || ''}${serie.questions.map(q => q.id).join()}`}
          questions={serie.questions} sujet={serie.sujet} parcours={serie.parcours}
          onFin={() => setSerie(null)} onEtape={lancerParcours}
        />
      )}

      {article && !serie && (
        <Article
          a={article}
          onRetour={() => setArticle(null)}
          onExercer={themeArticle && (() => lancer({ theme: article.theme, type: themeArticle.qcm ? 'qcm' : 'ouverte' }))}
        />
      )}

      {infos && !serie && !article && onglet === 'relire' && isAdmin && (
        <Relecture themes={infos.tousThemes || []} compte={infos.relecture} onChange={() => { charger(); eventBus.emit('sante:relue'); }} />
      )}

      {!serie && !article && onglet === 'parcours' && <Parcours onEtape={lancerParcours} onRevision={() => lancerParcours({ revision: true })} />}

      {infos && !serie && !article && onglet === 'reviser' && (
        <>
          <p className="sante-intro">
            {!rien
              ? 'Des questions et des articles avec leurs sources. Aucun jeton utilisé.'
              : 'Aucune question disponible pour le moment.'}
          </p>
          {rien && <Vide type="fiole">Bientôt : des questions, thème par thème.</Vide>}
          <div className="sante-themes">
            {infos.themes.map(t => (
              <div key={t.theme} className="sante-theme">
                <Dessin nom={t.theme} fond />
                <h3>{t.theme}</h3>
                <div className="sante-theme-actions">
                  {t.qcm > 0 && <button className="ghost-btn" onClick={() => lancer({ theme: t.theme, type: 'qcm' })}>{pluriel(t.qcm, 'QCM').replace('QCMs', 'QCM')}</button>}
                  {t.ouverte > 0 && <button className="ghost-btn" onClick={() => lancer({ theme: t.theme, type: 'ouverte' })}>{pluriel(t.ouverte, 'carte')}</button>}
                </div>
              </div>
            ))}
          </div>
          {articles.length > 0 && (
            <section className="sante-lire">
              <h3>À lire</h3>
              <ul>
                {articles.map(a => (
                  <li key={a.id}>
                    <button type="button" onClick={() => setArticle(a)}>
                      <strong>{a.question}</strong><span>{a.theme}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="sante-credit">
            {infos.credit.texte} <a href={infos.credit.licence} target="_blank" rel="noopener noreferrer">Voir la licence</a>.
            {' '}Pour réviser, pas pour soigner : en pratique, suivez les protocoles nationaux en vigueur.
          </p>
        </>
      )}
    </>
  );
}
