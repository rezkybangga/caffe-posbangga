import { notFound } from "next/navigation";
import { getBootstrapData } from "@/lib/queries";
import SelfOrderClient from "@/components/SelfOrderClient";

export const dynamic = "force-dynamic";

export default async function SelfOrderPage({
  params,
}: {
  params: Promise<{ tableId: string }>;
}) {
  const { tableId } = await params;
  const data = await getBootstrapData();
  const table = data.tables.find((t) => t.id === tableId);

  if (!table) {
    notFound();
  }

  return (
    <SelfOrderClient
      table={table}
      settings={data.settings}
      categories={data.categories}
      products={data.products}
      initialOrder={table.active_order || null}
    />
  );
}
