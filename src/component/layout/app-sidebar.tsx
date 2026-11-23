"use client";

import { Link } from "@tanstack/react-router";
import { usePathname } from "@/lib/router";
import {
  ChartLine,
  Clapperboard,
  History,
  LayoutDashboard,
  Mail,
  Plug,
  Search,
  Send,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import { SiteLogo } from "@/component/brand/site-logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/component/ui/sidebar";

type NavItem = {
  href: string;
  key: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
};

const GROUPS: Array<{ labelKey: string; items: NavItem[] }> = [
  {
    labelKey: "navGroupWorkspace",
    items: [
      { href: "/dashboard", key: "overview", icon: LayoutDashboard, exact: true },
      { href: "/dashboard/video-studio", key: "videoStudioNav", icon: Sparkles },
      { href: "/dashboard/history", key: "history", icon: History },
      { href: "/dashboard/videos", key: "videos", icon: Clapperboard },
      { href: "/dashboard/studio", key: "creatorStudioNav", icon: Clapperboard },
      { href: "/dashboard/publishing", key: "publishing", icon: Send },
    ],
  },
  {
    labelKey: "navGroupGrowth",
    items: [
      { href: "/dashboard/research", key: "research", icon: Search },
      { href: "/dashboard/strategy", key: "strategyNav", icon: Target },
      { href: "/dashboard/analytics", key: "analytics", icon: ChartLine },
      { href: "/dashboard/revenue", key: "revenueNav", icon: TrendingUp },
    ],
  },
  {
    labelKey: "navGroupSystem",
    items: [
      { href: "/dashboard/providers", key: "providers", icon: Plug },
      { href: "/dashboard/messages", key: "messages", icon: Mail },
      { href: "/dashboard/settings", key: "settings", icon: Settings },
    ],
  },
];

export function AppSidebar() {
  const pathname = usePathname();
  const t = useT("dashboard");

  return (
    <Sidebar>
      <SidebarHeader className="gap-0 px-4 py-3">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="AIVISO"
        >
          <SiteLogo size={24} className="text-foreground" />
          <span className="text-base font-bold tracking-tight">AIVISO</span>
        </Link>
        <div className="mt-3 h-0.5 w-full bg-foreground/10" aria-hidden="true" />
      </SidebarHeader>

      <SidebarContent>
        {GROUPS.map((group) => (
          <SidebarGroup key={group.labelKey}>
            <SidebarGroupLabel>{t(group.labelKey)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = item.exact
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={active} tooltip={t(item.key)}>
                        <Link to={item.href}>
                          <Icon aria-hidden="true" />
                          <span>{t(item.key)}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <div className="h-0.5 w-full bg-foreground/10" aria-hidden="true" />
        <p className="px-2 py-2 text-xs leading-relaxed text-muted-foreground">
          {t("sidebarNote")}
        </p>
      </SidebarFooter>
    </Sidebar>
  );
}
