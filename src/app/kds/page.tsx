import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/queries";
import KdsClient from "@/components/KdsClient";

export const dynamic = "force-dynamic";

export default async function KdsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const settings = await getSettings();
  return <KdsClient user={user} initialSettings={settings} />;
}
