const { runKeyHealth, classifyError, safeMessage } = require('../services/keyHealth');

// Faux SDK OpenAI : le comportement dépend de la clé reçue.
function fakeOpenAI(behaviour, modelIds = ['m-b', 'models/m-a']) {
  return class {
    constructor({ apiKey, baseURL, timeout }) { this.apiKey = apiKey; this.baseURL = baseURL; this.timeout = timeout; }
    get models() {
      if (modelIds instanceof Error) return { list: () => (async function* () { throw modelIds; })() };
      return { list: () => (async function* () { for (const id of modelIds) yield { id }; })() };
    }
    get chat() {
      return { completions: { create: async (params) => behaviour(this.apiKey, this.baseURL, params.model, params, this.timeout) } };
    }
  };
}

class FakeAnthropic {
  constructor({ apiKey }) { this.apiKey = apiKey; }
  get messages() {
    return { create: async () => { if (this.apiKey === 'bad') throw Object.assign(new Error('invalid x-api-key'), { status: 401 }); return { type: 'message', content: [] }; } };
  }
}

const COMPLETION = { choices: [{ index: 0, message: { role: 'assistant', content: 'p' } }] };

const okFetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

describe('classifyError', () => {
  it.each([
    [401, 'invalid'], [403, 'invalid'], [429, 'quota'], [402, 'no_credit'],
    [404, 'model_error'], [503, 'provider_down'],
  ])('HTTP %i → %s', (status, expected) => {
    expect(classifyError({ status }).status).toBe(expected);
  });

  it('détecte un timeout', () => {
    expect(classifyError(new Error('Request timed out.')).status).toBe('timeout');
  });
});

describe('safeMessage', () => {
  it('masque tout ce qui ressemble à une clé', () => {
    const msg = safeMessage(new Error('Incorrect API key provided: gsk_ABCDEFGHIJKLMNOP1234'));
    expect(msg).not.toMatch(/gsk_ABCDEF/);
    expect(msg).toMatch(/\[masqué\]/);
  });
});

describe('runKeyHealth', () => {
  it('teste chaque clé Groq séparément et ne renvoie jamais la clé', async () => {
    const env = { GROQ_API_KEY: 'gsk_good_key_aaaaaaaa', GROQ_API_KEY_2: 'gsk_bad_key_bbbbbbbb' };
    const OpenAI = fakeOpenAI(apiKey => {
      if (apiKey.includes('bad')) throw Object.assign(new Error('Invalid API Key'), { status: 401 });
      return COMPLETION;
    });
    const report = await runKeyHealth({ env, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    const groq = report.results.filter(r => r.provider === 'groq');
    // chaque clé avec le modèle principal, l'autre modèle avec la 1re clé seulement
    expect(groq.map(r => [r.envKey, r.model, r.status])).toEqual([
      ['GROQ_API_KEY',   'openai/gpt-oss-120b', 'ok'],
      ['GROQ_API_KEY_2', 'openai/gpt-oss-120b', 'invalid'],
      ['GROQ_API_KEY',   'openai/gpt-oss-20b',    'ok'],
    ]);
    expect(groq.every(r => r.usedFor)).toBe(true);
    expect(report.allOk).toBe(false);
    expect(JSON.stringify(report)).not.toMatch(/gsk_good_key|gsk_bad_key/);
  });

  it('signale un modèle retiré sans le confondre avec une clé refusée', async () => {
    const OpenAI = fakeOpenAI((apiKey, baseURL, model) => {
      if (model === 'openai/gpt-oss-20b') throw Object.assign(new Error('model does not exist'), { status: 404 });
      return COMPLETION;
    });
    const report = await runKeyHealth({ env: { GROQ_API_KEY: 'k' }, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    const byModel = Object.fromEntries(report.results.filter(r => r.provider === 'groq').map(r => [r.model, r.status]));
    expect(byModel).toEqual({ 'openai/gpt-oss-120b': 'ok', 'openai/gpt-oss-20b': 'model_error' });
  });

  it('ajoute le modèle choisi en admin et le signale', async () => {
    const models = [];
    const OpenAI = fakeOpenAI((apiKey, baseURL, model) => { models.push(model); return COMPLETION; });
    const adminConfig = { provider: 'mistral', model: 'mistral-large-latest' };
    const report = await runKeyHealth({ env: { MISTRAL_API_KEY: 'k' }, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch }, adminConfig });
    expect(models.sort()).toEqual(['mistral-large-latest', 'mistral-small-latest']);
    expect(report.results.find(r => r.model === 'mistral-large-latest').usedFor).toBe('choix admin');
    expect(report.adminConfig).toEqual(adminConfig);
  });

  it('marque le modèle déjà testé quand c\'est aussi le choix admin', async () => {
    const adminConfig = { provider: 'gemini', model: 'gemini-3.5-flash-lite' };
    const report = await runKeyHealth({ env: { GEMINI_API_KEY: 'k' }, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch: okFetch }, adminConfig });
    const gemini = report.results.filter(r => r.provider === 'gemini');
    expect(gemini.map(r => r.model)).toEqual(['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash']);
    expect(gemini[0].usedFor).toMatch(/choix admin/);
  });

  it('signale les fournisseurs non configurés sans les compter comme pannes', async () => {
    const report = await runKeyHealth({ env: {}, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch: okFetch } });
    expect(report.allOk).toBe(true);
    expect(report.results.every(r => r.status === 'not_configured')).toBe(true);
  });

  it('distingue quota dépassé et clé Anthropic refusée', async () => {
    const env = { GEMINI_API_KEY: 'AIza-something-long', ANTHROPIC_API_KEY: 'bad' };
    const OpenAI = fakeOpenAI(() => { throw Object.assign(new Error('Resource exhausted'), { status: 429 }); });
    const report = await runKeyHealth({ env, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    expect(report.results.find(r => r.provider === 'gemini').status).toBe('quota');
    expect(report.results.find(r => r.provider === 'anthropic').status).toBe('invalid');
  });

  it('accepte une clé Resend limitée à l\'envoi', async () => {
    const fetch = async () => ({ ok: false, status: 401, json: async () => ({ name: 'restricted_api_key' }) });
    const report = await runKeyHealth({ env: { RESEND_API_KEY: 're_xxx' }, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch } });
    expect(report.results.find(r => r.provider === 'resend').status).toBe('ok');
  });

  it('PayTech et Google : présence seulement, aucun appel', async () => {
    const fetch = jest.fn(okFetch);
    const env = { PAYTECH_API_KEY: 'k', PAYTECH_API_SECRET: 's', GOOGLE_CLIENT_ID: 'id' };
    const report = await runKeyHealth({ env, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch } });
    expect(report.results.find(r => r.provider === 'paytech').status).toBe('configured');
    const google = report.results.find(r => r.provider === 'google_oauth');
    expect(google.status).toBe('not_configured');
    expect(google.missing).toEqual(['GOOGLE_CLIENT_SECRET']);
    expect(fetch).not.toHaveBeenCalled(); // pas de RESEND_API_KEY → aucun fetch
  });

  it('liste les modèles disponibles par fournisseur, sans la clé', async () => {
    const env = { GROQ_API_KEY: 'gsk_secret_zzzzzzzzzz' };
    const report = await runKeyHealth({ env, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch: okFetch } });
    expect(report.availableModels.groq).toEqual({ envKey: 'GROQ_API_KEY', count: 2, models: ['m-a', 'm-b'] });
    expect(report.availableModels.gemini).toBeUndefined(); // pas de clé → pas de liste
    expect(JSON.stringify(report)).not.toMatch(/secret_zzz/);
  });

  it('signale une liste impossible à lire sans faire échouer le diagnostic', async () => {
    const OpenAI = fakeOpenAI(() => COMPLETION, Object.assign(new Error('Unauthorized'), { status: 401 }));
    const report = await runKeyHealth({ env: { MISTRAL_API_KEY: 't' }, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    expect(report.availableModels.mistral.status).toBe('invalid');
    expect(report.results.find(r => r.provider === 'mistral').status).toBe('ok');
  });

  it('ne prend pas un « OK » en texte brut pour une réponse de modèle', async () => {
    const OpenAI = fakeOpenAI(() => 'OK\r\n');
    const report = await runKeyHealth({ env: { MISTRAL_API_KEY: 't' }, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    const gh = report.results.find(r => r.provider === 'mistral');
    expect(gh.status).toBe('bad_response');
    expect(gh.message).toMatch(/texte au lieu de JSON/);
    expect(report.allOk).toBe(false);
  });

  it('ne teste plus GitHub Models (API fermée)', async () => {
    const report = await runKeyHealth({ env: { GITHUB_TOKEN: 't' }, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch: okFetch } });
    expect(report.results.some(r => r.provider === 'github')).toBe(false);
    expect(report.availableModels.github).toBeUndefined();
  });

  it('candidat Gemini lent : réflexion minimale et délai de 45 s', async () => {
    const calls = {};
    const OpenAI = fakeOpenAI((key, url, model, params, timeout) => { calls[model] = { params, timeout }; return COMPLETION; });
    await runKeyHealth({ env: { GEMINI_API_KEY: 'k' }, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    expect(calls['gemini-3.8-flash'].params.reasoning_effort).toBe('low');
    expect(calls['gemini-3.8-flash'].timeout).toBe(45_000);
    expect(calls['gemini-helium']).toBeUndefined();
    expect(calls['gemini-3.5-flash-lite'].params.reasoning_effort).toBeUndefined();
    expect(calls['gemini-3.5-flash-lite'].timeout).toBe(20_000);
    expect(calls['gemini-2.5-flash']).toBeUndefined();
  });

  it('Cloudflare : URL du compte, modèle par défaut et catalogue, sans le jeton', async () => {
    const seen = [];
    const OpenAI = fakeOpenAI((key, url, model) => { seen.push({ url, model }); return COMPLETION; });
    const fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ result: [{ name: '@cf/b' }, { name: '@cf/a' }] }) }));
    const env = { CLOUDFLARE_API_TOKEN: 'cf_secret_zzzzzzzzzz', CLOUDFLARE_ACCOUNT_ID: 'acc9' };
    const report = await runKeyHealth({ env, deps: { OpenAI, Anthropic: FakeAnthropic, fetch } });
    const cf = report.results.find(r => r.provider === 'cloudflare');
    expect(cf.status).toBe('ok');
    expect(cf.model).toBe('@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    expect(seen[0].url).toBe('https://api.cloudflare.com/client/v4/accounts/acc9/ai/v1');
    expect(fetch.mock.calls[0][0]).toContain('/accounts/acc9/ai/models/search');
    expect(report.availableModels.cloudflare.models).toEqual(['@cf/a', '@cf/b']);
    expect(JSON.stringify(report)).not.toMatch(/secret_zzz/);
  });

  it('Cloudflare sans Account ID : non configuré, aucun appel', async () => {
    const OpenAI = fakeOpenAI(() => { throw new Error('ne doit pas être appelé'); });
    const report = await runKeyHealth({ env: { CLOUDFLARE_API_TOKEN: 't' }, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    const cf = report.results.find(r => r.provider === 'cloudflare');
    expect(cf.status).toBe('not_configured');
    expect(cf.missing).toEqual(['CLOUDFLARE_ACCOUNT_ID']);
    expect(report.availableModels.cloudflare).toBeUndefined();
  });

  it('lecture d\'image Gemini : envoie une vraie image et exige un texte', async () => {
    const fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Rouge' }] }, finishReason: 'STOP' }] }) }));
    const report = await runKeyHealth({ env: { GEMINI_API_KEY: 'AIza-secret-zzzzzzzzzz' }, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch } });
    const v = report.results.find(r => r.provider === 'gemini_vision');
    expect(v.status).toBe('ok');
    expect(v.note).toMatch(/Rouge/);
    const [url, opts] = fetch.mock.calls.find(([u]) => u.includes(':generateContent'));
    expect(url).toContain('gemini-3.5-flash-lite:generateContent');
    expect(url).not.toMatch(/key=/);
    expect(JSON.parse(opts.body).contents[0].parts[1].inline_data.mime_type).toBe('image/png');
    expect(JSON.stringify(report)).not.toMatch(/secret_zzz|secret-zzz/);
  });

  it('lecture d\'image Gemini : réponse vide signalée avec la raison', async () => {
    const fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [] }, finishReason: 'MAX_TOKENS' }] }) });
    const report = await runKeyHealth({ env: { GEMINI_API_KEY: 'k' }, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch } });
    const v = report.results.find(r => r.provider === 'gemini_vision');
    expect(v.status).toBe('bad_response');
    expect(v.message).toMatch(/MAX_TOKENS/);
  });

  it('lecture d\'image Gemini : quota dépassé', async () => {
    const fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'Resource exhausted' } }) });
    const report = await runKeyHealth({ env: { GEMINI_API_KEY: 'k' }, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: FakeAnthropic, fetch } });
    expect(report.results.find(r => r.provider === 'gemini_vision').status).toBe('quota');
  });

  it('accepte une réponse au texte vide (modèle qui raisonne d\'abord)', async () => {
    const OpenAI = fakeOpenAI(() => ({ choices: [{ index: 0, message: { role: 'assistant', content: null }, finish_reason: 'length' }] }));
    const report = await runKeyHealth({ env: { GROQ_API_KEY: 'k' }, deps: { OpenAI, Anthropic: FakeAnthropic, fetch: okFetch } });
    expect(report.results.filter(r => r.provider === 'groq').every(r => r.status === 'ok')).toBe(true);
  });

  it('rejette une réponse Anthropic sans forme de message', async () => {
    class OddAnthropic { get messages() { return { create: async () => ({ ok: true }) }; } }
    const report = await runKeyHealth({ env: { ANTHROPIC_API_KEY: 'k' }, deps: { OpenAI: fakeOpenAI(() => COMPLETION), Anthropic: OddAnthropic, fetch: okFetch } });
    expect(report.results.find(r => r.provider === 'anthropic').status).toBe('bad_response');
  });
});
