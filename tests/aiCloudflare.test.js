/**
 * Cloudflare Workers AI : 3e secours, après Gemini et Groq, avant Mistral.
 */
process.env.SESSION_SECRET        = 'test-session-secret-min32chars!!';
process.env.NODE_ENV              = 'test';
process.env.GROQ_API_KEY          = 'groq-key-test';
process.env.GEMINI_API_KEY        = 'gemini-key-test';
process.env.MISTRAL_API_KEY       = 'mistral-key-test';
process.env.CLOUDFLARE_API_TOKEN  = 'cf-token-test';
process.env.CLOUDFLARE_ACCOUNT_ID = 'acc123';
delete process.env.CLOUDFLARE_MODEL;
delete process.env.GITHUB_TOKEN;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.GROQ_API_KEY_1;
delete process.env.GROQ_API_KEY_2;
delete process.env.GROQ_API_KEY_3;

const mockCalls = [];
const mockHandlers = {};
jest.mock('openai', () => ({
  OpenAI: class {
    constructor({ baseURL }) {
      this.chat = { completions: { create: (params) => {
        mockCalls.push({ baseURL, model: params.model });
        const key = Object.keys(mockHandlers).find(k => (baseURL || '').includes(k));
        if (!key) throw new Error(`No mock handler for ${baseURL}`);
        return mockHandlers[key](params);
      } } };
    }
  },
}));
jest.mock('@anthropic-ai/sdk', () => class Anthropic {});
jest.mock('../db', () => ({ prepare: () => ({ get: async () => null, run: async () => ({}) }) }));
jest.mock('../services/aiConfig', () => ({ getAiConfig: async () => ({ provider: 'groq', model: 'openai/gpt-oss-120b' }) }));

const { aiComplete } = require('../services/ai');

const ok = text => ({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
const fail = status => () => { throw Object.assign(new Error(`HTTP ${status}`), { status }); };

beforeEach(() => { mockCalls.length = 0; for (const k of Object.keys(mockHandlers)) delete mockHandlers[k]; });

test('Groq en quota + Gemini KO → Cloudflare avant Mistral', async () => {
  mockHandlers['groq.com'] = fail(429);
  mockHandlers['generativelanguage'] = fail(500);
  mockHandlers['api.cloudflare.com'] = () => ok('réponse cloudflare');
  mockHandlers['mistral.ai'] = () => ok('réponse mistral');
  const r = await aiComplete('test', 100, { provider: 'groq', model: 'openai/gpt-oss-120b' });
  expect(r.text).toBe('réponse cloudflare');
  expect(r.usage.provider).toBe('Cloudflare');
  const cf = mockCalls.find(c => c.baseURL.includes('cloudflare'));
  expect(cf.baseURL).toBe('https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1');
  expect(cf.model).toBe('@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  expect(mockCalls.some(c => c.baseURL.includes('mistral'))).toBe(false);
});

test('Cloudflare KO → Mistral en dernier', async () => {
  mockHandlers['groq.com'] = fail(429);
  mockHandlers['generativelanguage'] = fail(500);
  mockHandlers['api.cloudflare.com'] = fail(429);
  mockHandlers['mistral.ai'] = () => ok('réponse mistral');
  const r = await aiComplete('test', 100, { provider: 'groq', model: 'openai/gpt-oss-120b' });
  expect(r.usage.provider).toBe('Mistral');
});
