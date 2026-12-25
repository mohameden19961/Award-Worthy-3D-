// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Collision from '@/pages/Collision';
import Gravity from '@/pages/Gravity';
import Orbits from '@/pages/Orbits';
import { useApp } from '@/store/app';
import { useCollisionTelemetry } from '@/store/telemetry';
import './setup';

/**
 * The pages with their real controls and state. Only the picture is replaced: the stand-in
 * records what the page asks the scene to show, which is where these tests look.
 */
const seen = vi.hoisted(() => ({ props: {} as Record<string, unknown>, handle: {} as Record<string, unknown> }));
vi.mock('@/components/three/CanvasScene', () => ({ CanvasScene: ({ label, children }: { label: string; children: ReactNode }) => <div role="img" aria-label={label}>{children}</div> }));
vi.mock('@/scenes', async () => {
  const { useImperativeHandle } = await import('react');
  const Stand = ({ ref, ...props }: { ref?: never }) => {
    useImperativeHandle(ref, () => seen.handle as never);
    seen.props = props;
    return null;
  };
  return { GravityLabScene: Stand, CollisionLabScene: Stand, OrbitsLabScene: Stand, preloadScene: {} };
});

function Address() {
  const { search } = useLocation();
  return <output data-testid="search">{search}</output>;
}
const open = (page: ReactNode, search = '') =>
  render(
    <MemoryRouter initialEntries={[`/lab${search}`]}>
      {page}
      <Address />
    </MemoryRouter>,
  );
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const pick = (name: string) => userEvent.click(screen.getByRole('radio', { name }));
const bodies = () => (seen.props.bodies ?? seen.props.pieces) as Array<{ id: number | string; mass?: number; name?: string }>;

beforeEach(() => {
  seen.handle = { motion: () => undefined, nudge: vi.fn(), zoom: vi.fn(), turn: vi.fn(), launch: vi.fn(), setSpeed: vi.fn() };
  useApp.setState({ webgl: true, ready: true, shortcuts: true });
});

describe('gravity lab', () => {
  it('adds spheres until it is full, then says so without losing the focus', async () => {
    open(<Gravity />);
    expect(screen.getByText('8 of 28 spheres')).toBeDefined();
    await press('Add a sphere');
    expect(bodies()).toHaveLength(9);
    for (let i = 0; i < 25; i++) fireEvent.keyDown(document.body, { key: 'a' });
    expect(screen.getByText('28 of 28 spheres')).toBeDefined();
    const button = screen.getByRole('button', { name: 'The lab is full' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button);
  });

  it('removes the picked sphere and brings back the same one, moving as it was', async () => {
    seen.handle.motion = () => ({ position: [1, 2, 3], velocity: [0, -4, 0] });
    open(<Gravity />);
    await press('Pick next sphere');
    await press('Pick next sphere');
    const second = bodies()[1];
    expect(seen.props.selected).toBe(second.id);
    await press('Remove picked sphere');
    expect(bodies()).toHaveLength(7);
    await press('Undo');
    expect(bodies()[1]).toMatchObject({ id: second.id, mass: second.mass, position: [1, 2, 3], velocity: [0, -4, 0] });
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('weighs the picked sphere, or the next one', async () => {
    open(<Gravity />);
    fireEvent.change(screen.getByRole('slider', { name: 'Mass of next sphere' }), { target: { value: '12' } });
    await press('Add a sphere');
    expect(bodies().at(-1)!.mass).toBe(12);
    await press('Pick next sphere');
    fireEvent.change(screen.getByRole('slider', { name: 'Mass of picked sphere' }), { target: { value: '20' } });
    expect(bodies()[0].mass).toBe(20);
  });

  it('pushes only what is picked', async () => {
    open(<Gravity />);
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    expect(seen.handle.nudge).not.toHaveBeenCalled();
    await press('Pick next sphere');
    await press('Push up');
    expect(seen.handle.nudge).toHaveBeenCalledWith(bodies()[0].id, [0, 1, 0]);
  });

  it('keeps the spheres between planets and starts over in space', async () => {
    open(<Gravity />);
    const before = bodies();
    await pick('Moon');
    expect(seen.props.gravity).toBe(1.62);
    expect(bodies()).toBe(before);
    await pick('Deep space');
    expect(seen.props.world).toBe('void');
    expect(bodies()).not.toBe(before);
    expect(screen.getByRole('slider', { name: 'Mutual attraction' })).toBeDefined();
  });

  it('offers a way out when nothing is left', async () => {
    open(<Gravity />);
    for (let i = 0; i < 8; i++) {
      fireEvent.keyDown(document.body, { key: ']' });
      fireEvent.keyDown(document.body, { key: 'Delete' });
    }
    expect(screen.getByText('Nothing left to fall.')).toBeDefined();
    await press('Bring the spheres back');
    expect(bodies()).toHaveLength(8);
  });

  it('reads its experiment from the address and writes it back', async () => {
    open(<Gravity />, '?study=drop&world=moon');
    expect(seen.props.world).toBe('moon');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Drop test' }).checked).toBe(true);
    await pick('Mars');
    await waitFor(() => expect(screen.getByTestId('search').textContent).toBe('?study=drop&world=mars'));
  });

  it.each(['?study=nonsense&world=pluto', '?world=__proto__', '?study=constructor'])('ignores the address %s', (search) => {
    open(<Gravity />, search);
    expect(seen.props.world).toBe('earth');
    expect(bodies()).toHaveLength(8);
  });

  it('pauses, resumes and resets', async () => {
    open(<Gravity />);
    await press('Pause simulation');
    expect(seen.props.paused).toBe(true);
    const run = seen.props.run as number;
    await press('Reset simulation');
    expect(seen.props.paused).toBe(false);
    expect(seen.props.run).toBe(run + 1);
  });

  it('moves the camera without a pointer', async () => {
    open(<Gravity />);
    await press('Turn left');
    await press('Zoom in');
    expect(seen.handle.turn).toHaveBeenCalledOnce();
    expect(seen.handle.zoom).toHaveBeenCalledWith(1.25);
  });
});

describe('collision lab', () => {
  it('launches at the chosen speed', async () => {
    open(<Collision />);
    fireEvent.change(screen.getByRole('slider', { name: 'Launch speed' }), { target: { value: '14' } });
    fireEvent.keyDown(document.body, { key: 'l' });
    expect(seen.handle.launch).toHaveBeenCalledWith(14);
  });

  it('tells what the launch led to, once', async () => {
    open(<Collision />);
    fireEvent.keyDown(document.body, { key: 'l' });
    const report = (kinetic: number) => act(() => useCollisionTelemetry.setState((s) => ({ now: { ...s.now, kinetic, heat: 180 }, impacts: 41, hardest: 9.6 })));
    report(200);
    expect(screen.queryByText(/At rest again/)).toBeNull();
    report(0.4);
    expect(screen.getByText(/At rest again. 41 impacts, the hardest at 9.6 metres per second/)).toBeDefined();
  });

  it('loads each setup and names it in the address', async () => {
    open(<Collision />);
    await pick('Cradle');
    expect(screen.getByText('5 steel balls')).toBeDefined();
    await waitFor(() => expect(screen.getByTestId('search').textContent).toBe('?setup=cradle'));
  });

  it('places objects from the keyboard', () => {
    open(<Collision />);
    const before = bodies().length;
    fireEvent.keyDown(document.body, { key: 'p' });
    expect(bodies()).toHaveLength(before + 1);
  });
});

describe('orbits lab', () => {
  it('launches a probe from the keyboard, up to eight', () => {
    open(<Orbits />);
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(screen.getByText('5 planets, 1 probe')).toBeDefined();
    for (let i = 0; i < 12; i++) fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(screen.getByText('5 planets, 8 probes')).toBeDefined();
    const refused = screen.getAllByRole('button', { name: 'Eight probes is the limit' });
    refused.forEach((button) => expect(button.getAttribute('aria-disabled')).toBe('true'));
  });

  it('explains what happened to a lost body, several in one sentence', () => {
    open(<Orbits />);
    const lost = seen.props.onLost as (body: unknown, state: string) => void;
    act(() => {
      lost(bodies()[0], 'fell');
      lost(bodies()[1], 'fell');
      lost(bodies()[2], 'gone');
    });
    const [a, b, c] = bodies().map((x) => x.name);
    expect(screen.getByText(`${a} and ${b} fell into the star. ${c} left for good.`)).toBeDefined();
  });

  it('keeps the focus on a button whose name changes', async () => {
    open(<Orbits />);
    await press('Launch a probe');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel launch' }));
  });

  it('gives up on a removed probe only after a chance to undo', async () => {
    open(<Orbits />);
    fireEvent.keyDown(document.body, { key: 'Enter' });
    const probe = bodies().at(-1)!;
    fireEvent.keyDown(document.body, { key: 'Delete' });
    expect(bodies()).toHaveLength(5);
    fireEvent.keyDown(document.body, { key: 'u' });
    expect(bodies().at(-1)!.id).toBe(probe.id);
  });

  it('never removes a planet', () => {
    open(<Orbits />);
    fireEvent.keyDown(document.body, { key: 'Delete' });
    expect(bodies()).toHaveLength(5);
  });

  it.each([
    ['?speed=0.75', '0.75'],
    ['?speed=99', '1.60'],
    ['?speed=abc', '1.00'],
  ])('reads %s as a sane speed', (search, shown) => {
    open(<Orbits />, search);
    expect(screen.getByRole('slider', { name: /speed/i }).getAttribute('aria-valuetext')).toContain(shown);
  });
});

describe('without 3D graphics', () => {
  it.each([['gravity', <Gravity key="g" />], ['collision', <Collision key="c" />], ['orbits', <Orbits key="o" />]])('the %s lab offers its explanation instead of dead controls', (_, page) => {
    useApp.setState({ webgl: false });
    open(page);
    const stage = within(screen.getByRole('region', { name: /laboratory$/ }));
    expect(stage.getByText('This lab needs 3D graphics')).toBeDefined();
    expect(stage.getByRole('link', { name: 'Read how it works instead' })).toBeDefined();
    expect(stage.queryByRole('slider')).toBeNull();
    expect(stage.queryByRole('button')).toBeNull();
  });
});
