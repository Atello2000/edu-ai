/**
 * routes/sante.js — Espace santé (questions et articles de pharmacie vérifiés)
 *
 * GET  /api/sante/themes         → thèmes et nombre de questions disponibles
 * GET  /api/sante/questions      → tirage au sort (theme, type, q = mots cherchés, n)
 * GET  /api/sante/articles       → articles à lire
 * GET  /api/sante/relecture      → contenus à relire (admin)
 * PUT  /api/sante/relecture/:id  → garder / corriger / jeter (admin)
 *
 * Aucun appel IA : aucun jeton n'est déduit.
 */
const express = require('express');
const router  = express.Router();
const { pool } = require('../db');
const logger   = require('../services/logger');
const bank     = require('../services/santeBank');

const VERDICTS = new Set(['garder', 'corriger', 'jeter']);
const ETATS    = new Set(['a_relire', ...VERDICTS]);
const estArticle = q => q.type === 'article';

function requireAdmin(req, res, next) {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Accès refusé.' });
  next();
}

// La note du relecteur et l'état de vérification sont internes : jamais envoyés aux étudiants.
function pourEtudiant({ noteRelecteur, verification, version, etat, mediqal, fmq, ...q }) { return q; }

async function loadReviews() {
  const { rows } = await pool.query('SELECT question_id, version, verdict, correction FROM sante_reviews');
  return new Map(rows.map(r => [r.question_id, r]));
}

function borne(valeur, defaut, max) {
  const n = parseInt(valeur, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : defaut;
}

router.get('/themes', async (req, res, next) => {
  try {
    const reviews = await loadReviews();
    const themes  = new Map();
    let articles  = 0;
    const relecture = { a_relire: 0, garder: 0, corriger: 0, jeter: 0 };
    for (const q of bank.QUESTIONS) {
      const review = reviews.get(q.id);
      relecture[bank.etatOf(q, review)]++;
      if (!bank.visible(q, review)) continue;
      if (estArticle(q)) { articles++; continue; }
      const t = themes.get(q.theme) || { theme: q.theme, qcm: 0, ouverte: 0 };
      t[q.type]++;
      themes.set(q.theme, t);
    }
    const out = {
      themes: [...themes.values()].sort((a, b) => a.theme.localeCompare(b.theme, 'fr')),
      articles,
      credit: bank.CREDIT,
    };
    if (req.user.is_admin) {
      out.relecture = relecture;
      out.tousThemes = [...new Set(bank.QUESTIONS.map(q => q.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
    }
    res.json(out);
  } catch (err) { next(err); }
});

router.get('/questions', async (req, res, next) => {
  try {
    const { theme, type } = req.query;
    const mots = bank.motsDe(req.query.q);
    const n = borne(req.query.n, 10, 30);
    const reviews = await loadReviews();
    const choix = bank.QUESTIONS.filter(q =>
      !estArticle(q) &&
      bank.visible(q, reviews.get(q.id)) &&
      (!theme || q.theme === theme) &&
      (!type || q.type === type) &&
      bank.contient(q, mots));
    res.json({ questions: bank.shuffle(choix).slice(0, n).map(q => pourEtudiant(bank.present(q, reviews.get(q.id)))) });
  } catch (err) { next(err); }
});

router.get('/articles', async (req, res, next) => {
  try {
    const reviews = await loadReviews();
    res.json({
      articles: bank.QUESTIONS
        .filter(q => estArticle(q) && bank.visible(q, reviews.get(q.id)))
        .map(q => pourEtudiant(bank.present(q, reviews.get(q.id)))),
    });
  } catch (err) { next(err); }
});

router.get('/relecture', requireAdmin, async (req, res, next) => {
  try {
    const etat = ETATS.has(req.query.etat) ? req.query.etat : 'a_relire';
    const n = borne(req.query.n, 10, 30);
    const reviews = await loadReviews();
    const liste = bank.QUESTIONS.filter(q =>
      bank.etatOf(q, reviews.get(q.id)) === etat &&
      (!req.query.theme || q.theme === req.query.theme) &&
      (!req.query.type || q.type === req.query.type));
    res.json({
      total: liste.length,
      questions: liste.slice(0, n).map(q => ({
        ...bank.present(q, reviews.get(q.id)),
        correction: reviews.get(q.id)?.correction || '',
      })),
    });
  } catch (err) { next(err); }
});

router.put('/relecture/:id', requireAdmin, async (req, res, next) => {
  const q = bank.BY_ID.get(req.params.id);
  if (!q) return res.status(404).json({ error: 'Question introuvable.' });
  const { verdict, version } = req.body || {};
  if (!VERDICTS.has(verdict)) return res.status(400).json({ error: 'Choix invalide.' });
  // La question affichée doit être celle du serveur : sinon on validerait un texte jamais lu.
  if (version !== q.version)
    return res.status(409).json({ error: 'Cette question a été mise à jour. Rechargez la page avant de la relire.' });

  let correction = null;
  if (verdict === 'corriger') {
    correction = String(req.body.correction || '').trim().slice(0, estArticle(q) ? 8000 : 2000);
    if (!correction) return res.status(400).json({ error: 'Écrivez la bonne réponse.' });
    if (q.type === 'qcm') {
      const lettres = bank.parseLettres(correction, q);
      if (!lettres) return res.status(400).json({ error: 'Indiquez les lettres justes, par exemple A,C.' });
      correction = lettres.join(',');
    }
  }
  try {
    await pool.query(
      `INSERT INTO sante_reviews (question_id, version, verdict, correction, reviewer_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (question_id) DO UPDATE SET
         version = EXCLUDED.version, verdict = EXCLUDED.verdict, correction = EXCLUDED.correction,
         reviewer_id = EXCLUDED.reviewer_id, updated_at = NOW()`,
      [q.id, q.version, verdict, correction, req.user.id]
    );
    logger.info('SANTE', { action: 'relecture', reviewerId: req.user.id, questionId: q.id, verdict });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
