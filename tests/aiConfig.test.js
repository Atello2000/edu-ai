const { getAiConfigForAction } = require('../services/aiConfig');

// Provider keys can be loaded by dotenv. Clear them so routing tests stay
// deterministic, then restore them after each test.
const PROVIDER_KEYS = [
  'GROQ_API_KEY',
  'GROQ_API_KEY_1',
  'GROQ_API_KEY_2',
  'GROQ_API_KEY_3',
  'MISTRAL_API_KEY',
  'ANTHROPIC_API_KEY',
  'DEEPSEEK_API_KEY',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'GITHUB_TOKEN',
];

let saved = {};

beforeEach(() => {
  saved = {};
  for (const key of PROVIDER_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of PROVIDER_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('getAiConfigForAction - cheap actions', () => {
  it('routes to Gemini when GOOGLE_API_KEY is present', async () => {
    process.env.GOOGLE_API_KEY = 'x';
    const cfg = await getAiConfigForAction('quiz');
    expect(cfg.provider).toBe('gemini');
    expect(cfg.model).toBe('gemini-3.5-flash-lite');
  });

  it('routes to Gemini when GEMINI_API_KEY is present', async () => {
    process.env.GEMINI_API_KEY = 'x';
    const cfg = await getAiConfigForAction('quiz');
    expect(cfg.provider).toBe('gemini');
    expect(cfg.model).toBe('gemini-3.5-flash-lite');
  });

  it('routes to Groq when Groq is present and Gemini is absent', async () => {
    process.env.GROQ_API_KEY = 'x';
    const cfg = await getAiConfigForAction('quiz');
    expect(cfg.provider).toBe('groq');
    expect(cfg.model).toBe('openai/gpt-oss-120b');
  });

  it('never routes to GitHub Models (API closed), even with GITHUB_TOKEN', async () => {
    process.env.GITHUB_TOKEN = 'x';
    process.env.MISTRAL_API_KEY = 'x';
    const cfg = await getAiConfigForAction('quiz');
    expect(cfg.provider).toBe('mistral');
  });

  it('falls back to Mistral when only MISTRAL_API_KEY is present', async () => {
    process.env.MISTRAL_API_KEY = 'x';
    const cfg = await getAiConfigForAction('flashcards');
    expect(cfg.provider).toBe('mistral');
    expect(cfg.model).toBe('mistral-small-latest');
  });

  it('throws an explicit error when no cheap provider is configured', async () => {
    await expect(getAiConfigForAction('chat')).rejects.toThrow(/indisponible/i);
  });

  it.each(['socratic', 'predict', 'study-plan', 'error-analysis'])(
    'classifies %s as cheap',
    async action => {
      process.env.GROQ_API_KEY = 'x';
      const cfg = await getAiConfigForAction(action);
      expect(cfg.provider).toBe('groq');
    }
  );

  it('never uses Claude automatically for a cheap action', async () => {
    process.env.ANTHROPIC_API_KEY = 'x';
    await expect(getAiConfigForAction('quiz')).rejects.toThrow(/indisponible/i);
  });
});

describe('getAiConfigForAction - structured actions', () => {
  it.each(['summarize', 'exam-sheet', 'compare'])(
    'routes %s to Gemini when available',
    async action => {
      process.env.GOOGLE_API_KEY = 'x';
      const cfg = await getAiConfigForAction(action);
      expect(cfg.provider).toBe('gemini');
      expect(cfg.model).toBe('gemini-3.5-flash-lite');
    }
  );
});

describe('withCurrentModel (modèles retirés)', () => {
  const { withCurrentModel, RETIRED_MODELS, PROVIDERS } = jest.requireActual('../services/aiConfig');

  it('remplace un modèle retiré enregistré en base', () => {
    expect(withCurrentModel({ provider: 'groq', model: 'llama-3.3-70b-versatile' }))
      .toEqual({ provider: 'groq', model: 'openai/gpt-oss-120b' });
    expect(withCurrentModel({ provider: 'gemini', model: 'gemini-2.5-pro' }).model).toBe('gemini-3.5-flash-lite');
    expect(withCurrentModel({ provider: 'gemini', model: 'gemini-2.5-flash' }).model).toBe('gemini-3.5-flash-lite');
    expect(withCurrentModel({ provider: 'gemini', model: 'gemini-flash-latest' }).model).toBe('gemini-3.5-flash-lite');
  });

  it('convertit un choix GitHub Models enregistré vers Gemini', () => {
    expect(withCurrentModel({ provider: 'github', model: 'gpt-4o-mini' }))
      .toEqual({ provider: 'gemini', model: 'gemini-3.5-flash-lite' });
    expect(PROVIDERS.github).toBeUndefined();
  });

  it('laisse intact un modèle encore en service', () => {
    const cfg = { provider: 'gemini', model: 'gemini-3.5-flash-lite' };
    expect(withCurrentModel(cfg)).toBe(cfg);
  });

  it('chaque remplaçant est proposé dans la page admin', () => {
    const offered = new Set(Object.values(PROVIDERS).flatMap(p => p.models.map(m => m.id)));
    for (const replacement of Object.values(RETIRED_MODELS)) expect(offered.has(replacement)).toBe(true);
  });
});
