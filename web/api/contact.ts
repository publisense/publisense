/**
 * /api/contact: the /teams "Request early access" dialog and the /contact
 * enterprise form POST here. The submission is validated, screened for basic
 * spam (a hidden honeypot field, a minimum fill time, a per-IP rate limit) and
 * emailed to support@publisense.app through Resend, with reply-to set to the
 * submitter. Nothing is stored: no table, no log row.
 *
 * Env: RESEND_API_KEY (Resend API key allowed to send from publisense.app).
 * When it is missing the endpoint answers 503 and the forms show the
 * write-to-us fallback, so a missing key never loses a lead silently.
 */

interface Req {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface Res {
  status(code: number): Res;
  setHeader(k: string, v: string): void;
  send(body: string): void;
}

export const CONTACT_TO = 'support@publisense.app';
const FROM = 'Publisense <notify@publisense.app>';

export const PLANS = ['Team', 'Hub'] as const;
export const PRODUCT_COUNTS = ['1', '2-5', '6-20', '21-50', '50+'] as const;

/** Submissions faster than this after the form opened are treated as bots. */
export const MIN_FILL_MS = 1500;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export type Lead =
  | { kind: 'early_access'; email: string; product: string; plan: (typeof PLANS)[number] }
  | { kind: 'enterprise'; name: string; email: string; company: string; products: (typeof PRODUCT_COUNTS)[number]; message: string };

export type Validation = { ok: true; lead: Lead } | { ok: false; spam: true } | { ok: false; spam?: false; errors: Record<string, string> };

const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');

function parseBody(body: unknown): Record<string, unknown> | null {
  if (typeof body === 'string') {
    try {
      const parsed: unknown = JSON.parse(body);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

/** Validate a raw request body. Honeypot or too-fast submissions come back as spam (answered 200, not sent). */
export function validateLead(raw: unknown, now = Date.now()): Validation {
  const b = parseBody(raw);
  if (!b) return { ok: false, errors: { form: 'Invalid request.' } };
  if (str(b.website)) return { ok: false, spam: true };
  const started = typeof b.started_at === 'number' ? b.started_at : NaN;
  if (Number.isFinite(started) && now - started < MIN_FILL_MS) return { ok: false, spam: true };

  const errors: Record<string, string> = {};
  const email = str(b.email).toLowerCase();
  if (!email) errors.email = 'Enter your work email.';
  else if (email.length > 254 || !EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';

  if (b.kind === 'early_access') {
    const product = str(b.product);
    const plan = PLANS.find((p) => p === b.plan);
    if (product.length > 300) errors.product = 'Keep this under 300 characters.';
    if (!plan) errors.plan = 'Choose Team or Hub.';
    if (Object.keys(errors).length || !plan) return { ok: false, errors };
    return { ok: true, lead: { kind: 'early_access', email, product, plan } };
  }
  if (b.kind === 'enterprise') {
    const name = str(b.name);
    const company = str(b.company);
    const message = text(b.message);
    const products = PRODUCT_COUNTS.find((p) => p === b.products);
    if (!name) errors.name = 'Enter your name.';
    else if (name.length > 120) errors.name = 'Keep this under 120 characters.';
    if (!company) errors.company = 'Enter your company.';
    else if (company.length > 160) errors.company = 'Keep this under 160 characters.';
    if (!products) errors.products = 'Choose how many products.';
    if (!message) errors.message = 'Tell us a little about what you need.';
    else if (message.length > 5000) errors.message = 'Keep this under 5,000 characters.';
    if (Object.keys(errors).length || !products) return { ok: false, errors };
    return { ok: true, lead: { kind: 'enterprise', name, email, company, products, message } };
  }
  return { ok: false, errors: { form: 'Invalid request.' } };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** Subject and plain-text/HTML bodies for the email to support. */
export function leadEmail(lead: Lead): { subject: string; text: string; html: string } {
  const rows: Array<[string, string]> =
    lead.kind === 'early_access'
      ? [
          ['Plan', lead.plan],
          ['Work email', lead.email],
          ['Product / board', lead.product || '(not given)'],
        ]
      : [
          ['Name', lead.name],
          ['Work email', lead.email],
          ['Company', lead.company],
          ['Number of products', lead.products],
          ['Message', lead.message],
        ];
  const subject =
    lead.kind === 'early_access' ? `Early access request: ${lead.plan} (${lead.email})` : `Enterprise enquiry: ${lead.company} (${lead.email})`;
  const plain = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  const html = `<table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">${rows
    .map(([k, v]) => `<tr><td style="vertical-align:top;font-weight:600">${escapeHtml(k)}</td><td style="white-space:pre-wrap">${escapeHtml(v)}</td></tr>`)
    .join('')}</table>`;
  return { subject: subject.slice(0, 200), text: plain, html };
}

// Best effort per warm instance; the honeypot and fill-time check do most of the work.
const hits = new Map<string, number[]>();
export function rateLimited(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}
export function resetRateLimit(): void {
  hits.clear();
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

function json(res: Res, code: number, body: Record<string, unknown>): void {
  res.status(code);
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.send(JSON.stringify(body));
}

export default async function handler(req: Req, res: Res): Promise<void> {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-robots-tag', 'noindex');
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST');
    json(res, 405, { error: 'method_not_allowed' });
    return;
  }

  const ip = one(req.headers?.['x-forwarded-for']).split(',')[0]?.trim() || one(req.headers?.['x-real-ip']) || 'unknown';
  if (rateLimited(ip)) {
    json(res, 429, { error: 'rate_limited' });
    return;
  }

  const v = validateLead(req.body);
  if (!v.ok) {
    // Spam gets the same answer as a real send, so bots learn nothing.
    if (v.spam) json(res, 200, { ok: true });
    else json(res, 400, { error: 'invalid', fields: v.errors });
    return;
  }

  const key = (process.env.RESEND_API_KEY ?? '').trim();
  if (!key) {
    json(res, 503, { error: 'unavailable' });
    return;
  }

  const mail = leadEmail(v.lead);
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [CONTACT_TO], reply_to: v.lead.email, subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) json(res, 200, { ok: true });
    else json(res, 502, { error: 'send_failed' });
  } catch {
    json(res, 502, { error: 'send_failed' });
  }
}
