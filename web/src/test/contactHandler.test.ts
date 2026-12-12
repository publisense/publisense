import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { MIN_FILL_MS, leadEmail, rateLimited, resetRateLimit, validateLead } from '../../api/contact';

/* /api/contact: validates, screens spam, and emails support through Resend with reply-to the submitter. */
const OLD = Date.now() - 10_000;
const early = { kind: 'early_access', email: 'Ana@Acme.dev', product: 'acme.dev', plan: 'Team', website: '', started_at: OLD };
const ent = { kind: 'enterprise', name: 'Ana', email: 'ana@acme.dev', company: 'Acme', products: '2-5', message: 'Need SSO', website: '', started_at: OLD };

function call(method: string, body?: unknown, ip = '1.2.3.4') {
  const out = { status: 0, body: '', headers: {} as Record<string, string> };
  const res = {
    status(code: number) { out.status = code; return res; },
    setHeader(k: string, v: string) { out.headers[k.toLowerCase()] = v; },
    send(b: string) { out.body = b; },
  };
  return handler({ method, headers: { 'x-forwarded-for': ip }, body }, res).then(() => out);
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetRateLimit();
  vi.stubEnv('RESEND_API_KEY', 're_test');
  fetchMock = vi.fn(async () => new Response('{"id":"x"}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('validateLead', () => {
  it('accepts an early access request and normalises the email', () => {
    expect(validateLead(early)).toEqual({ ok: true, lead: { kind: 'early_access', email: 'ana@acme.dev', product: 'acme.dev', plan: 'Team' } });
  });
  it('accepts a JSON string body', () => {
    expect(validateLead(JSON.stringify(ent)).ok).toBe(true);
  });
  it('rejects a bad email, unknown plan and unknown kind', () => {
    expect(validateLead({ ...early, email: 'nope', plan: 'Enterprise' })).toEqual({ ok: false, errors: { email: 'Enter a valid email address.', plan: 'Choose Team or Hub.' } });
    expect(validateLead({ ...early, kind: 'other' })).toMatchObject({ ok: false, errors: { form: 'Invalid request.' } });
    expect(validateLead(null)).toMatchObject({ ok: false });
  });
  it('requires every enterprise field and a known product count', () => {
    const v = validateLead({ kind: 'enterprise', email: '', name: '', company: '', products: '7', message: '', started_at: OLD });
    expect(v).toMatchObject({ ok: false, errors: { email: expect.any(String), name: expect.any(String), company: expect.any(String), products: expect.any(String), message: expect.any(String) } });
  });
  it('caps long fields', () => {
    expect(validateLead({ ...ent, message: 'x'.repeat(5001) })).toMatchObject({ ok: false, errors: { message: expect.any(String) } });
  });
  it('flags the honeypot and too-fast submissions as spam', () => {
    expect(validateLead({ ...early, website: 'http://spam' })).toEqual({ ok: false, spam: true });
    const now = Date.now();
    expect(validateLead({ ...early, started_at: now - MIN_FILL_MS + 100 }, now)).toEqual({ ok: false, spam: true });
  });
});

describe('leadEmail', () => {
  it('escapes HTML in submitted values', () => {
    const m = leadEmail({ kind: 'enterprise', name: '<b>x</b>', email: 'a@b.co', company: 'Acme', products: '1', message: 'hi' });
    expect(m.html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(m.subject).toBe('Enterprise enquiry: Acme (a@b.co)');
  });
});

describe('/api/contact handler', () => {
  it('only takes POST', async () => {
    expect((await call('GET')).status).toBe(405);
  });
  it('emails support through Resend with reply-to the submitter', async () => {
    const out = await call('POST', ent);
    expect(out.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer re_test');
    expect(JSON.parse(String(init.body))).toMatchObject({ to: ['support@publisense.app'], reply_to: 'ana@acme.dev', from: 'Publisense <notify@publisense.app>' });
  });
  it('answers 400 with field errors and sends nothing', async () => {
    const out = await call('POST', { ...ent, email: 'bad' });
    expect(out.status).toBe(400);
    expect(JSON.parse(out.body).fields.email).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('answers spam with a quiet 200 and sends nothing', async () => {
    const out = await call('POST', { ...ent, website: 'x' });
    expect(out.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('answers 503 without a Resend key and 502 when Resend refuses', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    expect((await call('POST', ent)).status).toBe(503);
    vi.stubEnv('RESEND_API_KEY', 're_test');
    fetchMock.mockResolvedValueOnce(new Response('no', { status: 422 }));
    expect((await call('POST', ent, '5.6.7.8')).status).toBe(502);
  });
  it('rate-limits one address after 5 requests in 10 minutes', async () => {
    for (let i = 0; i < 5; i++) expect((await call('POST', ent, '9.9.9.9')).status).toBe(200);
    expect((await call('POST', ent, '9.9.9.9')).status).toBe(429);
    expect(rateLimited('8.8.8.8')).toBe(false);
  });
});
