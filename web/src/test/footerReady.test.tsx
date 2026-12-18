import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../App';
import { Providers } from '../Providers';

// While a stored session is still being restored, the viewer is unknown: AppShell holds the
// site footer back on app pages, so a member never sees it flash in and then disappear.
vi.mock('../lib/viewer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/viewer')>();
  return {
    ...actual,
    useViewer: () => ({ viewer: null, ready: false, signOut: async () => {}, refresh: () => {} }),
  };
});

describe('site footer before the viewer is known', () => {
  it.each(['/', '/categories', '/notifications'])('%s renders no footer yet, but keeps the TabBar clearance at sm', (path) => {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    );
    expect(screen.queryByRole('contentinfo', { name: 'Site footer' })).toBeNull();
    expect(document.querySelector('.max-sm\\:pb-tabbar')).toBeTruthy();
  });

  it('/about keeps its footer whatever the viewer state', () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/about'] });
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    );
    expect(screen.getByRole('contentinfo', { name: 'Site footer' })).toBeTruthy();
  });
});
