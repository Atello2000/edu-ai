import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/apiFetch';
import eventBus from '../utils/eventBus';

/**
 * Thèmes de la banque ayant au moins une question validée par le pharmacien.
 * `themes` vaut null pendant le chargement. La section « Questions de pharmacie »
 * reste cachée aux autres comptes tant que rien n'est validé.
 */
export function useSanteThemes(user) {
  const id = user?.id;
  const [themes, setThemes] = useState(null);
  const [articles, setArticles] = useState(0);
  useEffect(() => {
    if (!id) return undefined;
    let actif = true;
    const lire = () => apiFetch('/api/sante/themes')
      .then(res => (res.ok ? res.json() : null))
      .then(d => { if (actif) { setThemes(d?.themes || []); setArticles(d?.articles || 0); } })
      .catch(() => { if (actif) setThemes(t => t || []); });
    lire();
    const arreter = eventBus.on('sante:relue', lire);
    return () => { actif = false; arreter(); };
  }, [id]);
  return { themes, visible: !!user?.is_admin || !!themes?.length || articles > 0 };
}
