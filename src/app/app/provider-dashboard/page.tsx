import { redirect } from "next/navigation";

export default function LegacyProviderDashboardRedirect() {
  redirect("/app/dashboard");
}

