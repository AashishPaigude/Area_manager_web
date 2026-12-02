import React, { useState, useEffect, useMemo } from "react";

import { useNavigate } from "react-router-dom";
import { resolveMediaUrl } from "@/lib/media";

import {

  Compass,

  Calendar,

  Clock,

  MapPin,

  QrCode,

  Shield,

  ShieldAlert,

  CheckCircle2,

  AlertTriangle,

  XCircle,

  Camera,

  MessageSquare,

  Search,

  Filter,

  RefreshCw,

  Eye,

  Loader2,

  Building2,

  Users,

  FileText,

  ChevronRight,

  ExternalLink,

  Layers,

  Check,

  X

} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Badge } from "@/components/ui/badge";

import { Label } from "@/components/ui/label";

import {

  Select,

  SelectContent,

  SelectItem,

  SelectTrigger,

  SelectValue,

} from "@/components/ui/select";

import {

  Dialog,

  DialogContent,

  DialogDescription,

  DialogHeader,

  DialogTitle,

} from "@/components/ui/dialog";

import { toast } from "sonner";

import { cn } from "@/lib/utils";

import { getStoredUserIdentity } from "@/lib/auth";

import { getBranches, getSites, Branch, SiteItem } from "@/services/visitService";

import { getOfficers, OfficerListItem } from "@/services/reportService";

import {

  tourService,

  ExecutionReportSummary,

  ExecutionReportDetails,

  Tour

} from "@/services/tourService";

export function TourExecutionReports() {

  const currentUser = getStoredUserIdentity();
  const navigate = useNavigate();

  // Filters State

  const [branches, setBranches] = useState<Branch[]>([]);

  const [selectedBranchOid, setSelectedBranchOid] = useState<number | undefined>(

    currentUser?.branch_oid || undefined

  );

  const [sites, setSites] = useState<SiteItem[]>([]);

  const [selectedSiteOid, setSelectedSiteOid] = useState<number | undefined>(undefined);

  const [officers, setOfficers] = useState<OfficerListItem[]>([]);

  const [selectedOfficerOid, setSelectedOfficerOid] = useState<number | undefined>(undefined);

  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const [fromDate, setFromDate] = useState<string>("");

  const [toDate, setToDate] = useState<string>("");

  const [searchQuery, setSearchQuery] = useState<string>("");

  // Reports Data

  const [reports, setReports] = useState<ExecutionReportSummary[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Detail Modal State

  const [selectedVisitOid, setSelectedVisitOid] = useState<number | null>(null);

  const [reportDetails, setReportDetails] = useState<ExecutionReportDetails | null>(null);

  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);

  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  // =========================================================================

  // LOAD METADATA

  // =========================================================================

  useEffect(() => {

    loadBranches();

  }, []);

  useEffect(() => {

    if (selectedBranchOid) {

      loadSites(selectedBranchOid);

      loadOfficers(selectedBranchOid);

    }

    loadReports();

  }, [selectedBranchOid, selectedSiteOid, selectedOfficerOid, statusFilter, fromDate, toDate]);

  const loadBranches = async () => {

    try {

      const data = await getBranches();

      setBranches(data || []);

      if (!selectedBranchOid && data && data.length > 0) {

        setSelectedBranchOid(data[0].oid);

      }

    } catch (err) {

      console.error("Failed to load branches", err);

    }

  };

  const loadSites = async (bOid?: number) => {

    try {

      const data = await getSites(bOid || null);

      setSites(data || []);

    } catch (err) {

      console.error("Failed to load sites", err);

    }

  };

  const loadOfficers = async (bOid?: number) => {

    try {

      const data = await getOfficers(bOid || null);

      setOfficers(data || []);

    } catch (err) {

      console.error("Failed to load officers", err);

    }

  };

  const loadReports = async () => {

    setIsLoading(true);

    try {

      const data = await tourService.listExecutionReports({

        branch_oid: selectedBranchOid,

        site_oid: selectedSiteOid,

        officer_oid: selectedOfficerOid,

        status: statusFilter === "ALL" ? undefined : statusFilter,

        from_date: fromDate || undefined,

        to_date: toDate || undefined,

        limit: 100,

      });

      setReports(data || []);

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to load tour execution reports");

    } finally {

      setIsLoading(false);

    }

  };

  const handleOpenDetails = async (visitOid: number) => {

    setSelectedVisitOid(visitOid);

    setIsLoadingDetails(true);

    try {

      const details = await tourService.getExecutionReportDetails(visitOid);

      setReportDetails(details);

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to load audit report details");

      setSelectedVisitOid(null);

    } finally {

      setIsLoadingDetails(false);

    }

  };

  const getFullPhotoUrl = (url: string | null) => {

    if (!url) return "/vigilo_logo.png";

    return resolveMediaUrl(url);

  };

  // Filtered reports by search query

  const filteredReports = useMemo(() => {

    return reports.filter((r) => {

      const query = searchQuery.toLowerCase();

      const matchTour = (r.tour_name || `Tour #${r.tour_oid}`).toLowerCase().includes(query);

      const matchSite = (r.site_name || `Site #${r.site_oid}`).toLowerCase().includes(query);

      const matchOfficer = (r.officer_name || `Officer #${r.officer_oid}`).toLowerCase().includes(query);

      const matchUid = (r.visit_uid || "").toLowerCase().includes(query);

      return matchTour || matchSite || matchOfficer || matchUid;

    });

  }, [reports, searchQuery]);

  // Metrics

  const totalExecutions = reports.length;

  const completedExecutions = reports.filter((r) => r.status === "COMPLETED").length;

  const totalCheckpoints = reports.reduce((acc, r) => acc + (r.total_checkpoints_count || 0), 0);

  const totalVerified = reports.reduce((acc, r) => acc + (r.verified_checkpoints_count || 0), 0);

  const verificationRate = totalCheckpoints > 0 ? Math.round((totalVerified / totalCheckpoints) * 100) : 100;

  return (

    <div className="space-y-6">

      {/* Metrics Banner */}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 min-w-0 max-w-full">

        <Card className="kpi-card kpi-card-blue shadow-xs min-w-0 max-w-full overflow-hidden">

          <CardContent className="p-4">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground truncate">

                  Total Tours Executed

                </p>

                <p className="text-3xl font-black font-mono-data mt-1 text-foreground truncate">

                  {totalExecutions}

                </p>

                <p className="text-[10px] text-muted-foreground mt-0.5 truncate">Total tour routes logged</p>

              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-blue shrink-0">

                <Compass className="h-6 w-6" />

              </div>

            </div>

          </CardContent>

        </Card>

        <Card className="kpi-card kpi-card-green shadow-xs min-w-0 max-w-full overflow-hidden">

          <CardContent className="p-4">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground truncate">

                  Completed Tours

                </p>

                <p className="text-3xl font-black font-mono-data mt-1 text-emerald-600 dark:text-emerald-400 truncate">

                  {completedExecutions}

                </p>

                <p className="text-[10px] text-muted-foreground mt-0.5 truncate">Successfully verified & finished</p>

              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-green shrink-0">

                <CheckCircle2 className="h-6 w-6" />

              </div>

            </div>

          </CardContent>

        </Card>

        <Card className="kpi-card kpi-card-amber shadow-xs min-w-0 max-w-full overflow-hidden">

          <CardContent className="p-4">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground truncate">

                  Checkpoints Verified

                </p>

                <p className="text-3xl font-black font-mono-data mt-1 text-amber-600 dark:text-amber-400 truncate">

                  {totalVerified} <span className="text-sm font-semibold text-muted-foreground">/ {totalCheckpoints}</span>

                </p>

                <p className="text-[10px] text-muted-foreground mt-0.5 truncate">Verified at physical stops</p>

              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-amber shrink-0">

                <Layers className="h-6 w-6" />

              </div>

            </div>

          </CardContent>

        </Card>

        <Card className="kpi-card kpi-card-purple shadow-xs min-w-0 max-w-full overflow-hidden">

          <CardContent className="p-4">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground truncate">

                  Geofence Compliance

                </p>

                <p className="text-3xl font-black font-mono-data mt-1 text-purple-600 dark:text-purple-400 truncate">

                  {verificationRate}%

                </p>

                <p className="text-[10px] text-muted-foreground mt-0.5 truncate">GPS location accuracy</p>

              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-purple shrink-0">

                <Shield className="h-6 w-6" />

              </div>

            </div>

          </CardContent>

        </Card>

      </div>

      {/* Filter Bar */}

      <Card className="border border-border/80 shadow-sm bg-card/40 min-w-0 max-w-full">

        <CardContent className="p-4 space-y-3 min-w-0">

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 min-w-0 max-w-full">

            {/* Search */}

            <div className="lg:col-span-2 relative">

              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />

              <Input

                placeholder="Search tour, site, officer, UID..."

                value={searchQuery}

                onChange={(e) => setSearchQuery(e.target.value)}

                className="pl-9 h-9 text-xs"

              />

            </div>

            {/* Site Filter */}

            <div>

              <Select

                value={selectedSiteOid ? String(selectedSiteOid) : "ALL"}

                onValueChange={(val) => setSelectedSiteOid(val === "ALL" ? undefined : Number(val))}

              >

                <SelectTrigger className="h-9 text-xs">

                  <SelectValue placeholder="All Sites" />

                </SelectTrigger>

                <SelectContent>

                  <SelectItem value="ALL">All Client Sites</SelectItem>

                  {sites.map((s, sIdx) => (

                    <SelectItem key={`site-opt-${s.oid}-${sIdx}`} value={String(s.oid)}>

                      {s.name}

                    </SelectItem>

                  ))}

                </SelectContent>

              </Select>

            </div>

            {/* Officer Filter */}

            <div>

              <Select

                value={selectedOfficerOid ? String(selectedOfficerOid) : "ALL"}

                onValueChange={(val) => setSelectedOfficerOid(val === "ALL" ? undefined : Number(val))}

              >

                <SelectTrigger className="h-9 text-xs">

                  <SelectValue placeholder="All Officers" />

                </SelectTrigger>

                <SelectContent>

                  <SelectItem value="ALL">All Field Officers</SelectItem>

                  {officers.map((o, oIdx) => {

                    const oid = o.employee_oid || (o as any).oid;

                    const name = o.officer || (o as any).name;

                    return (

                      <SelectItem key={`officer-opt-${oid}-${oIdx}`} value={String(oid)}>

                        {name} ({o.emp_code || `ID ${oid}`})

                      </SelectItem>

                    );

                  })}

                </SelectContent>

              </Select>

            </div>

            {/* Status Filter */}

            <div>

              <Select value={statusFilter} onValueChange={setStatusFilter}>

                <SelectTrigger className="h-9 text-xs">

                  <SelectValue placeholder="Status" />

                </SelectTrigger>

                <SelectContent>

                  <SelectItem value="ALL">All Statuses</SelectItem>

                  <SelectItem value="COMPLETED">Completed</SelectItem>

                  <SelectItem value="IN_PROGRESS">In Progress</SelectItem>

                  <SelectItem value="ABANDONED">Abandoned</SelectItem>

                </SelectContent>

              </Select>

            </div>

            {/* Refresh */}

            <div className="flex items-center gap-2">

              <Button

                variant="outline"

                size="sm"

                onClick={loadReports}

                className="w-full h-9 text-xs gap-1.5"

              >

                <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />

                Refresh

              </Button>

            </div>

          </div>

        </CardContent>

      </Card>

      {/* Reports Table */}

      {isLoading ? (

        <div className="py-24 flex flex-col items-center justify-center gap-3 text-muted-foreground">

          <Loader2 className="h-8 w-8 animate-spin text-accent" />

          <p className="text-sm">Loading execution reports...</p>

        </div>

      ) : filteredReports.length === 0 ? (

        <Card className="border-dashed py-16 text-center">

          <CardContent className="space-y-3">

            <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">

              <Compass className="h-6 w-6" />

            </div>

            <h3 className="font-bold text-base text-foreground">No Tour Executions Found</h3>

            <p className="text-xs text-muted-foreground max-w-sm mx-auto">

              No field officer tour logs matched the selected filters.

            </p>

          </CardContent>

        </Card>

      ) : (

        <div className="border border-border/80 rounded-xl overflow-hidden bg-card shadow-sm">

          <div className="overflow-x-auto">

            <table className="w-full text-sm">

              <thead>

                <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">

                  <th className="py-3 px-4">Tour Name / Code</th>

                  <th className="py-3 px-4">Site Name</th>

                  <th className="py-3 px-4">Field Officer</th>

                  <th className="py-3 px-4">Started / Completed</th>

                  <th className="py-3 px-4">Checkpoints</th>

                  <th className="py-3 px-4">Status</th>

                  <th className="py-3 px-4 text-right">Tour Report</th>

                </tr>

              </thead>

              <tbody className="divide-y divide-border/60">

                {filteredReports.map((r) => {

                  const isDone = r.status === "COMPLETED";

                  return (

                    <tr key={r.oid} className="hover:bg-muted/20 transition-colors">

                      <td className="py-3 px-4 font-semibold text-foreground">

                        <div className="flex items-center gap-1.5 flex-wrap">

                          {r.tour_code && (

                            <span className="font-mono text-[10px] font-bold bg-muted px-1.5 py-0.5 rounded border border-border">

                              {r.tour_code}

                            </span>

                          )}

                          <span className="text-sm font-bold text-foreground">

                            {r.tour_name || `Tour #${r.tour_oid}`}

                          </span>

                        </div>

                      </td>

                      <td className="py-3 px-4 text-xs font-semibold text-foreground">

                        <div className="flex items-center gap-1.5">

                          <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />

                          <span className="font-bold">{r.site_name || `Site #${r.site_oid}`}</span>

                        </div>

                      </td>

                      <td className="py-3 px-4 text-xs font-semibold text-foreground">

                        <div className="flex items-center gap-1.5">

                          <Users className="h-3.5 w-3.5 text-blue-500 shrink-0" />

                          <div>

                            <div className="font-bold">{r.officer_name || `Officer #${r.officer_oid}`}</div>

                            {r.officer_emp_code && (

                              <div className="text-[10px] text-muted-foreground font-mono">{r.officer_emp_code}</div>

                            )}

                          </div>

                        </div>

                      </td>

                      <td className="py-3 px-4 text-xs text-muted-foreground">

                        <div className="flex flex-col">

                          <span>{r.started_at ? new Date(r.started_at).toLocaleString() : "—"}</span>

                          {r.completed_at && (

                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">

                              Done: {new Date(r.completed_at).toLocaleTimeString()}

                            </span>

                          )}

                        </div>

                      </td>

                      <td className="py-3 px-4">

                        <Badge variant="outline" className="text-xs font-mono gap-1 font-semibold">

                          {r.verified_checkpoints_count} / {r.total_checkpoints_count} Verified

                        </Badge>

                      </td>

                      <td className="py-3 px-4">

                        <Badge

                          className={cn(

                            "text-[10px] font-bold",

                            r.status === "COMPLETED" && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",

                            r.status === "IN_PROGRESS" && "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20",

                            r.status === "ABANDONED" && "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20"

                          )}

                        >

                          {r.status}

                        </Badge>

                      </td>

                      <td className="py-3 px-4 text-right">

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/patrol-reports/site/${r.site_oid || 0}/tour/${r.oid}`)}
                          className="h-8 gap-1.5 text-xs text-primary hover:text-primary font-semibold hover:bg-primary/10"
                        >
                          <FileText className="h-3.5 w-3.5 text-primary" />
                          View Report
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

      {/* ========================================================================= */}

      {/* AUDIT DETAILS DIALOG */}

      {/* ========================================================================= */}

      <Dialog open={Boolean(selectedVisitOid)} onOpenChange={(open) => !open && setSelectedVisitOid(null)}>

        <DialogContent className="w-[95vw] max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-card border-border/80">

          <DialogHeader className="p-5 pb-3 border-b border-border/80 bg-muted/20 shrink-0">

            <div className="flex items-start justify-between gap-4">

              <div>

                <DialogTitle className="text-lg font-bold flex items-center gap-2">

                  <Compass className="h-5 w-5 text-accent" />

                  Tour Inspection Audit & Evidence

                </DialogTitle>

                <DialogDescription className="text-xs">

                  Authoritative server snapshot, GPS/QR verification logs, question responses, and photo evidence.

                </DialogDescription>

              </div>

              {reportDetails?.visit?.status && (

                <Badge

                  className={cn(

                    "text-xs font-bold uppercase",

                    reportDetails.visit.status === "COMPLETED"

                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"

                      : "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400"

                  )}

                >

                  {reportDetails.visit.status}

                </Badge>

              )}

            </div>

          </DialogHeader>

          {isLoadingDetails || !reportDetails ? (

            <div className="py-32 flex flex-col items-center justify-center gap-3 text-muted-foreground">

              <Loader2 className="h-8 w-8 animate-spin text-accent" />

              <p className="text-sm">Fetching immutable inspection records...</p>

            </div>

          ) : (

            <div className="p-6 space-y-6 overflow-y-auto flex-1 custom-scrollbar">

              {/* Executive Summary Card */}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-muted/30 border border-border/80 text-xs">

                <div>

                  <span className="text-muted-foreground block text-[11px]">Tour Blueprint</span>

                  <span className="font-bold text-foreground">

                    {reportDetails.blueprint_snapshot?.tour_name || `Tour #${reportDetails.visit.tour_oid}`}

                  </span>

                </div>

                <div>

                  <span className="text-muted-foreground block text-[11px]">Execution Timing</span>

                  <span className="font-semibold text-foreground">

                    {reportDetails.visit.started_at ? new Date(reportDetails.visit.started_at).toLocaleTimeString() : "—"}{" "}

                    {reportDetails.visit.completed_at ? `to ${new Date(reportDetails.visit.completed_at).toLocaleTimeString()}` : "(Active)"}

                  </span>

                </div>

                <div>

                  <span className="text-muted-foreground block text-[11px]">Verified Stops</span>

                  <span className="font-bold text-foreground font-mono">

                    {reportDetails.visit.verified_checkpoints_count} / {reportDetails.visit.total_checkpoints_count}

                  </span>

                </div>

                <div>

                  <span className="text-muted-foreground block text-[11px]">Defect Summary</span>

                  <span

                    className={cn(

                      "font-bold font-mono",

                      reportDetails.visit.critical_failures_count > 0

                        ? "text-red-600 dark:text-red-400 animate-pulse"

                        : "text-emerald-600 dark:text-emerald-400"

                    )}

                  >

                    {reportDetails.visit.failed_responses_count} Total Defects Flagged

                  </span>

                </div>

              </div>

              {/* Checkpoint & Questions Execution Flow */}

              <div className="space-y-4">

                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">

                  Checkpoint Verification & Question Responses

                </h4>

                {(() => {

                  const cpsList = (reportDetails.blueprint_snapshot?.checkpoints && reportDetails.blueprint_snapshot.checkpoints.length > 0)

                    ? reportDetails.blueprint_snapshot.checkpoints

                    : reportDetails.checkpoint_visits.map((cv) => ({

                        oid: cv.checkpoint_oid,

                        checkpoint_oid: cv.checkpoint_oid,

                        checkpoint_name: (cv as any).checkpoint_name || `Checkpoint #${cv.checkpoint_oid}`,

                        verification_mode: "GPS_AND_QR",

                        questions: [],

                      }));

                  if (!cpsList || cpsList.length === 0) {

                    return (

                      <div className="p-6 text-center text-xs text-muted-foreground bg-muted/20 border rounded-xl">

                        No checkpoint execution records logged for this tour run.

                      </div>

                    );

                  }

                  return cpsList.map((cpSnap, cpIdx) => {

                  const cpOid = cpSnap.oid || cpSnap.checkpoint_oid || 0;

                  const cpVisit = reportDetails.checkpoint_visits.find((cv) => cv.checkpoint_oid === cpOid);

                  const isVerified = cpVisit?.verification_status === "VERIFIED";

                  return (

                    <div

                      key={`checkpoint-row-${cpOid}-${cpIdx}`}

                      className={cn(

                        "border rounded-2xl p-4.5 space-y-4 transition-all",

                        isVerified

                          ? "border-emerald-500/30 bg-emerald-500/[0.02]"

                          : "border-border/80 bg-card/60"

                      )}

                    >

                      {/* Checkpoint Verification Header */}

                      <div className="flex items-start justify-between gap-3 border-b border-border/40 pb-3">

                        <div className="flex items-start gap-3">

                          <div

                            className={cn(

                              "w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 mt-0.5",

                              isVerified ? "bg-emerald-500/10 text-emerald-600" : "bg-muted text-muted-foreground"

                            )}

                          >

                            {cpIdx + 1}

                          </div>

                          <div>

                            <div className="flex items-center gap-2 flex-wrap">

                              <h5 className="font-bold text-sm text-foreground">{cpSnap.checkpoint_name}</h5>

                              <Badge

                                className={cn(

                                  "text-[10px] font-bold",

                                  isVerified

                                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"

                                    : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"

                                )}

                              >

                                {isVerified ? "VERIFIED" : cpVisit?.verification_status || "PENDING"}

                              </Badge>

                              <Badge variant="outline" className="text-[10px] font-mono">

                                Mode: {cpSnap.verification_mode}

                              </Badge>

                            </div>

                            {cpVisit?.verified_at && (

                              <p className="text-[11px] text-muted-foreground mt-0.5">

                                Verified at {new Date(cpVisit.verified_at).toLocaleString()} (Attempt #{cpVisit.attempt_count})

                              </p>

                            )}

                            {cpVisit?.failure_reason && (

                              <p className="text-[11px] text-red-500 font-semibold mt-0.5">

                                Failure Note: {cpVisit.failure_reason}

                              </p>

                            )}

                          </div>

                        </div>

                        {cpVisit?.latitude && cpVisit?.longitude && (

                          <div className="text-right text-[11px] font-mono text-muted-foreground hidden sm:block">

                            <span>GPS: {cpVisit.latitude.toFixed(5)}, {cpVisit.longitude.toFixed(5)}</span>

                          </div>

                        )}

                      </div>

                      {/* Question Checklist */}

                      <div className="space-y-3 pl-3 border-l-2 border-border/60">

                        {cpSnap.questions?.map((qSnap, qIdx) => {

                          const qOid = qSnap.oid || qSnap.question_oid || 0;

                          const resp = reportDetails.responses.find(

                            (r) => r.checkpoint_oid === cpOid && r.question_oid === qOid

                          );

                          const isFailed = resp?.is_failed;

                          return (

                            <div

                              key={`question-row-${qOid}-${qIdx}`}

                              className={cn(

                                "p-3 rounded-xl border transition-all text-xs space-y-2",

                                isFailed

                                  ? "border-red-500/40 bg-red-500/[0.04]"

                                  : "border-border/40 bg-muted/20"

                              )}

                            >

                              <div className="flex items-start justify-between gap-3">

                                <div className="space-y-1">

                                  <div className="flex items-center gap-1.5 flex-wrap">

                                    <span className="font-bold text-foreground">{qSnap.question_text}</span>

                                  </div>

                                  <span className="text-[10px] text-muted-foreground font-mono">

                                    Type: {qSnap.response_type}

                                  </span>

                                </div>

                                <div className="text-right shrink-0">

                                  {resp ? (

                                    <Badge

                                      className={cn(

                                        "font-bold text-xs px-2.5 py-0.5",

                                        isFailed

                                          ? "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30"

                                          : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"

                                      )}

                                    >

                                      {resp.rating_value !== null && resp.rating_value !== undefined

                                        ? `${resp.rating_value} / 5 Stars`

                                        : resp.response_text || (resp.selected_options ? resp.selected_options.join(", ") : "Recorded")}

                                    </Badge>

                                  ) : (

                                    <Badge variant="outline" className="text-muted-foreground">

                                      Unanswered

                                    </Badge>

                                  )}

                                </div>

                              </div>

                              {/* Officer Remarks on Defect */}

                              {resp?.notes && (

                                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-card border border-border/60 text-muted-foreground text-[11px]">

                                  <MessageSquare className="h-3.5 w-3.5 shrink-0 mt-0.5 text-accent" />

                                  <span>{resp.notes}</span>

                                </div>

                              )}

                              {/* Photo Evidence Gallery */}

                              {resp?.photos && resp.photos.length > 0 && (

                                <div className="pt-1 space-y-1">

                                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">

                                    <Camera className="h-3 w-3" />

                                    Evidence Photos ({resp.photos.length})

                                  </span>

                                  <div className="flex items-center gap-2 flex-wrap">

                                    {resp.photos.map((photoUrl, pIdx) => (

                                      <div

                                        key={`photo-thumb-${pIdx}-${photoUrl}`}

                                        onClick={() => setPreviewPhotoUrl(photoUrl)}

                                        className="relative w-16 h-16 rounded-lg overflow-hidden border border-border/80 cursor-pointer hover:opacity-80 transition-opacity bg-muted group"

                                      >

                                        <img

                                          src={getFullPhotoUrl(photoUrl)}

                                          alt="Tour Evidence"

                                          className="w-full h-full object-cover"

                                          onError={(e: any) => {

                                            e.target.src = "/vigilo_logo.png";

                                          }}

                                        />

                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">

                                          <Eye className="h-4 w-4" />

                                        </div>

                                      </div>

                                    ))}

                                  </div>

                                </div>

                              )}

                            </div>

                          );

                        })}

                      </div>

                    </div>

                  );

                });
              })()}
              </div>

              {/* Completion Notes */}

              {reportDetails.visit.summary_notes && (

                <div className="p-4 rounded-xl border border-border/80 bg-muted/20 space-y-1">

                  <span className="text-xs font-bold text-foreground">Officer Completion Notes</span>

                  <p className="text-xs text-muted-foreground">{reportDetails.visit.summary_notes}</p>

                </div>

              )}

            </div>

          )}

        </DialogContent>

      </Dialog>

      {/* Photo Zoom Preview Modal */}

      <Dialog open={Boolean(previewPhotoUrl)} onOpenChange={(open) => !open && setPreviewPhotoUrl(null)}>

        <DialogContent className="max-w-2xl p-2 bg-black/90 border-none">

          {previewPhotoUrl && (

            <img

              src={getFullPhotoUrl(previewPhotoUrl)}

              alt="Inspection Photo Evidence Full Zoom"

              className="w-full h-auto max-h-[80vh] object-contain rounded-lg"

              onError={(e: any) => {

                e.target.src = "/vigilo_logo.png";

              }}

            />

          )}

        </DialogContent>

      </Dialog>

    </div>

  );

}
