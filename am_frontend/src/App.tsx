import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "@/components/layout/AppLayout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import LiveTracking from "./pages/LiveTracking";
import Reports from "./pages/Reports";
import RouteHistory from "./pages/RouteHistory";
import TrackHistoryControl from "./pages/TrackHistoryControl";
import Attendance from "./pages/Attendance";
import Analytics from "./pages/Analytics";
import PlanVisits from "./pages/PlanVisits";
import PlannedVisits from "./pages/PlannedVisits";
import FieldOfficerCombinedReport from "./pages/FieldOfficerCombinedReport";
import SiteAllocation from "./pages/SiteAllocation";
import ChecklistWorkspace from "./pages/ChecklistWorkspace";
import CheckpointRepository from "./pages/CheckpointRepository";
import ChecklistRepository from "./pages/ChecklistRepository";
import QuestionBank from "./pages/QuestionBank";
import PatrolTourReport from "./pages/PatrolTourReport";
import {
  clearAuthStorage,
  getStoredAccessToken,
  getStoredUserIdentity,
  setStoredUserIdentity,
} from "@/lib/auth";
import api from "@/services/api";

const queryClient = new QueryClient();

const ProtectedRouteGuard = ({ children }: { children: React.ReactNode }) => {
  const token = getStoredAccessToken();
  const user = getStoredUserIdentity();
  const userId = user?.user_id || "";
  const [status, setStatus] = useState<"checking" | "authorized" | "unauthorized">(() =>
    token && userId ? "checking" : "unauthorized"
  );

  useEffect(() => {
    let active = true;
    if (!token || !userId) {
      clearAuthStorage();
      setStatus("unauthorized");
      return;
    }

    api
      .get("/api/v1/auth/me")
      .then((res) => {
        if (!active) return;
        const ctx = res.data;
        if (!ctx?.user_id) {
          clearAuthStorage();
          setStatus("unauthorized");
          return;
        }
        const roleStr =
          typeof ctx.app_role === "object" ? ctx.app_role.value : String(ctx.app_role);
        setStoredUserIdentity({
          user_id: ctx.user_id,
          name: ctx.name,
          app_role: roleStr,
          branch_oid: ctx.branch_oid ?? null,
          branch_name: ctx.branch_name ?? null,
        });
        setStatus("authorized");
      })
      .catch(() => {
        if (!active) return;
        clearAuthStorage();
        setStatus("unauthorized");
      });

    return () => {
      active = false;
    };
  }, [token, userId]);

  if (status === "unauthorized") {
    return <Navigate to="/login" replace />;
  }

  if (status === "checking") {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background text-muted-foreground text-sm">
        Verifying session...
      </div>
    );
  }

  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/*"
            element={
              <ProtectedRouteGuard>
                <AppLayout>
                  <Routes>
                    <Route path="/" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/live-tracking" element={<LiveTracking />} />
                    <Route path="/tours" element={<Navigate to="/checklists" replace />} />
                    <Route path="/checklists" element={<ChecklistRepository />} />
                    <Route path="/composer" element={<ChecklistWorkspace />} />
                    <Route path="/checkpoints-repo" element={<CheckpointRepository />} />
                    <Route path="/questions" element={<QuestionBank />} />
                    <Route path="/patrol-reports" element={<PatrolTourReport />} />
                    <Route path="/patrol-reports/site/:siteId" element={<PatrolTourReport />} />
                    <Route path="/patrol-reports/site/:siteId/tour/:shiftId" element={<PatrolTourReport />} />
                    <Route path="/reports" element={<Reports />} />
                    <Route path="/visits" element={<Reports />} />
                    <Route path="/reports/combined/:officerId" element={<FieldOfficerCombinedReport />} />
                    <Route path="/routes" element={<RouteHistory />} />
                    <Route path="/tracking-control" element={<TrackHistoryControl />} />
                    <Route path="/attendance" element={<Attendance />} />
                    <Route path="/analytics" element={<Analytics />} />
                    <Route path="/visit-planning/plan" element={<PlanVisits />} />
                    <Route path="/visit-planning/planned" element={<PlannedVisits />} />
                    <Route path="/site-allocation" element={<SiteAllocation />} />
                    <Route path="*" element={<Navigate to="/dashboard" replace />} />
                  </Routes>
                </AppLayout>
              </ProtectedRouteGuard>
            }
          />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
