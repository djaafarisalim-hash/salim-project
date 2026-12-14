import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { AppVersionInfo } from '../types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const CLIENT_VERSION = '2.2.0';
const BUILD_ID_KEY = 'vita_style_active_build_id';
const RELOADED_BUILD_SESSION_KEY = 'vita_style_reloaded_build_id';

async function clearRuntimeCaches() {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Ignore cache API errors
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function useLiveUpdates() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [serverVersion, setServerVersion] = useState<AppVersionInfo | null>(null);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);

  const performAutoCacheResetAndReload = useCallback(async (targetBuildId?: string) => {
    if (reloadingRef.current) return;
    if (targetBuildId) {
      try {
        const alreadyReloaded = sessionStorage.getItem(RELOADED_BUILD_SESSION_KEY);
        if (alreadyReloaded === targetBuildId) {
          localStorage.setItem(BUILD_ID_KEY, targetBuildId);
          return;
        }
        sessionStorage.setItem(RELOADED_BUILD_SESSION_KEY, targetBuildId);
        localStorage.setItem(BUILD_ID_KEY, targetBuildId);
      } catch {
        // Ignore storage errors
      }
    }

    reloadingRef.current = true;
    await clearRuntimeCaches();
    if (registrationRef.current) {
      await registrationRef.current.update().catch(() => undefined);
    }
    if (updateSwRef.current) {
      await updateSwRef.current(true).catch(() => undefined);
    }
    window.location.reload();
  }, []);

  const checkForUpdates = useCallback(async () => {
    if (reloadingRef.current) return;
    setChecking(true);
    try {
      if (registrationRef.current) {
        await registrationRef.current.update().catch(() => undefined);
      }

      const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as AppVersionInfo;
        setServerVersion(data);

        let storedBuildId: string | null = null;
        try {
          storedBuildId = localStorage.getItem(BUILD_ID_KEY);
        } catch {
          storedBuildId = null;
        }

        if (!storedBuildId && data.buildId) {
          try {
            localStorage.setItem(BUILD_ID_KEY, data.buildId);
          } catch {
            // Ignore
          }
        } else if (
          (data.buildId && storedBuildId && data.buildId !== storedBuildId) ||
          (data.version && data.version !== CLIENT_VERSION)
        ) {
          setUpdateAvailable(true);
          await performAutoCacheResetAndReload(data.buildId || data.version);
          return;
        }
      }
      setLastCheckedAt(
        new Date().toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' })
      );
    } catch {
      // Offline or transient error
    } finally {
      setChecking(false);
    }
  }, [performAutoCacheResetAndReload]);

  useEffect(() => {
    let swControllerHandler: (() => void) | null = null;

    try {
      const updateSW = registerSW({
        immediate: true,
        async onNeedRefresh() {
          setUpdateAvailable(true);
          await performAutoCacheResetAndReload(`sw-${Date.now()}`);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            registrationRef.current = registration;
          }
        },
        onRegisterError() {
          // Graceful fallback when SW is restricted in sandboxed frames
        },
      });
      updateSwRef.current = updateSW;

      if ('serviceWorker' in navigator) {
        let hadController = Boolean(navigator.serviceWorker.controller);
        swControllerHandler = () => {
          if (hadController && !reloadingRef.current) {
            performAutoCacheResetAndReload(`ctrl-${Date.now()}`);
          }
          hadController = true;
        };
        navigator.serviceWorker.addEventListener('controllerchange', swControllerHandler);
      }
    } catch {
      // Ignore SW registration failure in restricted environments
    }

    checkForUpdates();

    const interval = window.setInterval(() => {
      checkForUpdates();
    }, 30_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates();
      }
    };
    const onOnline = () => {
      checkForUpdates();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', checkForUpdates);
    window.addEventListener('online', onOnline);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', checkForUpdates);
      window.removeEventListener('online', onOnline);
      if (swControllerHandler && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', swControllerHandler);
      }
    };
  }, [checkForUpdates, performAutoCacheResetAndReload]);

  const applyLiveUpdate = useCallback(async () => {
    await performAutoCacheResetAndReload();
  }, [performAutoCacheResetAndReload]);

  return {
    clientVersion: CLIENT_VERSION,
    serverVersion,
    updateAvailable,
    checking,
    lastCheckedAt,
    checkForUpdates,
    applyLiveUpdate,
  };
}
