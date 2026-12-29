const request = require('supertest');

process.env.PORT = '0';

let mockAdmin = false;
jest.mock('../middleware/auth', () => ({
  requireAuth: (req, res, next) => {
    req.user = { id: 7, email: 'test@example.com', name: 'Test', plan: 'free', jetons: 50, is_admin: mockAdmin };
    next();
  },
  JWT_SECRET: 'test-secret',
}));
jest.mock('../middleware/csrf', () => ({
  doubleCsrfProtection:    (req, res, next) => next(),
  generateAndSetCsrfToken: () => 'mock-csrf-token',
}));

const mockReviews = new Map();
jest.mock('../db', () => ({
  prepare: () => ({ get: async () => null, all: async () => [], run: async () => ({}) }),
  exec: async () => {},
  transaction: async work => work({}),
  pool: {
    query: async (sql, params) => {
      if (/^\s*SELECT question_id/.test(sql)) return { rows: [...mockReviews.values()] };
      if (/INSERT INTO sante_reviews/.test(sql)) {
        const [question_id, version, verdict, correction] = params;
        mockReviews.set(question_id, { question_id, version, verdict, correction });
      }
      return { rows: [] };
    },
  },
}));

const app  = require('../app');
const bank = require('../services/santeBank');
const qcm     = bank.QUESTIONS.find(q => q.type === 'qcm');
const ouverte = bank.QUESTIONS.find(q => q.type === 'ouverte');
const article = bank.QUESTIONS.find(q => q.type === 'article');
const relire = (q, body) => request(app).put(`/api/sante/relecture/${q.id}`).send({ version: q.version, ...body });

// Le tirage est au sort et limité à 30 : on cherche la question par ses propres mots.
const trouver = async q => (await request(app).get('/api/sante/questions')
  .query({ theme: q.theme, type: q.type, q: q.question, n: 30 })).body.questions.find(x => x.id === q.id);

beforeEach(() => { mockReviews.clear(); mockAdmin = false; });

describe('contenu de la banque', () => {
  it('a des identifiants uniques et des réponses utilisables', () => {
    expect(bank.BY_ID.size).toBe(bank.QUESTIONS.length);
    for (const q of bank.QUESTIONS) {
      expect(q.question).toBeTruthy();
      if (q.type === 'qcm') expect(bank.parseLettres(q.reponse.join(','), q)).toEqual(q.reponse);
      else expect(typeof q.reponse === 'string' && q.reponse.length > 0).toBe(true);
      for (const s of q.sources) if (s.url) expect(s.url).toMatch(/^https:\/\//);
    }
  });
});

describe('types de QCM', () => {
  const genre = id => bank.genreOf(bank.BY_ID.get(id));

  it('reconnaît élection, censure, groupage et réponses multiples', () => {
    expect([genre('t1'), genre('t3'), genre('t4'), genre('a361')]).toEqual(['election', 'censure', 'groupage', 'multiple']);
    expect([genre('a55'), genre('a314'), genre('k1')]).toEqual(['censure', 'groupage', null]);
  });

  it('une seule lettre à trouver en élection, censure et groupage', () => {
    for (const q of bank.QUESTIONS)
      if (['election', 'censure', 'groupage'].includes(bank.genreOf(q))) expect([q.id, q.reponse.length]).toEqual([q.id, 1]);
  });

  it('suit la correction du pharmacien', () => {
    const q = bank.BY_ID.get('t1');
    const review = { version: q.version, verdict: 'corriger', correction: 'A,B' };
    expect(bank.present(q, review).genre).toBe('multiple');
  });
});

describe('sources', () => {
  it('chaque question reprise ou article a au moins une source avec un lien', () => {
    for (const q of bank.QUESTIONS.filter(x => x.fmq || !x.mediqal))
      expect({ id: q.id, ok: q.sources.some(s => s.url) }).toEqual({ id: q.id, ok: true });
  });
});

describe('articles', () => {
  const garder = () => mockReviews.set(article.id, { question_id: article.id, version: article.version, verdict: 'garder', correction: null });

  it('se lisent tous, sans note interne, en disant lesquels sont relus', async () => {
    garder();
    const lus = (await request(app).get('/api/sante/articles')).body.articles;
    const nb = bank.QUESTIONS.filter(q => q.type === 'article').length;
    expect(lus).toHaveLength(nb);
    expect(lus.filter(a => a.relu).map(a => a.id)).toEqual([article.id]);
    expect(lus.every(a => a.noteRelecteur === undefined && a.etat === undefined)).toBe(true);
    expect((await request(app).get('/api/sante/themes')).body.articles).toBe(nb);
  });

  it('ne tombent jamais dans une série', async () => {
    const res = await request(app).get('/api/sante/questions').query({ theme: article.theme, n: 30 });
    expect(res.body.questions.every(q => q.type !== 'article')).toBe(true);
  });

  it('se corrigent avec un texte long', async () => {
    mockAdmin = true;
    const texte = 'mot '.repeat(1000).trim();
    expect((await relire(article, { verdict: 'corriger', correction: texte })).status).toBe(200);
    expect((await request(app).get('/api/sante/articles')).body.articles.find(a => a.id === article.id).reponse).toBe(texte);
  });

  it('se filtrent dans la relecture', async () => {
    mockAdmin = true;
    const res = await request(app).get('/api/sante/relecture').query({ type: 'article' });
    expect(res.body.questions.every(q => q.type === 'article')).toBe(true);
    expect(res.body.total).toBe(bank.QUESTIONS.filter(q => q.type === 'article').length);
  });
});

describe('étudiant', () => {
  it('voit toutes les questions sans attendre la relecture', async () => {
    const themes = await request(app).get('/api/sante/themes');
    expect(themes.status).toBe(200);
    expect(themes.body.themes.reduce((n, t) => n + t.qcm + t.ouverte, 0))
      .toBe(bank.QUESTIONS.filter(q => q.type !== 'article').length);
    expect(themes.body.relecture).toBeUndefined();
    const q = await trouver(qcm);
    expect(q.relu).toBe(false);
    expect(q.noteRelecteur).toBeUndefined();
    expect(q.etat).toBeUndefined();
  });

  it('ne peut ni lire ni écrire la relecture', async () => {
    expect((await request(app).get('/api/sante/relecture')).status).toBe(403);
    expect((await relire(qcm, { verdict: 'garder' })).status).toBe(403);
    expect(mockReviews.size).toBe(0);
  });

  it('voit qu\'une question gardée est relue', async () => {
    mockReviews.set(qcm.id, { question_id: qcm.id, version: qcm.version, verdict: 'garder', correction: null });
    expect((await trouver(qcm)).relu).toBe(true);
  });

  it('cherche par mots, sans tenir compte des accents ni des majuscules', async () => {
    const chercher = async q => (await request(app).get('/api/sante/questions').query({ q, n: 30 })).body.questions.length;
    const mot = qcm.question.split(/[^\p{L}]+/u).find(m => m.length > 6);
    expect(await chercher(mot.toUpperCase())).toBeGreaterThan(0);
    expect(await chercher(`${mot} zzzintrouvable`)).toBe(0);
  });

  it('ne voit plus « relu » si le contenu a changé après la relecture', async () => {
    mockReviews.set(qcm.id, { question_id: qcm.id, version: 'ancienne', verdict: 'garder', correction: null });
    expect((await trouver(qcm)).relu).toBe(false);
  });

  it.each([['jeter', 'actuelle'], ['jeter', 'ancienne'], ['corriger', 'ancienne']])(
    'ne voit pas une question à « %s » sur la version %s', async (verdict, version) => {
      mockReviews.set(qcm.id, { question_id: qcm.id, version: version === 'actuelle' ? qcm.version : version, verdict, correction: 'A' });
      expect(await trouver(qcm)).toBeUndefined();
    });
});

describe('pharmacien relecteur', () => {
  beforeEach(() => { mockAdmin = true; });

  it('retire de la liste une question relue', async () => {
    const avant = (await request(app).get('/api/sante/relecture')).body.total;
    expect(avant).toBe(bank.QUESTIONS.length);
    expect((await relire(ouverte, { verdict: 'garder' })).status).toBe(200);
    expect((await request(app).get('/api/sante/relecture')).body.total).toBe(avant - 1);
  });

  it('corrige les lettres d\'un QCM et les sert aux étudiants', async () => {
    expect((await relire(qcm, { verdict: 'corriger', correction: 'b, a' })).status).toBe(200);
    expect((await trouver(qcm)).reponse).toEqual(['A', 'B']);
  });

  it('refuse une correction vide, des lettres inconnues ou un choix inconnu', async () => {
    expect((await relire(qcm, { verdict: 'corriger', correction: ' ' })).status).toBe(400);
    expect((await relire(qcm, { verdict: 'corriger', correction: 'Z' })).status).toBe(400);
    expect((await relire(qcm, { verdict: 'peut-être' })).status).toBe(400);
    expect((await request(app).put('/api/sante/relecture/inconnue').send({ verdict: 'garder' })).status).toBe(404);
    expect(mockReviews.size).toBe(0);
  });

  it('refuse de valider une version périmée', async () => {
    expect((await relire(qcm, { verdict: 'garder', version: 'ancienne' })).status).toBe(409);
  });
});
