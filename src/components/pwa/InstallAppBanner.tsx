"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "ixg_pwa_install_banner_dismissed";

function isStandalone(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type BannerMode = "ios" | "install" | "hint";

export function InstallAppBanner() {
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<BannerMode | null>(null);
  const deferredRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") return;
    } catch {
      /* private mode */
    }

    if (isIos()) {
      setMode("ios");
      setVisible(true);
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredRef.current = e as BeforeInstallPromptEvent;
      setMode("install");
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    const fallbackTimer = window.setTimeout(() => {
      if (deferredRef.current) return;
      setMode((m) => (m === null ? "hint" : m));
      setVisible(true);
    }, 4000);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* noop */
    }
    setVisible(false);
  }, []);

  const install = useCallback(async () => {
    const ev = deferredRef.current;
    if (!ev) return;
    try {
      await ev.prompt();
      await ev.userChoice;
    } finally {
      deferredRef.current = null;
      dismiss();
    }
  }, [dismiss]);

  if (!visible || mode === null) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-[100] border-t border-slate-200 bg-white p-4 shadow-[0_-4px_24px_rgba(15,23,42,0.12)] md:left-auto md:right-4 md:bottom-4 md:max-w-md md:rounded-xl md:border md:p-4"
      role="dialog"
      aria-labelledby="install-app-title"
    >
      <div className="flex gap-3">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-slate-100 shadow-sm ring-1 ring-slate-200/80">
          <Image
            src="/pwa/app-icon.png"
            alt=""
            width={56}
            height={56}
            className="h-full w-full object-cover"
            priority
          />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="install-app-title" className="text-sm font-semibold text-slate-900">
            Install iXG BioSignals
          </h2>
          {mode === "ios" && (
            <p className="mt-1 text-xs leading-snug text-slate-600">
              Tap <span className="font-medium text-slate-800">Share</span>, then{" "}
              <span className="font-medium text-slate-800">Add to Home Screen</span>, for a full-screen app
              experience.
            </p>
          )}
          {mode === "install" && (
            <p className="mt-1 text-xs text-slate-600">
              Add this site to your device for quick access and an app-like experience.
            </p>
          )}
          {mode === "hint" && (
            <p className="mt-1 text-xs text-slate-600">
              Use your browser menu to <span className="font-medium text-slate-800">install this app</span> or{" "}
              <span className="font-medium text-slate-800">add to home screen</span> if you don&apos;t see an install
              prompt.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {mode === "install" && (
              <button
                type="button"
                onClick={() => void install()}
                className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                Install
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
