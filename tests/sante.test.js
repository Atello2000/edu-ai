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

describe('sources', () => {
  it('chaque question reprise ou article a au moins une source avec un lien', () => {
    for (const q of bank.QUESTIONS.filter(x => x.fmq || !x.mediqal))
      expect({ id: q.id, ok: q.sources.some(s => s.url) }).toEqual({ id: q.id, ok: true });
  });
});

describe('articles', () => {
  const garder = () => mockReviews.set(article.id, { question_id: article.id, version: article.version, verdict: 'garder', correction: null });

  it('restent cachés tant qu\'ils ne sont pas relus', async () => {
    expect((await request(app).get('/api/sante/articles')).body.articles).toEqual([]);
  });

  it('une fois gardés, se lisent sans note interne et ne tombent jamais dans une série', async () => {
    garder();
    const lus = (await request(app).get('/api/sante/articles')).body.articles;
    expect(lus.map(a => a.id)).toEqual([article.id]);
    expect(lus[0].reponse).toBe(article.reponse);
    expect(lus[0].noteRelecteur).toBeUndefined();
    const themes = (await request(app).get('/api/sante/themes')).body;
    expect(themes.themes).toEqual([]);
    expect(themes.articles).toBe(1);
    expect((await request(app).get('/api/sante/questions')).body.questions).toEqual([]);
  });

  it('se corrigent avec un texte long', async () => {
    mockAdmin = true;
    const texte = 'mot '.repeat(1000).trim();
    expect((await relire(article, { verdict: 'corriger', correction: texte })).status).toBe(200);
    expect((await request(app).get('/api/sante/articles')).body.articles[0].reponse).toBe(texte);
  });

  it('se filtrent dans la relecture', async () => {
    mockAdmin = true;
    const res = await request(app).get('/api/sante/relecture').query({ type: 'article' });
    expect(res.body.questions.every(q => q.type === 'article')).toBe(true);
    expect(res.body.total).toBe(bank.QUESTIONS.filter(q => q.type === 'article').length);
  });
});

describe('étudiant', () => {
  it('ne voit aucune question non relue', async () => {
    const themes = await request(app).get('/api/sante/themes');
    expect(themes.status).toBe(200);
    expect(themes.body.themes).toEqual([]);
    expect(themes.body.relecture).toBeUndefined();
    const res = await request(app).get('/api/sante/questions');
    expect(res.body.questions).toEqual([]);
  });

  it('ne peut ni lire ni écrire la relecture', async () => {
    expect((await request(app).get('/api/sante/relecture')).status).toBe(403);
    expect((await relire(qcm, { verdict: 'garder' })).status).toBe(403);
    expect(mockReviews.size).toBe(0);
  });

  it('voit une question gardée, sans la note interne', async () => {
    mockReviews.set(qcm.id, { question_id: qcm.id, version: qcm.version, verdict: 'garder', correction: null });
    const res = await request(app).get('/api/sante/questions').query({ theme: qcm.theme, type: 'qcm' });
    expect(res.body.questions).toHaveLength(1);
    expect(res.body.questions[0].id).toBe(qcm.id);
    expect(res.body.questions[0].noteRelecteur).toBeUndefined();
  });

  it('cherche par mots, sans tenir compte des accents ni des majuscules', async () => {
    mockReviews.set(qcm.id, { question_id: qcm.id, version: qcm.version, verdict: 'garder', correction: null });
    const chercher = async q => (await request(app).get('/api/sante/questions').query({ q })).body.questions.length;
    const mot = qcm.question.split(/[^\p{L}]+/u).find(m => m.length > 6);
    expect(await chercher(mot.toUpperCase())).toBe(1);
    expect(await chercher(`${mot} zzzintrouvable`)).toBe(0);
  });

  it('ne voit plus une question dont le contenu a changé après la relecture', async () => {
    mockReviews.set(qcm.id, { question_id: qcm.id, version: 'ancienne', verdict: 'garder', correction: null });
    expect((await request(app).get('/api/sante/questions')).body.questions).toEqual([]);
  });

  it('ne voit pas une question jetée', async () => {
    mockReviews.set(qcm.id, { question_id: qcm.id, version: qcm.version, verdict: 'jeter', correction: null });
    expect((await request(app).get('/api/sante/questions')).body.questions).toEqual([]);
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
    const res = await request(app).get('/api/sante/questions');
    expect(res.body.questions[0].reponse).toEqual(['A', 'B']);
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
