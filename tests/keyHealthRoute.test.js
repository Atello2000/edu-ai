const request = require('supertest');

process.env.PORT = '0';

jest.mock('../middleware/auth', () => ({
  requireAuth: (req, res, next) => {
    req.user = { id: 1, email: 'admin@example.com', is_admin: true };
    next();
  },
  JWT_SECRET: 'test-secret',
}));

jest.mock('../middleware/csrf', () => ({
  doubleCsrfProtection:    (req, res, next) => next(),
  generateAndSetCsrfToken: ()               => 'mock-csrf-token',
}));

jest.mock('../services/aiConfig', () => ({
  ...jest.requireActual('../services/aiConfig'),
  getAiConfig: async () => ({ provider: 'gemini', model: 'gemini-2.5-flash' }),
}));

const mockRunKeyHealth = jest.fn(async ({ adminConfig }) => ({ checkedAt: 'now', allOk: true, adminConfig, results: [] }));
jest.mock('../services/keyHealth', () => ({ runKeyHealth: (...a) => mockRunKeyHealth(...a) }));

let app;
beforeAll(() => { app = require('../app'); });

describe('GET /api/admin/key-health', () => {
  it('lance un vrai test, puis renvoie le dernier résultat pendant une minute', async () => {
    const first = await request(app).get('/api/admin/key-health');
    expect(first.status).toBe(200);
    expect(first.body.cached).toBeUndefined();
    expect(first.body.adminConfig).toEqual({ provider: 'gemini', model: 'gemini-2.5-flash' });

    const second = await request(app).get('/api/admin/key-health');
    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);
    expect(mockRunKeyHealth).toHaveBeenCalledTimes(1);
  });
});
