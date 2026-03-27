import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ formId: string }>;
}

export default async function ResultFormEditPage({ params }: PageProps) {
  await params;
  // Legacy route retained for compatibility.
  redirect("/admin-portal/markers");
}

