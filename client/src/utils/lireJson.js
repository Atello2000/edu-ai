import { apiFetch } from './apiFetch';

/** Appel d'API qui renvoie le JSON, ou lève une erreur lisible (avec `statut`). */
export async function lireJson(url, options) {
  const res = await apiFetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Le chargement a échoué. Réessayez.'), { statut: res.status });
  return data;
}
