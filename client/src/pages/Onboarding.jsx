import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../utils/apiFetch';
import './Onboarding.css';

const LEVELS = [
  { value: '1re ou 2e année de pharmacie', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>, label: '1re ou 2e année', sub: 'Bases scientifiques' },
  { value: '3e ou 4e année de pharmacie', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>, label: '3e ou 4e année', sub: 'Médicament et maladies' },
  { value: '5e ou 6e année de pharmacie', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"/></svg>, label: '5e ou 6e année', sub: 'Stages et thèse' },
  { value: 'professionnel', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="12" y1="12" x2="12" y2="12" strokeWidth="3"/><path d="M2 12h20"/></svg>, label: 'En exercice', sub: 'Officine, hôpital, industrie…' },
  { value: 'autre', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>, label: 'Autre', sub: 'Précisez…' },
];

// L'app est réservée à la pharmacie : le domaine n'est plus demandé.
const DOMAINE = 'pharmacie';

const INTERETS = ['Officine', 'Pharmacie hospitalière', 'Industrie du médicament', 'Réglementation', 'Biologie médicale', 'Pharmacologie', 'Santé publique'];

export default function Onboarding({ onDone }) {
  const { user, setUser } = useAuth();
  const modalRef = useRef(null);
  const [step, setStep]               = useState(1);
  const [name, setName]               = useState(user?.name || '');
  const [level, setLevel]             = useState('');
  const [levelCustom, setLevelCustom] = useState('');
  const [specialty, setSpecialty]     = useState('');
  const [specCustom, setSpecCustom]   = useState('');
  const [loading, setLoading]         = useState(false);
  const [showScrollCue, setShowScrollCue] = useState(false);

  function updateScrollCue() {
    const modal = modalRef.current;
    if (!modal) return;
    const remaining = modal.scrollHeight - modal.scrollTop - modal.clientHeight;
    setShowScrollCue(remaining > 18);
  }

  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return undefined;

    const update = () => updateScrollCue();
    const frame = requestAnimationFrame(update);
    modal.addEventListener('scroll', update, { passive: true });

    let resizeObserver = null;
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(update);
      resizeObserver.observe(modal);
    }

    return () => {
      cancelAnimationFrame(frame);
      modal.removeEventListener('scroll', update);
      resizeObserver?.disconnect();
    };
  }, [step, specialty, level, levelCustom, specCustom]);

  function scrollModalDown() {
    modalRef.current?.scrollBy({ top: Math.round(window.innerHeight * 0.42), behavior: 'smooth' });
  }

  function getFinalLevel() {
    return level === 'autre' ? (levelCustom.trim() || 'autre') : level;
  }

  function getFinalSpecialty() {
    if (!specialty) return null;
    return specialty === '__autre__' ? (specCustom.trim() || null) : specialty;
  }

  const canProceedStep2 = level && (level !== 'autre' || levelCustom.trim());

  async function submit(skip = false) {
    setLoading(true);
    try {
      const r = await apiFetch('/api/auth/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(skip ? { level: null, domains: [DOMAINE], specialty: null, name: null } : {
          level:     getFinalLevel(),
          domains:   [DOMAINE],
          specialty: getFinalSpecialty(),
          name:      name.trim() || null,
        }),
      });
      const data = await r.json();
      if (data.user) setUser(data.user);
      onDone?.();
    } catch { onDone?.(); }
    finally { setLoading(false); }
  }

  return (
    <div className="onboarding-overlay">
      <div className="onboarding-modal" ref={modalRef}>
        <div className="ob-progress">
          <div className={`ob-dot ${step >= 1 ? 'active' : ''}`} />
          <div className={`ob-dot ${step >= 2 ? 'active' : ''}`} />
          <div className={`ob-dot ${step >= 3 ? 'active' : ''}`} />
        </div>

        {/* ── Step 1 : Nom et Prénom ── */}
        {step === 1 && (
          <>
            <div className="ob-header">
              <h2>Comment devrions-nous vous <em>appeler</em> ?</h2>
              <p>Entrez votre prénom et nom pour personnaliser votre espace Jangpharma.</p>
            </div>
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '.5rem', margin: '2rem 0' }}>
              <input
                className="ob-custom-input"
                type="text"
                placeholder="Ex : Aminata Diop"
                value={name}
                onChange={e => setName(e.target.value)}
                autoFocus
                maxLength={60}
                style={{ width: '100%', margin: 0 }}
              />
            </div>
            <div className="ob-actions">
              <button className="ob-btn-skip" onClick={() => submit(true)}>Passer</button>
              <button className="ob-btn-primary" disabled={!name.trim()} onClick={() => setStep(2)}>
                Continuer <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
              </button>
            </div>
          </>
        )}

        {/* ── Step 2 : Niveau ── */}
        {step === 2 && (
          <>
            <div className="ob-header">
              <h2>Quel est votre <em>niveau</em> d&apos;études ?</h2>
              <p>Jangpharma adaptera le contenu généré à votre profil académique.</p>
            </div>
            <div className="ob-grid">
              {LEVELS.map(l => (
                <div
                  key={l.value}
                  className={`ob-card ${level === l.value ? 'selected' : ''}`}
                  onClick={() => setLevel(l.value)}
                >
                  <div className="ob-icon">{l.icon}</div>
                  <div className="ob-label">{l.label}</div>
                  <div className="ob-sub">{l.sub}</div>
                </div>
              ))}
            </div>
            {level === 'autre' && (
              <input
                className="ob-custom-input"
                type="text"
                placeholder="Ex : Diplôme d’État, DES, formation continue…"
                value={levelCustom}
                onChange={e => setLevelCustom(e.target.value)}
                autoFocus
                maxLength={60}
              />
            )}
            <div className="ob-actions">
              <button className="ob-btn-back" onClick={() => setStep(1)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg> Retour
              </button>
              <button className="ob-btn-primary" disabled={!canProceedStep2} onClick={() => setStep(3)}>
                Continuer <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
              </button>
            </div>
          </>
        )}

        {/* ── Step 3 : Centre d'intérêt ── */}
        {step === 3 && (
          <>
            <div className="ob-header">
              <h2>Qu&apos;est-ce qui vous <em>intéresse</em> le plus ?</h2>
              <p>Choisissez un domaine de la pharmacie, ou continuez sans choisir.</p>
            </div>

            <div className="ob-spec-section">
              <div className="ob-spec-chips">
                {INTERETS.map(s => (
                  <button
                    key={s}
                    className={`ob-spec-chip ${specialty === s ? 'selected' : ''}`}
                    onClick={() => { setSpecialty(specialty === s ? '' : s); setSpecCustom(''); }}
                  >
                    {s}
                  </button>
                ))}
                <button
                  className={`ob-spec-chip ob-spec-other ${specialty === '__autre__' ? 'selected' : ''}`}
                  onClick={() => setSpecialty(specialty === '__autre__' ? '' : '__autre__')}
                >
                  + Autre…
                </button>
              </div>
              {specialty === '__autre__' && (
                <input
                  className="ob-custom-input"
                  type="text"
                  placeholder="Ex : Toxicologie, Pharmacognosie…"
                  value={specCustom}
                  onChange={e => setSpecCustom(e.target.value)}
                  autoFocus
                  maxLength={80}
                />
              )}
            </div>

            <div className="ob-actions">
              <button className="ob-btn-back" onClick={() => setStep(2)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg> Retour
              </button>
              <button
                className="ob-btn-primary"
                disabled={loading}
                onClick={() => submit(false)}
              >
                {loading ? 'Enregistrement…' : <>Commencer <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg></>}
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          className={`ob-scroll-cue ${showScrollCue ? 'visible' : ''}`}
          onClick={scrollModalDown}
          aria-label="Faire défiler vers le bas"
        >
          <span>Plus bas</span>
          <span className="ob-scroll-cue-arrow" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
