import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type BrowserKind =
  | 'ios-safari'
  | 'android-chrome'
  | 'edge'
  | 'desktop-chrome'
  | 'firefox'
  | 'desktop-safari'
  | 'other';

export type InstallStatus = 'idle' | 'installing' | 'installed' | 'dismissed';

// Capture beforeinstallprompt & appinstalled IMMEDIATELY at module load time
// so early browser events firing before React mounts are never lost.
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalInstalledFlag = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

export function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
    if (window.matchMedia('(display-mode: minimal-ui)').matches) return true;
    if ((window.navigator as unknown as { standalone?: boolean }).standalone === true) return true;
    if (document.referrer && document.referrer.startsWith('android-app://')) return true;
  } catch {
    // ignore matchMedia errors on older browsers
  }
  return false;
}

export function detectBrowserKind(): BrowserKind {
  if (typeof window === 'undefined') return 'other';
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && navigator.maxTouchPoints > 1);
  if (isIOS) return 'ios-safari';
  if (/edg\//.test(ua) || /edga\//.test(ua)) return 'edge';
  if (/firefox\//.test(ua)) return 'firefox';
  if (/android/.test(ua) && /chrome\//.test(ua)) return 'android-chrome';
  if (/chrome\//.test(ua) || /crios\//.test(ua)) return 'desktop-chrome';
  if (/safari\//.test(ua)) return 'desktop-safari';
  return 'other';
}

export function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

if (typeof window !== 'undefined') {
  globalInstalledFlag = detectStandaloneMode();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    globalInstalledFlag = true;
    globalDeferredPrompt = null;
    notifyListeners();
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => globalDeferredPrompt,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(
    () => globalInstalledFlag || detectStandaloneMode(),
  );
  const [installStatus, setInstallStatus] = useState<InstallStatus>(
    () => (globalInstalledFlag || detectStandaloneMode() ? 'installed' : 'idle'),
  );
  const [justInstalled, setJustInstalled] = useState(false);

  const browserKind = detectBrowserKind();
  const isIOS = browserKind === 'ios-safari';
  const inIframe = detectInIframe();

  useEffect(() => {
    const sync = () => {
      const standaloneNow = globalInstalledFlag || detectStandaloneMode();
      setDeferredPrompt(globalDeferredPrompt);
      setIsInstalled(standaloneNow);
      if (standaloneNow) {
        setInstallStatus('installed');
      }
    };

    listeners.add(sync);
    sync();

    // Listen to display-mode transitions (e.g., opened in standalone window)
    const queries = [
      '(display-mode: standalone)',
      '(display-mode: fullscreen)',
      '(display-mode: minimal-ui)',
    ];
    const mqls = queries
      .map((q) => {
        try {
          return window.matchMedia(q);
        } catch {
          return null;
        }
      })
      .filter((m): m is MediaQueryList => m !== null);

    const onDisplayChange = () => sync();
    mqls.forEach((m) => m.addEventListener('change', onDisplayChange));

    const onAppInstalled = () => {
      setJustInstalled(true);
      setInstallStatus('installed');
      setIsInstalled(true);
    };
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      listeners.delete(sync);
      mqls.forEach((m) => m.removeEventListener('change', onDisplayChange));
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = globalDeferredPrompt || deferredPrompt;
    if (!promptEvent) return 'unavailable';

    try {
      setInstallStatus('installing');
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      globalDeferredPrompt = null;
      setDeferredPrompt(null);
      notifyListeners();

      if (outcome === 'accepted') {
        globalInstalledFlag = true;
        setIsInstalled(true);
        setJustInstalled(true);
        setInstallStatus('installed');
        return 'accepted';
      }
      setInstallStatus('dismissed');
      return 'dismissed';
    } catch {
      setInstallStatus('idle');
      return 'unavailable';
    }
  }, [deferredPrompt]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    justInstalled,
    isIOS,
    inIframe,
    browserKind,
    installStatus,
    install,
  };
}
