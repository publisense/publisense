import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { LEAD_COPY, LEAD_PLANS, PRODUCT_COUNTS, submitLead, SUPPORT_EMAIL, type LeadInput, type LeadPlan, type ProductCount } from '../api/leads';
import { Button, Dialog, Field, Icon, Input, Select, Textarea } from '../ui';

/*
 * The /teams "Request early access" dialog and the /contact sales form.
 * Both send through submitLead (POST /api/contact), which emails support.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Hidden honeypot plus the time the form opened; the function drops anything that fails either. */
function useGuard() {
  const startedAt = useRef(Date.now());
  const [website, setWebsite] = useState('');
  const honeypot = (
    <div aria-hidden="true" className="sr-only">
      <label>
        Website
        <input tabIndex={-1} autoComplete="off" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </label>
    </div>
  );
  return { honeypot, guard: () => ({ website, started_at: startedAt.current }) };
}

function Sent({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
      <span className="grid size-10 place-items-center rounded-pill bg-brand-soft text-brand">
        <Icon name="check" size={20} />
      </span>
      <p className="m-0 text-base text-ink-secondary">{children}</p>
    </div>
  );
}

function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-0 mb-3 text-sm text-danger">
      {children}
    </p>
  );
}

// ------------------------------------------------------- early access

export function EarlyAccessDialog({ open, plan, onClose }: { open: boolean; plan: LeadPlan; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Request early access" description="We’ll email you when your spot opens.">
      {open ? <EarlyAccessForm key={plan} plan={plan} onDone={onClose} /> : null}
    </Dialog>
  );
}

function EarlyAccessForm({ plan: initialPlan, onDone }: { plan: LeadPlan; onDone: () => void }) {
  const { honeypot, guard } = useGuard();
  const [plan, setPlan] = useState<LeadPlan>(initialPlan);
  const [email, setEmail] = useState('');
  const [product, setProduct] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setErrors({ email: trimmed ? 'Enter a valid email address.' : 'Enter your work email.' });
      return;
    }
    setBusy(true);
    setFormError('');
    const r = await submitLead({ kind: 'early_access', email: trimmed, product: product.trim(), plan }, guard());
    setBusy(false);
    if (r.ok) setSent(true);
    else {
      setErrors(r.fields ?? {});
      setFormError(r.error);
    }
  }

  if (sent) {
    return (
      <>
        <Sent>Thanks. We’ve got your request for {plan} and will be in touch at {email.trim()}.</Sent>
        <Button block onClick={onDone}>
          Done
        </Button>
      </>
    );
  }
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {formError ? <FormError>{formError}</FormError> : null}
      <Field label="Work email" error={errors.email}>
        <Input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setErrors((x) => ({ ...x, email: '' }));
          }}
        />
      </Field>
      <Field label="Product or board" optional hint="A name or URL." error={errors.product}>
        <Input value={product} maxLength={300} onChange={(e) => setProduct(e.target.value)} />
      </Field>
      <Field label="Plan">
        <Select value={plan} onChange={(e) => setPlan(e.target.value as LeadPlan)}>
          {LEAD_PLANS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
      </Field>
      {honeypot}
      <Button type="submit" block loading={busy}>
        Request early access
      </Button>
    </form>
  );
}

// --------------------------------------------------------------- sales

type SalesFields = Extract<LeadInput, { kind: 'sales' }>;
const EMPTY: Omit<SalesFields, 'kind'> = { name: '', email: '', company: '', products: '', message: '' };

export function ContactForm() {
  const { honeypot, guard } = useGuard();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => {
    setValues((x) => ({ ...x, [k]: v }));
    setErrors((x) => ({ ...x, [k]: '' }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!values.name.trim()) next.name = 'Enter your name.';
    if (!values.email.trim()) next.email = 'Enter your work email.';
    else if (!EMAIL_RE.test(values.email.trim())) next.email = 'Enter a valid email address.';
    if (!values.company.trim()) next.company = 'Enter your company.';
    if (!values.products) next.products = 'Choose how many products.';
    if (!values.message.trim()) next.message = 'Tell us a little about what you need.';
    setErrors(next);
    if (Object.keys(next).length) {
      setFormError(LEAD_COPY.invalid);
      return;
    }
    setBusy(true);
    setFormError('');
    const r = await submitLead(
      {
        kind: 'sales',
        name: values.name.trim(),
        email: values.email.trim(),
        company: values.company.trim(),
        products: values.products,
        message: values.message.trim(),
      },
      guard(),
    );
    setBusy(false);
    if (r.ok) setSent(true);
    else {
      setErrors(r.fields ?? {});
      setFormError(r.error);
    }
  }

  if (sent) return <Sent>Thanks, {values.name.trim()}. We’ll reply to {values.email.trim()}.</Sent>;
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Contact sales">
      {formError ? <FormError>{formError}</FormError> : null}
      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <Field label="Name" error={errors.name}>
          <Input autoComplete="name" required maxLength={120} value={values.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="Work email" error={errors.email}>
          <Input type="email" autoComplete="email" required value={values.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field label="Company" error={errors.company}>
          <Input autoComplete="organization" required maxLength={160} value={values.company} onChange={(e) => set('company', e.target.value)} />
        </Field>
        <Field label="Number of products" error={errors.products}>
          <Select required value={values.products} onChange={(e) => set('products', e.target.value as ProductCount | '')}>
            <option value="">Choose…</option>
            {PRODUCT_COUNTS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Message" error={errors.message}>
        <Textarea rows={5} required maxLength={5000} value={values.message} onChange={(e) => set('message', e.target.value)} />
      </Field>
      {honeypot}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={busy}>
          Send message
        </Button>
        <span className="text-sm text-ink-muted">
          Or write to{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-ink underline underline-offset-2 hover:text-brand">
            {SUPPORT_EMAIL}
          </a>
        </span>
      </div>
    </form>
  );
}
