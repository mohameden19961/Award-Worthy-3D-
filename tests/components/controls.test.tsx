// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Settings } from '@/components/layout/Settings';
import { Slider } from '@/components/ui/Slider';
import { useHotkeys } from '@/hooks/useHotkeys';
import { useApp } from '@/store/app';
import { matching } from './setup';

const saved = () => JSON.parse(localStorage.getItem('gravity-lab:settings') ?? '{}');

describe('slider', () => {
  function Gravity({ start = 9.81 }) {
    const [value, setValue] = useState(start);
    return <Slider label="Gravity" value={value} min={0} max={30} step={0.01} onChange={setValue} display={`${value.toFixed(2)} m/s²`} marks={[{ value: 1.62, label: 'Moon' }]} />;
  }
  const slider = () => screen.getByRole('slider', { name: 'Gravity' });
  const value = () => slider().getAttribute('aria-valuetext');

  it('moves a hundredth of its range with an arrow key, and a fine step with Shift', () => {
    render(<Gravity />);
    fireEvent.keyDown(slider(), { key: 'ArrowRight' });
    expect(value()).toBe('10.11 m/s²');
    fireEvent.keyDown(slider(), { key: 'ArrowRight', shiftKey: true });
    expect(value()).toBe('10.12 m/s²');
    fireEvent.keyDown(slider(), { key: 'ArrowDown' });
    expect(value()).toBe('9.82 m/s²');
  });

  it('stops at both ends', () => {
    render(<Gravity start={0.1} />);
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    expect(value()).toBe('0.00 m/s²');
    fireEvent.change(slider(), { target: { value: '29.95' } });
    fireEvent.keyDown(slider(), { key: 'ArrowUp' });
    expect(value()).toBe('30.00 m/s²');
  });

  it('jumps to a mark, whose name says what it does', async () => {
    render(<Gravity />);
    await userEvent.click(screen.getByRole('button', { name: 'Set gravity to Moon' }));
    expect(value()).toBe('1.62 m/s²');
  });
});

describe('settings', () => {
  beforeEach(() => {
    localStorage.clear();
    useApp.setState({ webgl: true, software: false, quality: 'auto', tier: 'medium', frames: null, shortcuts: true, calm: false, sound: false });
  });
  const open = async () => {
    render(
      <>
        <Settings />
        <button type="button">Elsewhere</button>
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    return screen.getByRole('group', { name: 'Settings' });
  };

  it('keeps every choice for the next visit', async () => {
    const panel = await open();
    await userEvent.click(within(panel).getByRole('radio', { name: 'Low' }));
    await userEvent.click(within(panel).getByRole('switch', { name: 'Less motion' }));
    await userEvent.click(within(panel).getByRole('switch', { name: 'Single-key shortcuts in the labs' }));
    expect(useApp.getState()).toMatchObject({ quality: 'low', tier: 'low', calm: true, shortcuts: false });
    expect(saved()).toEqual({ quality: 'low', calm: true, shortcuts: false });
  });

  it('shows the measured speed, not a promise', async () => {
    useApp.setState({ frames: { fps: 57.6, worst: 20, slow: 0.01 } as never });
    const panel = await open();
    expect(within(panel).getByText('Auto follows the measured speed. Now Medium, 58 frames a second.')).toBeDefined();
  });

  it('says when the system already asks for less motion', async () => {
    matching.add('prefers-reduced-motion: reduce');
    const panel = await open();
    expect(within(panel).getByRole('switch', { name: 'Less motion (on in your system)' }).getAttribute('aria-checked')).toBe('true');
  });

  it('closes with Escape and gives the focus back', async () => {
    await open();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Settings' }).getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Settings' }));
  });

  it('closes when the focus or the pointer goes elsewhere', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(screen.getByRole('button', { name: 'Settings' }).getAttribute('aria-expanded')).toBe('false');
  });
});

describe('single-key shortcuts', () => {
  const add = vi.fn();
  const leave = vi.fn();
  const pause = vi.fn();
  function Lab() {
    useHotkeys({ a: add, ' ': pause, escape: leave });
    return (
      <>
        <input aria-label="Name" />
        <button type="button">Reset</button>
      </>
    );
  }
  beforeEach(() => {
    vi.clearAllMocks();
    useApp.setState({ shortcuts: true });
  });

  it('work anywhere on the page', async () => {
    render(<Lab />);
    await userEvent.keyboard('a ');
    expect(add).toHaveBeenCalledOnce();
    expect(pause).toHaveBeenCalledOnce();
  });

  it('never fire while someone is typing', async () => {
    render(<Lab />);
    await userEvent.type(screen.getByLabelText('Name'), 'a a');
    expect(add).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
  });

  it('leave a focused button its own keys, and keep the others', async () => {
    render(<Lab />);
    screen.getByRole('button').focus();
    await userEvent.keyboard(' a');
    expect(pause).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalledOnce();
  });

  it('leave browser commands alone', () => {
    render(<Lab />);
    fireEvent.keyDown(document.body, { key: 'a', ctrlKey: true });
    expect(add).not.toHaveBeenCalled();
  });

  it('can be switched off, except Escape', async () => {
    useApp.setState({ shortcuts: false });
    render(<Lab />);
    await userEvent.keyboard('a{Escape}');
    expect(add).not.toHaveBeenCalled();
    expect(leave).toHaveBeenCalledOnce();
  });
});
