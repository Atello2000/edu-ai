const jwt    = require('jsonwebtoken');
const crypto = require('crypto');
const { prepare } = require('../db');
const logger = require('./logger');

// Entropie indépendante obligatoire en production — un secret dérivé du
// SESSION_SECRET ferait tomber les refresh tokens 7 jours avec lui.
if (!process.env.REFRESH_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('REFRESH_SECRET non configuré — variable obligatoire en production.');
}
const REFRESH_SECRET = process.env.REFRESH_SECRET || ((process.env.SESSION_SECRET || '') + ':refresh');

const JOUR_MS = 24 * 60 * 60 * 1000;
// « Se souvenir de moi » : true = coché, false = décoché, undefined = pas de choix
// (Google, inscription, sessions ouvertes avant cette option).
function refreshTtlMs(remember) {
  if (remember === true)  return 30 * JOUR_MS;
  if (remember === false) return JOUR_MS; // le cookie, lui, part à la fermeture du navigateur
  return 7 * JOUR_MS;
}
// Deux requêtes parallèles (deux onglets) peuvent présenter le même refresh
// token : pendant cette fenêtre, l'ancien token reste accepté sans re-rotation.
const ROTATION_GRACE_MS = 60 * 1000;

// Sans maxAge, le navigateur supprime le cookie à sa fermeture.
function sessionCookieOpts(remember, maxAge) {
  const opts = {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  };
  if (remember !== false) opts.maxAge = maxAge;
  return opts;
}
const refreshCookieOpts = remember => sessionCookieOpts(remember, refreshTtlMs(remember));
const accessCookieOpts  = remember => sessionCookieOpts(remember, 60 * 60 * 1000); // 1h

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// Les timestamps PostgreSQL ont une précision supérieure à celle de JWT (secondes).
// Après une révocation, le prochain token doit avoir un iat strictement supérieur,
// même si l'utilisateur se reconnecte dans la même seconde.
function issuedAtAfterRevocation(invalidatedAt, now = Date.now()) {
  const nowSeconds = Math.floor(now / 1000);
  if (!invalidatedAt) return nowSeconds;
  const invalidatedMs = new Date(invalidatedAt).getTime();
  if (!Number.isFinite(invalidatedMs)) return nowSeconds;
  return Math.max(nowSeconds, Math.floor(invalidatedMs / 1000) + 1);
}

// Émet un refresh token JWT et enregistre son hash en base. Seul un token
// présent en base est utilisable : un JWT signé mais absent (déjà tourné,
// purgé ou forgé après fuite partielle) est rejeté.
async function issueRefreshToken(userId, issuedAt = null, remember = undefined) {
  const jti     = crypto.randomBytes(16).toString('hex');
  const payload = { userId, type: 'refresh', jti };
  if (Number.isInteger(issuedAt)) payload.iat = issuedAt;
  if (typeof remember === 'boolean') payload.remember = remember; // conservé à chaque rotation
  const ttl = refreshTtlMs(remember);
  const token = jwt.sign(payload, REFRESH_SECRET, { expiresIn: ttl / 1000 });
  await prepare(
    'INSERT INTO refresh_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)'
  ).run(hashToken(token), userId, new Date(Date.now() + ttl).toISOString());
  return token;
}

/**
 * Vérifie et consomme un refresh token (rotation à chaque usage).
 * Retourne { userId, iat, remember, newRefreshToken|null } ou null si invalide.
 *
 * Détection de réutilisation : un token déjà tourné (hors fenêtre de grâce)
 * signifie qu'un attaquant et l'utilisateur légitime se partagent le cookie →
 * révocation de TOUTES les sessions de l'utilisateur.
 */
async function consumeRefreshToken(token) {
  if (!token) return null;
  let decoded;
  try {
    decoded = jwt.verify(token, REFRESH_SECRET);
  } catch { return null; }
  if (decoded.type !== 'refresh') return null;

  const row = await prepare(
    'SELECT user_id, rotated_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashToken(token));

  // Inconnu en base : token d'avant la migration, ou déjà purgé. On le rejette
  // sans punir (les anciens cookies valides ne doivent pas déclencher une
  // fausse alerte de vol) — l'utilisateur se reconnecte simplement.
  if (!row) return null;

  if (row.rotated_at) {
    const rotatedMs = new Date(row.rotated_at).getTime();
    if (Date.now() - rotatedMs > ROTATION_GRACE_MS) {
      // Réutilisation d'un token déjà tourné → vol probable du cookie.
      logger.warn('Refresh token reuse detected — revoking all sessions', { userId: row.user_id });
      await revokeAllForUser(row.user_id);
      return null;
    }
    // Fenêtre de grâce (requêtes concurrentes) : accepté, pas de nouvelle rotation.
    return { userId: row.user_id, iat: decoded.iat, remember: decoded.remember, newRefreshToken: null };
  }

  // Rotation : l'ancien token est marqué consommé (conservé jusqu'à expiration
  // pour la détection de réutilisation), un nouveau est émis.
  await prepare('UPDATE refresh_tokens SET rotated_at = NOW() WHERE token_hash = ?')
    .run(hashToken(token));
  const newRefreshToken = await issueRefreshToken(row.user_id, null, decoded.remember);
  return { userId: row.user_id, iat: decoded.iat, remember: decoded.remember, newRefreshToken };
}

async function revokeAllForUser(userId) {
  await prepare('DELETE FROM refresh_tokens WHERE user_id = ?').run(userId);
  await prepare('UPDATE users SET session_invalidated_at = NOW() WHERE id = ?').run(userId);
}

module.exports = {
  REFRESH_SECRET,
  refreshCookieOpts,
  accessCookieOpts,
  issueRefreshToken,
  consumeRefreshToken,
  revokeAllForUser,
  issuedAtAfterRevocation,
};
