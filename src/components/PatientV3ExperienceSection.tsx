"use client";

import type {
  PatientActionGuidance,
  PatientExperienceBundle,
  ProviderExperienceConfig,
} from "@/lib/patientExperience";

function filterActionRows(
  rows: PatientActionGuidance[],
  cfg: ProviderExperienceConfig
): PatientActionGuidance[] {
  return rows.filter((r) => {
    if ((r.action_type === "iv_therapy" || r.action_type === "iv") && !cfg.show_iv_therapy) return false;
    if (
      r.action_type === "supplement" &&
      r.section === "discuss_with_provider" &&
      !cfg.show_supplements
    )
      return false;
    if (r.action_type === "diet" && !cfg.show_diet) return false;
    if ((r.action_type === "movement" || r.action_type === "exercise") && !cfg.show_exercise) return false;
    if (r.action_type === "wellness" && !cfg.show_wellness) return false;
    return true;
  });
}

function sectionTitle(s: PatientActionGuidance["section"]): string {
  if (s === "start_here") return "Start here";
  if (s === "next") return "Next";
  return "Discuss with your provider";
}

/**
 * v3 patient dashboard blocks: top priorities, 30-day style guidance, top interventions, retest.
 */
export function PatientV3ExperienceSection({ bundle }: { bundle: PatientExperienceBundle }) {
  const { priorities, actionGuidance, topInterventions, retest, providerConfig } = bundle;
  const actions = filterActionRows(actionGuidance, providerConfig);

  const bySection = {
    start_here: actions.filter((a) => a.section === "start_here"),
    next: actions.filter((a) => a.section === "next"),
    discuss_with_provider: actions.filter((a) => a.section === "discuss_with_provider"),
  };

  return (
    <div className="space-y-8 border-t border-slate-100 pt-8">
      {priorities.length > 0 ? (
        <section>
          <h3 className="section-heading">Top biological priorities</h3>
          <ul className="mt-3 space-y-3">
            {priorities.map((p) => (
              <li
                key={p.priority_code}
                className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 shadow-sm"
              >
                <p className="text-sm font-semibold text-slate-900">
                  {p.priority_rank}. {p.label}
                </p>
                {p.description ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{p.description}</p>
                ) : null}
                {p.feels_like ? (
                  <p className="mt-2 text-xs text-slate-600">
                    <span className="font-medium text-slate-700">How this can feel: </span>
                    {p.feels_like}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {actions.length > 0 ? (
        <section>
          <h3 className="section-heading">What you can do over the next 30 days</h3>
          <p className="mt-1 text-sm text-slate-600">
            Focus: lower inflammation and support recovery. Education only—not a substitute for medical advice.
          </p>
          <div className="mt-4 grid gap-6 sm:grid-cols-3">
            {( ["start_here", "next", "discuss_with_provider"] as const).map((sec) => {
              const items = bySection[sec];
              if (items.length === 0) return null;
              return (
                <div key={sec}>
                  <p className="text-xs font-medium uppercase text-slate-500">{sectionTitle(sec)}</p>
                  <ul className="mt-2 space-y-2 text-sm text-slate-800">
                    {items.map((a) => (
                      <li key={`${a.section}-${a.rank}-${a.action_label}`} className="flex gap-2">
                        <span className="text-slate-400">•</span>
                        <span>{a.action_label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {topInterventions.length > 0 ? (
        <section>
          <h3 className="section-heading">Top interventions across your biology</h3>
          <p className="mt-1 text-sm text-slate-600">
            Based on how strongly your elevated signals connect to education topics in our library.
          </p>
          <p className="mt-2 text-sm text-slate-600">
            For more detailed guidance and instructions, please request an Optimization Plan from your provider below or
            reach out to them for a consultation.
          </p>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-800">
            {topInterventions.map((t) => (
              <li key={t.intervention_code}>
                <span className="font-medium">{t.label}</span>
                <span className="text-slate-600"> — touches {t.marker_count} signal marker(s)</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {retest ? (
        <section className="rounded-xl border border-emerald-100 bg-emerald-50/50 px-4 py-3">
          <h3 className="section-heading text-emerald-950">When to retest</h3>
          <p className="mt-2 text-sm text-emerald-950">{retest.message}</p>
          <p className="mt-1 text-xs text-emerald-800">
            Suggested window: about {retest.recommended_weeks} weeks (6–8 week range) after changes begin.
          </p>
        </section>
      ) : null}
    </div>
  );
}
