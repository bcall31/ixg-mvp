import Link from "next/link";

export default function InsightsPage() {
  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">What This May Mean For You</h1>
      <p className="mt-1 text-sm text-slate-600">
        Interpretations and behavioral factors to consider based on your results.
      </p>
      <div className="mt-6 space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-800">Recovery load</h2>
          <p className="mt-1 text-sm text-slate-600">
            Associated with high training, poor sleep, or stress. Focus on consistent sleep and recovery.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-800">Metabolic resilience</h2>
          <p className="mt-1 text-sm text-slate-600">
            Good insulin sensitivity and mitochondrial efficiency support overall wellness.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-800">Oxidative balance</h2>
          <p className="mt-1 text-sm text-slate-600">
            Moderate antioxidant response to stress. Nutrition and sleep can help optimize.
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm text-slate-500">
        Discuss with your healthcare provider for personalized guidance.
      </p>
      <Link href="/app/plan" className="mt-6 block w-full rounded-xl bg-brand py-3 text-center font-medium text-white hover:opacity-90">
        Build My Action Plan →
      </Link>
    </div>
  );
}
