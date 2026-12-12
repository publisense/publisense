/**
 * Early-access requests (/teams Team and Hub) and enterprise enquiries (/contact).
 * Both POST to the /api/contact Vercel function, which emails support; nothing is stored.
 */

export const LEAD_PLANS = ['Team', 'Hub'] as const;
export type LeadPlan = (typeof LEAD_PLANS)[number];
export const PRODUCT_COUNTS = ['1', '2-5', '6-20', '21-50', '50+'] as const;
export type ProductCount = (typeof PRODUCT_COUNTS)[number];

export const SUPPORT_EMAIL = 'support@publisense.app';

export type LeadInput =
  | { kind: 'early_access'; email: string; product: string; plan: LeadPlan }
  | { kind: 'enterprise'; name: string; email: string; company: string; products: ProductCount | ''; message: string };

/** Spam screens the function checks: a hidden field people never fill, and when the form opened. */
export interface LeadGuard {
  website: string;
  started_at: number;
}

export type LeadResult = { ok: true } | { ok: false; error: string; fields?: Record<string, string> };

export const LEAD_COPY = {
  failed: `We couldn’t send that. Try again, or write to ${SUPPORT_EMAIL}.`,
  rateLimited: 'Too many requests from here. Wait a few minutes, then try again.',
  invalid: 'Check the highlighted fields.',
};

export async function submitLead(input: LeadInput, guard: LeadGuard): Promise<LeadResult> {
  try {
    const r = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...input, ...guard }),
    });
    if (r.ok) return { ok: true };
    if (r.status === 429) return { ok: false, error: LEAD_COPY.rateLimited };
    if (r.status === 400) {
      const body = (await r.json().catch(() => null)) as { fields?: Record<string, string> } | null;
      return { ok: false, error: LEAD_COPY.invalid, fields: body?.fields ?? {} };
    }
    return { ok: false, error: LEAD_COPY.failed };
  } catch {
    return { ok: false, error: LEAD_COPY.failed };
  }
}
