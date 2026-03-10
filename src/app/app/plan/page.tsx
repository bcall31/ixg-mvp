import Link from "next/link";

export default function PlanPage() {
  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Your 30-Day Optimization Plan</h1>
      <p className="mt-1 text-sm text-slate-500">
        For wellness optimization only. Not medical advice.
      </p>
      <div className="mt-6 space-y-6">
        <section>
          <h2 className="text-sm font-semibold text-slate-800">Nutrition support</h2>
          <ul className="mt-2 space-y-2 text-sm text-slate-700">
            {["Increase EPA/DHA (2–3g/day)", "Cruciferous vegetables 4x/week", "Limit refined carbs"].map((item, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="text-green-600" aria-hidden>✓</span>
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-sm font-semibold text-slate-800">Lifestyle modulation</h2>
          <ul className="mt-2 space-y-2 text-sm text-slate-700">
            {["7–8 hours sleep goal", "2 active recovery days/week", "HRV tracking recommended"].map((item, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="text-green-600" aria-hidden>✓</span>
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-sm font-semibold text-slate-800">Supplement categories</h2>
          <ul className="mt-2 space-y-2 text-sm text-slate-700">
            {["Omega-3 fatty acids", "Curcumin phytosome", "Magnesium glycinate", "Polyphenol blend"].map((item, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="text-green-600" aria-hidden>✓</span>
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Link href="/app/trends" className="mt-8 block w-full rounded-xl border border-slate-300 bg-white py-3 text-center font-medium text-slate-700 hover:bg-slate-50">
        Track Progress →
      </Link>
    </div>
  );
}
