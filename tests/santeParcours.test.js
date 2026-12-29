const request = require('supertest');

process.env.PORT = '0';

let mockUser = 7;
jest.mock('../middleware/auth', () => ({
  requireAuth: (req, res, next) => {
    req.user = { id: mockUser, email: 'test@example.com', name: 'Test', plan: 'free', jetons: 50, is_admin: false };
    next();
  },
  JWT_SECRET: 'test-secret',
}));
jest.mock('../middleware/csrf', () => ({
  doubleCsrfProtection:    (req, res, next) => next(),
  generateAndSetCsrfToken: () => 'mock-csrf-token',
}));

const mockReviews = new Map();
const mockProgres = new Map();
const mockARevoir = new Map();
jest.mock('../db', () => ({
  prepare: () => ({ get: async () => null, all: async () => [], run: async () => ({}) }),
  exec: async () => {},
  transaction: async work => work({}),
  pool: {
    query: async (sql, p) => {
      if (/FROM sante_reviews/.test(sql)) return { rows: [...mockReviews.values()] };
      if (/^\s*SELECT etape/.test(sql)) return { rows: [...mockProgres.values()].filter(r => r.user_id === p[0]) };
      if (/^\s*SELECT question_id FROM sante_a_revoir/.test(sql)) return { rows: [...mockARevoir.values()].filter(r => r.user_id === p[0]) };
      if (/^\s*DELETE FROM sante_a_revoir/.test(sql)) p[1].forEach(id => mockARevoir.delete(`${p[0]}|${id}`));
      if (/INSERT INTO sante_a_revoir/.test(sql)) p[1].forEach(id => mockARevoir.set(`${p[0]}|${id}`, { user_id: p[0], question_id: id }));
      if (/INSERT INTO sante_progression/.test(sql)) {
        const [user_id, etape, meilleur, total, reussie] = p;
        const avant = mockProgres.get(`${user_id}|${etape}`);
        mockProgres.set(`${user_id}|${etape}`, { user_id, etape, total, meilleur: Math.max(meilleur, avant?.meilleur || 0), reussie: reussie || !!avant?.reussie });
      }
      return { rows: [] };
    },
  },
}));

const app      = require('../app');
const bank     = require('../services/santeBank');
const parcours = require('../services/santeParcours');

const E1 = { niveau: 'L3', theme: 'Immunologie', etape: 1 };
const liste = (e = E1) => parcours.PARCOURS.get(e.niveau).get(e.theme)[e.etape - 1];
// Les `n` premières réponses sont justes, les autres fausses.
const repondre = (questions, n) => Object.fromEntries(questions.map((q, i) =>
  [q.id, q.type === 'qcm' ? (i < n ? q.reponse : []) : i < n]));
const lireParcours = async niveau => (await request(app).get('/api/sante/parcours').query({ niveau })).body;
const etapes = async () => (await lireParcours('L3')).matieres.find(m => m.theme === 'Immunologie').etapes;
const envoyer = body => request(app).post('/api/sante/parcours/resultat').send(body);

beforeEach(() => { mockReviews.clear(); mockProgres.clear(); mockARevoir.clear(); mockUser = 7; });

describe('découpage', () => {
  it('place chaque question dans un seul niveau étudiant, une seule fois', () => {
    const ids = parcours.NIVEAUX.filter(n => n.id !== 'pro')
      .flatMap(n => [...parcours.PARCOURS.get(n.id).values()].flat(2)).map(q => q.id);
    expect(ids.length).toBe(bank.QUESTIONS.filter(q => q.type !== 'article').length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('fait des étapes de 4 à 13 questions', () => {
    for (const themes of parcours.PARCOURS.values())
      for (const [theme, l] of themes) for (const e of l) expect([theme, e.length >= 4 && e.length <= 13]).toEqual([theme, true]);
  });

  it('demande 7 bonnes réponses sur 10', () => {
    expect([10, 9, 13, 4].map(parcours.seuilDe)).toEqual([7, 7, 10, 3]);
  });
});

describe('progression', () => {
  it("n'ouvre que la première étape au départ", async () => {
    const e = await etapes();
    expect(e.map(x => x.ouverte)).toEqual([true, ...e.slice(1).map(() => false)]);
    expect((await request(app).get('/api/sante/parcours/etape').query({ ...E1, etape: 2 })).status).toBe(403);
    expect((await envoyer({ ...E1, etape: 2, reponses: repondre(liste({ ...E1, etape: 2 }), 10) })).status).toBe(403);
  });

  it("ouvre la suite à 7 sur 10, pas à 6, et garde l'étape acquise", async () => {
    let r = await envoyer({ ...E1, reponses: repondre(liste(), 6) });
    expect(r.body).toMatchObject({ justes: 6, total: 10, reussie: false, suivante: null });
    expect((await etapes())[1].ouverte).toBe(false);
    r = await envoyer({ ...E1, reponses: repondre(liste(), 7) });
    expect(r.body).toMatchObject({ justes: 7, reussie: true, suivante: 2 });
    await envoyer({ ...E1, reponses: repondre(liste(), 1) });
    const e = await etapes();
    expect([e[0].reussie, e[0].meilleur, e[1].ouverte, e[2].ouverte]).toEqual([true, 7, true, false]);
  });

  it('compte faux ce qui manque : une seule bonne réponse ne suffit pas', async () => {
    const q = liste()[0];
    const r = await envoyer({ ...E1, reponses: { [q.id]: q.type === 'qcm' ? q.reponse : true } });
    expect(r.body).toMatchObject({ justes: 1, total: 10, reussie: false });
  });

  it('reste propre à chaque compte', async () => {
    await envoyer({ ...E1, reponses: repondre(liste(), 9) });
    mockUser = 8;
    expect((await etapes())[1].ouverte).toBe(false);
    expect((await lireParcours('L3')).aRevoir).toBe(0);
  });

  it('refuse les demandes invalides', async () => {
    expect((await request(app).get('/api/sante/parcours').query({ niveau: 'X' })).status).toBe(400);
    expect((await request(app).get('/api/sante/parcours/etape').query({ ...E1, theme: 'X' })).status).toBe(404);
    expect((await envoyer({ ...E1 })).status).toBe(400);
    expect((await envoyer({ ...E1, reponses: {} })).status).toBe(400);
  });

  it('ne sert ni question jetée ni note interne', async () => {
    const q = liste()[0];
    mockReviews.set(q.id, { question_id: q.id, version: q.version, verdict: 'jeter' });
    const { questions } = (await request(app).get('/api/sante/parcours/etape').query(E1)).body;
    expect(questions).toHaveLength(9);
    expect(questions.some(x => x.id === q.id || 'noteRelecteur' in x)).toBe(false);
  });
});

describe('questions ratées', () => {
  it('reviennent en révision puis sortent quand elles sont sues', async () => {
    await envoyer({ ...E1, reponses: repondre(liste(), 8) });
    expect((await lireParcours('L3')).aRevoir).toBe(2);
    const { questions } = (await request(app).get('/api/sante/parcours/revision')).body;
    expect(questions.map(q => q.id)).toEqual(liste().slice(8).map(q => q.id));
    const body = { revision: true, reponses: repondre(questions, 1) };
    expect((await envoyer(body)).body).toEqual({ justes: 1, total: 2 });
    expect((await envoyer(body)).body).toEqual({ justes: 1, total: 2 }); // renvoi après une coupure
    expect((await lireParcours('L3')).aRevoir).toBe(1);
    expect(mockProgres.size).toBe(1);
  });
});
