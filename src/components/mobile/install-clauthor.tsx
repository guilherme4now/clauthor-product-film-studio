import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/provider';

interface DeferredInstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function InstallClauthor() {
  const { locale } = useI18n();
  const [event, setEvent] = useState<DeferredInstallPrompt | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const copy = locale === 'en' ? {
    install: 'Install app', help: 'In Safari, open Share, select Add to Home Screen, then confirm. On newer versions, enable Open as Web App.', fallback: 'Open your browser menu and select Install app or Add to Home Screen.', close: 'Close',
  } : locale === 'es' ? {
    install: 'Instalar app', help: 'En Safari, abre Compartir, selecciona Añadir a pantalla de inicio y confirma. En versiones recientes, activa Abrir como app web.', fallback: 'Abre el menú del navegador y selecciona Instalar app o Añadir a pantalla de inicio.', close: 'Cerrar',
  } : {
    install: 'Instalar aplicativo', help: 'No Safari, abra Compartilhar, selecione Adicionar à Tela de Início e confirme. Nas versões recentes, ative Abrir como App da Web.', fallback: 'Abra o menu do navegador e escolha Instalar aplicativo ou Adicionar à tela inicial.', close: 'Fechar',
  };

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const sync = () => setInstalled(isStandalone());
    const onPrompt = (e: Event) => {
      if (isStandalone()) return;
      e.preventDefault();
      setEvent(e as DeferredInstallPrompt);
    };
    const onInstalled = () => { setInstalled(true); setEvent(null); setShowHelp(false); };
    setIos(/iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    sync();
    media.addEventListener('change', sync);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      media.removeEventListener('change', sync);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!event) { setShowHelp(true); return; }
    setBusy(true);
    try {
      await event.prompt();
      const result = await event.userChoice;
      if (result.outcome === 'accepted') setInstalled(true);
    } catch {
      setShowHelp(true);
    } finally {
      setEvent(null);
      setBusy(false);
    }
  }

  if (installed || (!event && !ios && !showHelp)) return null;
  return (
    <>
      <button type="button" onClick={install} disabled={busy} className="font-semibold underline disabled:opacity-50">{copy.install}</button>
      {showHelp && <div role="status" className="w-full rounded-xl border border-[#d9d6d0] bg-white p-3 text-left text-sm leading-relaxed">
        <p>{ios ? copy.help : copy.fallback}</p>
        <button type="button" className="mt-2 font-semibold underline" onClick={() => setShowHelp(false)}>{copy.close}</button>
      </div>}
    </>
  );
}
