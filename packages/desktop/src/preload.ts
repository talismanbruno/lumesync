import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('backspace', {
  // Platform info
  platform: process.platform,
  getRuntimeInfo: () => ipcRenderer.invoke('get-runtime-info'),
  preferredLanguages: ipcRenderer.sendSync('get-preferred-languages'),

  // Window controls
  minimize: () => {
    ipcRenderer.send('minimize-window');
  },
  maximize: () => {
    ipcRenderer.send('maximize-window');
  },
  close: () => {
    ipcRenderer.send('close-window');
  },

  // Notifications & badge
  showNotification: (title: string, body: string, target?: { channelId?: string; spaceId?: string }) => {
    ipcRenderer.send('show-notification', { title, body, target });
  },
  setBadgeCount: (count: number) => {
    ipcRenderer.send('set-badge-count', count);
  },
  setVoiceSessionActive: (active: boolean) => {
    ipcRenderer.send('set-voice-session-active', active);
  },

  // Auto-update
  onUpdateAvailable: (callback: (info: { version: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, info: { version: string }) => callback(info);
    ipcRenderer.on('update-available', handler);
    return () => { ipcRenderer.removeListener('update-available', handler); };
  },
  onUpdateProgress: (callback: (progress: { percent: number; transferred: number; total: number }) => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      progress: { percent: number; transferred: number; total: number },
    ) => callback(progress);
    ipcRenderer.on('update-progress', handler);
    return () => { ipcRenderer.removeListener('update-progress', handler); };
  },
  onUpdateDownloaded: (callback: (info: { version: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, info: { version: string }) => callback(info);
    ipcRenderer.on('update-downloaded', handler);
    return () => { ipcRenderer.removeListener('update-downloaded', handler); };
  },
  onUpdateError: (callback: (error: { message: string; releaseUrl: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, error: { message: string; releaseUrl: string }) => callback(error);
    ipcRenderer.on('update-error', handler);
    return () => { ipcRenderer.removeListener('update-error', handler); };
  },
  installUpdate: () => {
    ipcRenderer.send('install-update');
  },
  checkForUpdates: () => {
    ipcRenderer.send('check-for-updates');
  },
  getVersion: () => ipcRenderer.invoke('get-app-version'),

  // Window focus
  getWindowVisibility: (): Promise<boolean> => ipcRenderer.invoke('get-window-visibility'),
  onWindowVisibilityChange: (callback: (visible: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, visible: boolean) => callback(visible);
    ipcRenderer.on('window-visibility-changed', handler);
    return () => ipcRenderer.removeListener('window-visibility-changed', handler);
  },
  onWindowFocusChange: (callback: (focused: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, focused: boolean) => callback(focused);
    ipcRenderer.on('window-focus-changed', handler);
    return () => { ipcRenderer.removeListener('window-focus-changed', handler); };
  },

  // Deep linking
  onDeepLink: (callback: (url: string) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, url: string) => callback(url);
    ipcRenderer.on('deep-link', handler);
    return () => { ipcRenderer.removeListener('deep-link', handler); };
  },

  // Instance-origin-aware URL routing
  setConnectedOrigins: (origins: string[]) => {
    ipcRenderer.send('set-connected-origins', origins);
  },
  onOpenInternalRoute: (callback: (path: string) => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, path: string) => callback(path);
    ipcRenderer.on('open-internal-route', handler);
    return () => { ipcRenderer.removeListener('open-internal-route', handler); };
  },

  // Parsec re-broadcasts the host's sound to its guests, including Lume call voices
  getParsecEchoStatus: () => ipcRenderer.invoke('get-parsec-echo-status'),
  excludeLumeFromParsec: () => ipcRenderer.invoke('exclude-lume-from-parsec'),

  // Screen share picker coordination
  startScreenAudio: () => ipcRenderer.invoke('start-screen-audio'),
  stopScreenAudio: (id: string) => ipcRenderer.send('stop-screen-audio', id),
  onScreenAudioData: (callback: (data: { id: string; pcm: Uint8Array }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { id: string; pcm: Uint8Array }) => callback(data);
    ipcRenderer.on('screen-audio-data', handler);
    return () => { ipcRenderer.removeListener('screen-audio-data', handler); };
  },
  onScreenAudioEnded: (callback: (data: { id: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { id: string }) => callback(data);
    ipcRenderer.on('screen-audio-ended', handler);
    return () => { ipcRenderer.removeListener('screen-audio-ended', handler); };
  },
  onScreenShareSources: (callback: (request: { requestId: string; sources: unknown[] }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, request: { requestId: string; sources: unknown[] }) => {
      callback(request);
    };
    ipcRenderer.on('screen-share-sources', handler);
    return () => { ipcRenderer.removeListener('screen-share-sources', handler); };
  },
  selectScreenSource: (requestId: string, sourceId: string | null, shareAudio?: boolean) => {
    ipcRenderer.send('screen-share-selected', requestId, sourceId, shareAudio ?? true);
  },

  // Instance URL management
  getInstanceUrl: () => ipcRenderer.invoke('get-instance-url'),
  setInstanceUrl: (url: string) => ipcRenderer.invoke('set-instance-url', url),
  clearInstanceUrl: () => ipcRenderer.invoke('clear-instance-url'),

  // Auto-launch settings
  getAutoLaunchSettings: () => ipcRenderer.invoke('get-auto-launch-settings'),
  setAutoLaunchSettings: (settings: { openAtLogin?: boolean; startMinimized?: boolean }) =>
    ipcRenderer.invoke('set-auto-launch-settings', settings),

  // Activity detection (game/app process scanning)
  onActivityDetected: (callback: (activity: unknown) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, activity: unknown) => callback(activity);
    ipcRenderer.on('activity-detected', handler);
    return () => { ipcRenderer.removeListener('activity-detected', handler); };
  },
  getCurrentActivity: () => ipcRenderer.invoke('get-current-activity'),

  // Keybind support
  syncKeybinds: (keybinds: Array<{ actionId: string; keys: number[]; mouseButton?: number }>) => {
    ipcRenderer.send('keybinds-sync', keybinds);
  },
  onKeybindAction: (callback: (action: { actionId: string; pressed: boolean }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, action: { actionId: string; pressed: boolean }) => callback(action);
    ipcRenderer.on('keybind-action', handler);
    return () => { ipcRenderer.removeListener('keybind-action', handler); };
  },
  onAccessibilityStatus: (callback: (status: { trusted: boolean }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: { trusted: boolean }) => callback(status);
    ipcRenderer.on('accessibility-status', handler);
    return () => { ipcRenderer.removeListener('accessibility-status', handler); };
  },
  onKeybindHookError: (callback: (error: { message: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, error: { message: string }) => callback(error);
    ipcRenderer.on('keybind-hook-error', handler);
    return () => { ipcRenderer.removeListener('keybind-hook-error', handler); };
  },
  checkAccessibility: () => ipcRenderer.invoke('check-accessibility'),

  // Recovery mode bridge (Task 11)
  rendererReady: (): void => {
    ipcRenderer.send('renderer-ready');
  },

  getRecoveryState: (): Promise<unknown> => {
    return ipcRenderer.invoke('get-recovery-state');
  },

  onRecoveryStateChanged: (cb: (state: unknown) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, state: unknown) => cb(state);
    ipcRenderer.on('recovery-state-changed', handler);
    return () => { ipcRenderer.removeListener('recovery-state-changed', handler); };
  },

  recoveryAction: (action: string): void => {
    ipcRenderer.send('recovery-action', action);
  },
});
