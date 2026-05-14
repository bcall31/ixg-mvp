"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  INGREDIENT_TYPES,
  MAPPING_RELEVANCE,
  MODALITY_CATALOG,
  OFFERING_STATUS,
  OFFERING_VISIBILITY,
  UPLOAD_DOCUMENT_TYPES,
  UPLOAD_VISIBILITY,
} from "@/lib/customIntervention/catalog";
import {
  AdminInterventionProfileForm,
  type ProfileFormState,
} from "@/app/admin-portal/custom-intervention-information/AdminInterventionProfileForm";

type TabId = "overview" | "modalities" | "offerings" | "ingredients" | "uploads" | "rules";

type OfferingRow = {
  id: string;
  name: string;
  modality_key: string;
  visibility: string;
  status: string;
  requires_provider_approval?: boolean;
  internal_description_md?: string | null;
  patient_description_md?: string | null;
};

type OfferingDraft = {
  name: string;
  modality_key: string;
  visibility: string;
  status: string;
  requires_provider_approval: boolean;
  internal_description_md: string;
};

type MapRowState = { on: boolean; subId: string; relevance: string };

type IngredientRow = {
  id: string;
  name: string;
  ingredient_type: string | null;
  status: string;
};

type UploadRow = {
  id: string;
  file_name: string;
  document_type: string;
  visibility: string;
  use_for_ai_context: boolean;
  patient_visible: boolean;
  status: string;
};

type TaxCategory = { id: string; label: string; sort_order?: number | null };
type TaxSub = { id: string; category_id: string; sub_id: string; label: string; sort_order?: number | null };

function apiBase(mode: "admin" | "provider", partnerId: string) {
  return mode === "admin"
    ? `/api/admin/partners/${encodeURIComponent(partnerId)}`
    : "/api/provider";
}

export type CustomInterventionWorkspaceProps = {
  mode: "admin" | "provider";
  partnerId: string;
  overview: {
    partnerName: string;
    providerTypeLabel: string;
    allowCustom: boolean;
    requireApproval: boolean;
    overviewFootnote?: string;
  };
  organizationProviderTypeLabel: string;
  profileInitial: ProfileFormState;
  profileFormKey: string;
};

export function CustomInterventionWorkspace({
  mode,
  partnerId,
  overview,
  organizationProviderTypeLabel,
  profileInitial,
  profileFormKey,
}: CustomInterventionWorkspaceProps) {
  const base = useMemo(() => apiBase(mode, partnerId), [mode, partnerId]);
  const [tab, setTab] = useState<TabId>("overview");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50/80 p-1">
        {(
          [
            ["overview", "Overview"],
            ["modalities", "Modalities"],
            ["offerings", "Offerings"],
            ["ingredients", "Ingredients"],
            ["uploads", "Uploads"],
            ["rules", "Rules"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <OverviewPanel {...overview} />
      ) : tab === "modalities" ? (
        <ModalitiesPanel base={base} />
      ) : tab === "offerings" ? (
        <OfferingsPanel base={base} />
      ) : tab === "ingredients" ? (
        <IngredientsPanel base={base} />
      ) : tab === "uploads" ? (
        <UploadsPanel base={base} />
      ) : (
        <AdminInterventionProfileForm
          key={profileFormKey}
          partnerId={partnerId}
          organizationProviderTypeLabel={organizationProviderTypeLabel}
          initial={profileInitial}
          variant={mode === "provider" ? "provider" : "admin"}
          profileSaveUrl={
            mode === "provider" ? "/api/provider/custom-intervention-information" : undefined
          }
        />
      )}
    </div>
  );
}

function OverviewPanel({
  partnerName,
  providerTypeLabel,
  allowCustom,
  requireApproval,
  overviewFootnote,
}: CustomInterventionWorkspaceProps["overview"]) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="section-heading text-lg">Overview</h2>
      <dl className="mt-3 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Organization</dt>
          <dd className="mt-1 font-medium text-slate-900">{partnerName}</dd>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider type</dt>
          <dd className="mt-1 font-medium text-slate-900">{providerTypeLabel}</dd>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Custom context in drafts</dt>
          <dd className="mt-1 font-medium text-slate-900">{allowCustom ? "Enabled" : "Disabled"}</dd>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider approval required</dt>
          <dd className="mt-1 font-medium text-slate-900">{requireApproval ? "Yes" : "No"}</dd>
        </div>
      </dl>
      {overviewFootnote ? (
        <p className="mt-3 text-xs text-slate-500">{overviewFootnote}</p>
      ) : null}
    </section>
  );
}

type ModalityRow = { modality_key: string; label: string; is_enabled: boolean };

function ModalitiesPanel({ base }: { base: string }) {
  const [rows, setRows] = useState<ModalityRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${base}/modalities`);
      const data = (await res.json()) as { modalities?: ModalityRow[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      const fromDb = data.modalities ?? [];
      const map = new Map(fromDb.map((r) => [r.modality_key, r]));
      setRows(
        MODALITY_CATALOG.map((c) => {
          const r = map.get(c.key);
          return { modality_key: c.key, label: r?.label ?? c.label, is_enabled: r?.is_enabled ?? false };
        })
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Load failed");
      setRows(null);
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!rows) return;
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch(`${base}/modalities`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modalities: rows }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !rows) return <p className="text-sm text-slate-600">Loading modalities…</p>;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="section-heading text-lg">Modalities</h2>
      <p className="mt-1 text-xs text-slate-500">
        Enable domains your organization delivers. Labels are stored per partner and can be customized.
      </p>
      {err ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {err}
        </p>
      ) : null}
      <div className="mt-4 space-y-2">
        {(rows ?? []).map((r, i) => (
          <div
            key={r.modality_key}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2"
          >
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                checked={r.is_enabled}
                onChange={(e) =>
                  setRows((prev) =>
                    prev?.map((x, j) => (j === i ? { ...x, is_enabled: e.target.checked } : x)) ?? prev
                  )
                }
              />
              <span className="font-mono text-xs text-slate-500">{r.modality_key}</span>
            </label>
            <input
              className="min-w-[12rem] flex-1 rounded border border-slate-200 px-2 py-1 text-sm"
              value={r.label}
              onChange={(e) =>
                setRows((prev) => prev?.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) ?? prev)
              }
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || !rows}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save modalities"}
        </button>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Reload
        </button>
      </div>
    </section>
  );
}

function rowFromOffering(o: OfferingRow): OfferingDraft {
  return {
    name: o.name,
    modality_key: o.modality_key,
    visibility: o.visibility,
    status: o.status,
    requires_provider_approval: o.requires_provider_approval !== false,
    internal_description_md: o.internal_description_md ?? "",
  };
}

function cloneMapRows(rows: Record<string, MapRowState>): Record<string, MapRowState> {
  const out: Record<string, MapRowState> = {};
  for (const [k, v] of Object.entries(rows)) {
    out[k] = { ...v };
  }
  return out;
}

function mapsEqual(a: Record<string, MapRowState>, b: Record<string, MapRowState>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const ra = a[k];
    const rb = b[k];
    if (!ra && !rb) continue;
    if (!ra || !rb) return false;
    if (ra.on !== rb.on || ra.subId !== rb.subId || ra.relevance !== rb.relevance) return false;
  }
  return true;
}

function draftEqual(a: OfferingDraft, b: OfferingDraft): boolean {
  return (
    a.name === b.name &&
    a.modality_key === b.modality_key &&
    a.visibility === b.visibility &&
    a.status === b.status &&
    a.requires_provider_approval === b.requires_provider_approval &&
    a.internal_description_md === b.internal_description_md
  );
}

function OfferingsPanel({ base }: { base: string }) {
  const [list, setList] = useState<OfferingRow[]>([]);
  const listRef = useRef(list);
  listRef.current = list;

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newMod, setNewMod] = useState(MODALITY_CATALOG[0]!.key);

  const [cats, setCats] = useState<TaxCategory[]>([]);
  const [subs, setSubs] = useState<TaxSub[]>([]);
  const [taxErr, setTaxErr] = useState<string | null>(null);
  const [taxLoading, setTaxLoading] = useState(true);

  const [draft, setDraft] = useState<OfferingDraft | null>(null);
  const [mapRows, setMapRows] = useState<Record<string, MapRowState>>({});
  const [mapLoading, setMapLoading] = useState(false);
  const [baseline, setBaseline] = useState<{ draft: OfferingDraft; mapRows: Record<string, MapRowState> } | null>(null);
  const [saving, setSaving] = useState(false);
  const draftRef = useRef<OfferingDraft | null>(null);
  draftRef.current = draft;

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${base}/offerings`);
      const data = (await res.json()) as { offerings?: OfferingRow[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      setList(data.offerings ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      setTaxLoading(true);
      setTaxErr(null);
      try {
        const res = await fetch("/api/provider/intervention-taxonomy");
        const data = (await res.json()) as { categories?: TaxCategory[]; subcategories?: TaxSub[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Taxonomy failed");
        setCats(data.categories ?? []);
        setSubs(data.subcategories ?? []);
      } catch (e) {
        setTaxErr(e instanceof Error ? e.message : "Taxonomy failed");
      } finally {
        setTaxLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!openId) {
      draftRef.current = null;
      setDraft(null);
      setMapRows({});
      setBaseline(null);
      setMapLoading(false);
      return;
    }
    const o = listRef.current.find((x) => x.id === openId);
    if (!o) {
      draftRef.current = null;
      setDraft(null);
      setMapRows({});
      setBaseline(null);
      return;
    }
    const d = rowFromOffering(o);
    draftRef.current = d;
    setDraft(d);
    setMapRows({});
    setBaseline(null);
  }, [openId]);

  useEffect(() => {
    if (!openId) return;

    if (cats.length === 0) {
      setMapLoading(taxLoading);
      if (!taxLoading) {
        const o = listRef.current.find((x) => x.id === openId);
        if (o) {
          const d = rowFromOffering(o);
          setBaseline({ draft: { ...d }, mapRows: {} });
        }
      }
      return;
    }

    const o = listRef.current.find((x) => x.id === openId);
    if (!o) return;

    let cancelled = false;
    void (async () => {
      setMapLoading(true);
      setErr(null);
      try {
        const res = await fetch(`${base}/offering-category-mappings?offering_id=${encodeURIComponent(openId)}`);
        const data = (await res.json()) as {
          mappings?: { category_id: string; subcategory_id: string | null; relevance: string }[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error ?? "Mappings failed");
        const next: Record<string, MapRowState> = {};
        for (const c of cats) {
          next[c.id] = { on: false, subId: "", relevance: "related" };
        }
        for (const m of data.mappings ?? []) {
          next[m.category_id] = {
            on: true,
            subId: m.subcategory_id ?? "",
            relevance: m.relevance ?? "related",
          };
        }
        if (cancelled) return;
        setMapRows(next);
        const cur = draftRef.current ?? rowFromOffering(o);
        setBaseline({ draft: { ...cur }, mapRows: cloneMapRows(next) });
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Load failed");
      } finally {
        if (!cancelled) setMapLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [openId, cats, base, taxLoading]);

  const dirty = useMemo(() => {
    if (!baseline || !draft) return false;
    return !draftEqual(draft, baseline.draft) || !mapsEqual(mapRows, baseline.mapRows);
  }, [baseline, draft, mapRows]);

  const toggleOffering = (id: string) => {
    if (id === openId) {
      if (dirty && !confirm("You have unsaved changes. Close without saving?")) return;
      setOpenId(null);
      return;
    }
    if (dirty && !confirm("You have unsaved changes. Discard them and open another offering?")) return;
    setOpenId(id);
  };

  const create = async () => {
    if (!newName.trim()) return;
    setErr(null);
    const res = await fetch(`${base}/offerings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim(), modality_key: newMod }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErr(data.error ?? "Create failed");
      return;
    }
    setNewName("");
    await load();
  };

  const saveOffering = async () => {
    if (!openId || !draft) return;
    const name = draft.name.trim();
    if (!name) {
      setErr("Name is required");
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const patchRes = await fetch(`${base}/offerings/${encodeURIComponent(openId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          modality_key: draft.modality_key,
          visibility: draft.visibility,
          status: draft.status,
          requires_provider_approval: draft.requires_provider_approval,
          internal_description_md: draft.internal_description_md.trim() === "" ? null : draft.internal_description_md,
        }),
      });
      const patchData = (await patchRes.json()) as { error?: string };
      if (!patchRes.ok) throw new Error(patchData.error ?? "Could not save offering");

      const mappings: { category_id: string; subcategory_id: string | null; relevance: string }[] = [];
      for (const [category_id, r] of Object.entries(mapRows)) {
        if (!r.on) continue;
        mappings.push({
          category_id,
          subcategory_id: r.subId ? r.subId : null,
          relevance: (MAPPING_RELEVANCE as readonly string[]).includes(r.relevance) ? r.relevance : "related",
        });
      }
      const putRes = await fetch(`${base}/offering-category-mappings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offering_id: openId, mappings }),
      });
      const putData = (await putRes.json()) as { error?: string };
      if (!putRes.ok) throw new Error(putData.error ?? "Could not save category mappings");

      await load();
      setBaseline({ draft: { ...draft, name }, mapRows: cloneMapRows(mapRows) });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!openId || !confirm("Delete this offering?")) return;
    setErr(null);
    const res = await fetch(`${base}/offerings/${encodeURIComponent(openId)}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErr(data.error ?? "Delete failed");
      return;
    }
    setOpenId(null);
    await load();
  };

  const subsByCat = useMemo(() => {
    const m = new Map<string, TaxSub[]>();
    for (const s of subs) {
      const arr = m.get(s.category_id) ?? [];
      arr.push(s);
      m.set(s.category_id, arr);
    }
    return m;
  }, [subs]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="section-heading text-lg">Offerings</h2>
      <p className="mt-1 text-xs text-slate-500">
        Click an offering to expand it, edit fields and mappings, then <span className="font-medium">Save</span>. Click
        again to collapse.
      </p>
      {err ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {err}
        </p>
      ) : null}
      {taxErr ? (
        <p className="mt-2 text-sm text-amber-800" role="status">
          Taxonomy: {taxErr}
        </p>
      ) : null}
      {loading ? (
        <p className="mt-3 text-sm text-slate-600">Loading…</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <select
              className="rounded border border-slate-200 px-2 py-1.5 text-sm"
              value={newMod}
              onChange={(e) => setNewMod(e.target.value)}
            >
              {MODALITY_CATALOG.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              className="min-w-[10rem] flex-1 rounded border border-slate-200 px-2 py-1.5 text-sm"
              placeholder="New offering name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button
              type="button"
              onClick={() => void create()}
              className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white"
            >
              Add
            </button>
          </div>

          <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-100">
            {list.map((o) => {
              const isOpen = openId === o.id;
              return (
                <li key={o.id} className="bg-white">
                  <button
                    type="button"
                    onClick={() => toggleOffering(o.id)}
                    className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-slate-50 ${
                      isOpen ? "bg-emerald-50/90 font-medium" : ""
                    }`}
                    aria-expanded={isOpen}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-[10px] text-slate-500"
                      aria-hidden
                    >
                      {isOpen ? "▼" : "▶"}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-slate-900">{o.name}</span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                      {o.modality_key}
                    </span>
                  </button>
                  {isOpen && draft ? (
                    <div className="space-y-3 border-t border-slate-200 bg-slate-50/70 px-3 pb-4 pt-3">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="text-xs text-slate-600">
                          Name
                          <input
                            className="mt-1 block w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm"
                            value={draft.name}
                            onChange={(e) => setDraft((d) => (d ? { ...d, name: e.target.value } : d))}
                          />
                        </label>
                        <label className="text-xs text-slate-600">
                          Modality
                          <select
                            className="mt-1 block w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm"
                            value={draft.modality_key}
                            onChange={(e) => setDraft((d) => (d ? { ...d, modality_key: e.target.value } : d))}
                          >
                            {MODALITY_CATALOG.map((c) => (
                              <option key={c.key} value={c.key}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs text-slate-600">
                          Visibility
                          <select
                            className="mt-1 block w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm"
                            value={draft.visibility}
                            onChange={(e) => setDraft((d) => (d ? { ...d, visibility: e.target.value } : d))}
                          >
                            {OFFERING_VISIBILITY.map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs text-slate-600">
                          Status
                          <select
                            className="mt-1 block w-full rounded border border-slate-200 bg-white px-2 py-1 text-sm"
                            value={draft.status}
                            onChange={(e) => setDraft((d) => (d ? { ...d, status: e.target.value } : d))}
                          >
                            {OFFERING_STATUS.map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <label className="flex items-center gap-2 text-sm text-slate-800">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-brand"
                          checked={draft.requires_provider_approval}
                          onChange={(e) =>
                            setDraft((d) => (d ? { ...d, requires_provider_approval: e.target.checked } : d))
                          }
                        />
                        Requires provider approval
                      </label>
                      <label className="block text-xs text-slate-600">
                        Internal description (markdown)
                        <textarea
                          className="mt-1 block w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs"
                          rows={3}
                          value={draft.internal_description_md}
                          onChange={(e) =>
                            setDraft((d) => (d ? { ...d, internal_description_md: e.target.value } : d))
                          }
                        />
                      </label>

                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <p className="text-xs font-semibold uppercase text-slate-500">Intervention category mappings</p>
                        {mapLoading || taxLoading ? (
                          <p className="mt-2 text-sm text-slate-600">Loading mappings…</p>
                        ) : (
                          <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                            {cats.map((c) => {
                              const st = mapRows[c.id] ?? { on: false, subId: "", relevance: "related" };
                              const subOpts = subsByCat.get(c.id) ?? [];
                              return (
                                <div
                                  key={c.id}
                                  className="flex flex-wrap items-end gap-2 border-b border-slate-100 pb-2 text-xs"
                                >
                                  <label className="flex items-center gap-1">
                                    <input
                                      type="checkbox"
                                      checked={st.on}
                                      onChange={(e) =>
                                        setMapRows((prev) => ({
                                          ...prev,
                                          [c.id]: { ...st, on: e.target.checked },
                                        }))
                                      }
                                    />
                                    <span className="font-medium text-slate-800">{c.label}</span>
                                  </label>
                                  <select
                                    className="rounded border border-slate-200 px-1 py-0.5"
                                    value={st.subId}
                                    disabled={!st.on}
                                    onChange={(e) =>
                                      setMapRows((prev) => ({
                                        ...prev,
                                        [c.id]: { ...st, subId: e.target.value },
                                      }))
                                    }
                                  >
                                    <option value="">— Category only —</option>
                                    {subOpts.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {s.label}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    className="rounded border border-slate-200 px-1 py-0.5"
                                    value={st.relevance}
                                    disabled={!st.on}
                                    onChange={(e) =>
                                      setMapRows((prev) => ({
                                        ...prev,
                                        [c.id]: { ...st, relevance: e.target.value },
                                      }))
                                    }
                                  >
                                    {MAPPING_RELEVANCE.map((rel) => (
                                      <option key={rel} value={rel}>
                                        {rel}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3">
                        <button
                          type="button"
                          disabled={!dirty || saving || mapLoading || !baseline}
                          onClick={() => void saveOffering()}
                          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {saving ? "Saving…" : "Save"}
                        </button>
                        {dirty ? <span className="text-xs text-slate-600">Unsaved changes</span> : null}
                        <button
                          type="button"
                          onClick={() => void remove()}
                          className="ml-auto text-sm font-medium text-red-700 hover:underline"
                        >
                          Delete offering
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function IngredientsPanel({ base }: { base: string }) {
  const [list, setList] = useState<IngredientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${base}/ingredients`);
      const data = (await res.json()) as { ingredients?: IngredientRow[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      setList(data.ingredients ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    if (!name.trim()) return;
    setErr(null);
    const res = await fetch(`${base}/ingredients`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        ingredient_type: type || null,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErr(data.error ?? "Add failed");
      return;
    }
    setName("");
    setType("");
    await load();
  };

  const del = async (id: string) => {
    if (!confirm("Delete ingredient?")) return;
    const res = await fetch(`${base}/ingredients/${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) setErr(data.error ?? "Delete failed");
    else await load();
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="section-heading text-lg">Ingredients</h2>
      {err ? <p className="mt-2 text-sm text-red-700">{err}</p> : null}
      {loading ? (
        <p className="mt-2 text-sm">Loading…</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-100 text-sm">
            {list.map((i) => (
              <li key={i.id} className="flex items-center justify-between px-3 py-2">
                <span>
                  {i.name}{" "}
                  <span className="text-xs text-slate-500">{i.ingredient_type ? `(${i.ingredient_type})` : ""}</span>
                </span>
                <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => void del(i.id)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <input
              className="rounded border border-slate-200 px-2 py-1 text-sm"
              placeholder="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <select
              className="rounded border border-slate-200 px-2 py-1 text-sm"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">Type (optional)</option>
              {INGREDIENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button type="button" className="rounded bg-brand px-3 py-1 text-sm text-white" onClick={() => void add()}>
              Add ingredient
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function UploadsPanel({ base }: { base: string }) {
  const [list, setList] = useState<UploadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${base}/intervention-uploads`);
      const data = (await res.json()) as { uploads?: UploadRow[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      setList(data.uploads ?? []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const uploadFile = async (form: HTMLFormElement) => {
    setErr(null);
    const fd = new FormData(form);
    const res = await fetch(`${base}/intervention-uploads`, { method: "POST", body: fd });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErr(data.error ?? "Upload failed");
      return;
    }
    form.reset();
    await load();
  };

  const del = async (id: string) => {
    if (!confirm("Delete this upload?")) return;
    const res = await fetch(`${base}/intervention-uploads/${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) setErr(data.error ?? "Delete failed");
    else await load();
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="section-heading text-lg">Uploads</h2>
      <p className="mt-1 text-xs text-slate-500">Documents stored in provider-assets (max 15 MB).</p>
      {err ? <p className="mt-2 text-sm text-red-700">{err}</p> : null}
      {loading ? (
        <p className="mt-2 text-sm">Loading…</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-100 text-sm">
            {list.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="font-medium">{u.file_name}</span>
                <span className="text-xs text-slate-500">
                  {u.document_type} · {u.visibility}
                </span>
                <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => void del(u.id)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-4 flex flex-col gap-2 rounded-lg border border-dashed border-slate-200 p-3 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              void uploadFile(e.currentTarget);
            }}
          >
            <input type="file" name="file" required className="text-sm" />
            <div className="flex flex-wrap gap-2">
              <select name="document_type" className="rounded border border-slate-200 px-2 py-1 text-xs">
                {UPLOAD_DOCUMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select name="visibility" className="rounded border border-slate-200 px-2 py-1 text-xs">
                {UPLOAD_VISIBILITY.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" name="use_for_ai_context" value="true" /> AI context
              </label>
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" name="patient_visible" value="true" /> Patient visible
              </label>
            </div>
            <button type="submit" className="w-fit rounded bg-brand px-3 py-1 text-sm text-white">
              Upload
            </button>
          </form>
        </>
      )}
    </section>
  );
}
