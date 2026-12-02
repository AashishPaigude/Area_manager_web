import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Moon, Sun, User, LogOut, ShieldAlert, CheckCircle2, Compass, Check } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/hooks/useTheme";
import {
  clearAuthStorage,
  getStoredUserIdentity,
  UserIdentity,
  ROLE_ADMIN,
  ROLE_AREA_MANAGER,
} from "@/lib/auth";
import { tourService, TourNotificationInboxItem } from "@/services/tourService";

export function TopBar() {
  const { isDark, toggle } = useTheme();
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState<UserIdentity | null>(null);
  const [tourNotifications, setTourNotifications] = useState<TourNotificationInboxItem[]>([]);
  const [isMarkingRead, setIsMarkingRead] = useState<number | null>(null);

  useEffect(() => {
    // Get logged-in user identity
    const storedUser = getStoredUserIdentity();
    if (storedUser) {
      setCurrentUser(storedUser);
    }

    // Load initial inbox notifications
    fetchTourInbox();

    // Auto-refresh inbox alerts every 30 seconds
    const interval = setInterval(() => {
      fetchTourInbox();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const fetchTourInbox = async () => {
    try {
      const data = await tourService.getUserInbox(25);
      setTourNotifications(data || []);
    } catch {
      // Ignore background notification fetch errors
    }
  };

  const handleMarkAsRead = async (outboxOid: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMarkingRead(outboxOid);
    try {
      await tourService.markNotificationAsRead(outboxOid);
      setTourNotifications((prev) =>
        prev.map((n) => (n.oid === outboxOid ? { ...n, is_read: true } : n))
      );
    } catch {
      // ignore
    } finally {
      setIsMarkingRead(null);
    }
  };

  // Logout function
  const handleLogout = () => {
    clearAuthStorage();
    setCurrentUser(null);
    navigate("/login");
  };

  // Generate avatar initials
  const getInitials = () => {
    if (!currentUser?.name) return "?";
    const names = currentUser.name.split(" ");
    if (names.length >= 2) {
      return (names[0][0] + names[1][0]).toUpperCase();
    }
    return currentUser.name.substring(0, 2).toUpperCase();
  };

  // Check if an event is a critical defect alert
  const isCriticalDefect = (eventType: string) =>
    eventType === "CRITICAL_DEFECT_DETECTED" || eventType === "TOUR_CRITICAL_DEFECT";

  // Role display text
  const getRoleDisplay = () => {
    if (!currentUser) return "Unauthenticated";
    if (currentUser.app_role === ROLE_ADMIN) return "Administrator";
    if (currentUser.app_role === ROLE_AREA_MANAGER) {
      return `Manager (${currentUser.branch_name || "Pune"})`;
    }
    return currentUser.app_role;
  };

  // Unread & critical alerts count
  const unreadCount = tourNotifications.filter((n) => !n.is_read).length;
  const criticalCount = tourNotifications.filter(
    (n) => !n.is_read && isCriticalDefect(n.event_type)
  ).length;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4 print:hidden shrink-0">
      <SidebarTrigger className="shrink-0" />

      <div className="ml-auto flex items-center gap-2">
        {/* Clearly Identifiable Light / Dark Theme Segmented Switch */}
        <div
          role="button"
          tabIndex={0}
          onClick={toggle}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggle();
            }
          }}
          title={isDark ? "Currently Dark mode. Click to switch to Light mode" : "Currently Light mode. Click to switch to Dark mode"}
          className="flex items-center rounded-full p-0.5 border border-border/80 bg-muted/40 hover:border-slate-400 dark:hover:border-slate-600 transition-all cursor-pointer select-none shrink-0"
          aria-label="Toggle color theme between Light and Dark"
        >
          {/* Light Option */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (isDark) toggle();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-all duration-200 ${
              !isDark
                ? "bg-white text-slate-900 shadow-xs border border-slate-200/90 font-bold"
                : "text-muted-foreground hover:text-foreground font-medium"
            }`}
          >
            <Sun className={`h-3.5 w-3.5 ${!isDark ? "text-amber-500 fill-amber-500/20" : "text-muted-foreground"}`} />
            <span className="text-[11px] leading-none">Light</span>
          </div>

          {/* Dark Option */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (!isDark) toggle();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-all duration-200 ${
              isDark
                ? "bg-[#071328] text-[#00E5FF] shadow-[0_0_12px_rgba(0,229,255,0.25)] border border-[#00E5FF]/40 font-bold"
                : "text-muted-foreground hover:text-foreground font-medium"
            }`}
          >
            <Moon className={`h-3.5 w-3.5 ${isDark ? "text-[#00E5FF] fill-[#00E5FF]/20" : "text-muted-foreground"}`} />
            <span className="text-[11px] leading-none">Dark</span>
          </div>
        </div>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative h-9 w-9 rounded-lg hover:bg-muted/40 transition-colors group">
              <Bell className="h-4 w-4 text-foreground group-hover:rotate-12 transition-transform" />

              {unreadCount > 0 && (
                <>
                  <span
                    className={`absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold z-10 ${
                      criticalCount > 0 
                        ? "bg-red-600 text-white animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.7)]" 
                        : "bg-[#00E5FF] text-slate-950 font-black shadow-[0_0_8px_rgba(0,229,255,0.6)]"
                    }`}
                  >
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                  {criticalCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 h-4 w-4 rounded-full bg-red-600/60 animate-ping z-0" />
                  )}
                </>
              )}
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-88 bg-card/95 dark:bg-[#071328]/95 backdrop-blur-md border border-border/60 dark:border-[#00E5FF]/40 shadow-xl dark:shadow-[0_0_25px_rgba(0,229,255,0.2)] rounded-xl p-1.5 z-50">
            <div className="flex items-center justify-between px-3 py-2 text-sm font-semibold">
              <span className="flex items-center gap-1.5">
                <Compass className="h-4 w-4 text-accent" />
                <span>Tour & Defect Alerts</span>
              </span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400">
                  {unreadCount} Unread
                </span>
              )}
            </div>

            <DropdownMenuSeparator className="my-1" />

            <div className="max-h-[340px] overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
              {tourNotifications.length === 0 ? (
                <div className="px-3 py-8 text-xs text-center text-muted-foreground">
                  No active tour alerts in your inbox.
                </div>
              ) : (
                tourNotifications.map((notif) => {
                  const isCritical = isCriticalDefect(notif.event_type);
                  return (
                    <div
                      key={notif.oid}
                      onClick={() => navigate("/reports")}
                      className={`flex items-start gap-3 p-2.5 rounded-xl border-l-4 cursor-pointer transition-all ${
                        isCritical
                          ? "border-l-red-500 bg-red-500/[0.04] hover:bg-red-500/[0.08]"
                          : "border-l-emerald-500 bg-emerald-500/[0.04] hover:bg-emerald-500/[0.08]"
                      } ${notif.is_read ? "opacity-60" : "font-semibold"}`}
                    >
                      <div
                        className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                          isCritical
                            ? "bg-red-500/10 text-red-600 dark:text-red-400"
                            : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {isCritical ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-[11px] font-bold uppercase tracking-wider ${
                              isCritical ? "text-red-600 dark:text-red-400" : "text-foreground"
                            }`}
                          >
                            {isCritical ? "Defect Alert" : "Tour Completed"}
                          </span>
                          {!notif.is_read && (
                            <button
                              onClick={(e) => handleMarkAsRead(notif.oid, e)}
                              title="Mark as Read"
                              className="text-[10px] text-muted-foreground hover:text-accent p-1 rounded transition-colors"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        <p className="text-xs text-foreground font-medium truncate mt-0.5">
                          {notif.payload?.tour_name || `Tour #${notif.payload?.tour_oid}`}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          Site: {notif.payload?.site_name || `Site #${notif.payload?.site_oid}`}
                        </p>

                        {isCritical && (
                          <div className="mt-1">
                            <span className="text-[10px] text-red-500 font-bold block">
                              {notif.payload?.critical_failures_count || notif.payload?.failed_responses_count || 1} Defect(s) Flagged
                            </span>
                            {notif.payload?.critical_questions_failed?.[0]?.question_text && (
                              <span className="text-[10px] text-red-400 block truncate font-normal">
                                • {notif.payload.critical_questions_failed[0].question_text}
                              </span>
                            )}
                          </div>
                        )}

                        <span className="text-[9px] text-muted-foreground/70 block mt-1">
                          {notif.created_at ? new Date(notif.created_at).toLocaleTimeString() : ""}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <DropdownMenuSeparator className="my-1" />
            <div className="p-1">
              <Button
                variant="ghost"
                className="w-full text-center text-xs font-semibold py-1.5 h-auto text-muted-foreground hover:text-accent hover:bg-accent/10 rounded-md transition-colors"
                onClick={() => navigate("/reports")}
              >
                View Tour Reports & Audits
              </Button>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-9 rounded-lg px-2 hover:bg-muted/40 transition-colors flex items-center gap-2">
              <div className="h-7 w-7 rounded-full bg-accent/10 text-accent font-bold text-xs flex items-center justify-center border border-accent/20">
                {getInitials()}
              </div>
              <div className="hidden md:flex flex-col text-left">
                <span className="text-xs font-semibold text-foreground truncate max-w-[120px]">
                  {currentUser?.name || "User"}
                </span>
                <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                  {getRoleDisplay()}
                </span>
              </div>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 bg-card/95 backdrop-blur-md border border-border/60 shadow-xl rounded-xl p-1.5 z-50">
            <div className="px-2 py-1.5 text-xs">
              <p className="font-semibold text-foreground truncate">{currentUser?.name}</p>
              <p className="text-[10px] text-muted-foreground truncate">{getRoleDisplay()}</p>
            </div>
            <DropdownMenuSeparator className="my-1" />
            <DropdownMenuItem onClick={handleLogout} className="text-xs text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer">
              <LogOut className="h-3.5 w-3.5 mr-2" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
