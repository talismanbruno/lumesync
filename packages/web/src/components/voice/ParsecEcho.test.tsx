import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUIStore } from '../../stores/uiStore';
import { useVoiceStore } from '../../stores/voiceStore';
import { ParsecEchoSection } from '../modals/settingsPanels/ParsecEchoSection';
import { ParsecEchoNotice } from './ParsecEchoNotice';

vi.mock('../../audio/AudioManager', () => ({ AudioManager: { getInstance: () => ({}) } }));

const status = vi.fn(); const exclude = vi.fn();
beforeEach(() => {
  status.mockReset(); exclude.mockReset();
  window.backspace = { platform: 'win32', getParsecEchoStatus: status, excludeLumeFromParsec: exclude } as unknown as BackspaceElectronAPI;
  useVoiceStore.setState({ currentVoiceChannelId: null, activeDmCall: null });
  useUIStore.setState({ toasts: [] });
});
afterEach(() => { cleanup(); window.backspace = undefined; });

describe('Parsec echo', () => {
  it('warns once when joining a call while Parsec would echo it', async () => {
    status.mockResolvedValue({ installed: true, running: true, excludesLume: false });
    render(<ParsecEchoNotice />);
    expect(status).not.toHaveBeenCalled();
    await act(async () => { useVoiceStore.setState({ currentVoiceChannelId: 'a' }); });
    await act(async () => { useVoiceStore.setState({ currentVoiceChannelId: null }); });
    await act(async () => { useVoiceStore.setState({ currentVoiceChannelId: 'b' }); });
    expect(useUIStore.getState().toasts).toHaveLength(1);
  });
  it('stays quiet when Parsec already leaves Lume out', async () => {
    status.mockResolvedValue({ installed: true, running: true, excludesLume: true });
    render(<ParsecEchoNotice />);
    await act(async () => { useVoiceStore.setState({ currentVoiceChannelId: 'a' }); });
    expect(useUIStore.getState().toasts).toHaveLength(0);
  });
  it('asks to quit Parsec, then confirms the change', async () => {
    status.mockResolvedValue({ installed: true, running: true, excludesLume: false });
    exclude.mockResolvedValueOnce('running').mockResolvedValueOnce('ok');
    render(<ParsecEchoSection />);
    fireEvent.click(await screen.findByRole('button'));
    await vi.waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Parsec/));
    fireEvent.click(screen.getByRole('button'));
    await vi.waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(exclude).toHaveBeenCalledTimes(2);
  });
  it('is hidden without Parsec', async () => {
    status.mockResolvedValue({ installed: false, running: false, excludesLume: false });
    const { container } = render(<ParsecEchoSection />);
    await act(async () => {});
    expect(container.firstChild).toBeNull();
  });
});
