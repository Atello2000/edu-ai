import { useState, useEffect } from 'react';
import { apiFetch } from '../utils/apiFetch';

/** La section « Questions de pharmacie » reste cachée aux étudiants tant qu'aucune question n'a été validée. */
export function useSanteOuvert(user) {
  const isAdmin = !!user?.is_admin;
  const id = user?.id;
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (!id || isAdmin) return undefined;
    let actif = true;
    apiFetch('/api/sante/themes')
      .then(res => (res.ok ? res.json() : null))
      .then(d => { if (actif) setOuvert(!!d?.themes?.length); })
      .catch(() => {});
    return () => { actif = false; };
  }, [id, isAdmin]);
  return isAdmin || ouvert;
}
