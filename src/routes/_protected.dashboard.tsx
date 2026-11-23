import { createFileRoute, Outlet } from "@tanstack/react-router";

/**
 * Layout dasbor. Halaman index dan halaman turunan (publishing, history, dst.)
 * dirender lewat Outlet agar tidak saling menimpa.
 */
export const Route = createFileRoute("/_protected/dashboard")({
  component: DashboardLayout,
});

function DashboardLayout() {
  return <Outlet />;
}
