import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getBootstrapData } from "@/lib/queries";
import PosClient from "@/components/PosClient";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const initialData = await getBootstrapData();
  return <PosClient user={user} initialData={initialData} />;
}
