import { useEffect, useRef } from 'react';
import { t } from '../../i18n';
import { getElectronAPI } from '../../platform/platform';
import { useUIStore } from '../../stores/uiStore';
import { useVoiceStore } from '../../stores/voiceStore';

/** Warns once per session when a call starts while Parsec would echo it to guests. */
export function ParsecEchoNotice() {
  const inCall = useVoiceStore(s => s.currentVoiceChannelId !== null || s.activeDmCall !== null);
  const warned = useRef(false);

  useEffect(() => {
    if (!inCall || warned.current) return;
    let active = true;
    getElectronAPI()?.getParsecEchoStatus?.()
      .then(status => {
        if (!active || warned.current || !status.installed || !status.running || status.excludesLume) return;
        warned.current = true;
        useUIStore.getState().addToast(
          t('Parsec is open and may send call voices back to your guests. Fix it in Settings → Voice & Video.'), 'warning', 12000);
      })
      .catch(error => console.warn('[Parsec] Status unavailable:', error));
    return () => { active = false; };
  }, [inCall]);

  return null;
}
