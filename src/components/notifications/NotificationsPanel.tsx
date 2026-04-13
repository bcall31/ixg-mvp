"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type NotificationRow = {
  id: string;
  title: string | null;
  body: string;
  created_at: string;
  read_at: string | null;
  kind: string | null;
  panel_result_id: string | null;
  actor_id: string | null;
};

interface NotificationsPanelProps {
  open: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
  role?: "patient" | "provider" | "admin";
}

export function NotificationsPanel({ open, onClose, onUnreadCountChange, role }: NotificationsPanelProps) {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [clearingId, setClearingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const supabase = createClient();

    setLoading(true);
    void supabase.auth
      .getUser()
      .then(async ({ data: authData }) => {
        const userId = authData.user?.id;
        if (!userId) return [] as NotificationRow[];
        const { data } = await supabase
          .from("notifications")
          .select("id, title, body, created_at, read_at, kind, panel_result_id, actor_id")
          .eq("recipient_id", userId)
          .order("created_at", { ascending: false })
          .limit(10);
        return (data as NotificationRow[]) ?? [];
      })
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        onUnreadCountChange?.(rows.filter((r) => !r.read_at).length);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, refreshToken, onUnreadCountChange]);

  function removeFromList(id: string) {
    setItems((prev) => {
      const next = prev.filter((n) => n.id !== id);
      onUnreadCountChange?.(next.filter((n) => !n.read_at).length);
      return next;
    });
    setExpandedId((cur) => (cur === id ? null : cur));
  }

  async function markReadInDb(id: string) {
    const now = new Date().toISOString();
    const supabase = createClient();
    await supabase.from("notifications").update({ read_at: now }).eq("id", id);
  }

  /** Mark read and remove from the drawer list (does not clear patient discuss lock). */
  async function dismissFromInbox(id: string) {
    await markReadInDb(id);
    removeFromList(id);
  }

  async function clearDiscussRequest(patientId: string, notificationId: string) {
    setClearingId(notificationId);
    try {
      const res = await fetch("/api/provider/clear-discuss-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patient_id: patientId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        console.warn("clear-discuss-request failed", data);
        return;
      }
      await markReadInDb(notificationId);
      removeFromList(notificationId);
    } finally {
      setClearingId(null);
    }
  }

  async function markRead(id: string) {
    const row = items.find((n) => n.id === id);
    if (!row || row.read_at) return;
    const now = new Date().toISOString();
    setItems((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read_at: now } : n));
      onUnreadCountChange?.(next.filter((n) => !n.read_at).length);
      return next;
    });

    const supabase = createClient();
    const { error } = await supabase.from("notifications").update({ read_at: now }).eq("id", id);
    if (error) {
      // Re-sync if update fails.
      setRefreshToken((v) => v + 1);
    }
  }

  if (!open) return null;

  const hasItems = items.length > 0;

  return (
    <aside
      className="fixed top-0 right-0 z-50 h-full w-80 max-w-[85vw] border-l border-slate-200 bg-white shadow-2xl"
      aria-label="Notifications"
    >
      <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
        <span className="text-sm font-medium text-slate-800">Notifications</span>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Close notifications"
        >
          ×
        </button>
      </div>
      <div className="h-[calc(100%-3.5rem)] overflow-y-auto px-3 py-3">
        {loading && (
          <p className="text-sm text-slate-500">Loading notifications…</p>
        )}
        {!loading && !hasItems && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            <p>No notifications yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              When individuals schedule retests or you have other updates, they&apos;ll appear here.
            </p>
          </div>
        )}
        <ul className="space-y-2">
          {items.map((n) => {
            const created = new Date(n.created_at);
            const timeLabel = created.toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            });
            const isExpanded = expandedId === n.id;
            const shortBody =
              n.body.length > 80 ? n.body.slice(0, 77).trimEnd() + "…" : n.body;
            return (
              <li key={n.id}>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-brand/30">
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedId((prev) => (prev === n.id ? null : n.id));
                      void markRead(n.id);
                    }}
                    className="w-full text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-brand-accent">
                          {n.title || "Update"}
                        </p>
                        <p className="mt-1 text-sm text-slate-800">
                          {isExpanded ? n.body : shortBody}
                        </p>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        {!n.read_at ? (
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                            !
                          </span>
                        ) : null}
                        <span className="text-[10px] text-slate-500">{timeLabel}</span>
                      </div>
                    </div>
                  </button>
                  {isExpanded && (
                    <div className="mt-2 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-500">Click again to collapse.</p>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {n.kind === "optimization_plan_published" && n.panel_result_id ? (
                            <Link
                              href={`/app/plan?openResultId=${encodeURIComponent(n.panel_result_id)}`}
                              className="inline-flex items-center rounded-md bg-neutral-950 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
                              onClick={onClose}
                            >
                              Open plan
                            </Link>
                          ) : null}
                          {(role === "provider" || role === "admin") &&
                          n.kind === "optimization_plan_requested" &&
                          n.panel_result_id &&
                          n.actor_id ? (
                            <Link
                              href={`/app/individuals/${encodeURIComponent(n.actor_id)}?openResultId=${encodeURIComponent(n.panel_result_id)}`}
                              className="inline-flex items-center rounded-md bg-neutral-950 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
                              onClick={onClose}
                            >
                              Open upload
                            </Link>
                          ) : null}
                          {(role === "provider" || role === "admin") &&
                          n.kind === "discuss_with_provider_requested" &&
                          n.actor_id ? (
                            <button
                              type="button"
                              disabled={clearingId === n.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void clearDiscussRequest(n.actor_id!, n.id);
                              }}
                              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {clearingId === n.id ? "Saving…" : "Mark resolved"}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void dismissFromInbox(n.id);
                            }}
                            className="text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                      {(role === "provider" || role === "admin") &&
                      n.kind === "discuss_with_provider_requested" &&
                      n.actor_id ? (
                        <p className="text-[11px] leading-snug text-slate-500">
                          Mark resolved clears the patient&apos;s lock so they can send another request. Dismiss only
                          hides this alert for you.
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
