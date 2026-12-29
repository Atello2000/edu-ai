import { apiFetch } from './apiFetch';

/** Enregistre une série terminée (progression, série de jours). Silencieux en cas d'échec. */
export async function postActivity(topic, type, score = null, total = null) {
  try {
    await apiFetch('/api/activity', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, type, score, total }),
    });
  } catch { /* la révision reste utilisable hors ligne */ }
}
