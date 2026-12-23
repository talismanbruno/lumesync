import { useEffect, useState } from 'react';
import { t } from '../../../i18n';
import { getElectronAPI } from '../../../platform/platform';
import { SectionShell } from './_shared/SettingsPickerPrimitives';

type Status = 'hidden' | 'needed' | 'saving' | 'running' | 'failed' | 'done';

/** Shown only on a Windows desktop with Parsec installed. */
export function ParsecEchoSection() {
  const [status, setStatus] = useState<Status>('hidden');

  useEffect(() => {
    let active = true;
    getElectronAPI()?.getParsecEchoStatus?.()
      .then(result => { if (active && result.installed) setStatus(result.excludesLume ? 'done' : 'needed'); })
      .catch(error => console.warn('[Parsec] Status unavailable:', error));
    return () => { active = false; };
  }, []);

  if (status === 'hidden') return null;

  const apply = async () => {
    setStatus('saving');
    try {
      const result = await getElectronAPI()?.excludeLumeFromParsec?.();
      setStatus(result === 'ok' ? 'done' : result === 'running' ? 'running' : 'failed');
    } catch (error) {
      console.warn('[Parsec] Update failed:', error);
      setStatus('failed');
    }
  };

  return (
    <SectionShell title="Parsec">
      <div className="text-sm text-txt-primary">{t('Parsec guests hear themselves')}</div>
      <p className="mt-1 text-xs text-txt-tertiary">
        {t("Parsec sends your PC's sound to guests, including Lume call voices. It can leave out one app at a time; choosing Lume replaces the current one (usually Discord).")}
      </p>
      <div role="status" className="text-xs text-txt-secondary">
        {status === 'done' && <p className="mt-3">{t('Parsec is set to leave Lume out.')}</p>}
        {status === 'running' && <p className="mt-3">{t('Quit Parsec completely (tray icon → Quit), then try again.')}</p>}
        {status === 'failed' && <p className="mt-3">{t("Could not change Parsec's settings.")}</p>}
      </div>
      {status !== 'done' && (
        <button
          type="button"
          onClick={() => void apply()}
          disabled={status === 'saving'}
          className="mt-3 rounded-lg bg-accent-primary px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-primary-hover disabled:opacity-40"
        >
          {t('Leave Lume out of Parsec')}
        </button>
      )}
    </SectionShell>
  );
}
