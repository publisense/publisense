import { Link } from 'react-router';
import { usePageTitle } from '../lib/usePageTitle';
import { LandingFooter } from '../pages/LandingPage';
import { BrandSymbol } from '../shell/BrandMark';
import { ContactForm } from './LeadForms';

/*
 * /contact: the Enterprise "Talk to us" form. Lazy-loaded like /teams and drawn
 * in the same bare marketing frame (its own header and the landing footer).
 */
export default function ContactPage() {
  usePageTitle('Talk to us');
  return (
    <div className="flex min-h-dvh flex-col bg-page text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex h-10 w-full max-w-landing items-center gap-5 px-7 max-sm:px-4">
          <Link to="/" aria-label="Publisense home" className="flex shrink-0 items-center gap-2 text-md font-bold text-ink no-underline">
            <BrandSymbol />
            <span>Publisense</span>
          </Link>
          <Link to="/teams" className="ml-auto text-sm text-ink-secondary no-underline hover:text-ink">
            Publisense for teams
          </Link>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <section aria-labelledby="page-title" className="mx-auto flex w-full max-w-landing flex-col gap-6 px-7 py-10 max-sm:px-4 max-sm:py-9">
          <div className="flex flex-col gap-3">
            <h1 id="page-title" className="m-0 text-2xl font-bold text-ink">
              Talk to us
            </h1>
            <p className="m-0 max-w-hero-lede text-lg text-ink-secondary">
              Many products, SSO, audit logs or a security review? Tell us what you need and we’ll get back to you.
            </p>
          </div>
          <div className="max-w-hero rounded-lg border border-line bg-card p-6 max-sm:p-4">
            <ContactForm />
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
