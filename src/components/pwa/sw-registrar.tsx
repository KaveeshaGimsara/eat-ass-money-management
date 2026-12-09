"use client";

import { useEffect } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __eaInstallPrompt?: BeforeInstallPromptEvent | null;
    __eaSwRegistration?: ServiceWorkerRegistration | null;
  }
}

export function SwRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__eaInstallPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event("ea-pwa-install-available"));
    };

    const handleAppInstalled = () => {
      window.__eaInstallPrompt = null;
      window.dispatchEvent(new Event("ea-pwa-installed"));
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    if ("serviceWorker" in navigator) {
      let refreshing = false;

      const onControllerChange = () => {
        if (refreshing) return;
        refreshing = true;
        window.dispatchEvent(new Event("ea-sw-updated"));
      };
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          window.__eaSwRegistration = reg;
          reg.addEventListener("updatefound", () => {
            const nextWorker = reg.installing;
            if (!nextWorker) return;
            nextWorker.addEventListener("statechange", () => {
              if (nextWorker.state === "installed" && navigator.serviceWorker.controller) {
                nextWorker.postMessage({ type: "SKIP_WAITING" });
              }
            });
          });
        })
        .catch(() => {});

      const checkUpdate = () => {
        window.__eaSwRegistration?.update().catch(() => {});
      };
      const onVisibilityChange = () => {
        if (document.visibilityState === "visible") checkUpdate();
      };
      window.addEventListener("online", checkUpdate);
      document.addEventListener("visibilitychange", onVisibilityChange);

      return () => {
        window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
        window.removeEventListener("appinstalled", handleAppInstalled);
        window.removeEventListener("online", checkUpdate);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  return null;
}
