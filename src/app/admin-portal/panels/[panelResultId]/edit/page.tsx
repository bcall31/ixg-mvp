import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { getIxgDefaultPartnerId } from "@/lib/ixgPartner";
import { AdminPanelEditClient } from "./AdminPanelEditClient";

export default async function AdminPanelEditPage({
  params,
}: {
  params: Promise<{ panelResultId: string }>;
}) {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/admin-portal/panels");
  if (appUser.profile.role !== "admin") {
    redirect("/admin-portal/dashboard");
  }

  const { panelResultId } = await params;
  if (!panelResultId) redirect("/admin-portal/panels");

  const ixgPartnerId = getIxgDefaultPartnerId();

  return <AdminPanelEditClient panelResultId={panelResultId} ixgPartnerId={ixgPartnerId} />;
}
