const express = require('express');
const request = require('supertest');

const mockAi = jest.fn();
const mockRefund = jest.fn(async () => {});
jest.mock('../services/ai', () => ({
  aiStream: async function* () { yield { text: mockAi(), model: 'test' }; },
  calcMaxTokens: () => 100, MODEL_LABEL: 'test',
}));
jest.mock('../services/aiConfig', () => ({ getAiConfigForAction: async () => ({ provider: 'groq' }) }));
jest.mock('../services/jetons', () => ({ checkAndDeduct: async () => ({ ok: true, cost: 2 }), refundJetons: (...a) => mockRefund(...a), JETON_COSTS: { quiz: 2, flashcards: 2 } }));
jest.mock('../services/tokens', () => ({ logTokens: () => {} }));

const app = express();
app.use(express.json(), (req, res, next) => { req.user = { id: 1 }; next(); });
for (const r of ['topic', 'quiz', 'flashcards']) app.use(require(`../routes/ai/${r}`));

const files = [{ name: 'palu.pdf', text: 'La primaquine est contre-indiquée en cas de déficit en G6PD. Le test de diagnostic rapide confirme le paludisme avant le traitement.' }];
const PASSAGE = 'La primaquine est contre-indiquée en cas de déficit en G6PD';
const lire = async route => {
  const res = await request(app).post(route).send({ files, count: 2 });
  return res.text.split('\n\n').filter(Boolean).map(l => JSON.parse(l.slice(6)));
};

beforeEach(() => jest.clearAllMocks());

it('sujet libre sans document : refusé, sans appel IA', async () => {
  const res = await request(app).post('/topic').send({ topic: 'Paludisme', type: 'quiz' });
  expect(res.status).toBe(410);
  expect(mockAi).not.toHaveBeenCalled();
});

it.each([
  ['/quiz', 'questions', 'questions', { question: 'q', options: ['A. a', 'B. b'], answer: 'A' }],
  ['/flashcards', 'flashcards', 'cards', { front: 'f', back: 'b' }],
])('%s : garde ce qui cite le document, écarte le reste', async (route, cle, sortie, base) => {
  mockAi.mockReturnValue(JSON.stringify({ [cle]: [{ ...base, passage: PASSAGE }, { ...base, passage: 'une référence totalement inventée par le modèle' }] }));
  const fin = (await lire(route)).find(e => e.type === 'done');
  expect(fin[sortie]).toEqual([{ ...base, passage: PASSAGE, sourceName: 'palu.pdf' }]);
  expect(mockRefund).not.toHaveBeenCalled();
});

it.each([['/quiz', 'questions'], ['/flashcards', 'flashcards']])('%s : rien de sourcé, erreur et jetons rendus', async (route, cle) => {
  mockAi.mockReturnValue(JSON.stringify({ [cle]: [{ question: 'q', front: 'f', passage: 'une référence totalement inventée par le modèle' }] }));
  expect((await lire(route)).some(e => e.type === 'error')).toBe(true);
  expect(mockRefund).toHaveBeenCalled();
});
