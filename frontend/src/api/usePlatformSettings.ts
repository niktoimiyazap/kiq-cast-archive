import { useEffect, useState } from 'react';
import { kiqApi, type PlatformSettings } from './kiqApi';

export function usePlatformSettings() {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const load = () => { void kiqApi.getPlatformSettings().then((value) => {
      if (active) { setSettings(value); setError(''); }
    }).catch(() => { if (active) { setSettings(null); setError('Не удалось загрузить настройки платформы'); } }); };
    load();
    const interval = window.setInterval(load, 30000);
    window.addEventListener('focus', load);
    window.addEventListener('kiq-platform-changed', load);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener('focus', load); window.removeEventListener('kiq-platform-changed', load); };
  }, []);
  return { settings, error };
}
