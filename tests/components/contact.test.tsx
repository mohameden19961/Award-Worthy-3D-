// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Contact from '@/pages/Contact';
import './setup';

vi.mock('@/components/three/CanvasScene', () => ({ CanvasScene: ({ label }: { label: string }) => <div role="img" aria-label={label} /> }));

const field = (name: RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name });
const send = () => userEvent.click(screen.getByRole('button', { name: /^(Send|Try again)/ }));
const fill = async () => {
  await userEvent.type(field(/Name/), 'Ada Lovelace');
  await userEvent.type(field(/Email/), 'ada@example.com');
  await userEvent.type(field(/Subject/), 'Feathers');
  await userEvent.type(field(/Message/), 'Why does the feather land with the hammer?');
};

describe('contact page', () => {
  const request = vi.fn();
  beforeEach(() => {
    request.mockClear();
    vi.stubGlobal('fetch', request);
  });

  it('points at every empty field and moves to the first', async () => {
    render(<Contact />);
    await send();
    expect(document.activeElement).toBe(field(/Name/));
    for (const name of [/Name/, /Email/, /Subject/, /Message/]) {
      expect(field(name).getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(field(name).getAttribute('aria-describedby')!)?.textContent).toBeTruthy();
    }
  });

  it('does not complain before a field was used, and stops as soon as it is right', async () => {
    render(<Contact />);
    expect(screen.queryByText(/Enter an address like/)).toBeNull();
    await userEvent.type(field(/Email/), 'ada@');
    expect(screen.queryByText(/Enter an address like/)).toBeNull();
    await userEvent.tab();
    expect(screen.getByText(/Enter an address like/)).toBeDefined();
    await userEvent.type(field(/Email/), 'example.com');
    expect(screen.queryByText(/Enter an address like/)).toBeNull();
  });

  it('is honest about sending nothing, and sends nothing', async () => {
    render(<Contact />);
    expect(screen.getByText('This form doesn’t send anything.')).toBeDefined();
    await fill();
    await send();
    const done = await screen.findByRole('heading', { name: 'Passed every check' }, { timeout: 4000 });
    expect(document.activeElement).toBe(done);
    expect(screen.getByText('nobody has received it')).toBeDefined();
    expect(request).not.toHaveBeenCalled();
  });

  it('keeps the message after a failure and lets it be sent again', { timeout: 12_000 }, async () => {
    render(<Contact />);
    await fill();
    await userEvent.click(screen.getByRole('switch', { name: 'Pretend the connection fails' }));
    await send();
    const alert = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(document.activeElement).toBe(alert);
    expect(field(/Message/).value).toMatch(/^Why does the feather/);
    await userEvent.click(screen.getByRole('switch', { name: 'Pretend the connection fails' }));
    await send();
    expect(await screen.findByRole('heading', { name: 'Passed every check' }, { timeout: 4000 })).toBeDefined();
  });
});
