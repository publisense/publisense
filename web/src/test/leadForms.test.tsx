import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../App';
import { Providers } from '../Providers';

/* /teams "Request early access" dialog and the /contact sales form, both POSTing to /api/contact. */

vi.mock('../api/boards', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/boards')>()), fetchBoards: vi.fn(async () => []) }));

let fetchMock: ReturnType<typeof vi.fn>;
function mockFetch(status = 200, body: unknown = { ok: true }) {
  fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
}
const sentBody = () => JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body)) as Record<string, unknown>;

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
}

beforeEach(() => mockFetch());
afterEach(() => vi.unstubAllGlobals());

describe('early access dialog', () => {
  async function openHub() {
    renderAt('/teams');
    const pricing = await screen.findByRole('region', { name: 'Pricing' });
    const buttons = within(pricing).getAllByRole('button', { name: 'Request early access' });
    fireEvent.click(buttons[1]!);
    return screen.findByRole('dialog', { name: 'Request early access' });
  }

  it('requires a work email before sending', async () => {
    const dialog = await openHub();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request early access' }));
    expect(await within(dialog).findByText('Enter your work email.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends email, product and the prefilled plan, then shows the success state', async () => {
    const dialog = await openHub();
    expect((within(dialog).getByLabelText('Plan') as HTMLSelectElement).value).toBe('Hub');
    fireEvent.change(within(dialog).getByLabelText('Work email'), { target: { value: 'ana@acme.dev' } });
    fireEvent.change(within(dialog).getByLabelText(/Product or board/), { target: { value: 'acme.dev' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request early access' }));
    expect(await within(dialog).findByRole('status')).toBeTruthy();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/contact');
    expect(sentBody()).toMatchObject({ kind: 'early_access', email: 'ana@acme.dev', product: 'acme.dev', plan: 'Hub', website: '' });
    expect(typeof sentBody().started_at).toBe('number');
  });

  it('lets the visitor switch plan in the dropdown', async () => {
    const dialog = await openHub();
    fireEvent.change(within(dialog).getByLabelText('Plan'), { target: { value: 'Team' } });
    fireEvent.change(within(dialog).getByLabelText('Work email'), { target: { value: 'ana@acme.dev' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request early access' }));
    expect(await within(dialog).findByRole('status')).toBeTruthy();
    expect(sentBody()).toMatchObject({ plan: 'Team' });
  });

  it('shows an error with the support address when sending fails', async () => {
    mockFetch(503, { error: 'unavailable' });
    const dialog = await openHub();
    fireEvent.change(within(dialog).getByLabelText('Work email'), { target: { value: 'ana@acme.dev' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request early access' }));
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/support@publisense\.app/);
  });
});

describe('/contact', () => {
  it('renders in the bare frame and validates required fields', async () => {
    renderAt('/contact');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Talk to sales');
    expect(screen.queryByRole('complementary', { name: 'Sidebar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Enter your name.')).toBeTruthy();
    expect(screen.getByText('Choose how many products.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts the enquiry and shows the success state', async () => {
    renderAt('/contact');
    await screen.findByRole('heading', { level: 1 });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ana Ruiz' } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'ana@acme.dev' } });
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Number of products'), { target: { value: '6-20' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'We need SSO.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText(/Thanks, Ana Ruiz/)).toBeTruthy();
    expect(sentBody()).toMatchObject({ kind: 'sales', name: 'Ana Ruiz', email: 'ana@acme.dev', company: 'Acme', products: '6-20', message: 'We need SSO.' });
  });

  it('shows server field errors from a 400', async () => {
    mockFetch(400, { error: 'invalid', fields: { email: 'Enter a valid email address.' } });
    renderAt('/contact');
    await screen.findByRole('heading', { level: 1 });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'ana@acme.dev' } });
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Number of products'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy();
  });
});
