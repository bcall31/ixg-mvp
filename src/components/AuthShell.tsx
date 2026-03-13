"use client";

import Image from "next/image";
import IxgLogo from "@/img/IXG BSC app logo.png";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-slate-100 text-slate-900 shadow-sm">
        <div className="mx-auto flex h-16 max-w-4xl items-center px-4">
          <Image
            src={IxgLogo}
            alt="iXG BioSignals Companion"
            className="h-10 w-auto"
            priority
          />
        </div>
      </header>
      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-4xl flex-col items-center justify-center px-4 py-8">
        {children}
      </main>
    </div>
  );
}

