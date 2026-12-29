import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useT } from '../i18n';
import Logo from '../components/Logo';
import LanguageSwitcher from '../components/LanguageSwitcher';
import './Landing.css';

// Même règle que PlansModal : verrouillé tant que VITE_PAYMENTS_LOCKED ne vaut pas 'false'.
const PAYMENTS_LOCKED = import.meta.env.VITE_PAYMENTS_LOCKED !== 'false';
// Tant que les paiements sont fermés, l'accueil ne montre ni tarifs ni options
// payantes (section Tarifs, liens, questions FAQ abonnement/recharge). Ils
// réapparaissent d'eux-mêmes avec VITE_PAYMENTS_LOCKED=false sur Vercel.
const SHOW_PRICING = !PAYMENTS_LOCKED;

const Ico = ({ d, size = 26, children }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d ? <path d={d} /> : children}</svg>
);
const LIVRE  = 'M5 4h13v16H7a2 2 0 0 1-2-2V4zM5 18a2 2 0 0 1 2-2h11';
const FICHIER = 'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6';
const Fleche = () => (
  <svg aria-hidden="true" viewBox="0 0 92 70" width="92" height="70" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 12c30-14 58 2 48 20s-30 4-16-6 34 8 44 32M82 58l-16-6M82 58l4-17" /></svg>
);
const Flamme = ({ size = 40 }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size}><path d="M12 2c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 1.5-5 3-6 0 2 1 3 2 3 1-3 0-6 2-10z" fill="#E8590C" /><path d="M12 11c1 2 3 3 3 6a3 3 0 0 1-6 0c0-2 2-3 3-6z" fill="#F1CF7A" /></svg>
);
const Gelule = () => (
  <svg aria-hidden="true" viewBox="0 0 200 128" width="170" height="108" strokeLinecap="round" fill="none"><g transform="rotate(-28 100 62)"><rect x="34" y="38" width="132" height="54" rx="27" fill="#5B21B6" /><rect x="34" y="32" width="132" height="54" rx="27" fill="#E4DAFC" /><path d="M100 32h39a27 27 0 0 1 0 54h-39z" fill="#F472A0" /><path d="M112 45h28" stroke="#fff" strokeWidth="7" opacity=".6" /></g><circle cx="42" cy="104" r="13" fill="#E4DAFC" /><path d="M34 104h16" stroke="#7C3AED" strokeWidth="3" /><circle cx="166" cy="24" r="10" fill="#F1CF7A" /></svg>
);

/** Une vraie question à laquelle on peut répondre, sans compte. */
function Demo({ t }) {
  const [choix, setChoix] = useState(null);
  const juste = choix === 1;
  return (
    <div className="acc-tel"><div className="acc-ecran">
      <div className="acc-avance"><span className="acc-barres" aria-hidden="true">{[1, 1, 1, 0, 0].map((f, i) => <i key={i} className={f ? 'on' : ''} />)}</span><Flamme size={24} />5</div>
      <p className="acc-num">{t('landing.demo.count')}</p>
      <h2>{t('landing.demo.question')}</h2>
      <div className="acc-choix">
        {['o1', 'o2', 'o3', 'o4'].map((k, i) => {
          const bon = choix !== null && i === 1, faux = choix === i && i !== 1;
          return (
            <button key={k} type="button" className={bon ? 'bon' : faux ? 'faux' : ''} aria-disabled={choix !== null} onClick={() => choix === null && setChoix(i)}>
              <span>{t(`landing.demo.${k}`)}</span>
              {(bon || faux) && <strong>{t(faux ? 'landing.demo.yours' : juste ? 'landing.demo.right' : 'landing.demo.good')}</strong>}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">{choix !== null && (
        <div className={`acc-retour ${juste ? 'bon' : 'faux'}`}>
          <p><strong>{t(juste ? 'landing.demo.right' : 'landing.demo.wrong')}</strong>{t('landing.demo.why')}</p>
          <button type="button" className="acc-btn" onClick={() => setChoix(null)}>{t('landing.demo.again')}</button>
        </div>
      )}</div>
    </div></div>
  );
}

function CarteDemo({ t }) {
  const [dos, setDos] = useState(false);
  return <button type="button" className="acc-carte" onClick={() => setDos(d => !d)}>{t(dos ? 'landing.tools.cardBack' : 'landing.tools.cardFront')}<small>{t('landing.tools.cardHint')}</small></button>;
}

const ONDES = [16, 30, 46, 26, 58, 38, 66, 30, 50, 22, 42, 60, 34, 52, 24, 44, 30, 18];

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`faq-item ${open ? 'open' : ''}`}>
      <button
        type="button"
        className="faq-q"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
      >{q}</button>
      <div className="faq-a" hidden={!open}>{a}</div>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { t } = useT();
  useTheme();
  const navigate = useNavigate();

  useEffect(() => { if (user) navigate('/app'); }, [user, navigate]);

  return (
    <div className="acc">
      <div className="acc-haut">
      <header className="acc-entete">
        <Link to="/" className="acc-logo"><Logo size={30} /></Link>
        <nav aria-label="Sections">
          <a href="#features">{t('landing.nav.features')}</a>
          {SHOW_PRICING && <a href="#pricing">{t('landing.nav.pricing')}</a>}
          <a href="#faq">{t('landing.nav.faq')}</a>
        </nav>
        <LanguageSwitcher />
        <Link to="/login" className="acc-btn petit">{t('landing.nav.login')}</Link>
      </header>

      <section className="acc-large acc-hero">
        <h1>{t('landing.hero.title1')}<br /><span className="surligne">{t('landing.hero.title2')}</span></h1>
        <p className="acc-chapo">{t('landing.hero.subtitle')}</p>
        <Link to="/login?tab=register" className="acc-btn grand">{t('landing.hero.cta')}</Link>
        <div className="acc-scene">
          <div className="acc-cote">
            <div className="acc-papier ligne">
              <p className="main titre">{t('landing.hero.noteTitle')}</p>
              <p className="main">{t('landing.hero.noteText')}</p>
              <Gelule />
            </div>
            <div className="acc-fleche"><span className="main">{t('landing.hero.noteLabel')}</span><Fleche /></div>
          </div>
          <Demo t={t} />
          <div className="acc-cote">
            <div className="acc-fleche retour"><Fleche /><span className="main">{t('landing.hero.sheetLabel')}</span></div>
            <div className="acc-papier droite">
              <strong className="acc-t">{t('landing.hero.sheetTitle')}</strong>
              <p><span className="surligne">{t('landing.hero.sheetMark')}</span>{t('landing.hero.sheetText')}</p>
              <p className="acc-piege"><strong>{t('landing.hero.sheetTrap')}</strong> {t('landing.hero.sheetTrapText')}</p>
            </div>
            <div className="acc-serie"><Flamme /><span><strong>{t('landing.hero.streak')}</strong>{t('landing.hero.streakText')}</span></div>
          </div>
        </div>
      </section>
      </div>

      <section className="acc-large acc-outils" id="features">
        <h2>{t('landing.tools.title')}</h2>
        <div className="acc-grille">
          <article className="or"><h3>{t('landing.tools.sheet')}</h3><p>{t('landing.tools.sheetText')}</p>
            <div className="acc-feuille"><strong className="acc-t">{t('landing.tools.sheetHead')}</strong>
              <p className="acc-ligne"><span>{t('landing.tools.sheetA')}</span><strong>{t('landing.tools.sheetAv')}</strong></p>
              <p className="acc-ligne"><span>{t('landing.tools.sheetB')}</span><strong>{t('landing.tools.sheetBv')}</strong></p>
              <span className="surligne">{t('landing.tools.sheetMark')}</span></div></article>
          <article className="violet"><h3>{t('landing.tools.cards')}</h3><p>{t('landing.tools.cardsText')}</p>
            <div className="acc-feuille"><CarteDemo t={t} /></div></article>
          <article className="vert"><h3>{t('landing.tools.tutor')}</h3><p>{t('landing.tools.tutorText')}</p>
            <div className="acc-feuille"><p className="acc-bulle">{t('landing.tools.tutorQ')}</p><p>{t('landing.tools.tutorA')}</p></div></article>
          <article className="rose"><h3>{t('landing.tools.audio')}</h3><p>{t('landing.tools.audioText')}</p>
            <div className="acc-feuille"><strong className="acc-t">{t('landing.tools.audioHead')}</strong>
              <div className="acc-ondes" aria-hidden="true">{ONDES.map((h, i) => <i key={i} className={i < 11 ? 'lu' : ''} style={{ height: h }} />)}</div>
              <p className="acc-ligne nu"><span>1:42</span><span>3:05</span></p></div></article>
        </div>
      </section>

      <section className="acc-large acc-etapes" id="how-it-works">
        <div className="acc-etape">
          <div className="acc-image bleu"><div className="acc-formats">
            <span><Ico d={FICHIER} size={44} />PDF</span><span><Ico d={FICHIER} size={44} />PowerPoint</span><span><Ico d={FICHIER} size={44} />Word</span>
          </div></div>
          <div className="acc-texte"><h3>{t('landing.how.s1')}</h3><p>{t('landing.how.s1Text')}</p></div>
        </div>
        <div className="acc-etape inverse">
          <div className="acc-image or"><div className="acc-bloc">
            <strong className="acc-t">{t('landing.how.s2Card')}</strong>
            <p className="acc-ligne"><span><i className="pt violet" />{t('landing.how.s2a')}</span><strong>6</strong></p>
            <p className="acc-ligne"><span><i className="pt rose" />{t('landing.how.s2b')}</span><strong>1</strong></p>
            <p className="acc-ligne nu"><span><i className="pt bleu" />{t('landing.how.s2c')}</span><strong>2</strong></p>
          </div></div>
          <div className="acc-texte"><h3>{t('landing.how.s2')}</h3><p>{t('landing.how.s2Text')}</p></div>
        </div>
        <div className="acc-etape">
          <div className="acc-image vert"><div className="acc-bloc acc-chemin">
            {[['s3a', 'done', 'fait'], ['s3b', 'done', 'fait'], ['s3c', 'today', 'jour'], ['s3d', 'tomorrow', ''], ['s3e', 'date', 'exam']].map(([n, q, c]) => (
              <span key={n} className={c}><i aria-hidden="true"><Ico d={c === 'exam' ? 'M5 20v-7M12 20V5M19 20v-10' : LIVRE} /></i><strong>{t(`landing.how.${n}`)}</strong>{t(`landing.how.${q}`)}</span>
            ))}
          </div></div>
          <div className="acc-texte"><h3>{t('landing.how.s3')}</h3><p>{t('landing.how.s3Text')}</p></div>
        </div>
      </section>

      {SHOW_PRICING && (
      <div className="pricing-section" id="pricing">
        <div className="pricing-inner">
          <div className="section-label">{t('landing.pricing.label')}</div>
          <h2 className="" style={{ marginBottom: '.75rem' }}>{t('landing.pricing.title')}<em>{t('landing.pricing.titleEm')}</em></h2>
          <p className="" style={{ color: 'var(--muted)', fontSize: '.95rem', marginBottom: '2.5rem' }}>{t('landing.pricing.subtitle')}</p>
          <div className="pricing-grid">
            <div className="price-card">
              <div className="plan-name">{t('landing.pricing.freeName')}</div>
              <div className="plan-price">{t('landing.pricing.freePrice')}</div>
              <div className="plan-desc">{t('landing.pricing.freeDesc')}</div>
              <div className="plan-features">
                <div className="plan-feat"><strong>{t('landing.pricing.freeJetons')}</strong>{t('landing.pricing.freeJetonsRest')}</div>
                <div className="plan-feat">{t('landing.pricing.freeF2')}</div>
                <div className="plan-feat">{t('landing.pricing.freeF3')}</div>
                <div className="plan-feat">{t('landing.pricing.freeF4')}</div>
                <div className="plan-feat">{t('landing.pricing.freeF5')}</div>
                <div className="plan-feat">{t('landing.pricing.freeF6')}</div>
                <div className="plan-feat">{t('landing.pricing.freeF7')}</div>
                <div className="plan-feat">{t('landing.pricing.freeF8')}</div>
              </div>
              <Link to="/login"><button className="plan-cta">{t('landing.pricing.freeCta')}</button></Link>
            </div>

            {/* ── Recharge ponctuelle ── */}
            <div className="price-card price-card-topup">
              <div className="plan-name">{t('landing.pricing.topupName')}</div>
              <div className="plan-price topup-price">{t('landing.pricing.topupPrice')} <span>{t('landing.pricing.topupCurrency')}</span></div>
              <div className="plan-desc">{t('landing.pricing.topupDesc')}</div>
              <div className="plan-features">
                <div className="plan-feat"><strong>{t('landing.pricing.topupJetons')}</strong>{t('landing.pricing.topupJetonsRest')}</div>
                <div className="plan-feat">{t('landing.pricing.topupF2')}</div>
                <div className="plan-feat">{t('landing.pricing.topupF3')}</div>
                <div className="plan-feat">{t('landing.pricing.topupF4')}</div>
                <div className="plan-feat">{t('landing.pricing.topupF5')}</div>
              </div>
              <Link to="/login?tab=register"><button className="plan-cta plan-cta-topup">{t('landing.pricing.topupCta')}</button></Link>
            </div>

            <div className="price-card featured">
              <div className="plan-name">{t('landing.pricing.proName')}</div>
              <div className="plan-price">{t('landing.pricing.proPrice')} <span>{t('landing.pricing.perMonth')}</span></div>
              <div className="plan-desc">{t('landing.pricing.proDesc')}</div>
              <div className="plan-features">
                <div className="plan-feat"><strong>{t('landing.pricing.proJetons')}</strong>{t('landing.pricing.proJetonsRest')}</div>
                <div className="plan-feat">{t('landing.pricing.proF2')}</div>
                <div className="plan-feat">{t('landing.pricing.proF3')}</div>
                <div className="plan-feat">{t('landing.pricing.proF4')}</div>
                <div className="plan-feat">{t('landing.pricing.proF5')}</div>
                <div className="plan-feat">{t('landing.pricing.proF6')}</div>
                <div className="plan-feat">{t('landing.pricing.proF7')}</div>
                <div className="plan-feat">{t('landing.pricing.proF8')}</div>
              </div>
              <Link to="/login"><button className="plan-cta">{t('landing.pricing.proCta')}</button></Link>
            </div>
            <div className="price-card">
              <div className="plan-name">{t('landing.pricing.maxName')}</div>
              <div className="plan-price">{t('landing.pricing.maxPrice')} <span>{t('landing.pricing.perMonth')}</span></div>
              <div className="plan-desc">{t('landing.pricing.maxDesc')}</div>
              <div className="plan-features">
                <div className="plan-feat"><strong>{t('landing.pricing.maxJetons')}</strong>{t('landing.pricing.maxJetonsRest')}</div>
                <div className="plan-feat">{t('landing.pricing.maxF2')}</div>
                <div className="plan-feat">{t('landing.pricing.maxF3')}</div>
                <div className="plan-feat">{t('landing.pricing.maxF4')}</div>
                <div className="plan-feat">{t('landing.pricing.maxF5')}</div>
                <div className="plan-feat">{t('landing.pricing.maxF6')}</div>
                <div className="plan-feat">{t('landing.pricing.maxF7')}</div>
              </div>
              <Link to="/login"><button className="plan-cta">{t('landing.pricing.maxCta')}</button></Link>
            </div>
          </div>

        </div>
      </div>
      )}

      <section className="acc-large acc-faq" id="faq">
        <h2>{t('landing.faq.title')}{t('landing.faq.titleEm')}</h2>
        <div className="faq">
          <FaqItem q={t('landing.faq.q1')} a={t(SHOW_PRICING ? 'landing.faq.a1' : 'landing.faq.a1Free')} />
          <FaqItem q={t('landing.faq.q2')} a={t('landing.faq.a2')} />
          <FaqItem q={t('landing.faq.q3')} a={t('landing.faq.a3')} />
          <FaqItem q={t('landing.faq.q4')} a={t('landing.faq.a4')} />
          <FaqItem q={t('landing.faq.q5')} a={t('landing.faq.a5')} />
          <FaqItem q={t('landing.faq.q6')} a={t('landing.faq.a6')} />
          <FaqItem q={t('landing.faq.q7')} a={t(SHOW_PRICING ? 'landing.faq.a7' : 'landing.faq.a7Free')} />
          <FaqItem q={t('landing.faq.q8')} a={t('landing.faq.a8')} />
          <FaqItem q={t('landing.faq.q9')} a={t('landing.faq.a9')} />
          {SHOW_PRICING && <FaqItem q={t('landing.faq.q10')} a={t('landing.faq.a10')} />}
          {SHOW_PRICING && <FaqItem q={t('landing.faq.q11')} a={t('landing.faq.a11')} />}
        </div>
      </section>

      <section className="acc-wolof"><div className="acc-large">
        <p lang="wo">jàng</p>
        <div><h2>{t('landing.wolof.title')}</h2><p>{t('landing.wolof.text')}</p></div>
      </div></section>

      <footer>
        <p className="acc-fin">{t('landing.cta.title')}</p>
        <Link to="/login?tab=register" className="acc-btn blanc">{t('landing.hero.cta')}</Link>
        <p>{t('landing.cta.note')}</p>
        <div className="acc-liens">
          <a href="#features">{t('landing.footer.features')}</a>
          {SHOW_PRICING && <a href="#pricing">{t('landing.footer.pricing')}</a>}
          <a href="#faq">{t('landing.footer.faq')}</a>
          <Link to="/login">{t('landing.footer.login')}</Link>
          <Link to="/cgu">{t('landing.footer.cgu')}</Link>
          <Link to="/confidentialite">{t('landing.footer.privacy')}</Link>
        </div>
        <div>{t('landing.footer.copyright')}</div>
      </footer>
    </div>
  );
}
