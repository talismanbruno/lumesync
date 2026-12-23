import { describe, expect, it } from 'vitest';
import { parsecExcludesLume, withLumeExcluded } from './parsecEcho';

const config = JSON.stringify(['See docs', { host_audio_id: { value: 'device' }, app_channel: { value: 'release' } }]);

describe('Parsec echo setting', () => {
  it('excludes Lume while preserving every other Parsec setting', () => {
    expect(parsecExcludesLume(config)).toBe(false);
    const updated = withLumeExcluded(config)!;
    expect(parsecExcludesLume(updated)).toBe(true);
    expect(JSON.parse(updated)).toEqual(['See docs', {
      host_audio_id: { value: 'device' }, app_channel: { value: 'release' }, echo_app_selection: { value: 'lume.exe' },
    }]);
  });
  it('replaces another selected application', () => {
    const updated = withLumeExcluded(JSON.stringify(['', { echo_app_selection: { value: 'discord.exe' } }]))!;
    expect(parsecExcludesLume(updated)).toBe(true);
  });
  it.each(['', '{}', '[]', '["only a comment"]', 'not json'])('never rewrites an unknown format: %s', text => {
    expect(withLumeExcluded(text)).toBeNull();
    expect(parsecExcludesLume(text)).toBe(false);
  });
});
