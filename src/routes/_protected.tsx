import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/component/ui/sidebar";
import { AppSidebar } from "@/component/layout/app-sidebar";
import { DashboardBreadcrumb } from "@/component/layout/breadcrumb";
import { getSessionFn } from "@/lib/auth.functions";

export const Route = createFileRoute("/_protected")({
  beforeLoad: async () => {
    const session = await getSessionFn();
    if (!session) {
      throw redirect({ to: "/login", search: { error: "required" } });
    }
    return { user: session.user };
  },
  component: ProtectedLayout,
});

function ProtectedLayout() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-20 shrink-0 bg-background">
          <div className="flex h-12 items-center gap-2 px-3 sm:px-4">
            <SidebarTrigger aria-label="Buka sidebar" />
            <DashboardBreadcrumb />
          </div>
          <div className="h-0.5 w-full bg-foreground/10" aria-hidden="true" />
        </header>
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
