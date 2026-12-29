import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../utils/apiFetch';
import './Onboarding.css';

const LEVELS = [
  { value: 'licence',       icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>, label: 'Licence',       sub: 'Bac+3' },
  { value: 'master',        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>, label: 'Master',        sub: 'Bac+5' },
  { value: 'doctorat',      icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"/></svg>, label: 'Doctorat',      sub: 'Pharmacie, médecine…' },
  { value: 'professionnel', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="12" y1="12" x2="12" y2="12" strokeWidth="3"/><path d="M2 12h20"/></svg>, label: 'Professionnel', sub: 'En activité' },
  { value: 'autre',         icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>, label: 'Autre',         sub: 'Précisez…' },
];

const DOMAINS = [
  { value: 'pharmacie', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7z"/><path d="m8.5 8.5 7 7"/></svg>, label: 'Pharmacie' },
  { value: 'médecine', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3v6a5 5 0 0 0 10 0V3"/><path d="M10 14v2a5 5 0 0 0 10 0v-3"/><circle cx="20" cy="11" r="2"/></svg>, label: 'Médecine' },
  { value: 'soins infirmiers', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>, label: 'Soins infirmiers' },
  { value: 'sage-femme', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/><circle cx="12" cy="17" r="1.5"/></svg>, label: 'Sage-femme' },
  { value: 'odontologie', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5c-2-2-7-2-7 3 0 4 2 5 2 9 0 3 3 3 3 0 0-2 1-3 2-3s2 1 2 3c0 3 3 3 3 0 0-4 2-5 2-9 0-5-5-5-7-3z"/></svg>, label: 'Odontologie' },
  { value: 'biologie médicale', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M8 15h8"/></svg>, label: 'Biologie médicale' },
  { value: 'santé publique', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/></svg>, label: 'Santé publique' },
  { value: 'kinésithérapie', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="4" r="2"/><path d="M4 9h16M12 9v6M12 15l-4 6M12 15l4 6"/></svg>, label: 'Kinésithérapie' },
  { value: 'autre', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg>, label: 'Autre filière de santé' },
];

const SPECIALTY_SUGGESTIONS = {
  'pharmacie': ['Officine', 'Pharmacie hospitalière', 'Industrie du médicament', 'Réglementation', 'Pharmacologie'],
  'médecine': ['Médecine générale', 'Pédiatrie', 'Chirurgie', 'Gynécologie-obstétrique', 'Cardiologie', 'Maladies infectieuses'],
  'soins infirmiers': ['Soins généraux', 'Bloc opératoire', 'Anesthésie-réanimation', 'Santé communautaire'],
  'sage-femme': ['Suivi de grossesse', 'Accouchement', 'Nouveau-né', 'Planification familiale'],
  'odontologie': ['Chirurgie buccale', 'Orthodontie', 'Parodontologie', 'Prothèse'],
  'biologie médicale': ['Biochimie', 'Hématologie', 'Microbiologie', 'Parasitologie', 'Immunologie'],
  'santé publique': ['Épidémiologie', 'Nutrition', 'Gestion des services de santé', 'Vaccination'],
  'kinésithérapie': ['Rééducation', 'Neurologie', 'Traumatologie', 'Sport'],
};

export default function Onboarding({ onDone }) {
  const { user, setUser } = useAuth();
  const modalRef = useRef(null);
  const [step, setStep]               = useState(1);
  const [name, setName]               = useState(user?.name || '');
  const [level, setLevel]             = useState('');
  const [levelCustom, setLevelCustom] = useState('');
  const [domain, setDomain]           = useState('');
  const [domainCustom, setDomainCustom] = useState('');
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
  }, [step, domain, specialty, level, levelCustom, domainCustom, specCustom]);

  function scrollModalDown() {
    modalRef.current?.scrollBy({ top: Math.round(window.innerHeight * 0.42), behavior: 'smooth' });
  }

  function selectDomain(d) {
    if (domain === d) return;
    setDomain(d);
    setSpecialty('');
    setSpecCustom('');
  }

  function getFinalLevel() {
    return level === 'autre' ? (levelCustom.trim() || 'autre') : level;
  }

  function getFinalDomain() {
    return domain === 'autre' ? (domainCustom.trim() || 'autre') : domain;
  }

  function getFinalSpecialty() {
    if (!specialty) return null;
    return specialty === '__autre__' ? (specCustom.trim() || null) : specialty;
  }

  const canProceedStep2 = level && (level !== 'autre' || levelCustom.trim());
  const canProceedStep3 = domain && (domain !== 'autre' || domainCustom.trim());

  const suggestions = SPECIALTY_SUGGESTIONS[domain] || [];

  async function submit(skip = false) {
    setLoading(true);
    try {
      const finalDomain = getFinalDomain();
      const r = await apiFetch('/api/auth/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(skip ? { level: null, domains: [], specialty: null, name: null } : {
          level:     getFinalLevel(),
          domains:   finalDomain ? [finalDomain] : [],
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
              <p>Entrez votre prénom et nom pour personnaliser votre espace Jangalai.</p>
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
              <p>Jangalai adaptera le contenu généré à votre profil académique.</p>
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

        {/* ── Step 3 : Domaine principal + Spécialité ── */}
        {step === 3 && (
          <>
            <div className="ob-header">
              <h2>Votre <em>filière</em> de santé ?</h2>
              <p>Jangalai est réservé aux études de santé.</p>
            </div>

            <div className="ob-grid ob-grid-3">
              {DOMAINS.map(d => (
                <div
                  key={d.value}
                  className={`ob-card ${domain === d.value ? 'selected' : ''}`}
                  onClick={() => selectDomain(d.value)}
                >
                  <div className="ob-icon">{d.icon}</div>
                  <div className="ob-label">{d.label}</div>
                </div>
              ))}
            </div>

            {domain === 'autre' && (
              <input
                className="ob-custom-input"
                type="text"
                placeholder="Ex : Diététique, Optique, Imagerie médicale…"
                value={domainCustom}
                onChange={e => setDomainCustom(e.target.value)}
                autoFocus
                maxLength={60}
              />
            )}

            {/* Spécialité — apparaît si le domaine a des suggestions */}
            {suggestions.length > 0 && (
              <div className="ob-spec-section">
                <div className="ob-spec-label">
                  Spécialité <span className="ob-spec-optional">(optionnel)</span>
                </div>
                <div className="ob-spec-chips">
                  {suggestions.map(s => (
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
                    placeholder="Ex : Toxicologie, Neurochirurgie…"
                    value={specCustom}
                    onChange={e => setSpecCustom(e.target.value)}
                    autoFocus
                    maxLength={80}
                  />
                )}
              </div>
            )}

            <div className="ob-actions">
              <button className="ob-btn-back" onClick={() => setStep(2)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg> Retour
              </button>
              <button
                className="ob-btn-primary"
                disabled={!canProceedStep3 || loading}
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
