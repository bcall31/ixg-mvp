export default function ResourcesPage() {
  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Resources</h1>
      <p className="mt-1 text-sm text-slate-600">
        Educational content and lifestyle domains commonly studied in relation to your biomarkers.
      </p>
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8">
        <h2 className="font-semibold text-slate-800">Lifestyle domains</h2>
        <ul className="mt-4 list-inside list-disc space-y-2 text-slate-600">
          <li>Sleep & Circadian</li>
          <li>Stress Regulation / Autonomic Practices</li>
          <li>Nutrition Patterns</li>
          <li>Hydration & Electrolytes</li>
          <li>Training Load & Movement</li>
          <li>Recovery & Tissue Support</li>
        </ul>
        <p className="mt-6 text-sm text-slate-500">
          For informational and educational purposes only. Discuss with your provider or coach before making changes.
        </p>
      </div>
    </div>
  );
}
