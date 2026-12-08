import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

const { config } = await import('../src/config.js');
const gemini = await import('../src/ai/gemini.js');
const { parseServiceAccount } = await import('../src/firebase.js');

describe('Gemini client wrapper', () => {
  beforeEach(() => {
    config.geminiApiKey = 'test-key';
    config.geminiModel = `primary-${Math.random()}`;
    config.geminiFallbackModel = `fallback-${Math.random()}`;
    generateContent.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    config.geminiApiKey = '';
    vi.restoreAllMocks();
  });

  it('refuses to call Gemini when no key is configured', async () => {
    config.geminiApiKey = '';
    await expect(gemini.generateJson('hi')).rejects.toBeInstanceOf(gemini.AiUnavailableError);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('sends image parts with the prompt and parses structured JSON', async () => {
    generateContent.mockResolvedValueOnce({ text: '{"colour":"blue"}' });
    const out = await gemini.generateJson<{ colour: string }>('describe', [{ mime: 'image/png', data: 'AAAA' }], { type: 'object' }, 'be brief');
    expect(out).toEqual({ colour: 'blue' });
    expect(gemini.lastModelUsed).toBe(config.geminiModel);
    const call = generateContent.mock.calls[0][0];
    expect(call.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'image/png', data: 'AAAA' } });
    expect(call.config).toMatchObject({ responseMimeType: 'application/json', responseJsonSchema: { type: 'object' }, systemInstruction: 'be brief' });
  });

  it('falls back to the second model when the first fails, and puts the failed one on cooldown', async () => {
    generateContent.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce({ text: '{"ok":true}' });
    await expect(gemini.generateJson('x')).resolves.toEqual({ ok: true });
    expect(gemini.lastModelUsed).toBe(config.geminiFallbackModel);

    generateContent.mockResolvedValueOnce({ text: '{"ok":2}' });
    await gemini.generateJson('y');
    expect(generateContent.mock.calls[2][0].model).toBe(config.geminiFallbackModel);
  });

  it('throws AiUnavailableError when every model fails or returns invalid JSON, without logging the prompt', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    generateContent.mockResolvedValueOnce({ text: 'not json' }).mockRejectedValueOnce(new Error('down'));
    await expect(gemini.generateJson('secret prompt text')).rejects.toBeInstanceOf(gemini.AiUnavailableError);
    expect(warn.mock.calls.flat().join(' ')).not.toContain('secret prompt text');
  });
});

describe('Firebase service account parsing', () => {
  const sa = { project_id: 'p', client_email: 'e@p.iam', private_key: 'k' };
  it('accepts raw JSON', () => {
    expect(parseServiceAccount(JSON.stringify(sa))).toEqual(sa);
  });
  it('accepts base64-encoded JSON', () => {
    expect(parseServiceAccount(Buffer.from(JSON.stringify(sa)).toString('base64'))).toEqual(sa);
  });
  it('rejects malformed input', () => {
    expect(() => parseServiceAccount('%%%')).toThrow();
  });
});
