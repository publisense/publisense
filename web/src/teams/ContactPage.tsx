import { usePageTitle } from '../lib/usePageTitle';
import { Icon, type IconName } from '../ui';
import { ContactForm } from './LeadForms';
import { SiteFooter } from '../shell/SiteFooter';
import { TeamsNav } from './TeamsChrome';
import './teams.css';

const TOPICS: Array<{ icon: IconName; label: string }> = [
  { icon: 'tag', label: 'Plans & pricing' },
  { icon: 'layers', label: 'Many products' },
  { icon: 'lock', label: 'SSO & audit logs' },
  { icon: 'shield', label: 'Security review' },
];

/*
 * /contact: the sales form (plans, pricing, Enterprise). Lazy-loaded like /teams and drawn
 * in the same bare marketing frame (its own header and the site footer).
 */
export default function ContactPage() {
  usePageTitle('Talk to sales');
  return (
    <div className="flex min-h-dvh flex-col bg-page text-ink">
      <TeamsNav base="/teams" showContact={false} />
      <main id="main" tabIndex={-1} className="tm-contact relative flex-1 overflow-hidden outline-none">
        {/* Backdrop: faded grid, two slow brand glows and a little grain. Decorative only. */}
        <div className="tm-contact-grid" aria-hidden="true" />
        <div className="tm-glow tm-contact-glow-a" aria-hidden="true" />
        <div className="tm-glow tm-contact-glow-b" aria-hidden="true" />
        <div className="tm-grain" aria-hidden="true" />
        <section
          aria-labelledby="page-title"
          className="mx-auto flex w-full max-w-hero-search flex-col items-center gap-7 px-7 py-10 text-center max-sm:gap-6 max-sm:px-4 max-sm:py-9"
        >
          <div className="flex flex-col items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-pill border border-line bg-card px-3 py-1 text-sm font-medium text-ink-secondary">
              <Icon name="messages" size={14} strokeWidth={2} />
              Sales
            </span>
            <h1 id="page-title" className="m-0 text-hero font-bold text-ink">
              Talk to sales
            </h1>
            <p className="m-0 max-w-hero-lede text-lg text-ink-secondary">
              Questions about plans and pricing, running several products, or what Enterprise includes? Tell us what you need and we’ll get back to you.
            </p>
          </div>
          <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0">
            {TOPICS.map((t) => (
              <li
                key={t.label}
                className="inline-flex items-center gap-2 rounded-pill border border-line bg-card px-3 py-1 text-sm text-ink-secondary"
              >
                <Icon name={t.icon} size={14} strokeWidth={2} className="text-brand" />
                {t.label}
              </li>
            ))}
          </ul>
          <div className="w-full rounded-lg border border-line bg-card p-6 text-left shadow-elevated max-sm:p-4">
            <ContactForm />
          </div>
        </section>
      </main>
      <SiteFooter width="landing" />
    </div>
  );
}
