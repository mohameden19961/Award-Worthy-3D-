// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TransitionLink, TransitionProvider } from '@/components/layout/PageTransition';
import { ROUTES } from '@/routes';
import { matching } from './setup';

/** Loads that finish when the test says so. */
const gates = new Map<string, { resolve: () => void; reject: (e: Error) => void }>();
const page = (path: string) => ROUTES.find((r) => r.path === path)!;
const hold = (path: string) =>
  vi.spyOn(page(path), 'load').mockImplementation(
    () => new Promise((resolve, reject) => gates.set(path, { resolve: () => resolve({ default: () => null }), reject })),
  );

const trail: string[] = [];
function Where() {
  const { pathname, search } = useLocation();
  const at = pathname + search;
  if (trail.at(-1) !== at) trail.push(at);
  return <p data-testid="where">{at}</p>;
}
const show = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <TransitionProvider>
        <TransitionLink to="/about">About</TransitionLink>
        <TransitionLink to="/universe">Universe</TransitionLink>
        <TransitionLink to="/">Home</TransitionLink>
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </TransitionProvider>
    </MemoryRouter>,
  );
const where = () => screen.getByTestId('where').textContent;

describe('page transitions', () => {
  beforeEach(() => {
    matching.add('prefers-reduced-motion: reduce');
    gates.clear();
    trail.length = 0;
    vi.restoreAllMocks();
    ['/', '/about', '/universe'].forEach(hold);
  });

  it('waits for the page, then goes there', async () => {
    show();
    await userEvent.click(screen.getByText('About'));
    expect(where()).toBe('/');
    await act(async () => gates.get('/about')!.resolve());
    await waitFor(() => expect(where()).toBe('/about'));
  });

  it('follows the last click when the destination changes on the way', async () => {
    show();
    await userEvent.click(screen.getByText('About'));
    await userEvent.click(screen.getByText('Universe'));
    await act(async () => gates.get('/about')!.resolve());
    await act(async () => gates.get('/universe')!.resolve());
    await waitFor(() => expect(where()).toBe('/universe'));
    expect(trail).toEqual(['/', '/universe']);
  });

  it('stays usable after a page fails to load', async () => {
    show();
    await userEvent.click(screen.getByText('About'));
    await act(async () => gates.get('/about')!.reject(new Error('offline')));
    await waitFor(() => expect(where()).toBe('/about'));
    await userEvent.click(screen.getByText('Universe'));
    await act(async () => gates.get('/universe')!.resolve());
    await waitFor(() => expect(where()).toBe('/universe'));
  });

  it('leaves modified clicks to the browser', async () => {
    show();
    const user = userEvent.setup();
    const link = screen.getByText('About');
    link.addEventListener('click', (e) => e.preventDefault());
    await user.keyboard('{Control>}');
    await user.click(link);
    await user.keyboard('{/Control}');
    expect(where()).toBe('/');
    expect(link.getAttribute('href')).toBe('/about');
  });
});
