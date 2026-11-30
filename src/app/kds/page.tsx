import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import KdsClient from "@/components/KdsClient";

export const dynamic = "force-dynamic";

export default async function KdsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  return <KdsClient user={user} />;
}
