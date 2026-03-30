"use client";

import { useState } from "react";
import { Spinner } from "@/components/Spinner";

export function ResendInviteButton({ patientId }: { patientId: string }) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");

  async function handleClick() {
    setLoading(true);
    setStatus("idle");
    const res = await fetch("/api/provider/resend-invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patient_id: patientId }),
    });
    setLoading(false);
    if (res.ok) {
      setStatus("ok");
    } else {
      setStatus("error");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        {loading && <Spinner size="sm" className="border-slate-300 border-t-slate-500" />}
        Resend invite
      </button>
      {status === "ok" && (
        <span className="text-[11px] text-green-600">Sent</span>
      )}
      {status === "error" && (
        <span className="text-[11px] text-red-600">Failed</span>
      )}
    </div>
  );
}

