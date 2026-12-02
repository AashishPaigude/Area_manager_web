import React, { useState, useEffect, useMemo } from "react";
import {
  Compass,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  MapPin,
  QrCode,
  Layers,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Edit2,
  Trash2,
  ArrowUpDown,
  Shield,
  Camera,
  MessageSquare,
  Building2,
  RefreshCw,
  Loader2,
  Check,
  X,
  Calendar,
  AlertCircle,
  Eye,
  Sliders,
  Settings,
  HelpCircle,
  Tag,
  LayoutList,
  LayoutGrid
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getStoredUserIdentity } from "@/lib/auth";
import { getBranches, getSites, Branch, SiteItem } from "@/services/visitService";
import {
  tourService,
  Tour,
  Checkpoint,
  Question,
  TourAssignment,
  ResponseType,
  VerificationMode,
  CreateTourPayload,
  UpdateTourPayload,
  CreateCheckpointPayload,
  UpdateCheckpointPayload,
  CreateQuestionPayload,
  UpdateQuestionPayload,
  AssignTourToSitesPayload
} from "@/services/tourService";
import { deriveCheckpointQrCode } from "@/lib/utils";

const RESPONSE_TYPES: { value: ResponseType; label: string; desc: string }[] = [
  { value: "YES_NO", label: "Yes / No", desc: "Binary compliance check" },
  { value: "SATISFACTORY_UNSATISFACTORY", label: "Satisfactory / Unsatisfactory", desc: "Quality condition check" },
  { value: "RATING", label: "Rating (1–5)", desc: "1 to 5 star rating scale" },
  { value: "TEXT", label: "Text / Remarks", desc: "Free-form observations" },
  { value: "MULTIPLE_CHOICE", label: "Multiple Choice", desc: "Select options from predefined list" },
];

const VERIFICATION_MODES: { value: VerificationMode; label: string; icon: any }[] = [
  { value: "GPS_AND_QR", label: "GPS + QR Code (High Security)", icon: Shield },
  { value: "GPS_ONLY", label: "GPS Geofence Only", icon: MapPin },
  { value: "QR_ONLY", label: "Static QR Code Only", icon: QrCode },
];

const ASSIGNMENT_FREQUENCIES = [
  { value: "EVERY_VISIT", label: "Every Visit" },
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
];

export default function TourManagement() {
  const currentUser = getStoredUserIdentity();
  const [activeTab, setActiveTab] = useState<"templates" | "assignments">("templates");

  // Reference Data
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchOid, setSelectedBranchOid] = useState<number | undefined>(
    currentUser?.branch_oid || undefined
  );
  const [sites, setSites] = useState<SiteItem[]>([]);

  // Tours State
  const [tours, setTours] = useState<Tour[]>([]);
  const [isLoadingTours, setIsLoadingTours] = useState<boolean>(true);
  const [searchTour, setSearchTour] = useState<string>("");

  // Assignments State
  const [assignments, setAssignments] = useState<TourAssignment[]>([]);
  const [isLoadingAssignments, setIsLoadingAssignments] = useState<boolean>(false);
  const [searchAssignment, setSearchAssignment] = useState<string>("");

  // View Mode: 'window' (table view) vs 'cards' (grid view)
  const [viewMode, setViewMode] = useState<"window" | "cards">("window");

  // Designer Drawer / Modal State
  const [selectedTour, setSelectedTour] = useState<Tour | null>(null);
  const [isDesignerOpen, setIsDesignerOpen] = useState<boolean>(false);
  const [isLoadingBlueprint, setIsLoadingBlueprint] = useState<boolean>(false);

  // Modals
  const [tourModalOpen, setTourModalOpen] = useState<boolean>(false);
  const [editingTour, setEditingTour] = useState<Tour | null>(null);

  const [checkpointModalOpen, setCheckpointModalOpen] = useState<boolean>(false);
  const [editingCheckpoint, setEditingCheckpoint] = useState<Checkpoint | null>(null);

  const [questionModalOpen, setQuestionModalOpen] = useState<boolean>(false);
  const [targetCheckpointOid, setTargetCheckpointOid] = useState<number | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);
  const [deletingAssignmentOid, setDeletingAssignmentOid] = useState<number | null>(null);
  const [deletingTourOid, setDeletingTourOid] = useState<number | null>(null);

  // Reorder loading state
  const [isReordering, setIsReordering] = useState<boolean>(false);

  // =========================================================================
  // INITIAL DATA LOADING
  // =========================================================================
  useEffect(() => {
    loadBranches();
  }, []);

  useEffect(() => {
    if (selectedBranchOid) {
      loadSites(selectedBranchOid);
      loadTours(selectedBranchOid);
      if (activeTab === "assignments") {
        loadAssignments(selectedBranchOid);
      }
    } else {
      loadTours();
      if (activeTab === "assignments") {
        loadAssignments();
      }
    }
  }, [selectedBranchOid, activeTab]);

  const loadBranches = async () => {
    try {
      const data = await getBranches();
      setBranches(data || []);
      if (!selectedBranchOid && data && data.length > 0) {
        setSelectedBranchOid(data[0].oid);
      }
    } catch (err: any) {
      toast.error("Failed to load branches");
    }
  };

  const loadSites = async (bOid?: number) => {
    try {
      const data = await getSites(bOid || null);
      setSites(data || []);
    } catch (err: any) {
      console.error("Failed to load sites", err);
    }
  };

  const loadTours = async (bOid?: number) => {
    setIsLoadingTours(true);
    try {
      const data = await tourService.getTours(bOid);
      setTours(data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to load site tours");
    } finally {
      setIsLoadingTours(false);
    }
  };

  const loadAssignments = async (bOid?: number) => {
    setIsLoadingAssignments(true);
    try {
      const data = await tourService.getAssignments({ branch_oid: bOid });
      setAssignments(data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to load tour assignments");
    } finally {
      setIsLoadingAssignments(false);
    }
  };

  const reloadCurrentTourBlueprint = async (tourOid: number) => {
    setIsLoadingBlueprint(true);
    try {
      const bp = await tourService.getTourBlueprint(tourOid);
      setSelectedTour((prev) => {
        if (!prev || prev.oid !== tourOid) return prev;
        return {
          ...prev,
          checkpoints: bp.checkpoints || [],
        };
      });
      // also refresh master list checkpoint count
      loadTours(selectedBranchOid);
    } catch (err: any) {
      toast.error("Failed to refresh checkpoints");
    } finally {
      setIsLoadingBlueprint(false);
    }
  };

  // =========================================================================
  // TOUR CRUD
  // =========================================================================
  const handleOpenCreateTour = () => {
    setEditingTour(null);
    setTourModalOpen(true);
  };

  const handleOpenEditTour = (t: Tour) => {
    setEditingTour(t);
    setTourModalOpen(true);
  };

  const handleToggleTourActive = async (t: Tour, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await tourService.updateTour(t.oid, { is_active: !t.is_active });
      toast.success(`Tour ${!t.is_active ? "activated" : "deactivated"} successfully`);
      loadTours(selectedBranchOid);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to update tour status");
    }
  };

  const handleDeleteTour = async () => {
    if (!deletingTourOid) return;
    try {
      await tourService.deleteTour(deletingTourOid);
      toast.success("Tour template removed successfully");
      setDeletingTourOid(null);
      loadTours(selectedBranchOid);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to remove tour");
    }
  };

  const handleOpenDesigner = async (t: Tour) => {
    setSelectedTour(t);
    setIsDesignerOpen(true);
    await reloadCurrentTourBlueprint(t.oid);
  };

  // =========================================================================
  // CHECKPOINT ACTIONS
  // =========================================================================
  const handleOpenAddCheckpoint = () => {
    setEditingCheckpoint(null);
    setCheckpointModalOpen(true);
  };

  const handleOpenEditCheckpoint = (cp: Checkpoint, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingCheckpoint(cp);
    setCheckpointModalOpen(true);
  };

  const handleDeleteCheckpoint = async (checkpointOid: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedTour) return;
    if (!window.confirm("Are you sure you want to delete this checkpoint and its questions?")) return;
    try {
      await tourService.deleteCheckpoint(checkpointOid);
      toast.success("Checkpoint removed");
      await reloadCurrentTourBlueprint(selectedTour.oid);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to delete checkpoint");
    }
  };

  const handleMoveCheckpoint = async (index: number, direction: "up" | "down", e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedTour || !selectedTour.checkpoints) return;
    const cps = [...selectedTour.checkpoints];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= cps.length) return;

    // Swap
    const temp = cps[index];
    cps[index] = cps[targetIdx];
    cps[targetIdx] = temp;

    const items = cps.map((cp, idx) => ({
      oid: cp.oid || cp.checkpoint_oid || 0,
      sequence_order: idx + 1,
    }));

    setIsReordering(true);
    try {
      await tourService.reorderCheckpoints(selectedTour.oid, items);
      await reloadCurrentTourBlueprint(selectedTour.oid);
      toast.success("Checkpoint order updated");
    } catch (err: any) {
      toast.error("Failed to reorder checkpoints");
    } finally {
      setIsReordering(false);
    }
  };

  // =========================================================================
  // QUESTION ACTIONS
  // =========================================================================
  const handleOpenAddQuestion = (cpOid: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setTargetCheckpointOid(cpOid);
    setEditingQuestion(null);
    setQuestionModalOpen(true);
  };

  const handleOpenEditQuestion = (cpOid: number, q: Question, e: React.MouseEvent) => {
    e.stopPropagation();
    setTargetCheckpointOid(cpOid);
    setEditingQuestion(q);
    setQuestionModalOpen(true);
  };

  const handleDeleteQuestion = async (questionOid: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedTour) return;
    if (!window.confirm("Are you sure you want to delete this question?")) return;
    try {
      await tourService.deleteQuestion(questionOid);
      toast.success("Question removed");
      await reloadCurrentTourBlueprint(selectedTour.oid);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to delete question");
    }
  };

  const handleMoveQuestion = async (
    cpOid: number,
    qList: Question[],
    index: number,
    direction: "up" | "down",
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (!selectedTour) return;
    const questions = [...qList];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= questions.length) return;

    const temp = questions[index];
    questions[index] = questions[targetIdx];
    questions[targetIdx] = temp;

    const items = questions.map((q, idx) => ({
      oid: q.oid || q.question_oid || 0,
      sequence_order: idx + 1,
    }));

    setIsReordering(true);
    try {
      await tourService.reorderQuestions(cpOid, items);
      await reloadCurrentTourBlueprint(selectedTour.oid);
      toast.success("Question order updated");
    } catch (err: any) {
      toast.error("Failed to reorder questions");
    } finally {
      setIsReordering(false);
    }
  };

  // =========================================================================
  // ASSIGNMENTS ACTIONS
  // =========================================================================
  const handleDeleteAssignment = async () => {
    if (!deletingAssignmentOid) return;
    try {
      await tourService.deleteAssignment(deletingAssignmentOid);
      toast.success("Assignment removed successfully");
      setDeletingAssignmentOid(null);
      loadAssignments(selectedBranchOid);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to remove assignment");
    }
  };

  // Filtered lists
  const filteredTours = useMemo(() => {
    return tours.filter((t) => {
      const matchSearch =
        t.tour_name.toLowerCase().includes(searchTour.toLowerCase()) ||
        t.tour_code.toLowerCase().includes(searchTour.toLowerCase()) ||
        (t.description || "").toLowerCase().includes(searchTour.toLowerCase());
      return matchSearch;
    });
  }, [tours, searchTour]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      const siteMatch = (a.site_name || "").toLowerCase().includes(searchAssignment.toLowerCase());
      const tourMatch = (a.tour_name || "").toLowerCase().includes(searchAssignment.toLowerCase());
      return siteMatch || tourMatch;
    });
  }, [assignments, searchAssignment]);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <Compass className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-foreground">Dynamic Site Tours</h1>
              <p className="text-sm text-muted-foreground">
                Configure hierarchical security checklists, checkpoint geofences, and site inspection schedules.
              </p>
            </div>
          </div>
        </div>

        {/* Global Branch Selector & Actions */}
        <div className="flex items-center gap-3">
          {branches.length > 1 && (
            <div className="w-52">
              <Select
                value={selectedBranchOid ? String(selectedBranchOid) : "ALL"}
                onValueChange={(val) => setSelectedBranchOid(val === "ALL" ? undefined : Number(val))}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Authorized Branches</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.oid} value={String(b.oid)}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {activeTab === "templates" ? (
            <Button onClick={handleOpenCreateTour} className="gap-2 bg-accent hover:bg-accent/90 text-white font-semibold">
              <Plus className="h-4 w-4" />
              Create Tour
            </Button>
          ) : (
            <Button onClick={() => setAssignModalOpen(true)} className="gap-2 bg-accent hover:bg-accent/90 text-white font-semibold">
              <Plus className="h-4 w-4" />
              Assign Tour to Sites
            </Button>
          )}
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="space-y-6">
        <TabsList className="bg-muted/40 p-1 border border-border/60 rounded-xl">
          <TabsTrigger value="templates" className="gap-2 data-[state=active]:bg-card data-[state=active]:shadow-sm">
            <Compass className="h-4 w-4" />
            Tour Templates ({tours.length})
          </TabsTrigger>
          <TabsTrigger value="assignments" className="gap-2 data-[state=active]:bg-card data-[state=active]:shadow-sm">
            <Building2 className="h-4 w-4" />
            Site Assignments ({assignments.length})
          </TabsTrigger>
        </TabsList>

        {/* ========================================================================= */}
        {/* TAB 1: TOUR TEMPLATES */}
        {/* ========================================================================= */}
        <TabsContent value="templates" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between min-w-0 max-w-full">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by tour name or code..."
                value={searchTour}
                onChange={(e) => setSearchTour(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {/* Window vs Cards View Switcher */}
              <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("window")}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all",
                    viewMode === "window"
                      ? "bg-card text-foreground shadow-xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Window Table View (Fits in screen)"
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Window</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all",
                    viewMode === "cards"
                      ? "bg-card text-foreground shadow-xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Cards View"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Cards</span>
                </button>
              </div>

              <Button variant="outline" size="sm" onClick={() => loadTours(selectedBranchOid)} className="gap-2 text-xs">
                <RefreshCw className={cn("h-3.5 w-3.5", isLoadingTours && "animate-spin")} />
                Refresh
              </Button>
            </div>
          </div>

          {isLoadingTours ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-accent" />
              <p className="text-sm">Loading tour templates...</p>
            </div>
          ) : filteredTours.length === 0 ? (
            <Card className="border-dashed py-14 text-center">
              <CardContent className="space-y-3">
                <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                  <Compass className="h-6 w-6" />
                </div>
                <h3 className="font-bold text-base text-foreground">No Tour Templates Found</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  {searchTour
                    ? "No tours matched your search criteria."
                    : "Create your first dynamic security tour blueprint to assign to client sites."}
                </p>
                <Button onClick={handleOpenCreateTour} variant="outline" size="sm" className="mt-2">
                  <Plus className="h-4 w-4 mr-1.5" /> Create First Tour
                </Button>
              </CardContent>
            </Card>
          ) : viewMode === "window" ? (
            /* ================================================================= */
            /* AUTHORITATIVE WINDOW VIEW (TABLE - FITS WITHIN PAGE) */
            /* ================================================================= */
            <div className="border border-border/80 rounded-xl overflow-hidden bg-card shadow-sm w-full max-w-full">
              <div className="overflow-x-auto w-full">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      <th className="py-3 px-4 w-28 whitespace-nowrap">Tour Code</th>
                      <th className="py-3 px-4 min-w-[220px]">Tour Name & Scope</th>

                      <th className="py-3 px-4 w-32 text-center whitespace-nowrap">Checkpoints</th>
                      <th className="py-3 px-4 w-36 text-center whitespace-nowrap">Configuration</th>
                      <th className="py-3 px-4 w-24 text-center whitespace-nowrap">Active</th>
                      <th className="py-3 px-4 text-right min-w-[190px] whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredTours.map((t) => (
                      <tr key={t.oid} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="font-mono text-[11px] px-2 bg-muted/60 whitespace-nowrap">
                            {t.tour_code}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-foreground text-sm leading-tight">{t.tour_name}</div>
                          {t.description && (
                            <div className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{t.description}</div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <Badge variant="outline" className="text-xs font-mono gap-1">
                            <Layers className="h-3 w-3 text-accent" />
                            {t.checkpoints ? t.checkpoints.length : "Configured"} stops
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            {t.is_mandatory && (
                              <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-[10px]">
                                Mandatory
                              </Badge>
                            )}
                            {t.allow_ad_hoc_execution && (
                              <Badge className="bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20 text-[10px]">
                                Ad-hoc
                              </Badge>
                            )}
                            {!t.is_mandatory && !t.allow_ad_hoc_execution && (
                              <span className="text-xs text-muted-foreground">Standard</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <Switch
                            checked={t.is_active}
                            onClick={(e) => handleToggleTourActive(t, e)}
                            title={t.is_active ? "Active Tour (Click to Deactivate)" : "Inactive Tour (Click to Activate)"}
                          />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              onClick={() => handleOpenDesigner(t)}
                              size="sm"
                              className="h-8 gap-1.5 text-xs bg-accent hover:bg-accent/90 text-white font-semibold shadow-xs"
                            >
                              <Sliders className="h-3.5 w-3.5" />
                              Design
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              onClick={() => handleOpenEditTour(t)}
                              className="h-8 w-8 text-muted-foreground hover:text-foreground"
                              title="Edit Tour Settings"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              onClick={() => setDeletingTourOid(t.oid)}
                              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:border-destructive/40"
                              title="Delete Tour Template"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ================================================================= */
            /* RESPONSIVELY CONSTRAINED CARDS VIEW (NO OVERFLOW) */
            /* ================================================================= */
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 min-w-0 max-w-full">
              {filteredTours.map((t) => (
                <Card
                  key={t.oid}
                  className={cn(
                    "relative overflow-hidden transition-all duration-200 hover:shadow-md border border-border/80 group min-w-0 max-w-full",
                    !t.is_active && "opacity-75 bg-muted/20"
                  )}
                >
                  <CardHeader className="p-4 pb-2.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className="font-mono text-[10px] tracking-wider px-2 bg-muted/60">
                            {t.tour_code}
                          </Badge>
                          {t.is_mandatory && (
                            <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-[10px]">
                              Mandatory
                            </Badge>
                          )}
                          {t.allow_ad_hoc_execution && (
                            <Badge className="bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20 text-[10px]">
                              Ad-hoc
                            </Badge>
                          )}
                        </div>
                        <CardTitle className="text-base font-bold text-foreground leading-tight pt-0.5 truncate">
                          {t.tour_name}
                        </CardTitle>
                      </div>
                      <Switch
                        checked={t.is_active}
                        onClick={(e) => handleToggleTourActive(t, e)}
                        title={t.is_active ? "Active Tour (Click to Deactivate)" : "Inactive Tour (Click to Activate)"}
                      />
                    </div>
                    {t.description && (
                      <CardDescription className="text-xs line-clamp-2 pt-0.5 text-muted-foreground">
                        {t.description}
                      </CardDescription>
                    )}
                  </CardHeader>

                  <CardContent className="p-4 pt-0 space-y-3">
                    <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border/40 pt-2.5">

                      <div className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-accent" />
                        <span className="font-semibold text-foreground">
                          {t.checkpoints ? t.checkpoints.length : "Configured"} Stops
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      <Button
                        onClick={() => handleOpenDesigner(t)}
                        className="flex-1 min-w-0 gap-1.5 text-xs h-8 bg-accent hover:bg-accent/90 text-white font-semibold truncate"
                      >
                        <Sliders className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Design Checkpoints</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => handleOpenEditTour(t)}
                        className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                        title="Edit Tour Settings"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setDeletingTourOid(t.oid)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive hover:border-destructive/40 shrink-0"
                        title="Delete Tour Template"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ========================================================================= */}
        {/* TAB 2: TOUR ASSIGNMENTS */}
        {/* ========================================================================= */}
        <TabsContent value="assignments" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by site or tour name..."
                value={searchAssignment}
                onChange={(e) => setSearchAssignment(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => loadAssignments(selectedBranchOid)} className="gap-2 text-xs">
                <RefreshCw className={cn("h-3.5 w-3.5", isLoadingAssignments && "animate-spin")} />
                Refresh
              </Button>
              <Button onClick={() => setAssignModalOpen(true)} size="sm" className="gap-1.5 bg-accent hover:bg-accent/90 text-white text-xs font-semibold">
                <Plus className="h-3.5 w-3.5" />
                New Assignment
              </Button>
            </div>
          </div>

          {isLoadingAssignments ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-accent" />
              <p className="text-sm">Loading assignments...</p>
            </div>
          ) : filteredAssignments.length === 0 ? (
            <Card className="border-dashed py-14 text-center">
              <CardContent className="space-y-3">
                <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                  <Building2 className="h-6 w-6" />
                </div>
                <h3 className="font-bold text-base text-foreground">No Tour Assignments Configured</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Assign dynamic tours to specific client sites to mandate inspections for visiting field officers.
                </p>
                <Button onClick={() => setAssignModalOpen(true)} variant="outline" size="sm" className="mt-2">
                  <Plus className="h-4 w-4 mr-1.5" /> Assign Tour
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="border border-border/80 rounded-xl overflow-hidden bg-card shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      <th className="py-3 px-4">Tour Sequence</th>
                      <th className="py-3 px-4">Site Name</th>
                      <th className="py-3 px-4">Tour Name</th>
                      <th className="py-3 px-4">Frequency</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredAssignments.map((a) => (
                      <tr key={a.oid} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs font-bold text-muted-foreground">
                          #{a.tour_sequence}
                        </td>
                        <td className="py-3 px-4 font-semibold text-foreground">
                          {a.site_name || `Site #${a.site_oid}`}
                        </td>
                        <td className="py-3 px-4 text-accent font-medium">
                          {a.tour_name || `Tour #${a.tour_oid}`}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-[11px] font-normal">
                            {a.assignment_frequency.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            className={cn(
                              "text-[10px] font-bold",
                              a.status === "ACTIVE"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {a.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingAssignmentOid(a.oid)}
                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ========================================================================= */}
      {/* CHECKPOINT & QUESTION DESIGNER MODAL / DRAWER */}
      {/* ========================================================================= */}
      <Dialog open={isDesignerOpen} onOpenChange={setIsDesignerOpen}>
        <DialogContent className="w-[95vw] max-w-5xl max-h-[90vh] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80">
          {/* Header */}
          <div className="p-5 border-b border-border/80 bg-muted/20 shrink-0">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    {selectedTour?.tour_code}
                  </Badge>
                  <h2 className="text-xl font-bold text-foreground">{selectedTour?.tour_name}</h2>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Hierarchical Checkpoint & Question Checklist Builder. Add physical checkpoint locations and nested questions.
                </p>
              </div>
              <Button onClick={handleOpenAddCheckpoint} size="sm" className="gap-1.5 bg-accent hover:bg-accent/90 text-white font-semibold">
                <Plus className="h-4 w-4" />
                Add Checkpoint
              </Button>
            </div>
          </div>

          {/* Checkpoints Body List */}
          <div className="p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
            {isLoadingBlueprint ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
                <Loader2 className="h-8 w-8 animate-spin text-accent" />
                <p className="text-sm">Loading checkpoints and questions...</p>
              </div>
            ) : !selectedTour?.checkpoints || selectedTour.checkpoints.length === 0 ? (
              <div className="py-16 text-center border-2 border-dashed border-border/80 rounded-2xl">
                <Layers className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
                <h4 className="font-bold text-sm text-foreground">No Checkpoints Configured</h4>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto mt-1">
                  This tour currently has no inspection checkpoints. Click "Add Checkpoint" above to define stops.
                </p>
              </div>
            ) : (
              selectedTour.checkpoints.map((cp, cpIdx) => (
                <div
                  key={cp.oid || cp.checkpoint_oid || cpIdx}
                  className="border border-border/80 rounded-2xl p-4 bg-card/60 shadow-xs space-y-3.5 hover:border-border transition-all max-w-full overflow-hidden min-w-0"
                >
                  {/* Checkpoint Header */}
                  <div className="flex items-start justify-between gap-3 border-b border-border/40 pb-3">
                    <div className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-lg bg-accent/10 text-accent flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                        {cp.sequence_order || cpIdx + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-sm text-foreground">{cp.checkpoint_name}</h4>

                          {cp.target_latitude && cp.target_longitude && (
                            <Badge variant="secondary" className="text-[10px] font-mono">
                              GPS: {cp.target_latitude.toFixed(4)}, {cp.target_longitude.toFixed(4)} (±{cp.geofence_radius_meters || 50}m)
                            </Badge>
                          )}
                          {cp.is_mandatory && (
                            <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-[10px]">
                              Mandatory Stop
                            </Badge>
                          )}
                        </div>
                        {cp.description && <p className="text-xs text-muted-foreground mt-0.5">{cp.description}</p>}
                      </div>
                    </div>

                    {/* Checkpoint Reorder & Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={cpIdx === 0 || isReordering}
                        onClick={(e) => handleMoveCheckpoint(cpIdx, "up", e)}
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={cpIdx === (selectedTour?.checkpoints?.length || 0) - 1 || isReordering}
                        onClick={(e) => handleMoveCheckpoint(cpIdx, "down", e)}
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => handleOpenEditCheckpoint(cp, e)}
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => handleDeleteCheckpoint(cp.oid || cp.checkpoint_oid || 0, e)}
                        className="h-7 w-7 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Nested Questions List */}
                  <div className="space-y-2.5 pl-3 border-l-2 border-accent/20">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Questions ({cp.questions?.length || 0})
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => handleOpenAddQuestion(cp.oid || cp.checkpoint_oid || 0, e)}
                        className="h-7 text-[11px] gap-1 text-accent border-accent/30 hover:bg-accent/10"
                      >
                        <Plus className="h-3 w-3" />
                        Add Question
                      </Button>
                    </div>

                    {!cp.questions || cp.questions.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic py-2">
                        No questions in this checkpoint. Add verification checks above.
                      </p>
                    ) : (
                      cp.questions.map((q, qIdx) => (
                        <div
                          key={q.oid || q.question_oid || qIdx}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-muted/40 border border-border/40 gap-2.5 hover:bg-muted/60 transition-colors max-w-full overflow-hidden min-w-0"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="text-[11px] font-bold font-mono text-muted-foreground shrink-0 mt-0.5">
                              Q{q.sequence_order || qIdx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-foreground truncate">{q.question_text}</p>
                              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                <Badge variant="secondary" className="text-[9px] font-medium uppercase px-1.5 py-0">
                                  {q.response_type.replace("_", " ")}
                                </Badge>
                                
                                {q.photo_required && (
                                  <Badge variant="outline" className="text-[9px] gap-1 px-1.5 py-0">
                                    <Camera className="h-2.5 w-2.5" />
                                    {q.min_photos}–{q.max_photos} Photos
                                  </Badge>
                                )}
                                {q.comment_required_on_failure && (
                                  <Badge variant="outline" className="text-[9px] gap-1 px-1.5 py-0">
                                    <MessageSquare className="h-2.5 w-2.5" />
                                    Remark on Fail
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={qIdx === 0 || isReordering}
                              onClick={(e) => handleMoveQuestion(cp.oid || cp.checkpoint_oid || 0, cp.questions || [], qIdx, "up", e)}
                              className="h-6 w-6 text-muted-foreground hover:text-foreground"
                            >
                              <ChevronUp className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={qIdx === (cp.questions?.length || 0) - 1 || isReordering}
                              onClick={(e) => handleMoveQuestion(cp.oid || cp.checkpoint_oid || 0, cp.questions || [], qIdx, "down", e)}
                              className="h-6 w-6 text-muted-foreground hover:text-foreground"
                            >
                              <ChevronDown className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => handleOpenEditQuestion(cp.oid || cp.checkpoint_oid || 0, q, e)}
                              className="h-6 w-6 text-muted-foreground hover:text-foreground"
                            >
                              <Edit2 className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => handleDeleteQuestion(q.oid || q.question_oid || 0, e)}
                              className="h-6 w-6 text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0">
            <Button variant="outline" onClick={() => setIsDesignerOpen(false)}>
              Close Designer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT TOUR */}
      {/* ========================================================================= */}
      <TourFormModal
        open={tourModalOpen}
        onClose={() => setTourModalOpen(false)}
        editingTour={editingTour}
        defaultBranchOid={selectedBranchOid || branches[0]?.oid || 1}
        onSuccess={() => loadTours(selectedBranchOid)}
      />

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT CHECKPOINT */}
      {/* ========================================================================= */}
      {selectedTour && (
        <CheckpointFormModal
          open={checkpointModalOpen}
          onClose={() => setCheckpointModalOpen(false)}
          tourOid={selectedTour.oid}
          editingCheckpoint={editingCheckpoint}
          currentCount={selectedTour.checkpoints?.length || 0}
          onSuccess={() => reloadCurrentTourBlueprint(selectedTour.oid)}
        />
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT QUESTION */}
      {/* ========================================================================= */}
      {selectedTour && targetCheckpointOid && (
        <QuestionFormModal
          open={questionModalOpen}
          onClose={() => setQuestionModalOpen(false)}
          checkpointOid={targetCheckpointOid}
          editingQuestion={editingQuestion}
          onSuccess={() => reloadCurrentTourBlueprint(selectedTour.oid)}
        />
      )}

      {/* ========================================================================= */}
      {/* MODAL: ASSIGN TOUR TO SITES */}
      {/* ========================================================================= */}
      <AssignTourModal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        tours={tours}
        sites={sites}
        defaultBranchOid={selectedBranchOid || branches[0]?.oid || 1}
        onSuccess={() => loadAssignments(selectedBranchOid)}
      />

      {/* ========================================================================= */}
      {/* ALERT DIALOG: DELETE TOUR */}
      {/* ========================================================================= */}
      <AlertDialog open={Boolean(deletingTourOid)} onOpenChange={(open) => !open && setDeletingTourOid(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Tour Template?</AlertDialogTitle>
            <AlertDialogDescription>
              This will deactivate and soft-delete this tour template. Active assignments and historical visits will be preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteTour} className="bg-destructive hover:bg-destructive/90 text-white">
              Delete Tour
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========================================================================= */}
      {/* ALERT DIALOG: DELETE ASSIGNMENT */}
      {/* ========================================================================= */}
      <AlertDialog open={Boolean(deletingAssignmentOid)} onOpenChange={(open) => !open && setDeletingAssignmentOid(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Tour Assignment?</AlertDialogTitle>
            <AlertDialogDescription>
              This will deactivate the scheduled inspection tour for this site. Field Officers will no longer be mandated to execute this tour upon site check-in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteAssignment} className="bg-destructive hover:bg-destructive/90 text-white">
              Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// =============================================================================
// SUB-COMPONENT: TOUR FORM MODAL (CREATE / EDIT)
// =============================================================================
function TourFormModal({
  open,
  onClose,
  editingTour,
  defaultBranchOid,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  editingTour: Tour | null;
  defaultBranchOid: number;
  onSuccess: () => void;
}) {
  const [tourCode, setTourCode] = useState("");
  const [tourName, setTourName] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(30);
  const [isMandatory, setIsMandatory] = useState(true);
  const [allowAdHoc, setAllowAdHoc] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (editingTour) {
      setTourCode(editingTour.tour_code);
      setTourName(editingTour.tour_name);
      setDescription(editingTour.description || "");
      setDuration(editingTour.estimated_duration_minutes || 30);
      setIsMandatory(editingTour.is_mandatory);
      setAllowAdHoc(editingTour.allow_ad_hoc_execution);
    } else {
      setTourCode(`TOUR-${Math.floor(100 + Math.random() * 900)}`);
      setTourName("");
      setDescription("");
      setDuration(30);
      setIsMandatory(true);
      setAllowAdHoc(true);
    }
  }, [editingTour, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tourName.trim()) {
      toast.error("Please provide a tour name");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingTour) {
        await tourService.updateTour(editingTour.oid, {
          tour_name: tourName.trim(),
          description: description.trim() || null,
          estimated_duration_minutes: duration,
          is_mandatory: isMandatory,
          allow_ad_hoc_execution: allowAdHoc,
        });
        toast.success("Tour updated successfully");
      } else {
        await tourService.createTour({
          branch_oid: defaultBranchOid,
          tour_code: tourCode.trim() ? tourCode.trim() : undefined,
          tour_name: tourName.trim(),
          description: description.trim() || null,
          estimated_duration_minutes: duration,
          is_mandatory: isMandatory,
          allow_ad_hoc_execution: allowAdHoc,
        });
        toast.success("Tour created successfully");
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to save tour template");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">
        <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">
          <DialogTitle className="text-base font-bold">{editingTour ? "Edit Tour Template" : "Create New Tour Template"}</DialogTitle>
          <DialogDescription className="text-xs">
            Configure high-level tour parameters and execution policies.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          <div className={editingTour ? "grid grid-cols-2 gap-3" : "space-y-1.5"}>
            {editingTour && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Tour ID / Code</Label>
                <Input
                  value={tourCode}
                  disabled
                  className="font-mono text-xs uppercase bg-muted/40 cursor-not-allowed"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Est. Duration (Minutes)</Label>
              <Input
                type="number"
                min={5}
                max={300}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Tour Name *</Label>
            <Input
              value={tourName}
              onChange={(e) => setTourName(e.target.value)}
              placeholder="e.g. Perimeter & Access Control Inspection"
              className="text-sm font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Description / SOP Instructions</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the security inspection procedure..."
              rows={3}
              className="text-xs"
            />
          </div>

          <div className="p-3 rounded-xl border border-border/80 bg-muted/20 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-semibold">Mandatory Execution</Label>
                <p className="text-[11px] text-muted-foreground">Officer must complete this tour during assigned visits.</p>
              </div>
              <Switch checked={isMandatory} onCheckedChange={setIsMandatory} />
            </div>

            <div className="flex items-center justify-between border-t border-border/40 pt-2.5">
              <div>
                <Label className="text-xs font-semibold">Allow Ad-hoc Execution</Label>
                <p className="text-[11px] text-muted-foreground">Field officers can trigger this tour voluntarily during site sessions.</p>
              </div>
              <Switch checked={allowAdHoc} onCheckedChange={setAllowAdHoc} />
            </div>
          </div>

          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-accent hover:bg-accent/90 text-white font-semibold shadow-sm">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              {editingTour ? "Save Changes" : "Create Tour"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// SUB-COMPONENT: CHECKPOINT FORM MODAL
// =============================================================================
function CheckpointFormModal({
  open,
  onClose,
  tourOid,
  editingCheckpoint,
  currentCount,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  tourOid: number;
  editingCheckpoint: Checkpoint | null;
  currentCount: number;
  onSuccess: () => void;
}) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [mode, setMode] = useState<VerificationMode>("GPS_AND_QR");
  const [lat, setLat] = useState<string>("");
  const [lng, setLng] = useState<string>("");
  const [radius, setRadius] = useState<number>(50);
  const [qrVal, setQrVal] = useState<string>("");
  const [isMandatory, setIsMandatory] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (editingCheckpoint) {
      setName(editingCheckpoint.checkpoint_name);
      setDesc(editingCheckpoint.description || "");
      setMode(editingCheckpoint.verification_mode || "GPS_AND_QR");
      setLat(editingCheckpoint.target_latitude !== null && editingCheckpoint.target_latitude !== undefined ? String(editingCheckpoint.target_latitude) : "");
      setLng(editingCheckpoint.target_longitude !== null && editingCheckpoint.target_longitude !== undefined ? String(editingCheckpoint.target_longitude) : "");
      setRadius(editingCheckpoint.geofence_radius_meters || 50);
      setQrVal(editingCheckpoint.qr_code_value || "");
      setIsMandatory(editingCheckpoint.is_mandatory);
    } else {
      setName("");
      setDesc("");
      setMode("GPS_AND_QR");
      setLat("");
      setLng("");
      setRadius(50);
      setQrVal("CP_QR");
      setIsMandatory(true);
    }
  }, [editingCheckpoint, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Checkpoint name is required");
      return;
    }

    const numLat = lat.trim() ? parseFloat(lat) : null;
    const numLng = lng.trim() ? parseFloat(lng) : null;

    if (numLat === null || numLng === null) {
      toast.error("Latitude and Longitude are required for checkpoint location");
      return;
    }

    if (!qrVal.trim()) {
      toast.error("QR Code string is required for physical QR checkpoint");
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingCheckpoint) {
        const finalQr = (qrVal.trim() && !qrVal.startsWith("VIGILO-CP-") && qrVal !== "CP_QR") ? qrVal.trim() : deriveCheckpointQrCode(name.trim());
        const cpOid = editingCheckpoint.oid || editingCheckpoint.checkpoint_oid || 0;
        await tourService.updateCheckpoint(cpOid, {
          checkpoint_name: name.trim(),
          description: desc.trim() || null,
          verification_mode: "GPS_AND_QR",
          target_latitude: numLat,
          target_longitude: numLng,
          geofence_radius_meters: radius,
          qr_code_value: finalQr,
          is_mandatory: isMandatory,
        });
        toast.success("Checkpoint updated");
      } else {
        const finalQr = (qrVal.trim() && !qrVal.startsWith("VIGILO-CP-") && qrVal !== "CP_QR") ? qrVal.trim() : deriveCheckpointQrCode(name.trim());
        await tourService.createCheckpoint(tourOid, {
          checkpoint_name: name.trim(),
          description: desc.trim() || null,
          sequence_order: currentCount + 1,
          verification_mode: "GPS_AND_QR",
          target_latitude: numLat,
          target_longitude: numLng,
          geofence_radius_meters: radius,
          qr_code_value: finalQr,
          is_mandatory: isMandatory,
        });
        toast.success("Checkpoint added");
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to save checkpoint");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">
        <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">
          <DialogTitle className="text-base font-bold">{editingCheckpoint ? "Edit Checkpoint" : "Add Checkpoint Stop"}</DialogTitle>
          <DialogDescription className="text-xs">
            Configure verification technology, physical coordinates, and geofence radius.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Checkpoint Name *</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Main Entrance Boom Barrier"
              className="text-sm font-medium"
            />
          </div>

          <div className="p-3 rounded-xl border border-border/80 bg-muted/20 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <MapPin className="h-4 w-4 text-emerald-500" />
                <span>Geofence Coordinates & Radius</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[11px] text-muted-foreground">Latitude *</Label>
                  <Input
                    type="number"
                    step="0.000001"
                    placeholder="28.6139"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">Longitude *</Label>
                  <Input
                    type="number"
                    step="0.000001"
                    placeholder="77.2090"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <Label className="text-[11px] text-muted-foreground">Radius Tolerance: {radius} meters</Label>
                <input
                  type="range"
                  min="10"
                  max="200"
                  step="5"
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))}
                  className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer mt-1"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl border border-border/80 bg-muted/20 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <QrCode className="h-4 w-4 text-cyan-500" />
                <span>Physical QR Code Value</span>
              </div>
              <Input
                value={qrVal}
                onChange={(e) => setQrVal(e.target.value)}
                placeholder="Token encoded on physical sticker..."
                className="text-xs font-mono"
              />
              <p className="text-[10px] text-muted-foreground">
                Print this string into a QR code and paste it at the physical checkpoint location.
              </p>
            </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Inspection Instructions / Location Hint</Label>
            <Textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="e.g. QR sticker located beside the emergency power breaker cabinet."
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border border-border/80">
            <div>
              <Label className="text-xs font-semibold">Mandatory Checkpoint Stop</Label>
              <p className="text-[11px] text-muted-foreground">Officer cannot complete the tour without verifying this stop.</p>
            </div>
            <Switch checked={isMandatory} onCheckedChange={setIsMandatory} />
          </div>

          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-accent hover:bg-accent/90 text-white font-semibold shadow-sm">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              {editingCheckpoint ? "Update Checkpoint" : "Add Checkpoint"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// SUB-COMPONENT: QUESTION FORM MODAL (ALL 5 RESPONSE TYPES)
// =============================================================================
function QuestionFormModal({
  open,
  onClose,
  checkpointOid,
  editingQuestion,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  checkpointOid: number;
  editingQuestion: Question | null;
  onSuccess: () => void;
}) {
  const [text, setText] = useState("");
  const [respType, setRespType] = useState<ResponseType>("YES_NO");
  const [optionsStr, setOptionsStr] = useState("");
  const [isMandatory, setIsMandatory] = useState(true);
  const [isCritical, setIsCritical] = useState(false);
  const [failureValsStr, setFailureValsStr] = useState("");
  const [photoReq, setPhotoReq] = useState(false);
  const [minPhotos, setMinPhotos] = useState(0);
  const [maxPhotos, setMaxPhotos] = useState(2);
  const [commentOnFail, setCommentOnFail] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (editingQuestion) {
      setText(editingQuestion.question_text);
      setRespType(editingQuestion.response_type);
      setOptionsStr((editingQuestion.options_json || []).join(", "));
      setIsMandatory(editingQuestion.is_mandatory);
      setIsCritical(editingQuestion.is_critical);
      setFailureValsStr((editingQuestion.failure_values_json || []).join(", "));
      setPhotoReq(editingQuestion.photo_required);
      setMinPhotos(editingQuestion.min_photos);
      setMaxPhotos(editingQuestion.max_photos);
      setCommentOnFail(editingQuestion.comment_required_on_failure);
    } else {
      setText("");
      setRespType("YES_NO");
      setOptionsStr("");
      setIsMandatory(true);
      setIsCritical(false);
      setFailureValsStr("NO");
      setPhotoReq(false);
      setMinPhotos(0);
      setMaxPhotos(2);
      setCommentOnFail(true);
    }
  }, [editingQuestion, open]);

  // Handle Response Type Change Defaults
  const handleTypeChange = (newType: ResponseType) => {
    setRespType(newType);
    if (newType === "YES_NO") {
      setFailureValsStr("NO");
    } else if (newType === "SATISFACTORY_UNSATISFACTORY") {
      setFailureValsStr("UNSATISFACTORY");
    } else if (newType === "RATING") {
      setFailureValsStr("1, 2");
    } else {
      setFailureValsStr("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      toast.error("Question text is required");
      return;
    }

    const optionsList =
      respType === "MULTIPLE_CHOICE"
        ? optionsStr
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : null;

    if (respType === "MULTIPLE_CHOICE" && (!optionsList || optionsList.length < 2)) {
      toast.error("Please provide at least 2 comma-separated options for multiple choice questions");
      return;
    }

    const failureList = failureValsStr
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      if (editingQuestion) {
        const qOid = editingQuestion.oid || editingQuestion.question_oid || 0;
        await tourService.updateQuestion(qOid, {
          question_text: text.trim(),
          response_type: respType,
          options_json: optionsList,
          is_mandatory: isMandatory,
          is_critical: false,
          failure_values_json: failureList.length > 0 ? failureList : null,
          photo_required: photoReq,
          min_photos: photoReq ? Math.max(1, minPhotos) : 0,
          max_photos: photoReq ? Math.max(minPhotos, maxPhotos) : 0,
          comment_required_on_failure: commentOnFail,
        });
        toast.success("Question updated");
      } else {
        await tourService.createQuestion(checkpointOid, {
          question_text: text.trim(),
          sequence_order: 1,
          response_type: respType,
          options_json: optionsList,
          is_mandatory: isMandatory,
          is_critical: false,
          failure_values_json: failureList.length > 0 ? failureList : null,
          photo_required: photoReq,
          min_photos: photoReq ? Math.max(1, minPhotos) : 0,
          max_photos: photoReq ? Math.max(minPhotos, maxPhotos) : 0,
          comment_required_on_failure: commentOnFail,
        });
        toast.success("Question added");
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to save question");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] sm:max-w-xl max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">
        <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">
          <DialogTitle className="text-base font-bold">{editingQuestion ? "Edit Checkpoint Question" : "Add Checkpoint Question"}</DialogTitle>
          <DialogDescription className="text-xs">
            Configure response type, failure triggers, and required evidence.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Question Text *</Label>
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Is emergency fire exit unlocked and unobstructed?"
              className="text-sm font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Response Type</Label>
            <Select value={respType} onValueChange={(val: ResponseType) => handleTypeChange(val)}>
              <SelectTrigger className="text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RESPONSE_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">{t.label}</span>
                      <span className="text-[10px] text-muted-foreground">{t.desc}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {respType === "MULTIPLE_CHOICE" && (
            <div className="space-y-1.5 p-3 rounded-xl border border-border/80 bg-muted/20">
              <Label className="text-xs font-semibold">Choice Options (Comma-separated)</Label>
              <Input
                value={optionsStr}
                onChange={(e) => setOptionsStr(e.target.value)}
                placeholder="Good, Fair, Needs Maintenance, Damaged"
                className="text-xs"
              />
            </div>
          )}

          <div className="space-y-1.5 p-3 rounded-xl border border-border/80 bg-muted/20">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-semibold">Defect / Failure Trigger Values</Label>
                <p className="text-[10px] text-muted-foreground">
                  If officer selects any of these answers, the question is flagged as a DEFECT.
                </p>
              </div>
            </div>
            <Input
              value={failureValsStr}
              onChange={(e) => setFailureValsStr(e.target.value)}
              placeholder="e.g. NO, UNSATISFACTORY, 1, 2"
              className="text-xs uppercase font-mono"
            />
          </div>

          <div className="p-3 rounded-xl border border-border/80">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-semibold">Mandatory Answer</Label>
                <p className="text-[10px] text-muted-foreground">Cannot skip</p>
              </div>
              <Switch checked={isMandatory} onCheckedChange={setIsMandatory} />
            </div>
          </div>

          <div className="p-3 rounded-xl border border-border/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-cyan-500" />
                <div>
                  <Label className="text-xs font-semibold">Photo Evidence Required</Label>
                  <p className="text-[10px] text-muted-foreground">Officer must capture photographic proof</p>
                </div>
              </div>
              <Switch checked={photoReq} onCheckedChange={setPhotoReq} />
            </div>

            {photoReq && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/40">
                <div>
                  <Label className="text-[11px] text-muted-foreground">Min Photos</Label>
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={minPhotos}
                    onChange={(e) => setMinPhotos(Number(e.target.value))}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">Max Photos</Label>
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={maxPhotos}
                    onChange={(e) => setMaxPhotos(Number(e.target.value))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border border-border/80">
            <div>
              <Label className="text-xs font-semibold">Mandatory Remark on Failure</Label>
              <p className="text-[10px] text-muted-foreground">Requires explanation if answer is failed</p>
            </div>
            <Switch checked={commentOnFail} onCheckedChange={setCommentOnFail} />
          </div>

          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-accent hover:bg-accent/90 text-white font-semibold shadow-sm">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              {editingQuestion ? "Update Question" : "Add Question"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// SUB-COMPONENT: ASSIGN TOUR MODAL (MULTI-SITE / MULTI-TOUR)
// =============================================================================
function AssignTourModal({
  open,
  onClose,
  tours,
  sites,
  defaultBranchOid,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  tours: Tour[];
  sites: SiteItem[];
  defaultBranchOid: number;
  onSuccess: () => void;
}) {
  const [selectedTourOid, setSelectedTourOid] = useState<number | undefined>(tours[0]?.oid);
  const [selectedSiteOids, setSelectedSiteOids] = useState<number[]>([]);
  const [frequency, setFrequency] = useState<string>("EVERY_VISIT");
  const [sequence, setSequence] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [siteSearch, setSiteSearch] = useState<string>("");

  useEffect(() => {
    if (tours.length > 0 && !selectedTourOid) {
      setSelectedTourOid(tours[0].oid);
    }
  }, [tours]);

  const filteredSites = useMemo(() => {
    return sites.filter((s) => s.name.toLowerCase().includes(siteSearch.toLowerCase()));
  }, [sites, siteSearch]);

  const handleToggleSite = (sOid: number) => {
    setSelectedSiteOids((prev) =>
      prev.includes(sOid) ? prev.filter((id) => id !== sOid) : [...prev, sOid]
    );
  };

  const handleSelectAllSites = () => {
    if (selectedSiteOids.length === filteredSites.length) {
      setSelectedSiteOids([]);
    } else {
      setSelectedSiteOids(filteredSites.map((s) => s.oid));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTourOid) {
      toast.error("Please select a tour template");
      return;
    }
    if (selectedSiteOids.length === 0) {
      toast.error("Please select at least one client site to assign");
      return;
    }

    setIsSubmitting(true);
    try {
      await tourService.assignTourToSites({
        tour_oid: selectedTourOid,
        site_oids: selectedSiteOids,
        branch_oid: defaultBranchOid,
        tour_sequence: sequence,
        assignment_frequency: frequency,
      });
      toast.success(`Tour successfully assigned to ${selectedSiteOids.length} site(s)`);
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to create tour assignments");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-5 pb-3 border-b border-border/80">
          <DialogTitle>Assign Tour to Sites</DialogTitle>
          <DialogDescription>
            Schedule dynamic inspections for field officers across client sites.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Select Tour Template *</Label>
              <Select
                value={selectedTourOid ? String(selectedTourOid) : ""}
                onValueChange={(val) => setSelectedTourOid(Number(val))}
              >
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Choose a tour..." />
                </SelectTrigger>
                <SelectContent>
                  {tours
                    .filter((t) => t.is_active)
                    .map((t) => (
                      <SelectItem key={t.oid} value={String(t.oid)}>
                        {t.tour_name} ({t.tour_code})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
{/* Sites Picker */}
            <div className="space-y-2 pt-2 border-t border-border/60">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Select Sites ({selectedSiteOids.length} selected)
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleSelectAllSites}
                  className="h-6 text-[11px] text-accent hover:text-accent"
                >
                  {selectedSiteOids.length === filteredSites.length ? "Deselect All" : "Select All"}
                </Button>
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Filter site list..."
                  value={siteSearch}
                  onChange={(e) => setSiteSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>

              <div className="border border-border/80 rounded-xl max-h-48 overflow-y-auto divide-y divide-border/40 custom-scrollbar">
                {filteredSites.length === 0 ? (
                  <p className="p-4 text-xs text-center text-muted-foreground">No sites found.</p>
                ) : (
                  filteredSites.map((s) => {
                    const isChecked = selectedSiteOids.includes(s.oid);
                    return (
                      <div
                        key={s.oid}
                        onClick={() => handleToggleSite(s.oid)}
                        className={cn(
                          "flex items-center justify-between p-2.5 px-3 text-xs cursor-pointer transition-colors hover:bg-muted/40",
                          isChecked && "bg-accent/5 font-semibold text-accent"
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{s.name}</span>
                        </div>
                        <div
                          className={cn(
                            "w-4 h-4 rounded border flex items-center justify-center transition-colors",
                            isChecked ? "bg-accent border-accent text-white" : "border-muted-foreground/40"
                          )}
                        >
                          {isChecked && <Check className="h-3 w-3" />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-accent hover:bg-accent/90 text-white font-semibold">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Assign to Sites ({selectedSiteOids.length})
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
