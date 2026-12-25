// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { useAddress } from '@/hooks/useAddress';
import { useNotice } from '@/hooks/useNotice';
import { isMissingFile, mayReload, refreshFiles } from '@/lib/recover';
import './setup';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('error boundary', () => {
  let broken = true;
  const Fragile = () => {
    if (broken) throw new Error('scene failed');
    return <p>Working</p>;
  };
  const boundary = (key: string) => (
    <ErrorBoundary
      resetKey={key}
      fallback={(error, retry) => (
        <button type="button" onClick={retry}>
          {error.message}, try again
        </button>
      )}
    >
      <Fragile />
    </ErrorBoundary>
  );

  it('reports the error, then recovers on retry', async () => {
    broken = true;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(boundary('a'));
    expect(log.mock.calls.some(([tag]) => tag === '[gravity-lab]')).toBe(true);
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'scene failed, try again' }));
    expect(screen.getByText('Working')).toBeDefined();
  });

  it('clears by itself when the page changes', () => {
    broken = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(boundary('a'));
    broken = false;
    rerender(boundary('b'));
    expect(screen.getByText('Working')).toBeDefined();
  });
});

describe('stale files after a release', () => {
  it.each([
    ['Chromium', 'Failed to fetch dynamically imported module: https://lab.test/assets/About-x1.js'],
    ['Firefox', 'error loading dynamically imported module: https://lab.test/assets/About-x1.js'],
    ['Safari', 'Importing a module script failed.'],
    ['Vite', 'Unable to preload CSS for /assets/About-x1.css'],
  ])('are recognised in %s', (_, message) => expect(isMissingFile(new TypeError(message))).toBe(true));

  it('are not confused with ordinary errors', () => {
    expect(isMissingFile(new Error('Cannot read properties of undefined'))).toBe(false);
  });

  it('cause one reload, not a loop', () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    expect(mayReload(store, 1_000_000)).toBe(true);
    expect(mayReload(store, 1_005_000)).toBe(false);
    expect(mayReload(store, 1_100_000)).toBe(true);
  });

  it('never reload when nothing can be remembered', () => {
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => {} };
    expect(mayReload(blocked, 1)).toBe(false);
    expect(mayReload(null, 1)).toBe(false);
  });
});

describe('addresses', () => {
  function Lab() {
    const [world, setWorld] = useState<string | undefined>();
    useAddress({ world });
    return (
      <>
        <p data-testid="search">{useLocation().search}</p>
        <button type="button" onClick={() => setWorld('mars')}>Mars</button>
        <button type="button" onClick={() => setWorld(undefined)}>Earth</button>
      </>
    );
  }
  it('follow the experiment, leave defaults out and keep other parameters', async () => {
    render(
      <MemoryRouter initialEntries={['/experiments/gravity?quality=low']}>
        <Lab />
      </MemoryRouter>,
    );
    const search = () => screen.getByTestId('search').textContent;
    expect(search()).toBe('?quality=low');
    await userEvent.click(screen.getByText('Mars'));
    await vi.waitFor(() => expect(search()).toBe('?quality=low&world=mars'));
    await userEvent.click(screen.getByText('Earth'));
    await vi.waitFor(() => expect(search()).toBe('?quality=low'));
  });
});

describe('notices', () => {
  function Panel() {
    const { notice, say } = useNotice();
    return (
      <>
        <button type="button" onClick={() => say('Returned')}>Say</button>
        <p>{notice?.text}</p>
      </>
    );
  }
  it('show, then clear by themselves', () => {
    vi.useFakeTimers();
    render(<Panel />);
    act(() => screen.getByText('Say').click());
    expect(screen.queryByText('Returned')).not.toBeNull();
    act(() => void vi.advanceTimersByTime(7100));
    expect(screen.queryByText('Returned')).toBeNull();
  });
});

describe('files that are broken in the browser’s cache', () => {
  it('are asked for again past the cache, and only those', async () => {
    const asked: string[] = [];
    const get = vi.fn(async (url: string, { cache }: RequestInit) => {
      asked.push(`${url} ${cache}`);
      if (url === 'offline') throw new TypeError('Failed to fetch');
      return new Response('x', { status: url === 'broken' && cache !== 'reload' ? 404 : 200 });
    });
    await refreshFiles(['good', 'broken', 'offline'], get as unknown as typeof fetch);
    expect(asked.sort()).toEqual(['broken force-cache', 'broken reload', 'good force-cache', 'offline force-cache']);
  });
});
