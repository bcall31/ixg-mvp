"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type NotificationRow = {
  id: string;
  title: string | null;
  body: string;
  created_at: string;
};

interface NotificationsPanelProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationsPanel({ open, onClose }: NotificationsPanelProps) {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);

  useEffect(() => {
    if (!open || loadedOnce || loading) return;
    const supabase = createClient();
    setLoading(true);
    supabase
      .from("notifications")
      .select("id, title, body, created_at")
      .order("created_at", { ascending: false })
      .limit(10)
      .then(({ data }) => {
        setItems((data as NotificationRow[]) ?? []);
        setLoadedOnce(true);
      })
      .then(() => setLoading(false), () => setLoading(false));
  }, [open, loadedOnce, loading]);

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
                <button
                  type="button"
                  onClick={() => setExpandedId((prev) => (prev === n.id ? null : n.id))}
                  className="w-full text-left"
                >
                  <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-brand/30">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-brand">
                          {n.title || "Update"}
                        </p>
                        <p className="mt-1 text-sm text-slate-800">
                          {isExpanded ? n.body : shortBody}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-500">
                        {timeLabel}
                      </span>
                    </div>
                    {isExpanded && (
                      <p className="mt-2 text-xs text-slate-500">
                        Click again to collapse.
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
