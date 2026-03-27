import { redirect } from "next/navigation";

export default async function ResultFormsPage() {
  // Legacy route retained for compatibility.
  // Marker mapping now lives under /admin-portal/markers for the unified single-form workflow.
  redirect("/admin-portal/markers");
}

