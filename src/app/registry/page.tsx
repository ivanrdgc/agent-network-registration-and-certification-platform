import { getRegistry } from "@/db/queries";
import { RegistryExplorer } from "./explorer";

export const dynamic = "force-dynamic";

export default async function RegistryPage() {
  const rows = await getRegistry();
  return <RegistryExplorer rows={rows} />;
}
