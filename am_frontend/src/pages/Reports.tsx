import React, { useState, useEffect, useMemo } from "react";
import {
  CalendarDays, MapPin, Clock, CheckCircle2, AlertTriangle,
  Activity, Filter, X, Building2, Navigation, FileText, Search, Users, ChevronRight,
  ChevronLeft, ChevronsLeft, ChevronsRight, Loader2, Download,
  BookmarkCheck, CalendarCheck, BarChart3, Layers
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { useNavigate } from "react-router-dom";
import { DayVisitReportTemplate } from "@/components/reports/DayVisitReportTemplate";
import { NightVisitReportTemplate } from "@/components/reports/NightVisitReportTemplate";
import { GeneralVisitReportTemplate } from "@/components/reports/GeneralVisitReportTemplate";
import { TourExecutionReports } from "@/components/reports/TourExecutionReports";
import { Compass } from "lucide-react";
import html2pdf from "html2pdf.js";
import { toast } from "sonner";
import {
  getOfficers,
  getOfficersWithReports,
  getCombinedReport,
  OfficerListItem,
  CombinedReportResponse,
  SiteVisitSummary,
} from "@/services/reportService";
import { getDashboardData, DashboardResponse } from "@/services/dashboardService";
import { getSites, SiteItem, listPlans, PlanSummary, getBranches, Branch } from "@/services/visitService";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const statusStyle: Record<string, { badge: string; dot: string }> = {
  completed: { badge: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500" },
  active: { badge: "bg-blue-500/15 text-blue-600 dark:text-blue-400", dot: "bg-blue-500" },
  pending: { badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400", dot: "bg-amber-500" },
  missed: { badge: "bg-red-500/15 text-red-600 dark:text-red-400", dot: "bg-red-500" },
};

export interface Visit {
  id: number | string;
  officerId: number;
  officer: string;
  empCode: string;
  site: string;
  checkIn: string | null;
  checkOut: string | null;
  duration: string;
  distance: number;
  status: string;
  purpose: string;
  isNewClient?: boolean;
  customVisitId?: number | null;
  clientName?: string | null;
  siteId?: number | null;
  reportOid?: string | null;
}

export function VisitDetailModal({
  visit,
  siteVisits = [],
  open,
  onClose,
}: {
  visit: Visit | null;
  siteVisits?: SiteVisitSummary[];
  open: boolean;
  onClose: () => void;
}) {
  const [activeVisit, setActiveVisit] = useState<Visit | null>(null);

  useEffect(() => {
    if (visit) {
      setActiveVisit(visit);
    }
  }, [visit]);

  if (!visit || !activeVisit) return null;

  const st = statusStyle[activeVisit.status.toLowerCase()] || statusStyle.pending;

  const routeSequence = siteVisits.length > 0
    ? siteVisits
    : [
        {
          serial_no: 1,
          site_name: activeVisit.site,
          check_in: activeVisit.checkIn,
          status: activeVisit.status,
        },
      ];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-3xl max-h-[90vh] p-4 gap-3 overflow-y-auto">
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex items-center gap-1.5 text-sm font-bold">
            <FileText className="h-4 w-4 text-primary" />
            Visit Details
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-0.5">
          {/* Horizontal Visit Route Sequence */}
          <div className="rounded-xl border border-border bg-muted/10 p-2.5 space-y-1.5">
            <div className="font-semibold text-[11px] flex items-center gap-1.5 text-foreground">
              <Navigation className="h-3 w-3 text-primary" />
              Officer's Route Sequence (Click any site to view details)
            </div>
            <div className="relative flex items-center justify-between w-full mt-1 gap-2 overflow-x-auto py-2.5 px-1">
              <div className="absolute top-6 left-2 right-2 h-0.5 bg-border/60 z-0" />

              {routeSequence.map((sv, index) => {
                const sName = sv.site_name || (sv.is_new_client ? "New Client Visit" : (sv.site_id ? `Site #${sv.site_id}` : `Stop #${index + 1}`));
                const isCurrent = sName === activeVisit.site;
                const isCompleted = (sv.status || "").toLowerCase() === "completed";
                const isActive = (sv.status || "").toLowerCase() === "active";
                const isMissed = (sv.status || "").toLowerCase() === "missed";

                return (
                  <div
                    key={sv.serial_no || index}
                    className="relative z-10 flex flex-col items-center min-w-[85px] text-center shrink-0 cursor-pointer hover:scale-102 transition-all"
                  >
                    <div
                      className={`h-7 w-7 rounded-full border-2 bg-card flex items-center justify-center font-bold text-[10px] shadow-sm transition-all
                        ${isCurrent ? "ring-2 ring-primary ring-offset-2 scale-110 font-extrabold" : ""}
                        ${
                          isCompleted
                            ? "border-emerald-500 text-emerald-600 bg-emerald-500/5"
                            : isActive
                            ? "border-blue-500 text-blue-600 bg-blue-500/5 animate-pulse"
                            : isMissed
                            ? "border-red-500 text-red-600 bg-red-500/5"
                            : "border-muted text-muted-foreground"
                        }`}
                    >
                      {index + 1}
                    </div>
                    <span
                      className={`text-[9px] mt-1 font-bold truncate max-w-[82px] ${
                        isCurrent ? "text-primary" : "text-muted-foreground"
                      }`}
                      title={sName}
                    >
                      {sName.split(" ")[0]}
                    </span>
                    <span className="text-[8px] text-muted-foreground/60 font-mono-data">
                      {sv.check_in || "Pending"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom details structured as 2 horizontal columns on desktop */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Left Column: Officer and Performance Metrics */}
            <div className="space-y-3">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-muted/40 border border-border">
                <div>
                  <div className="font-bold text-xs text-foreground leading-none">{activeVisit.officer}</div>
                  <div className="text-[10px] text-muted-foreground mt-1 leading-none">{activeVisit.empCode} · Field Officer</div>
                </div>
                <Badge className={`text-[9px] font-bold border-0 px-2 py-0.5 capitalize ${st.badge}`}>{activeVisit.status}</Badge>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { icon: Clock, label: "Arrival Time", value: activeVisit.checkIn ?? "Not arrived" },
                  { icon: Clock, label: "Departure Time", value: activeVisit.checkOut ?? "—" },
                  { icon: Activity, label: "Duration", value: activeVisit.duration },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-border bg-muted/30 p-2.5">
                    <div className="flex items-center gap-1 mb-0.5">
                      <m.icon className="h-3 w-3 text-muted-foreground" />
                      <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{m.label}</span>
                    </div>
                    <div className="text-xs font-semibold font-mono-data text-foreground">{m.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Site Info & Checklist */}
            <div className="space-y-3">
              <div className="rounded-xl border border-border p-2.5 space-y-1.5">
                <div className="font-semibold text-[11px] flex items-center gap-1.5 text-foreground border-b pb-1">
                  <Building2 className="h-3 w-3 text-primary" />
                  Site Information
                </div>
                <div className="grid grid-cols-2 gap-y-1 text-[10px] leading-tight">
                  <div className="text-muted-foreground font-medium">Site Name</div>
                  <div className="font-semibold text-foreground">{visit.site}</div>
                  <div className="text-muted-foreground font-medium">Visit Purpose</div>
                  <div className="font-semibold text-foreground">{visit.purpose}</div>
                </div>
              </div>

              <div className="rounded-xl border border-border p-2.5 space-y-1.5">
                <div className="font-semibold text-[11px] text-foreground border-b pb-1">Checklist Summary</div>
                {activeVisit.status.toLowerCase() === "completed" ? (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      {["Security perimeter checked", "CCTV cameras verified", "Guard roster reviewed", "Incident log signed"].map((item) => (
                        <div key={item} className="flex items-center gap-1 text-[9px] text-foreground">
                          <CheckCircle2 className="h-2.5 w-2.5 text-emerald-500 shrink-0" />
                          <span className="truncate">{item}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t text-[9px] text-muted-foreground leading-normal">
                      <span className="font-bold text-foreground block mb-0.5">Remarks:</span>
                      All security parameters found satisfactory. Guard deployment adequate.
                    </div>
                  </div>
                ) : (
                  <p className="text-[10px] text-muted-foreground">
                    {activeVisit.status.toLowerCase() === "pending"
                      ? "Visit not started yet."
                      : activeVisit.status.toLowerCase() === "active"
                      ? "Checklist in progress."
                      : "Visit was missed — checklist not completed."}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SingleSiteReportView({
  siteVisit,
  activeReport,
  onBack,
}: {
  siteVisit: Visit;
  activeReport: CombinedReportResponse | null;
  onBack: () => void;
}) {
  const reportRef = React.useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const rep = useMemo(() => {
    if (!activeReport) return null;
    const siteNameLower = (siteVisit.site || "").toLowerCase().trim();
    const purposeLower = (siteVisit.purpose || "").toLowerCase().trim();

    if (purposeLower.includes("night")) {
      const found =
        activeReport.night_reports.find(
          (n) =>
            (siteVisit.reportOid && String(n.id) === String(siteVisit.reportOid)) ||
            (n.site_name || n.unit || "").toLowerCase().trim() === siteNameLower
        ) || activeReport.night_reports[0];

      if (found) {
        return {
          type: "night",
          data: {
            ...found,
            id: found.id || `NV-${siteVisit.id}`,
            formattedReportId:
              found.formatted_report_id ||
              `0${siteVisit.id}-${found.client_name || "Client"}-${found.unit || siteVisit.site}-ONR`,
            clientName: found.client_name || "Client",
            unit: found.unit || found.site_name || siteVisit.site,
            shift: found.shift || "Night Shift",
            visitDate: found.visit_date || "14/07/26",
            officer: found.officer || activeReport.officer.officer,
            company_id: found.company_id ?? activeReport.officer.company_id,
            companyName: found.company_name ?? activeReport.officer.company_name,
            isEagle: found.is_eagle ?? activeReport.officer.is_eagle,
            is_eagle: found.is_eagle ?? activeReport.officer.is_eagle,
            startTime: found.start_time || siteVisit.checkIn || "—",
            endTime: found.end_time || siteVisit.checkOut || "—",
            gps: found.gps || "—",
            photos: found.photos || [],
            guards: found.guards || [],
            checklist: found.checklist || [],
            lectureDetails: found.lecture_details,
            randomChecking: found.random_checking,
            suggestions: found.suggestions,
          },
        };
      }
    }

    if (purposeLower.includes("day")) {
      const found =
        activeReport.day_reports.find(
          (d) =>
            (siteVisit.reportOid && String(d.id) === String(siteVisit.reportOid)) ||
            (d.site_name || d.unit || "").toLowerCase().trim() === siteNameLower
        ) || activeReport.day_reports[0];

      if (found) {
        return {
          type: "day",
          data: {
            ...found,
            id: found.id || `DV-${siteVisit.id}`,
            formattedReportId:
              found.formatted_report_id ||
              `0${siteVisit.id}-${found.client_name || "Client"}-${found.unit || siteVisit.site}-ODV`,
            clientName: found.client_name || "Client",
            unit: found.unit || found.site_name || siteVisit.site,
            shift: found.shift || "Day Shift",
            visitDate: found.visit_date || "14/07/26",
            officer: found.officer || activeReport.officer.officer,
            company_id: found.company_id ?? activeReport.officer.company_id,
            companyName: found.company_name ?? activeReport.officer.company_name,
            isEagle: found.is_eagle ?? activeReport.officer.is_eagle,
            is_eagle: found.is_eagle ?? activeReport.officer.is_eagle,
            startTime: found.start_time || siteVisit.checkIn || "—",
            endTime: found.end_time || siteVisit.checkOut || "—",
            gps: found.gps || "—",
            photos: found.photos || [],
            guards: found.guards || [],
            checklist: found.checklist || [],
            suggestions: found.suggestions,
            customerFeedback: found.overall_remarks || found.remarks,
          },
        };
      }
    }

    // General Report
    const foundGen =
      activeReport.general_reports.find(
        (g) =>
          (siteVisit.reportOid && String(g.id) === String(siteVisit.reportOid)) ||
          (g.site_name || "").toLowerCase().trim() === siteNameLower
      ) || activeReport.general_reports[0];

    if (foundGen) {
      return {
        type: "general",
        data: {
          ...foundGen,
          id: foundGen.id || `GV-${siteVisit.id}`,
          formattedReportId:
            foundGen.formatted_report_id ||
            `0${siteVisit.id}-${foundGen.client_name || siteVisit.clientName || "Client"}-${foundGen.site_name || siteVisit.site}-OGV`,
          clientName: foundGen.client_name || siteVisit.clientName || "Client",
          siteName: foundGen.site_name || siteVisit.site,
          visitDate: foundGen.visit_date || "14/07/26",
          officer: foundGen.officer || activeReport.officer.officer,
          company_id: foundGen.company_id ?? activeReport.officer.company_id,
          companyName: foundGen.company_name ?? activeReport.officer.company_name,
          isEagle: foundGen.is_eagle ?? activeReport.officer.is_eagle,
          is_eagle: foundGen.is_eagle ?? activeReport.officer.is_eagle,
          startTime: foundGen.start_time || siteVisit.checkIn || "—",
          endTime: foundGen.end_time || siteVisit.checkOut || "—",
          personVisited: foundGen.personVisited || "N/A",
          reasonOfVisit: foundGen.reasonOfVisit || (siteVisit.isNewClient ? "New Client Discussion & Site Survey" : "Routine Inspection"),
          remark: foundGen.remark || "No remarks recorded.",
          photos: foundGen.photos || [],
          attachments: (foundGen as any).attachments || [],
          isNewClient: Boolean(foundGen.is_new_client || siteVisit.isNewClient),
          customVisitId: foundGen.custom_visit_id || siteVisit.customVisitId,
        },
      };
    }

    return null;
  }, [siteVisit, activeReport]);

  const handleDownloadPDF = async () => {
    if (isDownloading || !reportRef.current) return;
    setIsDownloading(true);
    const toastId = toast.loading("Generating PDF for site report...");

    try {
      const options = {
        margin: [12, 10, 14, 10] as [number, number, number, number],
        filename: `Report_${siteVisit.site.replace(/ /g, "_")}_${siteVisit.checkIn || "Visit"}.pdf`,
        image: { type: "jpeg" as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" as const },
        pagebreak: {
          mode: ["css", "legacy"],
          before: ".pdf-page-break",
          avoid: ["tr", "thead", ".pdf-avoid-card", ".pdf-section-title"],
        },
      };

      await html2pdf().set(options).from(reportRef.current).save();
      toast.success("PDF report downloaded successfully!", { id: toastId });
    } catch (err) {
      console.error("Single PDF export error:", err);
      toast.error("Failed to generate PDF.", { id: toastId });
    } finally {
      setIsDownloading(false);
    }
  };

  if (!rep) {
    return (
      <div className="p-8 text-center bg-card border rounded-xl space-y-4">
        <p className="text-xs text-muted-foreground">No detailed report data found for this site visit.</p>
        <Button variant="outline" size="sm" onClick={onBack}>← Back to Site Schedule</Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 w-full max-w-4xl mx-auto pt-0 min-w-0 max-w-full overflow-hidden animate-in fade-in duration-200">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="h-9 gap-1.5 text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full px-4 shadow-sm"
            onClick={onBack}
          >
            ← Back
          </Button>
          {siteVisit.isNewClient && (
            <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-300 dark:border-purple-800 uppercase tracking-wide flex items-center gap-1 shadow-2xs">
              ★ New Client Visit
            </span>
          )}
        </div>
        <Button
          size="sm"
          className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-2 rounded-full px-5 h-9 text-xs font-semibold shadow-md"
          onClick={handleDownloadPDF}
          disabled={isDownloading}
        >
          {isDownloading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          {isDownloading ? "Generating PDF..." : "Download PDF"}
        </Button>
      </div>

      {/* Standalone Report Container with Logo & Header */}
      <div
        ref={reportRef}
        className="bg-white text-slate-900 border border-slate-200 rounded-xl p-8 shadow-md"
      >
        {rep.type === "night" && <NightVisitReportTemplate report={rep.data} hideHeader={false} />}
        {rep.type === "day" && <DayVisitReportTemplate report={rep.data} hideHeader={false} />}
        {rep.type === "general" && <GeneralVisitReportTemplate report={rep.data} hideHeader={false} />}
      </div>
    </div>
  );
}

export default function Reports() {
  const navigate = useNavigate();

  // Sub-tabs: 'daily' (Filtered normal reports) vs 'planned' (Planned visits segregated) vs 'tours' (Dynamic site tours)
  const [activeReportTab, setActiveReportTab] = useState<"daily" | "planned" | "tours">("daily");
  const [plansList, setPlansList] = useState<PlanSummary[]>([]);
  const [loadingPlans, setLoadingPlans] = useState<boolean>(false);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [plansSearch, setPlansSearch] = useState<string>("");
  const [plansTypeFilter, setPlansTypeFilter] = useState<string>("ALL");

  // State for real backend officers with submitted reports
  const [officers, setOfficers] = useState<OfficerListItem[]>([]);
  const [allBranchOfficers, setAllBranchOfficers] = useState<OfficerListItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>("all");
  const [loadingOfficers, setLoadingOfficers] = useState(true);
  const [officersError, setOfficersError] = useState<string | null>(null);

  // State for Dashboard KPI data & Authorized Sites
  const [authorizedSites, setAuthorizedSites] = useState<SiteItem[]>([]);
  const [dashboardData, setDashboardData] = useState<DashboardResponse | null>(null);
  const [kpiPeriod, setKpiPeriod] = useState<"weekly" | "monthly">("weekly");
  const [filterOfficer, setFilterOfficer] = useState<string>("all"); // 'all' or employee_oid string
  const [filterSite, setFilterSite] = useState<string>("all");
  const [filterDateType, setFilterDateType] = useState<string>("all");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");
  const [searchOfficer, setSearchOfficer] = useState<string>("");

  // State for selected officer combined report
  const [activeReport, setActiveReport] = useState<CombinedReportResponse | null>(null);
  const [loadingReport, setLoadingReport] = useState<boolean>(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Roster Stage state
  const [expandedOfficerId, setExpandedOfficerId] = useState<number | null>(null);
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [expandedSiteId, setExpandedSiteId] = useState<number | string | null>(null);
  const [selectedSiteVisit, setSelectedSiteVisit] = useState<Visit | null>(null);
  const [selected, setSelected] = useState<Visit | null>(null);

  const getReportForSiteVisit = (sv: Visit) => {
    if (!activeReport) return null;

    const siteNameLower = (sv.site || "").toLowerCase().trim();
    const purposeLower = (sv.purpose || "").toLowerCase().trim();

    if (purposeLower.includes("night")) {
      const found =
        activeReport.night_reports.find(
          (n) =>
            (sv.reportOid && String(n.id) === String(sv.reportOid)) ||
            (n.site_name || n.unit || "").toLowerCase().trim() === siteNameLower
        ) || activeReport.night_reports[0];

      if (found) {
        return {
          type: "night",
          data: {
            ...found,
            id: found.id || `NV-${sv.id}`,
            formattedReportId:
              found.formatted_report_id ||
              `0${sv.id}-${found.client_name || "Client"}-${found.unit || sv.site}-ONR`,
            clientName: found.client_name || "Client",
            unit: found.unit || found.site_name || sv.site,
            shift: found.shift || "Night Shift",
            visitDate: found.visit_date || "14/07/26",
            officer: found.officer || activeReport.officer.officer,
            company_id: found.company_id ?? activeReport.officer.company_id,
            companyName: found.company_name ?? activeReport.officer.company_name,
            isEagle: found.is_eagle ?? activeReport.officer.is_eagle,
            is_eagle: found.is_eagle ?? activeReport.officer.is_eagle,
            startTime: found.start_time || sv.checkIn || "—",
            endTime: found.end_time || sv.checkOut || "—",
            gps: found.gps || "—",
            photos: found.photos || [],
            guards: found.guards || [],
            checklist: found.checklist || [],
            lectureDetails: found.lecture_details,
            randomChecking: found.random_checking,
            suggestions: found.suggestions,
          },
        };
      }
    }

    if (purposeLower.includes("day")) {
      const found =
        activeReport.day_reports.find(
          (d) =>
            (sv.reportOid && String(d.id) === String(sv.reportOid)) ||
            (d.site_name || d.unit || "").toLowerCase().trim() === siteNameLower
        ) || activeReport.day_reports[0];

      if (found) {
        return {
          type: "day",
          data: {
            ...found,
            id: found.id || `DV-${sv.id}`,
            formattedReportId:
              found.formatted_report_id ||
              `0${sv.id}-${found.client_name || "Client"}-${found.unit || sv.site}-ODV`,
            clientName: found.client_name || "Client",
            unit: found.unit || found.site_name || sv.site,
            shift: found.shift || "Day Shift",
            visitDate: found.visit_date || "14/07/26",
            officer: found.officer || activeReport.officer.officer,
            company_id: found.company_id ?? activeReport.officer.company_id,
            companyName: found.company_name ?? activeReport.officer.company_name,
            isEagle: found.is_eagle ?? activeReport.officer.is_eagle,
            is_eagle: found.is_eagle ?? activeReport.officer.is_eagle,
            startTime: found.start_time || sv.checkIn || "—",
            endTime: found.end_time || sv.checkOut || "—",
            gps: found.gps || "—",
            photos: found.photos || [],
            guards: found.guards || [],
            checklist: found.checklist || [],
            suggestions: found.suggestions,
            customerFeedback: found.overall_remarks || found.remarks,
          },
        };
      }
    }

    // General Report
    const foundGen =
      activeReport.general_reports.find(
        (g) =>
          (sv.reportOid && String(g.id) === String(sv.reportOid)) ||
          (g.site_name || "").toLowerCase().trim() === siteNameLower
      ) || activeReport.general_reports[0];

    if (foundGen) {
      return {
        type: "general",
        data: {
          ...foundGen,
          id: foundGen.id || `GV-${sv.id}`,
          formattedReportId:
            foundGen.formatted_report_id ||
            `0${sv.id}-${foundGen.client_name || "Client"}-${foundGen.site_name || sv.site}-OGV`,
          clientName: foundGen.client_name || "Client",
          siteName: foundGen.site_name || sv.site,
          visitDate: foundGen.visit_date || "14/07/26",
          officer: foundGen.officer || activeReport.officer.officer,
          company_id: foundGen.company_id ?? activeReport.officer.company_id,
          companyName: foundGen.company_name ?? activeReport.officer.company_name,
          isEagle: foundGen.is_eagle ?? activeReport.officer.is_eagle,
          is_eagle: foundGen.is_eagle ?? activeReport.officer.is_eagle,
          startTime: foundGen.start_time || sv.checkIn || "—",
          endTime: foundGen.end_time || sv.checkOut || "—",
          personVisited: foundGen.personVisited || "N/A",
          reasonOfVisit: foundGen.reasonOfVisit || "Routine Inspection",
          remark: foundGen.remark || "No remarks recorded.",
          photos: foundGen.photos || [],
        },
      };
    }

    return null;
  };

  // 1. Fetch branches, dashboard data, and role-authorized sites on mount
  useEffect(() => {
    getBranches()
      .then((data) => setBranches(data || []))
      .catch((err) => console.error("Failed to load branches for Reports page:", err));

    getDashboardData()
      .then((data) => setDashboardData(data))
      .catch((err) => console.error("Failed to load dashboard metrics for Reports page:", err));

    getSites()
      .then((sites) => setAuthorizedSites(sites))
      .catch((err) => console.error("Failed to load authorized sites for Reports page:", err));
  }, []);

  // Fetch all branch officers, submitted reports, and authorized sites whenever selectedBranch changes
  useEffect(() => {
    setLoadingOfficers(true);
    setOfficersError(null);

    const bOid = selectedBranch !== "all" ? Number(selectedBranch) : null;

    Promise.allSettled([
      getOfficersWithReports(bOid),
      getOfficers(bOid),
      getSites(bOid),
    ]).then(([reportsRes, officersRes, sitesRes]) => {
      if (reportsRes.status === "fulfilled") {
        setOfficers(reportsRes.value || []);
      } else {
        console.error("Failed to load officers with reports list:", reportsRes.reason);
      }

      if (officersRes.status === "fulfilled") {
        setAllBranchOfficers(officersRes.value || []);
      } else {
        console.error("Failed to load all branch officers:", officersRes.reason);
      }

      if (sitesRes.status === "fulfilled") {
        setAuthorizedSites(sitesRes.value || []);
      } else {
        console.error("Failed to load authorized sites:", sitesRes.reason);
      }

      setLoadingOfficers(false);
    });
  }, [selectedBranch]);

  // Fetch visit plans when Planned Visits tab is opened
  useEffect(() => {
    if (activeReportTab === "planned" && plansList.length === 0) {
      setLoadingPlans(true);
      setPlansError(null);
      listPlans()
        .then((data) => {
          setPlansList(data);
          setLoadingPlans(false);
        })
        .catch((err: any) => {
          console.error("Failed to load plans list:", err);
          setPlansError(err.message || "Failed to load visit plans.");
          setLoadingPlans(false);
        });
    }
  }, [activeReportTab, plansList.length]);

  const filteredPlans = useMemo(() => {
    // Only published plans where visits have been completed and reports filed (visits_done > 0)
    let list = plansList.filter(
      (p) => p.status === "PUBLISHED" && (p.visits_done ?? 0) > 0
    );
    if (plansTypeFilter !== "ALL") {
      list = list.filter((p) => p.planning_type === plansTypeFilter);
    }
    if (plansSearch.trim()) {
      const q = plansSearch.toLowerCase().trim();
      list = list.filter(
        (p) =>
          (p.plan_code && p.plan_code.toLowerCase().includes(q)) ||
          (p.field_officer_name && p.field_officer_name.toLowerCase().includes(q))
      );
    }
    return list;
  }, [plansList, plansTypeFilter, plansSearch]);

  // 2. Fetch active report whenever filterOfficer or expandedOfficerId/expandedDate changes
  const targetEmployeeOid = useMemo(() => {
    if (expandedOfficerId) return expandedOfficerId;
    if (filterOfficer !== "all") return Number(filterOfficer);
    return null;
  }, [expandedOfficerId, filterOfficer]);

  const targetDate = useMemo(() => {
    if (expandedDate) return expandedDate;
    return undefined;
  }, [expandedDate]);

  useEffect(() => {
    if (!targetEmployeeOid || isNaN(targetEmployeeOid) || targetEmployeeOid <= 0) {
      setActiveReport(null);
      return;
    }

    setLoadingReport(true);
    setReportError(null);

    let fromDate: string | undefined = targetDate;
    let toDate: string | undefined = targetDate;

    if (!targetDate && filterDateType === "custom") {
      fromDate = customFrom || undefined;
      toDate = customTo || undefined;
    }

    getCombinedReport(targetEmployeeOid, fromDate, toDate)
      .then((data) => {
        setActiveReport(data);
        setLoadingReport(false);
      })
      .catch((err: any) => {
        console.error(`Failed to load report for officer ${targetEmployeeOid}:`, err);
        setReportError(err.message || "Failed to load report.");
        setLoadingReport(false);
      });
  }, [targetEmployeeOid, targetDate, filterDateType, customFrom, customTo]);

  // Unique officers list for dropdown filter and summary count:
  // Combines all active officers in the branch with officers who have submitted reports
  const uniqueOfficers = useMemo(() => {
    const map = new Map<number, OfficerListItem>();
    allBranchOfficers.forEach((o) => {
      if (o.employee_oid && !map.has(o.employee_oid)) {
        map.set(o.employee_oid, o);
      }
    });
    officers.forEach((o) => {
      if (o.employee_oid && !map.has(o.employee_oid)) {
        map.set(o.employee_oid, o);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.officer.localeCompare(b.officer));
  }, [allBranchOfficers, officers]);

  // Derived Summary Counts supporting Weekly/Monthly toggle & Site filter
  const summaryMetrics = useMemo(() => {
    const summary = dashboardData?.summary;

    const planned = kpiPeriod === "weekly"
      ? (summary?.plannedVisitsWeekly ?? summary?.plannedVisits ?? activeReport?.summary.planned_visits ?? 0)
      : (summary?.plannedVisitsMonthly ?? summary?.plannedVisits ?? activeReport?.summary.planned_visits ?? 0);

    const completed = kpiPeriod === "weekly"
      ? (summary?.completedVisitsWeekly ?? summary?.completedVisitsToday ?? activeReport?.summary.completed_visits ?? 0)
      : (summary?.completedVisitsMonthly ?? summary?.completedVisitsToday ?? activeReport?.summary.completed_visits ?? 0);

    // Calculate sites covered count
    let sitesCovered = activeReport?.summary.total_sites_covered ?? 0;
    if (!activeReport) {
      const kpiSites = kpiPeriod === "weekly"
        ? summary?.sitesCoveredWeekly
        : summary?.sitesCoveredMonthly;

      if (typeof kpiSites === "number" && kpiSites > 0) {
        sitesCovered = kpiSites;
      } else {
        // Fallback: calculate from officer visit reports for the selected period
        const coveredSet = new Set<string>();
        const now = new Date();
        const startPeriod = new Date(now);
        if (kpiPeriod === "weekly") {
          const day = now.getDay() || 7;
          startPeriod.setDate(now.getDate() - day + 1);
          startPeriod.setHours(0, 0, 0, 0);
        } else {
          startPeriod.setDate(1);
          startPeriod.setHours(0, 0, 0, 0);
        }

        officers.forEach((o) => {
          if (!o.last_visit_date) return;
          const vDate = new Date(o.last_visit_date);
          if (vDate >= startPeriod && vDate <= now) {
            o.sites?.forEach((s) => {
              if (s) coveredSet.add(s.trim());
            });
          }
        });

        if (dashboardData) {
          dashboardData.officers.forEach((o) => {
            o.visits.forEach((v) => {
              if ((v.status || "").toLowerCase() === "completed" && v.site_name) {
                coveredSet.add(v.site_name.trim());
              }
            });
          });
        }

        sitesCovered = coveredSet.size;
      }
    }

    // Dynamic adjustment when filterSite is active
    if (filterSite !== "all") {
      const targetSite = filterSite.toLowerCase().trim();
      if (activeReport) {
        const hasSiteVisit = activeReport.site_visits.some(
          (sv) => (sv.site_name || "").toLowerCase().trim() === targetSite
        );
        sitesCovered = hasSiteVisit ? 1 : 0;
      } else {
        const hasCoveredSite = officers.some((o) => {
          const officerSites = o.sites || [];
          return officerSites.some((s) => s.toLowerCase().trim() === targetSite);
        }) || (dashboardData?.officers.some((o) =>
          o.visits.some(
            (v) => (v.site_name || "").toLowerCase().trim() === targetSite && (v.status || "").toLowerCase() === "completed"
          )
        ) ?? false);
        sitesCovered = hasCoveredSite ? 1 : 0;
      }
    }

    return {
      plannedVisits: planned,
      completedVisits: completed,
      totalSitesCovered: sitesCovered,
      fieldOfficersCount: uniqueOfficers.length,
    };
  }, [kpiPeriod, dashboardData, activeReport, filterSite, uniqueOfficers, officers]);

  // Available unique sites across authorized sites, all officers & active reports
  const uniqueSites = useMemo(() => {
    const sitesSet = new Set<string>();
    authorizedSites.forEach((s) => {
      if (s.name) sitesSet.add(s.name);
    });
    allBranchOfficers.forEach((o) => {
      o.sites?.forEach((sName) => {
        if (sName) sitesSet.add(sName);
      });
    });
    officers.forEach((o) => {
      o.sites?.forEach((sName) => {
        if (sName) sitesSet.add(sName);
      });
    });
    if (dashboardData) {
      dashboardData.officers.forEach((o) => {
        o.visits.forEach((v) => {
          if (v.site_name) sitesSet.add(v.site_name);
        });
      });
    }
    if (activeReport) {
      activeReport.site_visits.forEach((sv) => {
        if (sv.site_name) sitesSet.add(sv.site_name);
      });
    }
    return Array.from(sitesSet).sort();
  }, [authorizedSites, allBranchOfficers, officers, dashboardData, activeReport]);

  const formatToDDMMYYYY = (val?: string | null) => {
    if (!val || val === "—") return "—";
    if (val.includes("/")) return val;
    if (val.includes("-")) {
      const parts = val.split("-");
      if (parts.length === 3 && parts[0].length === 4) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
    }
    return val;
  };

  const isDateInRange = (dateStr?: string | null) => {
    if (!dateStr || dateStr === "—") return filterDateType === "all";
    if (filterDateType === "all") return true;

    let d: Date | null = null;
    if (dateStr.includes("-")) {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        } else if (parts[2].length === 4) {
          d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        }
      }
    } else if (dateStr.includes("/")) {
      const parts = dateStr.split("/");
      if (parts.length === 3) {
        if (parts[2].length === 4) {
          d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        } else if (parts[0].length === 4) {
          d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        }
      }
    }

    if (!d || isNaN(d.getTime())) return true;

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (filterDateType === "today") {
      return d.getTime() === today.getTime();
    }

    if (filterDateType === "yesterday") {
      const yest = new Date(today);
      yest.setDate(yest.getDate() - 1);
      return d.getTime() === yest.getTime();
    }

    if (filterDateType === "weekly") {
      const weekAgo = new Date(today);
      weekAgo.setDate(weekAgo.getDate() - 7);
      return d.getTime() >= weekAgo.getTime() && d.getTime() <= today.getTime() + 86400000;
    }

    if (filterDateType === "custom") {
      if (customFrom) {
        const fromD = new Date(customFrom);
        if (d < fromD) return false;
      }
      if (customTo) {
        const toD = new Date(customTo);
        toD.setHours(23, 59, 59, 999);
        if (d > toD) return false;
      }
      return true;
    }

    return true;
  };

  // Filtered Roster Items (Only officers with submitted reports)
  const rosterItems = useMemo(() => {
    let filtered = officers.filter((o) => (o.total_reports ?? 0) > 0);

    if (filtered.length === 0) return [];

    // 1. Officer Filter
    if (filterOfficer !== "all") {
      filtered = filtered.filter((o) => String(o.employee_oid) === filterOfficer);
    }

    // 1b. Officer Name/Code Search
    if (searchOfficer.trim()) {
      const q = searchOfficer.trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.officer.toLowerCase().includes(q) ||
          (o.emp_code && o.emp_code.toLowerCase().includes(q))
      );
    }

    // 2. Date Filter
    filtered = filtered.filter((o) => {
      const isSelected = activeReport?.officer.employee_oid === o.employee_oid;
      const reportDate = isSelected && activeReport?.site_visits[0]?.visit_date
        ? activeReport.site_visits[0].visit_date
        : o.last_visit_date;
      return isDateInRange(reportDate);
    });

    // 3. Site Filter (role-authorized site scope)
    if (filterSite !== "all") {
      const targetSite = filterSite.toLowerCase().trim();
      filtered = filtered.filter((o) => {
        const officerSites = o.sites || [];
        if (officerSites.length > 0) {
          if (officerSites.some(
            (sName) => sName.toLowerCase().trim() === targetSite
          )) return true;
        }
        if (o.visits && o.visits.length > 0) {
          if (o.visits.some(
            (v: any) => (v.site_name || v.site || "").toLowerCase().trim() === targetSite
          )) return true;
        }
        const isSelected = activeReport?.officer.employee_oid === o.employee_oid;
        if (isSelected && activeReport) {
          return activeReport.site_visits.some(
            (sv) => (sv.site_name || "").toLowerCase().trim() === targetSite
          );
        }
        return false;
      });
    }

    // 4. Sort newest-first (latest report on top)
    filtered.sort((a, b) => {
      const dateA = a.last_visit_date ? new Date(a.last_visit_date).getTime() : 0;
      const dateB = b.last_visit_date ? new Date(b.last_visit_date).getTime() : 0;
      return dateB - dateA;
    });

    return filtered.map((o) => {
      const isSelected = activeReport?.officer.employee_oid === o.employee_oid;
      const summary = isSelected ? activeReport.summary : null;
      const visits = isSelected ? activeReport.site_visits : [];

      const done = summary ? summary.completed_visits : (o.visits_done ?? o.total_reports ?? 0);
      const punchIn = isSelected ? activeReport?.officer.punch_in || o.punch_in || "—" : o.punch_in || "—";
      const punchOut = isSelected ? activeReport?.officer.punch_out || o.punch_out || "—" : o.punch_out || "—";
      const hours = isSelected && activeReport?.officer.hours_worked ? `${activeReport.officer.hours_worked} hrs` : (o.hours_worked || "—");

      const rawDate = isSelected && activeReport?.site_visits[0]?.visit_date
        ? activeReport.site_visits[0].visit_date
        : o.last_visit_date;

      const formattedDate = formatToDDMMYYYY(rawDate);

      return {
        key: `${o.employee_oid}_${o.last_visit_date}`,
        employee_oid: o.employee_oid,
        officer: o.officer,
        empCode: o.emp_code || `EMP${o.employee_oid}`,
        punchIn,
        punchOut,
        sitesCount: `${o.total_sites || o.visits?.length || 0} Sites`,
        done,
        hours,
        rawDate: o.last_visit_date,
        date: formattedDate,
        visits: o.visits || [],
      };
    });
  }, [officers, filterOfficer, searchOfficer, filterSite, filterDateType, customFrom, customTo, activeReport]);

  // Pagination State for Roster Table
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterOfficer, searchOfficer, filterSite, filterDateType, customFrom, customTo]);

  const isFiltered = Boolean(
    searchOfficer.trim() !== "" ||
    (branches.length > 1 && selectedBranch !== "all") ||
    filterOfficer !== "all" ||
    filterSite !== "all" ||
    filterDateType !== "all" ||
    customFrom !== "" ||
    customTo !== ""
  );

  const handleClearFilters = () => {
    setSearchOfficer("");
    setSelectedBranch("all");
    setFilterOfficer("all");
    setFilterSite("all");
    setFilterDateType("all");
    setCustomFrom("");
    setCustomTo("");
  };

  // Computed Pagination Values for Roster
  const totalRosterItems = rosterItems.length;
  const totalRosterPages = Math.max(1, Math.ceil(totalRosterItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalRosterPages);

  const paginatedRosterItems = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return rosterItems.slice(start, start + pageSize);
  }, [rosterItems, safeCurrentPage, pageSize]);

  const getPaginationNumbers = (current: number, total: number): (number | string)[] => {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    if (current <= 4) {
      return [1, 2, 3, 4, 5, "...", total];
    }
    if (current >= total - 3) {
      return [1, "...", total - 4, total - 3, total - 2, total - 1, total];
    }
    return [1, "...", current - 1, current, current + 1, "...", total];
  };

  // Filtered Site Visits list for Stage 2
  const activeVisitsList = useMemo(() => {
    if (!activeReport) return [];
    return activeReport.site_visits.map((sv) => ({
      id: sv.serial_no,
      officerId: activeReport.officer.employee_oid,
      officer: activeReport.officer.officer,
      empCode: activeReport.officer.emp_code || `EMP${activeReport.officer.employee_oid}`,
      site: sv.site_name && sv.site_name !== "Unknown Site" ? sv.site_name : (sv.is_new_client || sv.custom_visit_id ? "New Client Visit" : (sv.site_id ? `Site #${sv.site_id}` : "Site Visit")),
      checkIn: sv.check_in || "—",
      checkOut: sv.check_out || "—",
      duration: "00:40",
      distance: 2.5,
      status: (sv.status || "Completed").toLowerCase(),
      purpose: sv.is_new_client ? "New Client Inspection" : (sv.visit_type?.toLowerCase().includes("inspection") ? sv.visit_type : `${sv.visit_type} Inspection`),
      isNewClient: Boolean(sv.is_new_client || sv.custom_visit_id || !sv.site_id),
      customVisitId: sv.custom_visit_id,
      clientName: sv.client_name,
      siteId: sv.site_id,
      reportOid: sv.report_oid,
    }));
  }, [activeReport]);

  if (selectedSiteVisit) {
    return (
      <SingleSiteReportView
        siteVisit={selectedSiteVisit}
        activeReport={activeReport}
        onBack={() => setSelectedSiteVisit(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Sub-Tabs Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
          <p className="text-sm text-muted-foreground">All scheduled site visits and consolidated officer reports</p>
        </div>

        {/* Sub-tabs switcher */}
        <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-200/80 dark:bg-slate-900 p-1 text-xs font-semibold shadow-inner gap-1.5">
          <button
            onClick={() => setActiveReportTab("daily")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition-all ${
              activeReportTab === "daily"
                ? "bg-blue-600 text-white font-bold shadow-sm"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold shadow-xs border border-slate-300/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            <CalendarDays className={`h-3.5 w-3.5 ${activeReportTab === "daily" ? "text-white" : "text-slate-500"}`} />
            Daily & Filtered Reports
          </button>
          <button
            onClick={() => setActiveReportTab("planned")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition-all ${
              activeReportTab === "planned"
                ? "bg-blue-600 text-white font-bold shadow-sm"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold shadow-xs border border-slate-300/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            <BookmarkCheck className={`h-3.5 w-3.5 ${activeReportTab === "planned" ? "text-white" : "text-slate-500"}`} />
            Planned Visits Reports
          </button>
          <button
            onClick={() => setActiveReportTab("tours")}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg transition-all ${
              activeReportTab === "tours"
                ? "bg-blue-600 text-white font-bold shadow-sm"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold shadow-xs border border-slate-300/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            <Compass className={`h-3.5 w-3.5 ${activeReportTab === "tours" ? "text-white" : "text-slate-500"}`} />
            Dynamic Site Tours
          </button>
        </div>
      </div>

      {/* Tab 1: Daily / Filtered Reports */}
      {activeReportTab === "daily" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Summary KPI Cards Section with Weekly/Monthly Toggle */}
          <div className="space-y-2.5">
        <div className="flex items-center justify-start gap-3 px-0.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Visits Target:</span>
          <div className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 text-xs font-medium shadow-sm">
            <button
              onClick={() => setKpiPeriod("weekly")}
              className={`px-3 py-1 rounded-md transition-all ${
                kpiPeriod === "weekly"
                  ? "bg-blue-600 text-white font-bold shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Weekly
            </button>
            <button
              onClick={() => setKpiPeriod("monthly")}
              className={`px-3 py-1 rounded-md transition-all ${
                kpiPeriod === "monthly"
                  ? "bg-blue-600 text-white font-bold shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Monthly
            </button>
          </div>
        </div>

        {/* Summary cards grid */}
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 min-w-0 max-w-full">
          {[
            {
              label: "Planned Visits",
              value: loadingReport ? "..." : summaryMetrics.plannedVisits,
              color: "kpi-card-blue",
              icon: CalendarDays,
              detail: `Scheduled for ${kpiPeriod === "weekly" ? "present week" : "current month"}`,
              iconColor: "text-blue-500",
              iconBg: "bg-blue-500/10",
            },
            {
              label: "Completed Visits",
              value: loadingReport ? "..." : summaryMetrics.completedVisits,
              color: "kpi-card-green",
              icon: CheckCircle2,
              detail: `Completed ${kpiPeriod === "weekly" ? "present week" : "current month"}`,
              iconColor: "text-emerald-500",
              iconBg: "bg-emerald-500/10",
            },
            {
              label: "Sites Covered",
              value: loadingReport ? "..." : summaryMetrics.totalSitesCovered,
              color: "kpi-card-purple",
              icon: Building2,
              detail: filterSite !== "all" ? `Filtered for ${filterSite}` : `Sites covered ${kpiPeriod === "weekly" ? "present week" : "current month"}`,
              iconColor: "text-purple-500",
              iconBg: "bg-purple-500/10",
            },
            {
              label: "Field Officers Count",
              value: loadingOfficers ? "..." : summaryMetrics.fieldOfficersCount,
              color: "kpi-card-amber",
              icon: Users,
              detail: "Active officers roster",
              iconColor: "text-amber-500",
              iconBg: "bg-amber-500/10",
            },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <Card key={c.label} className={`kpi-card ${c.color} border-border min-w-0 max-w-full overflow-hidden`}>
                <CardContent className="p-4 min-w-0">
                  <div className="flex items-center justify-between min-w-0 gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 truncate">{c.label}</p>
                      <p className="text-2xl font-extrabold font-mono-data mt-1 truncate">{c.value}</p>
                      <p className="text-[10px] text-muted-foreground/80 font-medium mt-1 truncate">{c.detail}</p>
                    </div>
                    <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${c.iconBg} ${c.iconColor} shrink-0 self-start mt-0.5`}>
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 max-w-full min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <Filter className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          
          {/* Officer Search Input */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
            <input
              type="text"
              placeholder="Search..."
              title="Search officer name or code"
              value={searchOfficer}
              onChange={(e) => setSearchOfficer(e.target.value)}
              className="pl-8 pr-2 h-7 w-32 sm:w-40 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Branch Filter (Only shown when user/manager handles multiple branches) */}
          {branches.length > 1 && (
            <Select 
              value={selectedBranch} 
              onValueChange={(val) => {
                setSelectedBranch(val);
                setFilterOfficer("all");
              }}
            >
              <SelectTrigger className="h-7 w-32 sm:w-36 text-xs border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Branches</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.oid} value={String(b.oid)}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select value={filterOfficer} onValueChange={setFilterOfficer}>
            <SelectTrigger className="h-7 w-36 sm:w-40 text-xs border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
              <SelectValue placeholder="Officer" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Officers</SelectItem>
              {uniqueOfficers.map((o) => (
                <SelectItem key={o.employee_oid} value={String(o.employee_oid)}>
                  {o.officer} ({o.emp_code || `EMP${o.employee_oid}`})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={filterSite} onValueChange={setFilterSite}>
            <SelectTrigger className="h-7 w-32 sm:w-36 text-xs border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
              <SelectValue placeholder="Site" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sites</SelectItem>
              {uniqueSites.map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={filterDateType} onValueChange={setFilterDateType}>
            <SelectTrigger className="h-7 w-28 sm:w-32 text-xs border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
              <SelectValue placeholder="Date" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Dates</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="yesterday">Yesterday</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="custom">Custom Range</SelectItem>
            </SelectContent>
          </Select>

          {filterDateType === "custom" && (
            <div className="flex items-center gap-1.5 animate-in fade-in zoom-in duration-200">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-7 px-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-foreground bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
                title="From Date"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-7 px-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-foreground bg-white dark:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
                title="To Date"
              />
            </div>
          )}

          {isFiltered && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 gap-1 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 border border-border/60 shrink-0 transition-colors"
              title="Clear all filters"
              onClick={handleClearFilters}
            >
              <X className="h-3 w-3" /> Clear
            </Button>
          )}
        </div>

        <span className="text-xs text-muted-foreground shrink-0 ml-auto sm:ml-0">
          {filterOfficer !== "all" 
            ? `${rosterItems.length} report${rosterItems.length !== 1 ? "s" : ""} for selected officer` 
            : `${rosterItems.length} report${rosterItems.length !== 1 ? "s" : ""} \u2022 ${uniqueOfficers.length} officer${uniqueOfficers.length !== 1 ? "s" : ""}`}
        </span>
      </div>

      {/* 3-Stage Tour Log View Switcher */}
      <div className="w-full mt-2">
        {/* Loading / Error Banner */}
        {loadingOfficers && (
          <div className="flex items-center justify-center p-8 bg-card border rounded-xl space-x-3">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span className="text-xs text-muted-foreground">Loading officers from backend...</span>
          </div>
        )}

        {officersError && (
          <div className="flex items-center justify-center p-6 bg-red-50 border border-red-200 rounded-xl space-x-2 text-red-600 text-xs font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{officersError}</span>
          </div>
        )}

        {/* Stage 1: Field Officers Daily Tour Roster Table */}
        {!loadingOfficers && !expandedOfficerId && (
          <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm animate-in fade-in duration-200 w-full max-w-full">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-sm table-fixed min-w-[620px]">
                <thead className="bg-muted/15 border-b border-border/80">
                  <tr className="border-b text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 text-left w-[32%]">Officer</th>
                    <th className="px-2 py-2 text-center w-[16%] whitespace-nowrap">Date</th>
                    <th className="px-2 py-2 text-center w-[14%] whitespace-nowrap">Visit Done</th>
                    <th className="px-2 py-2 text-center w-[16%] whitespace-nowrap">Hrs Worked</th>
                    <th className="px-2 py-2 text-center w-[22%] whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginatedRosterItems.map((r) => {
                    return (
                      <tr key={r.key} className="border-b last:border-0 hover:bg-muted/10 transition-colors">
                        {/* Officer name */}
                        <td className="px-3 py-2 text-left">
                          <div className="font-semibold text-xs text-foreground leading-tight truncate">{r.officer}</div>
                          <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">{r.empCode}</div>
                        </td>

                        {/* Date */}
                        <td className="px-2 py-2 text-center font-mono-data text-xs text-muted-foreground whitespace-nowrap">
                          {r.date}
                        </td>

                        {/* Visit Done count */}
                        <td className="px-2 py-2 text-center">
                          <span className="text-xs font-mono-data font-semibold text-muted-foreground">
                            {r.done}
                          </span>
                        </td>

                        {/* Hours */}
                        <td className="px-2 py-2 text-center font-mono-data text-xs font-medium whitespace-nowrap">{r.hours}</td>

                        {/* Action buttons - Side by Side */}
                        <td className="px-2 py-2 text-center">
                          <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-[10px] font-bold px-2.5 shadow-none hover:bg-muted/60"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedOfficerId(r.employee_oid);
                                setExpandedDate(r.rawDate || null);
                                setSelected(null);
                              }}
                            >
                              View Sites
                            </Button>
                            <Button
                              size="sm"
                              className="h-7 text-[10px] font-bold px-2.5 bg-blue-600 hover:bg-blue-700 text-white shadow-none"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/reports/combined/${r.employee_oid}?from_date=${r.rawDate}&to_date=${r.rawDate}`);
                              }}
                            >
                              Generate Report
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {rosterItems.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-muted-foreground text-xs bg-muted/5 font-medium">
                        {filterOfficer !== "all"
                          ? "No submitted reports found for this officer matching filters."
                          : "No submitted reports found matching filters."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls Footer */}
            {!loadingOfficers && rosterItems.length > 0 && (
              <div className="border-t border-border/60 bg-card/60 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                {/* Left: Summary info & Page size selector */}
                <div className="flex flex-wrap items-center gap-3 text-muted-foreground w-full sm:w-auto justify-between sm:justify-start">
                  <span>
                    Showing <span className="font-bold text-foreground font-mono-data">{(safeCurrentPage - 1) * pageSize + 1}</span> to{" "}
                    <span className="font-bold text-foreground font-mono-data">{Math.min(safeCurrentPage * pageSize, totalRosterItems)}</span> of{" "}
                    <span className="font-bold text-primary font-mono-data">{totalRosterItems}</span> records
                  </span>

                  <div className="flex items-center gap-1.5 ml-0 sm:ml-2">
                    <span className="text-[11px] text-muted-foreground">Per page:</span>
                    <Select
                      value={String(pageSize)}
                      onValueChange={(val) => {
                        setPageSize(Number(val));
                        setCurrentPage(1);
                      }}
                    >
                      <SelectTrigger className="h-7 w-[68px] text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 shadow-sm px-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="20">20</SelectItem>
                        <SelectItem value="50">50</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Right: Page Indicator and Buttons */}
                <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end">
                  {/* Current page indicator pill */}
                  <span className="text-xs font-medium text-muted-foreground px-2.5 py-1 bg-muted/60 rounded-md border border-border/40 whitespace-nowrap">
                    Page <strong className="text-primary font-mono-data">{safeCurrentPage}</strong> of{" "}
                    <strong className="text-foreground font-mono-data">{totalRosterPages}</strong>
                  </span>

                  {/* Navigation Buttons */}
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 text-xs border-slate-300 dark:border-slate-700"
                      disabled={safeCurrentPage === 1}
                      onClick={() => setCurrentPage(1)}
                      title="First Page"
                    >
                      <ChevronsLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 text-xs border-slate-300 dark:border-slate-700"
                      disabled={safeCurrentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      title="Previous Page"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>

                    {/* Page Numbers */}
                    <div className="hidden md:flex items-center gap-1">
                      {getPaginationNumbers(safeCurrentPage, totalRosterPages).map((pNum, idx) => {
                        if (pNum === "...") {
                          return (
                            <span key={`ellipsis-${idx}`} className="px-1 text-muted-foreground text-xs">
                              ...
                            </span>
                          );
                        }
                        const isCurrent = pNum === safeCurrentPage;
                        return (
                          <Button
                            key={`page-${pNum}`}
                            variant={isCurrent ? "default" : "outline"}
                            size="icon"
                            className={`h-7 w-7 text-xs font-mono-data ${
                              isCurrent
                                ? "bg-primary text-primary-foreground font-bold shadow-xs"
                                : "border-slate-300 dark:border-slate-700 hover:bg-muted/80"
                            }`}
                            onClick={() => setCurrentPage(Number(pNum))}
                          >
                            {pNum}
                          </Button>
                        );
                      })}
                    </div>

                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 text-xs border-slate-300 dark:border-slate-700"
                      disabled={safeCurrentPage === totalRosterPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalRosterPages, p + 1))}
                      title="Next Page"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 text-xs border-slate-300 dark:border-slate-700"
                      disabled={safeCurrentPage === totalRosterPages}
                      onClick={() => setCurrentPage(totalRosterPages)}
                      title="Last Page"
                    >
                      <ChevronsRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Stage 2: Selected Officer's Assigned Site Schedule */}
        {expandedOfficerId && !selected && (() => {
          const officerObj = uniqueOfficers.find((o) => o.employee_oid === expandedOfficerId) || (activeReport?.officer.employee_oid === expandedOfficerId ? ({
            employee_oid: activeReport.officer.employee_oid,
            officer: activeReport.officer.officer,
            emp_code: activeReport.officer.emp_code,
            company_name: activeReport.officer.company_name,
            company_short_name: activeReport.officer.company_short_name,
            company_logo_url: activeReport.officer.company_logo_url,
            is_eagle: activeReport.officer.is_eagle,
          } as OfficerListItem) : null);
          if (!officerObj) return null;

          return (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Back navigation header */}
              <div className="flex items-center justify-between pb-2 border-b">
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-xs font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-sm"
                  onClick={() => {
                    setExpandedOfficerId(null);
                    setExpandedDate(null);
                  }}
                >
                  ← Back
                </Button>
                <div className="text-xs font-medium text-muted-foreground">
                  Officer: <span className="font-extrabold text-foreground">{officerObj.officer}</span> ({officerObj.emp_code || `EMP${officerObj.employee_oid}`})
                </div>
              </div>

              {loadingReport && (
                <div className="flex items-center justify-center p-8 bg-card border rounded-xl space-x-3">
                  <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                  <span className="text-xs text-muted-foreground">Loading site visits...</span>
                </div>
              )}

              {!loadingReport && activeVisitsList.length === 0 && (
                <div className="p-8 text-center bg-card border rounded-xl text-xs text-muted-foreground">
                  No site visits found for this officer.
                </div>
              )}

              {/* Timeline slots */}
              {!loadingReport && activeVisitsList.length > 0 && (
                <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm divide-y w-full max-w-full">
                  {activeVisitsList.map((v) => {
                    return (
                      <div
                        key={v.id}
                        onClick={() => setSelectedSiteVisit(v)}
                        className="p-4 flex flex-wrap justify-between items-center gap-3 cursor-pointer transition-all hover:bg-muted/15"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-[10px] flex-wrap">
                            <span className="font-mono-data font-bold text-muted-foreground">{v.checkIn || "Scheduled"}</span>
                            <span className="h-1.5 w-1.5 rounded-full bg-border" />
                            <span className="font-medium text-muted-foreground uppercase tracking-wider">{v.purpose}</span>
                            {v.isNewClient && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-300 dark:border-purple-800 uppercase tracking-wide">
                                ★ New Client Visit
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <div className="font-extrabold text-sm text-foreground">{v.site}</div>
                            {v.clientName && (
                              <span className="text-xs text-muted-foreground font-semibold">({v.clientName})</span>
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            Duration: <span className="font-mono-data font-semibold text-foreground">{v.duration}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 ml-auto">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[10px] font-bold gap-1 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedSiteVisit(v);
                            }}
                          >
                            View Report <ChevronRight className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Stage 3: Detailed Visit Inspection Modal */}
        <VisitDetailModal
          visit={selected}
          siteVisits={activeReport?.site_visits}
          open={!!selected}
          onClose={() => setSelected(null)}
        />
      </div>
    </div>
  )}

  {/* Tab 2: Planned Visits Reports View */}
  {activeReportTab === "planned" && (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Quick Filter & Search on the left */}
      <div className="flex items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
          <input
            type="text"
            placeholder="Search plan or officer..."
            value={plansSearch}
            onChange={(e) => setPlansSearch(e.target.value)}
            className="pl-8 pr-2 h-7 w-48 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <Select value={plansTypeFilter} onValueChange={setPlansTypeFilter}>
          <SelectTrigger className="h-7 w-32 text-xs border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Types</SelectItem>
            <SelectItem value="WEEKLY">Weekly Plans</SelectItem>
            <SelectItem value="MONTHLY">Monthly Plans</SelectItem>
            <SelectItem value="SINGLE">Single Day</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loadingPlans && (
        <div className="flex items-center justify-center p-12 bg-card border rounded-xl space-x-3">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <span className="text-xs text-muted-foreground">Loading planned visit schedules...</span>
        </div>
      )}

      {plansError && (
        <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{plansError}</span>
        </div>
      )}

      {!loadingPlans && filteredPlans.length === 0 && (
        <div className="p-12 text-center bg-card border rounded-xl space-y-2">
          <BookmarkCheck className="h-8 w-8 text-muted-foreground/40 mx-auto" />
          <p className="text-sm font-semibold text-foreground">No completed planned visits found</p>
          <p className="text-xs text-muted-foreground">Only published plans with filed visit reports are displayed here.</p>
        </div>
      )}

      {!loadingPlans && filteredPlans.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm w-full max-w-full">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-sm table-fixed min-w-[700px]">
            <thead className="bg-muted/15 border-b border-border/80">
              <tr className="border-b text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-3 py-2 text-left w-[20%]">Plan Code & Type</th>
                <th className="px-3 py-2 text-left w-[22%]">Field Officer</th>
                <th className="px-3 py-2 text-left w-[24%]">Planned Period</th>
                <th className="px-2 py-2 text-center w-[12%] whitespace-nowrap">Progress / Done</th>
                <th className="px-3 py-2 text-center w-[22%] whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredPlans.map((p) => {
                const periodStr =
                  p.planning_type === "WEEKLY"
                    ? `${p.week_start_date || "—"} to ${p.week_end_date || "—"}`
                    : p.planning_type === "MONTHLY"
                    ? `${MONTH_NAMES[(p.planning_month || 1) - 1]} ${p.planning_year}`
                    : p.visit_date || "Single Date";

                return (
                  <tr key={p.oid} className="border-b last:border-0 hover:bg-muted/10 transition-colors">
                    <td className="px-3 py-2 text-left">
                      <div className="font-bold text-sm text-foreground flex items-center gap-2">
                        <span className="font-mono text-primary font-extrabold">{p.plan_code}</span>
                        <Badge
                          className={`text-[9px] font-bold border-0 px-2 py-0.5 capitalize ${
                            p.planning_type === "WEEKLY"
                              ? "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                              : p.planning_type === "MONTHLY"
                              ? "bg-purple-500/15 text-purple-600 dark:text-purple-400"
                              : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {p.planning_type}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 font-medium">
                        {p.total_sites} Sites Assigned
                      </div>
                    </td>

                    <td className="px-3 py-2 text-left">
                      <div className="font-semibold text-xs text-foreground truncate">
                        {p.field_officer_name || `Officer #${p.employee_oid}`}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                        EMP{p.employee_oid}
                      </div>
                    </td>

                    <td className="px-3 py-2 text-left font-mono-data text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                        <CalendarDays className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">{periodStr}</span>
                      </div>
                    </td>

                    <td className="px-2 py-2 text-center font-mono-data font-bold text-xs text-foreground whitespace-nowrap">
                      {p.visits_done} / {p.total_visits}
                    </td>

                    <td className="px-3 py-2 text-center">
                      <Button
                        size="sm"
                        className="h-6 text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none px-2.5 py-0.5 whitespace-nowrap rounded-md inline-flex items-center"
                        onClick={() => {
                          navigate(`/reports/combined/${p.employee_oid}?plan_oid=${p.oid}`);
                        }}
                      >
                        Combined Report
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </div>
  )}

      {/* Tab 3: Dynamic Site Tour Reports */}
      {activeReportTab === 'tours' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <TourExecutionReports />
        </div>
      )}
    </div>
  );
}
