import { createFileRoute } from "@tanstack/react-router";
import { getCapabilityRowsFn, getProviderRowsFn } from "@/lib/dashboard.functions";
import { ProvidersTable } from "@/component/dashboard/providers-table";
import { CapabilityEditor } from "@/component/dashboard/capability-editor";

export const Route = createFileRoute("/_protected/dashboard/providers")({
  loader: async () => ({
    providers: await getProviderRowsFn(),
    capabilities: await getCapabilityRowsFn(),
  }),
  head: () => ({ meta: [{ title: "AI Provider · AIVISO" }] }),
  component: ProvidersPage,
});

function ProvidersPage() {
  const { providers, capabilities } = Route.useLoaderData();
  return (
    <div className="flex flex-col gap-6">
      <ProvidersTable items={providers} />
      <section className="grid gap-4" aria-label="Fungsi AI">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Fungsi AI</h2>
          <p className="text-sm text-muted-foreground">
            Pilih provider & model untuk tiap fungsi AI, atau isi AI name/id manual. Semua di sini
            (protected) — tidak ada AI yang tersimpan di area publik.
          </p>
        </div>
        {capabilities.capabilities.map((row) => (
          <CapabilityEditor key={row.capability} row={row} providers={capabilities.providers} />
        ))}
      </section>
    </div>
  );
}
