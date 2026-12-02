import React, { useState, useEffect } from "react";
import {
  LayoutDashboard,
  UserCheck,
  Navigation,
  CalendarCheck,
  Route,
  Sliders,
  BarChart2,
  ClipboardList,
  CheckSquare,
  MapPin,
  PenTool,
  Milestone,
  HelpCircle,
  ListPlus,
  ChevronDown,
  FileText,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { getStoredUserIdentity, ROLE_AREA_MANAGER } from "@/lib/auth";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export interface NavSingleItem {
  type?: "item";
  title: string;
  url: string;
  icon: any;
  adminOnly?: boolean;
}

export interface NavGroupItem {
  type: "group";
  title: string;
  icon: any;
  adminOnly?: boolean;
  items: Array<{
    title: string;
    url: string;
    icon: any;
    adminOnly?: boolean;
  }>;
}

export type NavEntry = NavSingleItem | NavGroupItem;

const navEntries: NavEntry[] = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Attendance", url: "/attendance", icon: UserCheck },
  { title: "Site Allocation", url: "/site-allocation", icon: MapPin },
  { title: "Live GPS", url: "/live-tracking", icon: Navigation },
  { title: "Reports", url: "/reports", icon: CalendarCheck },
  {
    type: "group",
    title: "Tour Management",
    icon: ClipboardList,
    items: [
      { title: "Tour Repository", url: "/checklists", icon: ClipboardList },
      { title: "Create Tour", url: "/composer", icon: PenTool },
      { title: "Checkpoint Repository", url: "/checkpoints-repo", icon: Milestone },
      { title: "Question Bank", url: "/questions", icon: HelpCircle },
      { title: "Tour Report", url: "/patrol-reports", icon: FileText },
    ],
  },
  {
    type: "group",
    title: "Visit Planner",
    icon: ListPlus,
    items: [
      { title: "Plan Visits", url: "/visit-planning/plan", icon: ListPlus },
      { title: "Planned Visits", url: "/visit-planning/planned", icon: CheckSquare },
    ],
  },
  {
    type: "group",
    title: "Track Management",
    icon: Route,
    items: [
      { title: "Track History", url: "/routes", icon: Route },
      { title: "Track History Control", url: "/tracking-control", icon: Sliders },
    ],
  },
  { title: "Analytics", url: "/analytics", icon: BarChart2 },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();

  const currentUser = getStoredUserIdentity();
  const isAreaManager = currentUser?.app_role === ROLE_AREA_MANAGER;

  const checkIsActive = (url: string) => {
    return (
      location.pathname === url ||
      (url === "/tours" && location.pathname.startsWith("/tours")) ||
      (url === "/checklists" && (location.pathname.startsWith("/checklists") || location.pathname.startsWith("/tours"))) ||
      (url === "/composer" && location.pathname.startsWith("/composer")) ||
      (url === "/checkpoints-repo" && location.pathname.startsWith("/checkpoints-repo")) ||
      (url === "/questions" && location.pathname.startsWith("/questions")) ||
      (url === "/patrol-reports" && location.pathname.startsWith("/patrol-reports")) ||
      (url === "/routes" && location.pathname.startsWith("/routes")) ||
      (url === "/tracking-control" && location.pathname.startsWith("/tracking-control")) ||
      (url === "/visit-planning/plan" && location.pathname.startsWith("/visit-planning/plan")) ||
      (url === "/visit-planning/planned" && location.pathname.startsWith("/visit-planning/planned")) ||
      (url === "/reports" && (location.pathname === "/visits" || location.pathname.startsWith("/reports")))
    );
  };

  const isGroupChildActive = (group: NavGroupItem) =>
    group.items.some((item) => checkIsActive(item.url));

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {
      "Tour Management": true,
      "Track Management": false,
      "Visit Planner": false,
    };
    navEntries.forEach((entry) => {
      if (entry.type === "group" && isGroupChildActive(entry)) {
        initial[entry.title] = true;
      }
    });
    return initial;
  });

  // Automatically keep group open if navigated into one of its children
  useEffect(() => {
    navEntries.forEach((entry) => {
      if (entry.type === "group" && isGroupChildActive(entry)) {
        setOpenGroups((prev) => ({ ...prev, [entry.title]: true }));
      }
    });
  }, [location.pathname]);

  const toggleGroup = (title: string) => {
    setOpenGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const visibleNavEntries = navEntries.filter(
    (item) => !(isAreaManager && item.adminOnly)
  );

  return (
    <Sidebar collapsible="icon" className="print:hidden">
      <SidebarHeader className={cn("h-16 shrink-0 border-b border-sidebar-border p-0 flex flex-row items-center", collapsed ? "justify-center px-1" : "px-3.5")}>
        <div className={cn("flex items-center gap-3", collapsed ? "justify-center" : "")}>
          <img
            src="/vigilo_logo.png"
            alt="Vigilo M"
            className={cn(
              "rounded-xl object-contain shrink-0 shadow-md border border-sidebar-border/80 dark:border-cyan-500/30 dark:shadow-[0_0_15px_rgba(6,182,212,0.25)] transition-all duration-200",
              collapsed ? "h-9 w-9" : "h-12 w-12"
            )}
          />
          {!collapsed && (
            <div className="flex flex-col min-w-0 justify-center">
              <span className="text-base font-black tracking-widest uppercase text-sidebar-foreground dark:text-white leading-tight">
                VIGILO
              </span>
              <span className="text-[10px] uppercase tracking-wider font-bold text-cyan-600 dark:text-cyan-400 leading-tight mt-0.5">
                Manager
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className={cn("px-2 overflow-y-auto custom-scrollbar", collapsed && "px-0")}>
        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60 px-3 mt-2">
            Field Officer Monitoring
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="mt-1 space-y-0.5">
              {visibleNavEntries.map((entry) => {
                if (entry.type === "group") {
                  const isAnyChildActive = isGroupChildActive(entry);
                  const isOpen = Boolean(openGroups[entry.title]);

                  return (
                    <Collapsible
                      key={entry.title}
                      open={isOpen}
                      onOpenChange={() => toggleGroup(entry.title)}
                      className="w-full"
                    >
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <button
                            type="button"
                            className={cn(
                              "w-full flex items-center justify-between px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-all duration-200 group/nav-link cursor-pointer select-none",
                              collapsed && "justify-center px-0",
                              isAnyChildActive && "text-foreground font-semibold"
                            )}
                            title={collapsed ? entry.title : undefined}
                          >
                            <div className="flex items-center gap-3">
                              <entry.icon
                                className={cn(
                                  "h-4.5 w-4.5 shrink-0 transition-colors",
                                  isAnyChildActive ? "text-accent" : "text-muted-foreground group-hover/nav-link:text-foreground"
                                )}
                              />
                              {!collapsed && (
                                <span className={cn("text-sm tracking-wide font-medium", isAnyChildActive && "text-foreground font-bold")}>
                                  {entry.title}
                                </span>
                              )}
                            </div>
                            {!collapsed && (
                              <ChevronDown
                                className={cn(
                                  "h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform duration-200",
                                  isOpen && "rotate-180"
                                )}
                              />
                            )}
                          </button>
                        </CollapsibleTrigger>

                        {!collapsed && (
                          <CollapsibleContent className="animate-in fade-in-50 duration-200">
                            <SidebarMenuSub className="my-1 ml-4 pl-3 border-l border-sidebar-border/70 space-y-0.5">
                              {entry.items.map((sub) => {
                                const isSubActive = checkIsActive(sub.url);
                                return (
                                  <SidebarMenuSubItem key={sub.title}>
                                    <NavLink
                                      to={sub.url}
                                      className={cn(
                                        "flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors w-full group/sub-link",
                                        isSubActive && "!text-cyan-700 dark:!text-[#00E5FF] !font-bold bg-muted/40 dark:bg-cyan-950/25 border-l-2 border-l-[#00E5FF]"
                                      )}
                                    >
                                      <sub.icon
                                        className={cn(
                                          "h-4 w-4 shrink-0 transition-colors",
                                          isSubActive ? "text-accent" : "text-muted-foreground/80 group-hover/sub-link:text-foreground"
                                        )}
                                      />
                                      <span className="truncate">{sub.title}</span>
                                    </NavLink>
                                  </SidebarMenuSubItem>
                                );
                              })}
                            </SidebarMenuSub>
                          </CollapsibleContent>
                        )}
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                }

                // Standard Single Navigation Item
                const isItemActive = checkIsActive(entry.url);

                return (
                  <SidebarMenuItem key={entry.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={isItemActive}
                      tooltip={entry.title}
                      className="w-full p-0 h-auto hover:bg-transparent data-[active=true]:bg-transparent"
                    >
                      <NavLink
                        to={entry.url}
                        className={cn(
                          "flex items-center gap-3 px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-all duration-200 w-full group/nav-link",
                          collapsed && "justify-center px-0",
                          isItemActive && "!text-cyan-700 dark:!text-[#00E5FF] font-semibold bg-muted/40 dark:bg-cyan-950/25 border-l-2 border-l-[#00E5FF]"
                        )}
                      >
                        <entry.icon className={cn("h-4.5 w-4.5 shrink-0 group-hover/nav-link:text-foreground transition-all duration-200", isItemActive && "text-cyan-600 dark:text-[#00E5FF]")} />
                        {!collapsed && <span className="text-sm tracking-wide">{entry.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
