import { NextResponse } from "next/server";
import { getAppUser, type PanelResultView } from "@/lib/data";
import { parseDistributionMode } from "@/lib/distributionMode";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseInterventionFrameworksList } from "@/lib/interventionFrameworks";
import { panelScoreFromMarkers, severityFromScore, severityLabel } from "@/lib/panelScore";

const PANEL_LABELS: Record<number, string> = {
  1: "APX",
  2: "TAI",
  3: "WLR",
};

const INTERVENTION_CATEGORIES: { code: string; label: string }[] = [
  { code: "sleep_circadian", label: "Sleep & Circadian" },
  { code: "stress_regulation", label: "Stress Regulation / Autonomic Practices" },
  { code: "nutrition_patterns", label: "Nutrition Patterns" },
  { code: "hydration_electrolytes", label: "Hydration & Electrolytes" },
  { code: "training_movement", label: "Training Load & Movement" },
  { code: "recovery_tissue", label: "Recovery & Tissue Support" },
  { code: "oxidative_balance", label: "Oxidative Balance (Education-Only)" },
  { code: "immune_balance", label: "Immune Balance (Education-Only)" },
  {
    code: "supplement_education",
    label: "Supplements & Nutrients (Education-Only; No Dosing)",
  },
  { code: "modalities_services", label: "Modalities & Wellness Services (Education-Only)" },
  { code: "partner_services", label: "Partner Services" },
];

function resolveOpenAIKey(): string | null {
  return (
    process.env.IXG_OPTIMIZATION_PLAN_OPENAI_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY?.trim() ||
    null
  );
}

async function loadPanelResultForPartner(
  panelResultId: string,
  partnerId: string
): Promise<{ view: PanelResultView; individualName: string | null } | null> {
  const admin = createAdminClient();

  const { data: pr } = await admin
    .from("panel_results")
    .select(
      "id, user_id, report_date, accession_number, sample_type, test_performed, methodology, provider_name, report_published_by, comments, notes, created_at, distribution_mode"
    )
    .eq("id", panelResultId)
    .single();

  if (!pr?.user_id) return null;

  const { data: individualProfile } = await admin
    .from("profiles")
    .select("id, role, partner_id, full_name")
    .eq("id", pr.user_id)
    .single();

  if (
    !individualProfile ||
    individualProfile.role !== "patient" ||
    individualProfile.partner_id !== partnerId
  ) {
    return null;
  }

  const { data: prmRows } = await admin
    .from("panel_result_markers")
    .select("panel_result_id, report_form_id, marker_id, fold_value")
    .eq("panel_result_id", pr.id);

  if (!prmRows?.length) {
    return {
      view: {
        id: pr.id,
        report_date: pr.report_date,
        accession_number: pr.accession_number,
        sample_type: pr.sample_type,
        test_performed: pr.test_performed,
        methodology: pr.methodology,
        provider_name: pr.provider_name,
        report_published_by: pr.report_published_by,
        comments: pr.comments,
        notes: pr.notes,
        created_at: pr.created_at,
        distribution_mode: parseDistributionMode(pr.distribution_mode),
        panels: [],
      },
      individualName: individualProfile.full_name,
    };
  }

  const formIds = Array.from(new Set(prmRows.map((r) => r.report_form_id)));
  const markerIds = Array.from(new Set(prmRows.map((r) => r.marker_id)));

  const { data: forms } = await admin.from("report_forms").select("id, name, type").in("id", formIds);
  const { data: markerRows } = await admin
    .from("markers")
    .select("id, name, reference_range, description")
    .in("id", markerIds);

  const formMap = new Map((forms ?? []).map((f) => [f.id, f]));
  const markerMap = new Map(
    (markerRows ?? []).map((m) => [
      m.id,
      {
        id: m.id,
        name: m.name,
        reference_range: m.reference_range,
        description: m.description,
      },
    ])
  );

  const panels: PanelResultView["panels"] = [];

  for (const row of prmRows) {
    const form = formMap.get(row.report_form_id);
    const marker = markerMap.get(row.marker_id);
    if (!form || !marker) continue;

    let entry = panels.find((p) => p.formType === form.type);
    if (!entry) {
      entry = { formType: form.type, formName: form.name, markers: [] };
      panels.push(entry);
    }

    entry.markers.push({
      id: row.marker_id,
      name: marker.name,
      foldValue: row.fold_value,
      referenceRange: marker.reference_range,
      description: marker.description ?? null,
    });
  }

  const panelOrder = [1, 2, 3];
  panels.sort((a, b) => panelOrder.indexOf(a.formType) - panelOrder.indexOf(b.formType));

  return {
    view: {
      id: pr.id,
      report_date: pr.report_date,
      accession_number: pr.accession_number,
      sample_type: pr.sample_type,
      test_performed: pr.test_performed,
      methodology: pr.methodology,
      provider_name: pr.provider_name,
      report_published_by: pr.report_published_by,
      comments: pr.comments,
      notes: pr.notes,
      created_at: pr.created_at,
      distribution_mode: parseDistributionMode(pr.distribution_mode),
      panels,
    },
    individualName: individualProfile.full_name,
  };
}

const SYSTEM_PROMPT = `You are a clinical-support writing assistant helping licensed healthcare providers draft educational, lifestyle-focused optimization plans for patients based on multi-panel biomarker lab results (APX, TAI, WLR-style inflammation and related markers).

Hard rules:
- Output educational wellness guidance only. Do NOT diagnose, treat, or claim to cure disease. Do not tell the patient to start, stop, or change prescription medications; defer medication decisions to their clinician.
- Use supportive, clear, actionable language. Prefer bullet lists and short sections with Markdown headings (##, ###) and bold for emphasis where helpful.
- Tie recommendations to the specific markers and patterns shown in the data when possible (e.g., which panels or marker groups look elevated vs in range). If data is missing, say what is unknown and give general safe guidance.
- Include a brief reminder that this is not medical advice and the patient should discuss changes with their provider.
- Do not invent lab values or patient history that are not in the input.
- Prefer food-first, sleep, stress, movement, hydration, and recovery strategies before supplements. If mentioning supplements, keep it educational and non-dosing (no specific doses unless explicitly present in input).
- Structure the plan with: (1) Brief summary of overall picture, (2) Prioritized focus areas (3–5), (3) Concrete next steps the patient can take over 2–4 weeks, (4) What to track or discuss at follow-up.
- Include intervention-category headers in the output and map recommendations to the most relevant categories.
- If provider-aligned offerings are provided in the input, you MAY reference them as optional items to discuss with the provider. Do not include pricing, guarantees, claims, or dosing.
- Use US English unless the input specifies otherwise.`;

async function loadProviderCustomInterventionContext(partnerId: string): Promise<{
  enabled: boolean;
  providerTypeKey: string | null;
  requireProviderApproval: boolean;
  modalities: { modality_key: string; label: string }[];
  offeringsByCategory: Record<string, { offering_id: string; name: string; modality_key: string; patient_description_md: string | null }[]>;
  ingredientsByOffering: Record<string, { ingredient_id: string; name: string; ingredient_type: string | null; educational_description_md: string | null }[]>;
} | null> {
  const admin = createAdminClient();

  const [{ data: profile }, { data: partnerRow }] = await Promise.all([
    admin
      .from("partner_intervention_profiles")
      .select("partner_id, provider_type_key, allow_custom_intervention_context, require_provider_approval")
      .eq("partner_id", partnerId)
      .maybeSingle(),
    admin.from("partners").select("provider_type_key").eq("id", partnerId).maybeSingle(),
  ]);

  const effectiveProviderTypeKey =
    ((profile?.provider_type_key as string | null) ?? (partnerRow?.provider_type_key as string | null) ?? null) ||
    null;

  if (!profile || profile.allow_custom_intervention_context === false) {
    return {
      enabled: false,
      providerTypeKey: effectiveProviderTypeKey,
      requireProviderApproval: profile?.require_provider_approval ?? true,
      modalities: [],
      offeringsByCategory: {},
      ingredientsByOffering: {},
    };
  }

  const [{ data: modalities }, { data: offerings }, { data: mappings }, { data: ingredients }, { data: offeringIngredients }] =
    await Promise.all([
      admin
        .from("provider_modalities")
        .select("modality_key, label, is_enabled")
        .eq("partner_id", partnerId)
        .eq("is_enabled", true),
      admin
        .from("provider_offerings")
        .select("id, modality_key, name, patient_description_md, visibility, status")
        .eq("partner_id", partnerId)
        .eq("status", "active")
        .in("visibility", ["draft_context", "patient_visible"]),
      admin
        .from("provider_offering_category_mappings")
        .select("offering_id, category_id, relevance")
        .eq("partner_id", partnerId),
      admin
        .from("provider_ingredients")
        .select("id, name, ingredient_type, educational_description_md, status, do_not_show_patient")
        .eq("partner_id", partnerId)
        .eq("status", "active")
        .eq("do_not_show_patient", false),
      admin
        .from("provider_offering_ingredients")
        .select("offering_id, ingredient_id, sort_order")
        .eq("partner_id", partnerId),
    ]);

  const offeringMap = new Map<string, { id: string; modality_key: string; name: string; patient_description_md: string | null }>();
  for (const o of offerings ?? []) {
    offeringMap.set(o.id as string, {
      id: o.id as string,
      modality_key: o.modality_key as string,
      name: o.name as string,
      patient_description_md: (o.patient_description_md as string | null) ?? null,
    });
  }

  const ingredientsMap = new Map<string, { id: string; name: string; ingredient_type: string | null; educational_description_md: string | null }>();
  for (const i of ingredients ?? []) {
    ingredientsMap.set(i.id as string, {
      id: i.id as string,
      name: i.name as string,
      ingredient_type: (i.ingredient_type as string | null) ?? null,
      educational_description_md: (i.educational_description_md as string | null) ?? null,
    });
  }

  const offeringsByCategory: Record<string, { offering_id: string; name: string; modality_key: string; patient_description_md: string | null }[]> =
    {};
  for (const m of mappings ?? []) {
    const offeringId = m.offering_id as string;
    const offering = offeringMap.get(offeringId);
    if (!offering) continue;
    const categoryId = m.category_id as string;
    if (!offeringsByCategory[categoryId]) offeringsByCategory[categoryId] = [];
    offeringsByCategory[categoryId].push({
      offering_id: offering.id,
      name: offering.name,
      modality_key: offering.modality_key,
      patient_description_md: offering.patient_description_md,
    });
  }

  const ingredientsByOffering: Record<string, { ingredient_id: string; name: string; ingredient_type: string | null; educational_description_md: string | null }[]> =
    {};
  for (const oi of offeringIngredients ?? []) {
    const offeringId = oi.offering_id as string;
    if (!offeringMap.has(offeringId)) continue;
    const ingredientId = oi.ingredient_id as string;
    const ing = ingredientsMap.get(ingredientId);
    if (!ing) continue;
    if (!ingredientsByOffering[offeringId]) ingredientsByOffering[offeringId] = [];
    ingredientsByOffering[offeringId].push({
      ingredient_id: ing.id,
      name: ing.name,
      ingredient_type: ing.ingredient_type,
      educational_description_md: ing.educational_description_md,
    });
  }

  return {
    enabled: true,
    providerTypeKey: effectiveProviderTypeKey,
    requireProviderApproval: profile.require_provider_approval ?? true,
    modalities: (modalities ?? []).map((m) => ({ modality_key: m.modality_key as string, label: m.label as string })),
    offeringsByCategory,
    ingredientsByOffering,
  };
}

function buildUserPrompt(
  individualName: string | null,
  view: PanelResultView,
  interventionFrameworks: string[] | null,
  providerContext: Awaited<ReturnType<typeof loadProviderCustomInterventionContext>>
): string {
  const lines: string[] = [];
  lines.push("CONTEXT FOR DRAFT OPTIMIZATION PLAN");
  lines.push(`Patient label: ${individualName ?? "Patient"}`);
  lines.push(`Report / sample date: ${view.report_date ?? "(not provided)"}`);
  lines.push(`Accession: ${view.accession_number ?? "(not provided)"}`);
  lines.push(`Sample type: ${view.sample_type ?? "(not provided)"}`);
  lines.push(`Test performed: ${view.test_performed ?? "(not provided)"}`);
  lines.push(`Methodology: ${view.methodology ?? "(not provided)"}`);
  if (view.comments?.trim()) lines.push(`Lab / report comments: ${view.comments.trim()}`);
  if (view.notes?.trim()) lines.push(`Internal notes on file: ${view.notes.trim()}`);
  lines.push("");
  lines.push("PANEL RESULTS (STRUCTURED)");

  for (const panel of view.panels) {
    const label = PANEL_LABELS[panel.formType] ?? panel.formName;
    const score = panelScoreFromMarkers(panel.markers);
    const sev = severityFromScore(score);
    lines.push(`Panel: ${label} (${panel.formName})`);
    lines.push(`Panel score (app heuristic 0–100): ${score}; band: ${severityLabel(sev)}`);
    for (const m of panel.markers) {
      const base = `  ${m.name}: fold ${m.foldValue ?? "n/a"} (ref: ${m.referenceRange ?? "n/a"})`;
      lines.push(m.description?.trim() ? `${base}; ${m.description.trim()}` : base);
    }
    lines.push("");
  }

  if (view.panels.length === 0) {
    lines.push("(No marker rows were returned for this panel result.)");
  }

  lines.push("");
  lines.push("ALLOWED INTERVENTION CATEGORIES");
  for (const category of INTERVENTION_CATEGORIES) {
    lines.push(`  ${category.code}: ${category.label}`);
  }

  lines.push("");
  if (interventionFrameworks?.length) {
    lines.push("INTERVENTION FRAMEWORK EMPHASIS");
    lines.push(
      "The provider selected the following intervention framework(s) for emphasis. Integrate insights across all selected domains where the biomarker data supports it; if themes conflict, prioritize safety and the hard rules in your system prompt."
    );
    for (const fw of interventionFrameworks) {
      lines.push(`  - ${fw}`);
    }
    lines.push(
      "Tailor priorities, language, and examples toward these domains while staying within educational wellness guidance and the intervention categories listed above."
    );
    lines.push("");
  }

  if (providerContext?.enabled) {
    lines.push("PROVIDER-ALIGNED OPTIONS (DRAFT CONTEXT ONLY)");
    lines.push(
      "The provider organization has configured optional offerings. Use these only as items to discuss with the provider. Do not include dosing, pricing, guarantees, or clinical claims."
    );
    lines.push(
      `Provider approval required before patient-facing publication: ${
        providerContext.requireProviderApproval ? "true" : "false"
      }`
    );
    if (providerContext.providerTypeKey) {
      lines.push(`Provider type key: ${providerContext.providerTypeKey}`);
    }
    if (providerContext.modalities.length) {
      lines.push("Enabled modalities:");
      for (const m of providerContext.modalities) {
        lines.push(`  - ${m.modality_key}: ${m.label}`);
      }
    }
    lines.push("");
    lines.push("Offerings mapped to intervention categories:");
    const orderedCategoryCodes = INTERVENTION_CATEGORIES.map((c) => c.code);
    for (const code of orderedCategoryCodes) {
      const offers = providerContext.offeringsByCategory[code] ?? [];
      if (!offers.length) continue;
      const label = INTERVENTION_CATEGORIES.find((c) => c.code === code)?.label ?? code;
      lines.push(`Category: ${label} (${code})`);
      for (const o of offers.slice(0, 10)) {
        lines.push(`  - Offering: ${o.name} [${o.modality_key}] (id: ${o.offering_id})`);
        if (o.patient_description_md?.trim()) {
          lines.push(`    Description: ${o.patient_description_md.trim()}`);
        }
        const ings = providerContext.ingredientsByOffering[o.offering_id] ?? [];
        if (ings.length) {
          lines.push(
            `    Ingredients/components: ${ings
              .slice(0, 12)
              .map((i) => i.name)
              .join(", ")}`
          );
        }
      }
      lines.push("");
    }
  }

  lines.push("REQUEST");
  lines.push(
    "Write a single plain-text optimization plan suitable for the patient app. Do not repeat raw tables; interpret patterns and give practical steps."
  );
  lines.push(
    "Use these main section titles exactly, each on its own line in ALL CAPS, in this order: SNAPSHOT, PRIORITY FOCUS AREAS, TWO TO FOUR WEEK ACTION PLAN, FOLLOW-UP TRACKING, IMPORTANT REMINDER. Leave one blank line after each title."
  );
  lines.push(
    "Inside TWO TO FOUR WEEK ACTION PLAN, add a subsection for each relevant intervention category using this format on its own line: Category — Label (code) where code is the category_code from the list above. Use numbered lists (1. 2. 3.) under each subsection."
  );
  lines.push(
    "Cover at least five category subsections when the data supports it. Do not use Markdown or decorative characters: no #, *, **, or similar."
  );

  return lines.join("\n");
}

/**
 * POST: Generate draft optimization-plan text from panel result data via OpenAI.
 * Body: { panel_result_id: string, intervention_frameworks?: string[], intervention_framework?: string }
 * (legacy single field still accepted)
 * Auth: provider or admin with partner_id.
 * Env: IXG_OPTIMIZATION_PLAN_OPENAI_API_KEY (preferred) or OPENAI_API_KEY
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  const role = appUser?.profile.role;
  if (!appUser || (role !== "provider" && role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "Account must belong to a partner organization" }, { status: 400 });
  }

  let body: {
    panel_result_id?: string;
    intervention_framework?: string;
    intervention_frameworks?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const panelResultId = body.panel_result_id;
  if (!panelResultId || typeof panelResultId !== "string") {
    return NextResponse.json({ error: "panel_result_id is required" }, { status: 400 });
  }

  let interventionFrameworks: string[] | null = null;
  if (body.intervention_frameworks != null) {
    const parsed = parseInterventionFrameworksList(body.intervention_frameworks);
    if (parsed === null) {
      return NextResponse.json({ error: "Invalid intervention_frameworks value" }, { status: 400 });
    }
    interventionFrameworks = parsed.length ? parsed : null;
  } else if (body.intervention_framework != null && body.intervention_framework !== "") {
    const parsed = parseInterventionFrameworksList(body.intervention_framework);
    if (parsed === null) {
      return NextResponse.json({ error: "Invalid intervention_framework value" }, { status: 400 });
    }
    interventionFrameworks = parsed;
  }

  const apiKey = resolveOpenAIKey();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Missing API key: set IXG_OPTIMIZATION_PLAN_OPENAI_API_KEY or OPENAI_API_KEY on the server.",
      },
      { status: 503 }
    );
  }

  const loaded = await loadPanelResultForPartner(panelResultId, partnerId);
  if (!loaded) {
    return NextResponse.json({ error: "Panel result not found or not in your organization" }, { status: 404 });
  }

  const providerContext = await loadProviderCustomInterventionContext(partnerId);
  const userPrompt = buildUserPrompt(loaded.individualName, loaded.view, interventionFrameworks, providerContext);
  const model =
    process.env.IXG_OPTIMIZATION_PLAN_OPENAI_MODEL?.trim() || "gpt-4o-mini";

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  const raw = (await res.json()) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
  };

  if (!res.ok) {
    const msg = raw.error?.message ?? `OpenAI error (${res.status})`;
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  const text = raw.choices?.[0]?.message?.content?.trim();
  if (!text) {
    return NextResponse.json({ error: "Empty response from model" }, { status: 502 });
  }

  return NextResponse.json({ content_md: text });
}
