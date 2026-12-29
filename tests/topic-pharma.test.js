const express = require('express');
const request = require('supertest');

const mockAi = jest.fn();
const mockRefund = jest.fn(async () => {});
const mockSetCache = jest.fn(async () => {});
jest.mock('../services/ai', () => ({ aiCompleteFast: (...a) => mockAi(...a), calcMaxTokens: () => 100 }));
jest.mock('../services/aiConfig', () => ({ getAiConfigForAction: async () => ({}) }));
jest.mock('../services/jetons', () => ({ checkAndDeduct: async () => ({ ok: true, cost: 2 }), refundJetons: (...a) => mockRefund(...a) }));
jest.mock('../services/tokens', () => ({ logTokens: () => {} }));
jest.mock('../routes/ai/topicCache', () => ({ topicCacheKey: () => 'k', getCachedTopic: async () => null, setCachedTopic: (...a) => mockSetCache(...a) }));

const app = express();
app.use(express.json(), (req, res, next) => { req.user = { id: 1 }; next(); }, require('../routes/ai/topic'));

beforeEach(() => jest.clearAllMocks());

it.each(['quiz', 'flashcards'])('hors pharmacie (%s) : refuse, rend les jetons, ne met rien en cache', async type => {
  mockAi.mockResolvedValue({ text: '{"hors_pharma": true}' });
  const res = await request(app).post('/topic').send({ topic: 'Droit des contrats', type });
  expect(res.status).toBe(422);
  expect(res.body.error).toContain('réservé à la pharmacie');
  expect(mockRefund).toHaveBeenCalledWith(1, type, 2);
  expect(mockSetCache).not.toHaveBeenCalled();
});

it('sujet de pharmacie : renvoie les cartes', async () => {
  mockAi.mockResolvedValue({ text: '{"flashcards":[{"front":"a","back":"b"}]}' });
  const res = await request(app).post('/topic').send({ topic: 'Paludisme', type: 'flashcards' });
  expect(res.status).toBe(200);
  expect(res.body.flashcards).toHaveLength(1);
  expect(mockRefund).not.toHaveBeenCalled();
});
