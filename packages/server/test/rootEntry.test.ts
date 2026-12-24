import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../../../landing/root-entry.js', import.meta.url), 'utf8');
function entry({ standalone = false, iosInstalled = false, desktop = false } = {}) {
  const redirect = vi.fn();
  const getItem = vi.fn(() => 'saved-session');
  const fetch = vi.fn();
  runInNewContext(source, {
    location: { search: '?source=home', hash: '#demo', replace: redirect },
    matchMedia: () => ({ matches: standalone }),
    navigator: iosInstalled ? { standalone: true } : {},
    window: desktop ? { backspace: {} } : {},
    localStorage: { getItem }, fetch,
  });
  return { redirect, getItem, fetch };
}
describe('root entry routing', () => {
  it('always shows the landing in a browser, even with a saved session', () => {
    const result = entry();
    expect(result.redirect).not.toHaveBeenCalled();
    expect(result.getItem).not.toHaveBeenCalled();
    expect(result.fetch).not.toHaveBeenCalled();
  });
  it.each([
    ['an installed PWA', { standalone: true }],
    ['a PWA on the iOS home screen', { iosInstalled: true }],
    ['the desktop client', { desktop: true }],
  ])('keeps %s opening the app', (_name, options) => {
    expect(entry(options).redirect).toHaveBeenCalledWith('/app/?source=home#demo');
  });
});
