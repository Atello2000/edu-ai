import { useState, useEffect, useCallback } from 'react';
import Dessin, { Vide } from './Dessin.jsx';
import { lireJson } from '../utils/lireJson';
import './Parcours.css';

const CLE = 'jangpharma-niveau';
const lireNiveau = () => { try { return localStorage.getItem(CLE) || 'L3'; } catch { return 'L3'; } };
const garderNiveau = n => { try { localStorage.setItem(CLE, n); } catch { /* le choix ne sera pas retenu */ } };

function Coche() {
  return <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Cadenas() {
  return <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M6 9V6.5a4 4 0 0 1 8 0V9" fill="none" stroke="currentColor" strokeWidth="2" /><rect x="4" y="9" width="12" height="8" rx="2" fill="currentColor" /></svg>;
}

function Matiere({ m, onEtape }) {
  const faites = m.etapes.filter(e => e.reussie).length;
  const enCours = m.etapes.find(e => e.ouverte && !e.reussie);
  return (
    <section className="parcours-matiere">
      <div className="parcours-tete">
        <Dessin nom={m.theme} fond />
        <div>
          <h3>{m.theme}</h3>
          <p>{faites === m.etapes.length ? 'Parcours terminé' : `${faites} sur ${m.etapes.length} étape${m.etapes.length > 1 ? 's' : ''}`}</p>
        </div>
      </div>
      <ol className="parcours-chemin">
        {m.etapes.map((e, i) => {
          const etat = e.reussie ? 'faite' : e.ouverte ? 'ouverte' : 'fermee';
          const score = e.meilleur !== null ? `, meilleur score ${e.meilleur} sur ${e.surTotal}` : '';
          const nom = { faite: 'réussie', ouverte: 'à faire', fermee: 'fermée' }[etat];
          return (
            <li key={e.n} className={etat}>
              <button type="button" disabled={!e.ouverte} aria-label={`${m.theme}, étape ${i + 1}, ${nom}${score}`} onClick={() => onEtape(m.theme, e.n)}>
                {e.reussie ? <Coche /> : e.ouverte ? i + 1 : <Cadenas />}
              </button>
              <span aria-hidden="true">{e.meilleur !== null ? `${e.meilleur}/${e.surTotal}` : ''}</span>
            </li>
          );
        })}
      </ol>
      {enCours && (
        <button type="button" className="act-btn blue" aria-label={`${enCours.meilleur !== null ? 'Réessayer' : faites ? 'Continuer' : 'Commencer'} : ${m.theme}`} onClick={() => onEtape(m.theme, enCours.n)}>
          {enCours.meilleur !== null ? 'Réessayer' : faites ? 'Continuer' : 'Commencer'}
        </button>
      )}
    </section>
  );
}

// Matières commencées et pas finies d'abord, pour reprendre sans chercher.
const commencee = m => m.etapes.some(e => e.meilleur !== null) && m.etapes.some(e => !e.reussie);
const enTete = l => [...l.filter(commencee), ...l.filter(m => !commencee(m))];

export default function Parcours({ onEtape, onRevision }) {
  const [niveau, setNiveau] = useState(lireNiveau);
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState('');
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    lireJson(`/api/sante/parcours?${new URLSearchParams({ niveau })}`)
      .then(d => { if (actif) { setData(d); setErreur(''); } })
      .catch(err => {
        if (!actif) return;
        // Choix enregistré devenu invalide : on revient au L3.
        if (err.statut === 400 && niveau !== 'L3') setNiveau('L3');
        else setErreur(err.message);
      });
    return () => { actif = false; };
  }, [niveau, essai]);

  const choisir = useCallback(n => { garderNiveau(n); setNiveau(n); }, []);
  const pret = data?.niveau === niveau;

  return (
    <>
      <p className="sante-intro">Choisissez votre niveau et avancez étape par étape. 7 bonnes réponses sur 10 ouvrent la suite. Aucun jeton utilisé.</p>
      {data && (
        <div className="parcours-niveaux" role="group" aria-label="Niveau">
          {data.niveaux.map(n => (
            <button key={n.id} type="button" className="ghost-btn" aria-pressed={n.id === niveau} disabled={!n.matieres} onClick={() => choisir(n.id)}>
              {n.nom}{!n.matieres && <small>Bientôt</small>}
            </button>
          ))}
        </div>
      )}
      {erreur && <div className="error-banner" role="alert">{erreur} <button className="ghost-btn" onClick={() => setEssai(e => e + 1)}>Réessayer</button></div>}
      {!pret && !erreur && <div className="loader-inline"><div className="spinner" style={{ width: 20, height: 20 }} /></div>}
      {pret && (
        <>
          {data.aRevoir > 0 && (
            <div className="parcours-revoir">
              <div>
                <strong>{data.aRevoir} question{data.aRevoir > 1 ? 's' : ''} à revoir</strong>
                <span>Chaque bonne réponse retire une question de la liste.</span>
              </div>
              <button type="button" className="act-btn blue" onClick={onRevision}>Revoir</button>
            </div>
          )}
          {!data.matieres.length && <Vide type="fiole">Bientôt : des questions pour ce niveau.</Vide>}
          <div className="parcours-liste">
            {enTete(data.matieres).map(m => <Matiere key={m.theme} m={m} onEtape={(theme, etape) => onEtape({ niveau, theme, etape })} />)}
          </div>
        </>
      )}
    </>
  );
}
