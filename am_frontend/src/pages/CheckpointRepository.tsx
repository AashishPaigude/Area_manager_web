import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  MapPin,
  QrCode,
  ShieldCheck,
  Compass,
  Loader2,
  RefreshCw,
  Layers,
  Table as TableIcon,
  AlertTriangle,
  ExternalLink,
  Copy,
  Check,
  X,
  Building2,
  Calendar,
  Navigation,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { StandardPagination } from "@/components/ui/StandardPagination";
import { SiteSelect, SiteOption } from "@/components/ui/site-select";
import { toast } from "sonner";
import {
  tourService,
  Tour,
  Checkpoint,
  VerificationMode,
  TourAssignment,
  CreateCheckpointPayload,
  UpdateCheckpointPayload,
} from "@/services/tourService";
import { getSites, getClients, SiteItem, Client } from "@/services/visitService";
import { canManageChecklists, getStoredUserIdentity } from "@/lib/auth";
import { deriveCheckpointQrCode } from "@/lib/utils";

interface FlatCheckpointItem extends Checkpoint {
  tourOid: number;
  tourName: string;
  tourCode: string;
  tourDesc?: string | null;
  tourCreated?: string | null;
}

export default function CheckpointRepository() {
  const navigate = useNavigate();
  const canManage = canManageChecklists();
  const currentUser = getStoredUserIdentity();

  // Primary Data States
  const [tours, setTours] = useState<Tour[]>([]);
  const [flatCheckpoints, setFlatCheckpoints] = useState<FlatCheckpointItem[]>([]);
  const [assignments, setAssignments] = useState<TourAssignment[]>([]);
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [selectedTourFilter, setSelectedTourFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"tour-wise" | "all">("tour-wise");

  // Pagination for "All Checkpoints" View
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Add Checkpoint Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [addMode, setAddMode] = useState<"new" | "copy">("new");
  const [formTourOid, setFormTourOid] = useState<number | "">("");
  const [formSequence, setFormSequence] = useState<number>(1);
  const [formName, setFormName] = useState<string>("");
  const [formDesc, setFormDesc] = useState<string>("");
  const [formMode, setFormMode] = useState<VerificationMode>("GPS_AND_QR");
  const [formLat, setFormLat] = useState<string>("");
  const [formLng, setFormLng] = useState<string>("");
  const [formRadius, setFormRadius] = useState<number>(50);
  const [formQrCode, setFormQrCode] = useState<string>("");
  const [formIsMandatory, setFormIsMandatory] = useState<boolean>(true);
  const [selectedCopyCpOid, setSelectedCopyCpOid] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Edit Checkpoint Modal States
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [editingCheckpoint, setEditingCheckpoint] = useState<FlatCheckpointItem | null>(null);
  const [editFormName, setEditFormName] = useState<string>("");
  const [editFormSequence, setEditFormSequence] = useState<number>(1);
  const [editFormQrCode, setEditFormQrCode] = useState<string>("");
  const [editFormMode, setEditFormMode] = useState<VerificationMode>("GPS_AND_QR");
  const [editFormLat, setEditFormLat] = useState<string>("");
  const [editFormLng, setEditFormLng] = useState<string>("");
  const [editFormRadius, setEditFormRadius] = useState<number>(50);
  const [editFormDesc, setEditFormDesc] = useState<string>("");
  const [editFormMandatory, setEditFormMandatory] = useState<boolean>(true);

  // QR Code Preview Modal State
  const [previewQrItem, setPreviewQrItem] = useState<FlatCheckpointItem | null>(null);

  // Delete Alert State
  const [deleteTarget, setDeleteTarget] = useState<FlatCheckpointItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isCapturingAddGps, setIsCapturingAddGps] = useState<boolean>(false);
  const [isCapturingEditGps, setIsCapturingEditGps] = useState<boolean>(false);

  const handleFetchAddGps = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }
    setIsCapturingAddGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsCapturingAddGps(false);
        setFormLat(pos.coords.latitude.toFixed(6));
        setFormLng(pos.coords.longitude.toFixed(6));
        toast.success(`Captured GPS: ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)} (±${Math.round(pos.coords.accuracy)}m)`);
      },
      (err) => {
        setIsCapturingAddGps(false);
        toast.error(`Could not acquire GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleFetchEditGps = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }
    setIsCapturingEditGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsCapturingEditGps(false);
        setEditFormLat(pos.coords.latitude.toFixed(6));
        setEditFormLng(pos.coords.longitude.toFixed(6));
        toast.success(`Captured GPS: ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)} (±${Math.round(pos.coords.accuracy)}m)`);
      },
      (err) => {
        setIsCapturingEditGps(false);
        toast.error(`Could not acquire GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Copy Feedback
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // =============================================================================
  // DATA FETCHING & SYNCHRONIZATION
  // =============================================================================

  const fetchAllData = async (showRefresh = false) => {
    if (showRefresh) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const [tourList, assignList, sitesList, clientsList] = await Promise.all([
        tourService.getTours(),
        tourService.getAssignments().catch(() => [] as TourAssignment[]),
        getSites().catch(() => [] as SiteItem[]),
        getClients().catch(() => [] as Client[]),
      ]);

      setTours(tourList || []);
      setAssignments(assignList || []);
      setSites(sitesList || []);
      setClients(clientsList || []);

      // Fetch blueprints concurrently to collect all checkpoint items
      const flatList: FlatCheckpointItem[] = [];
      await Promise.all(
        (tourList || []).map(async (t) => {
          try {
            const bp = await tourService.getTourBlueprint(t.oid);
            (bp?.checkpoints || []).forEach((cp) => {
              flatList.push({
                ...cp,
                tourOid: t.oid,
                tourName: t.tour_name,
                tourCode: t.tour_code,
                tourDesc: t.description,
                tourCreated: t.created_at,
              });
            });
          } catch {
            // Blueprint might be empty for new tours
          }
        })
      );

      // Sort checkpoints by tour and sequence order
      flatList.sort((a, b) => {
        if (a.tourOid !== b.tourOid) return a.tourOid - b.tourOid;
        return (a.sequence_order || 0) - (b.sequence_order || 0);
      });

      setFlatCheckpoints(flatList);
    } catch (err: any) {
      console.error("Failed to load checkpoints repository:", err);
      toast.error(err.response?.data?.detail || "Failed to load checkpoints.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // =============================================================================
  // SITE & CLIENT LOOKUP HELPERS
  // =============================================================================

  const clientMap = useMemo(() => {
    const map = new Map<number, string>();
    clients.forEach((c) => {
      map.set(c.oid, c.name);
    });
    return map;
  }, [clients]);

  // Site options for SiteSelect filter
  const siteOptions: SiteOption[] = useMemo(() => {
    return sites.map((s) => {
      const cName = s.client_name || (s.client_oid ? clientMap.get(s.client_oid) : null);
      return {
        id: s.oid,
        name: s.name,
        client_name: cName || null,
        company: cName || null,
        address: cName ? `Client: ${cName}` : "",
      };
    });
  }, [sites, clientMap]);

  // Set of tour OIDs assigned to the selected site
  const siteAssignedTourOids = useMemo(() => {
    if (!selectedSiteId) return null;
    const tourOids = new Set<number>();
    assignments.forEach((a) => {
      if (a.site_oid === selectedSiteId) {
        tourOids.add(a.tour_oid);
      }
    });
    return tourOids;
  }, [selectedSiteId, assignments]);

  // Filtered tours for the Tour dropdown
  const filteredToursForDropdown = useMemo(() => {
    if (!siteAssignedTourOids) return tours;
    return tours.filter((t) => siteAssignedTourOids.has(t.oid));
  }, [tours, siteAssignedTourOids]);

  // =============================================================================
  // FILTERED CHECKPOINTS & METRICS
  // =============================================================================

  const filteredCheckpoints = useMemo(() => {
    return flatCheckpoints.filter((cp) => {
      // 1. Site filter
      if (siteAssignedTourOids && !siteAssignedTourOids.has(cp.tourOid)) {
        return false;
      }

      // 2. Tour filter
      if (selectedTourFilter !== "ALL" && String(cp.tourOid) !== selectedTourFilter) {
        return false;
      }

      // 3. Search query
      const q = searchTerm.trim().toLowerCase();
      if (q) {
        const matchName = cp.checkpoint_name.toLowerCase().includes(q);
        const matchQr = (cp.qr_code_value || "").toLowerCase().includes(q);
        const matchDesc = (cp.description || "").toLowerCase().includes(q);
        const matchTour = cp.tourName.toLowerCase().includes(q) || cp.tourCode.toLowerCase().includes(q);
        if (!matchName && !matchQr && !matchDesc && !matchTour) return false;
      }

      return true;
    });
  }, [flatCheckpoints, siteAssignedTourOids, selectedTourFilter, searchTerm]);

  // Grouped by Tour structure (Tour-Wise view)
  const groupedCheckpoints = useMemo(() => {
    // Determine which tours to display
    let targetTours = tours;
    if (siteAssignedTourOids) {
      targetTours = targetTours.filter((t) => siteAssignedTourOids.has(t.oid));
    }
    if (selectedTourFilter !== "ALL") {
      targetTours = targetTours.filter((t) => String(t.oid) === selectedTourFilter);
    }

    const map: Record<number, { tour: Tour; checkpoints: FlatCheckpointItem[] }> = {};
    targetTours.forEach((t) => {
      map[t.oid] = { tour: t, checkpoints: [] };
    });

    filteredCheckpoints.forEach((cp) => {
      if (map[cp.tourOid]) {
        map[cp.tourOid].checkpoints.push(cp);
      }
    });

    // If searching, only show tours that have matching checkpoints;
    // otherwise show all matching tours so user can see empty tours with "+ Add to Tour"
    const result = Object.values(map);
    if (searchTerm.trim()) {
      return result.filter((g) => g.checkpoints.length > 0);
    }
    return result;
  }, [tours, siteAssignedTourOids, selectedTourFilter, filteredCheckpoints, searchTerm]);

  // Pagination for "All Checkpoints" view
  const totalItems = filteredCheckpoints.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const allCheckpointsStartIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedAll = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredCheckpoints.slice(start, start + pageSize);
  }, [filteredCheckpoints, safeCurrentPage, pageSize]);

  // Total checkpoints count badge
  const totalCheckpointsCount = filteredCheckpoints.length;

  // Format creation dates
  const formatDate = (isoString?: string | null) => {
    if (!isoString) return "Oct 24, 2026";
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "Oct 24, 2026";
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "Oct 24, 2026";
    }
  };

  // =============================================================================
  // MODAL HANDLERS (ADD, EDIT, DELETE, COPY)
  // =============================================================================

  const handleOpenAddModal = (defaultTourOid?: number) => {
    const targetTourId = defaultTourOid || (tours[0]?.oid ?? "");
    setFormTourOid(targetTourId);
    const existingCount = flatCheckpoints.filter((c) => c.tourOid === targetTourId).length;
    setFormSequence(existingCount + 1);
    setFormName("");
    setFormDesc("");
    setFormMode("GPS_AND_QR");
    setFormLat("");
    setFormLng("");
    setFormRadius(50);
    setFormQrCode("CP_QR");
    setFormIsMandatory(true);
    setAddMode("new");
    setSelectedCopyCpOid("");
    setIsAddModalOpen(true);
  };

  const handleTourChangeInAddModal = (newTourOid: number) => {
    setFormTourOid(newTourOid);
    const existingCount = flatCheckpoints.filter((c) => c.tourOid === newTourOid).length;
    setFormSequence(existingCount + 1);
  };

  const handleSelectCopyCheckpoint = (cpOidStr: string) => {
    setSelectedCopyCpOid(cpOidStr);
    const found = flatCheckpoints.find((c) => String(c.oid || c.checkpoint_oid) === cpOidStr);
    if (found) {
      setFormName(found.checkpoint_name);
      setFormDesc(found.description || "");
      setFormMode(found.verification_mode || "GPS_AND_QR");
      setFormLat(found.target_latitude !== null && found.target_latitude !== undefined ? String(found.target_latitude) : "");
      setFormLng(found.target_longitude !== null && found.target_longitude !== undefined ? String(found.target_longitude) : "");
      setFormRadius(found.geofence_radius_meters || 50);
      setFormQrCode(found.qr_code_value && !found.qr_code_value.startsWith("VIGILO-CP-") ? found.qr_code_value : deriveCheckpointQrCode(found.checkpoint_name));
      setFormIsMandatory(found.is_mandatory ?? true);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTourOid) {
      toast.error("Please select a target Tour.");
      return;
    }
    if (!formName.trim()) {
      toast.error("Checkpoint Name is required.");
      return;
    }

    const payload: CreateCheckpointPayload = {
      checkpoint_name: formName.trim(),
      description: formDesc.trim() || undefined,
      sequence_order: Number(formSequence) || 1,
      verification_mode: "GPS_AND_QR",
      target_latitude: formLat.trim() ? parseFloat(formLat) : undefined,
      target_longitude: formLng.trim() ? parseFloat(formLng) : undefined,
      geofence_radius_meters: formRadius,
      qr_code_value: formQrCode.trim() || undefined,
      is_mandatory: formIsMandatory,
    };

    setIsSubmitting(true);
    try {
      await tourService.createCheckpoint(Number(formTourOid), payload);
      toast.success(`Checkpoint "${payload.checkpoint_name}" added to tour.`);
      setIsAddModalOpen(false);
      fetchAllData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to save checkpoint.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditModal = (item: FlatCheckpointItem) => {
    setEditingCheckpoint(item);
    setEditFormName(item.checkpoint_name);
    setEditFormSequence(item.sequence_order || 1);
    setEditFormQrCode(item.qr_code_value && !item.qr_code_value.startsWith("VIGILO-CP-") ? item.qr_code_value : deriveCheckpointQrCode(item.checkpoint_name));
    setEditFormMode(item.verification_mode || "GPS_AND_QR");
    setEditFormLat(item.target_latitude !== null && item.target_latitude !== undefined ? String(item.target_latitude) : "");
    setEditFormLng(item.target_longitude !== null && item.target_longitude !== undefined ? String(item.target_longitude) : "");
    setEditFormRadius(item.geofence_radius_meters || 50);
    setEditFormDesc(item.description || "");
    setEditFormMandatory(item.is_mandatory ?? true);
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCheckpoint) return;
    if (!editFormName.trim()) {
      toast.error("Checkpoint Name is required.");
      return;
    }

    const cpOid = editingCheckpoint.oid || editingCheckpoint.checkpoint_oid || 0;
    const payload: UpdateCheckpointPayload = {
      checkpoint_name: editFormName.trim(),
      description: editFormDesc.trim() || undefined,
      sequence_order: Number(editFormSequence) || 1,
      verification_mode: "GPS_AND_QR",
      target_latitude: editFormLat.trim() ? parseFloat(editFormLat) : undefined,
      target_longitude: editFormLng.trim() ? parseFloat(editFormLng) : undefined,
      geofence_radius_meters: editFormRadius,
      qr_code_value: editFormQrCode.trim() || undefined,
      is_mandatory: editFormMandatory,
    };

    setIsSubmitting(true);
    try {
      await tourService.updateCheckpoint(cpOid, payload);
      toast.success(`Checkpoint "${payload.checkpoint_name}" updated.`);
      setIsEditModalOpen(false);
      fetchAllData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to update checkpoint.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const cpOid = deleteTarget.oid || deleteTarget.checkpoint_oid || 0;
    setIsDeleting(true);
    try {
      await tourService.deleteCheckpoint(cpOid);
      toast.success(`Checkpoint "${deleteTarget.checkpoint_name}" deleted.`);
      setDeleteTarget(null);
      fetchAllData();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Failed to delete checkpoint.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyQrToken = (token: string, id: number) => {
    navigator.clipboard.writeText(token);
    setCopiedId(id);
    toast.success("QR Token copied to clipboard!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  // =============================================================================
  // RENDER JSX
  // =============================================================================

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto pb-16 min-w-0 max-w-full overflow-hidden animate-in fade-in duration-200">
      {/* =================================================================== */}
      {/* 1. PAGE HEADER */}
      {/* =================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <MapPin className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            Checkpoint Repository
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            View & manage sequential checkpoints organized by inspection tours.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchAllData(true)}
            disabled={isRefreshing || isLoading}
            className="h-9 px-3.5 text-xs font-semibold gap-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl shadow-2xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-blue-600" : ""}`} />
            Refresh
          </Button>

          {canManage && (
            <Button
              size="sm"
              onClick={() => handleOpenAddModal()}
              disabled={tours.length === 0}
              className="h-9 px-4 text-xs font-semibold gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition-all"
            >
              <Plus className="h-4 w-4" />
              Add Checkpoint
            </Button>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* 2. SITE & TOUR FILTER PANEL */}
      {/* =================================================================== */}
      <div className="w-full p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          {/* Site Selector on the Left */}
          <div className="w-full sm:w-64">
            <SiteSelect
              sites={siteOptions}
              value={selectedSiteId ? String(selectedSiteId) : "ALL"}
              onValueChange={(val) => {
                setSelectedSiteId(val === "ALL" || !val ? null : Number(val));
                setCurrentPage(1);
              }}
              showAllOption={true}
              allOptionLabel="All Sites"
              allOptionValue="ALL"
              placeholder="Filter by Site..."
              triggerClassName="w-full h-10 border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-950/50 text-slate-900 dark:text-slate-100 text-xs font-medium"
            />
          </div>

          {/* Filter Tour Dropdown */}
          <div className="w-full sm:w-60">
            <Select
              value={selectedTourFilter}
              onValueChange={(val) => {
                setSelectedTourFilter(val);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-10 border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-950/50 text-slate-900 dark:text-slate-100 text-xs font-medium">
                <SelectValue placeholder="Filter Tour..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Tours</SelectItem>
                {filteredToursForDropdown.map((t) => (
                  <SelectItem key={t.oid} value={String(t.oid)}>
                    {t.tour_code} - {t.tour_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Tour Wise / All Checkpoints Segmented Toggle */}
          <div className="flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={() => setViewMode("tour-wise")}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                viewMode === "tour-wise"
                  ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Tour Wise
            </button>
            <button
              type="button"
              onClick={() => setViewMode("all")}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                viewMode === "all"
                  ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              All Checkpoints
            </button>
          </div>
        </div>

        {/* Total Checkpoint Count on the Right */}
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0">
          <span className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-mono text-slate-800 dark:text-slate-200">
            <strong className="text-blue-600 dark:text-blue-400 text-sm">{totalCheckpointsCount}</strong> Checkpoints
          </span>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 3. SEARCH TOOLBAR */}
      {/* =================================================================== */}
      <div className="relative w-full">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
        <Input
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1);
          }}
          placeholder="Search checkpoints by name or QR Code..."
          className="w-full pl-10 h-11 border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs sm:text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-2xs"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm("")}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* =================================================================== */}
      {/* 4. MAIN CHECKPOINT DISPLAY */}
      {/* =================================================================== */}
      {isLoading ? (
        <Card className="p-16 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-3 border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Loading checkpoint repositories...
          </span>
        </Card>
      ) : viewMode === "tour-wise" ? (
        /* =================================================================== */
        /* TOUR-WISE GROUPED CHECKPOINT DISPLAY */
        /* =================================================================== */
        <div className="space-y-6">
          {groupedCheckpoints.length === 0 ? (
            <Card className="p-16 text-center border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900">
              <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                <MapPin className="h-10 w-10 text-slate-300 dark:text-slate-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  No Checkpoints Found
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {searchTerm || selectedTourFilter !== "ALL" || selectedSiteId
                    ? "No checkpoints match the selected filters. Try broadening your criteria."
                    : "Create checkpoints or assign stops to tours to view them here."}
                </p>
              </div>
            </Card>
          ) : (
            groupedCheckpoints.map(({ tour, checkpoints }) => (
              <Card
                key={tour.oid}
                className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-xs"
              >
                {/* Tour Card Header */}
                <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                      <Compass className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
                          {tour.tour_name}
                        </h3>
                        <Badge
                          variant="outline"
                          className="font-mono text-[10px] uppercase font-bold border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                        >
                          {tour.tour_code}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {tour.description || "Sequential checkpoint tour route for inspection and compliance."}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <Badge className="bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 text-xs font-semibold px-2.5 py-1 rounded-lg">
                      {checkpoints.length} Checkpoints
                    </Badge>
                    {canManage && (
                      <Button
                        size="sm"
                        onClick={() => handleOpenAddModal(tour.oid)}
                        className="h-8 text-xs font-semibold gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shadow-xs rounded-xl"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add to Tour
                      </Button>
                    )}
                  </div>
                </div>

                {/* Checkpoint Table Inside Tour Card */}
                {checkpoints.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No checkpoints configured for this tour yet. Click{" "}
                    <span className="font-semibold text-blue-600 dark:text-blue-400">"+ Add to Tour"</span> to define the first stop.
                  </div>
                ) : (
                  <div className="overflow-x-auto w-full">
                    <Table className="w-full text-xs min-w-[850px]">
                      <TableHeader className="bg-slate-50/80 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800">
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] w-16 px-3 py-3 text-center">
                            #
                          </TableHead>
                          <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3">
                            Checkpoint Name
                          </TableHead>
                          <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 w-48">
                            QR Code
                          </TableHead>
                          <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 w-36 text-center">
                            Sequence
                          </TableHead>
                          <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 w-36">
                            Created At
                          </TableHead>
                          <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 text-right w-24">
                            Actions
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {checkpoints.map((cp, idx) => {
                          const qrVal = cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-") ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name);
                          const isCopied = copiedId === (cp.oid || cp.checkpoint_oid);

                          return (
                            <TableRow
                              key={cp.oid || cp.checkpoint_oid}
                              className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              {/* 1. Row Index */}
                              <TableCell className="px-3 py-3 text-center">
                                <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 font-mono">
                                  {idx + 1}
                                </span>
                              </TableCell>

                              {/* 2. Checkpoint Name */}
                              <TableCell className="px-4 py-3">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                                      {cp.checkpoint_name}
                                    </span>
                                    {cp.is_mandatory && (
                                      <Badge className="text-[9px] font-bold uppercase bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 px-1.5 py-0 rounded">
                                        Required
                                      </Badge>
                                    )}
                                  </div>
                                  {cp.description && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                      {cp.description}
                                    </p>
                                  )}
                                </div>
                              </TableCell>

                              {/* 3. QR Code */}
                              <TableCell className="px-4 py-3">
                                {qrVal ? (
                                  <div className="flex items-center gap-1.5">
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-xs">
                                      <QrCode className="h-3.5 w-3.5 shrink-0" />
                                      <span className="truncate max-w-[110px]" title={qrVal}>
                                        {qrVal}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setPreviewQrItem(cp)}
                                      className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                                      title="View QR Code"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-600 text-xs italic">—</span>
                                )}
                              </TableCell>

                              {/* 4. Sequence Numbering */}
                              <TableCell className="px-4 py-3 text-center">
                                <div className="flex items-center justify-center">
                                  <div className="h-7 w-7 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 font-bold font-mono text-xs flex items-center justify-center">
                                    {cp.sequence_order ?? (idx + 1)}
                                  </div>
                                </div>
                              </TableCell>

                              {/* 5. Created At */}
                              <TableCell className="px-4 py-3">
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  {formatDate(cp.created_at || tour.created_at)}
                                </span>
                              </TableCell>

                              {/* 6. Actions */}
                              <TableCell className="px-4 py-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  {canManage && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleOpenEditModal(cp)}
                                      className="h-7 w-7 p-0 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"
                                      title="Edit Checkpoint"
                                    >
                                      <Edit className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canManage && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setDeleteTarget(cp)}
                                      className="h-7 w-7 p-0 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                                      title="Delete Checkpoint"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      ) : (
        /* =================================================================== */
        /* 5. ALL CHECKPOINTS CONSOLIDATED VIEW */
        /* =================================================================== */
        <Card className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
          <div className="overflow-x-auto w-full">
            <Table className="w-full text-xs min-w-[950px]">
              <TableHeader className="bg-slate-50/80 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] w-16 px-3 py-3 text-center">
                    #
                  </TableHead>
                  <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3">
                    Checkpoint Name
                  </TableHead>
                  <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 w-52">
                    Associated Tour
                  </TableHead>
                  <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 w-48">
                    QR Code
                  </TableHead>
                  <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 w-36 text-center">
                    Sequence
                  </TableHead>
                  <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 w-36">
                    Created At
                  </TableHead>
                  <TableHead className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] px-4 py-3 text-right w-24">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginatedAll.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <MapPin className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          No Checkpoints Found
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {searchTerm || selectedTourFilter !== "ALL" || selectedSiteId
                            ? "No checkpoints match the active filters."
                            : "No checkpoints configured yet."}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedAll.map((cp, idx) => {
                    const qrVal = cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-") ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name);

                    return (
                      <TableRow
                        key={`${cp.tourOid}-${cp.oid || cp.checkpoint_oid}`}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* # */}
                        <TableCell className="px-3 py-3 text-center">
                          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 font-mono">
                            {allCheckpointsStartIndex + idx + 1}
                          </span>
                        </TableCell>

                        {/* Checkpoint Name */}
                        <TableCell className="px-4 py-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                                {cp.checkpoint_name}
                              </span>
                              {cp.is_mandatory && (
                                <Badge className="text-[9px] font-bold uppercase bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 px-1.5 py-0 rounded">
                                  Required
                                </Badge>
                              )}
                            </div>
                            {cp.description && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                {cp.description}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        {/* Associated Tour */}
                        <TableCell className="px-4 py-3">
                          <div className="space-y-0.5">
                            <span className="font-mono text-[10px] font-bold text-blue-600 dark:text-blue-400 block">
                              {cp.tourCode}
                            </span>
                            <span className="font-medium text-xs text-slate-900 dark:text-slate-100 line-clamp-1">
                              {cp.tourName}
                            </span>
                          </div>
                        </TableCell>

                        {/* QR Code */}
                        <TableCell className="px-4 py-3">
                          {qrVal ? (
                            <div className="flex items-center gap-1.5">
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-xs">
                                <QrCode className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate max-w-[100px]" title={qrVal}>
                                  {qrVal}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPreviewQrItem(cp)}
                                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                                title="View QR Code"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600 text-xs italic">—</span>
                          )}
                        </TableCell>

                        {/* Sequence Numbering */}
                        <TableCell className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center">
                            <div className="h-7 w-7 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 font-bold font-mono text-xs flex items-center justify-center">
                              {cp.sequence_order ?? (idx + 1)}
                            </div>
                          </div>
                        </TableCell>

                        {/* Created At */}
                        <TableCell className="px-4 py-3">
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {formatDate(cp.created_at || cp.tourCreated)}
                          </span>
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEditModal(cp)}
                                className="h-7 w-7 p-0 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"
                                title="Edit Checkpoint"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteTarget(cp)}
                                className="h-7 w-7 p-0 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                                title="Delete Checkpoint"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {filteredCheckpoints.length > 0 && (
            <StandardPagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              totalRecords={totalItems}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              unit="checkpoints"
            />
          )}
        </Card>
      )}

      {/* =================================================================== */}
      {/* 6. ADD CHECKPOINT MODAL (VIEWPORT CLAMPED) */}
      {/* =================================================================== */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl">
          {/* Pinned Header */}
          <DialogHeader className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800/80 shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
              Add New Checkpoint Stop
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Configure geofence coordinates, verification technology, and physical QR token.
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable Form Body */}
          <form onSubmit={handleAddSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4 custom-scrollbar">
              {/* Target Tour Selection */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Target Tour *
                </Label>
                <Select
                  value={formTourOid ? String(formTourOid) : ""}
                  onValueChange={(val) => handleTourChangeInAddModal(Number(val))}
                >
                  <SelectTrigger className="h-10 text-xs border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl">
                    <SelectValue placeholder="Select target tour..." />
                  </SelectTrigger>
                  <SelectContent>
                    {tours.map((t) => (
                      <SelectItem key={t.oid} value={String(t.oid)}>
                        {t.tour_code} - {t.tour_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Mode Toggle: Create New vs Copy from Existing */}
              {flatCheckpoints.length > 0 && (
                <div className="flex items-center gap-2 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/60">
                  <button
                    type="button"
                    onClick={() => setAddMode("new")}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      addMode === "new"
                        ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Create New Stop
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddMode("copy")}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      addMode === "copy"
                        ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Copy from Existing Checkpoint
                  </button>
                </div>
              )}

              {/* If Copy Mode: Select Existing Checkpoint */}
              {addMode === "copy" && (
                <div className="space-y-1.5 p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20">
                  <Label className="text-xs font-semibold text-blue-900 dark:text-blue-300">
                    Select Authorized Checkpoint to Associate
                  </Label>
                  <Select
                    value={selectedCopyCpOid}
                    onValueChange={handleSelectCopyCheckpoint}
                  >
                    <SelectTrigger className="h-10 text-xs border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl">
                      <SelectValue placeholder="Choose checkpoint template..." />
                    </SelectTrigger>
                    <SelectContent>
                      {flatCheckpoints.map((cp) => (
                        <SelectItem
                          key={`${cp.tourOid}-${cp.oid || cp.checkpoint_oid}`}
                          value={String(cp.oid || cp.checkpoint_oid)}
                        >
                          {cp.checkpoint_name} ({cp.tourCode})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-blue-700/80 dark:text-blue-400/80">
                    Clones checkpoint configuration and appends it to the selected tour.
                  </p>
                </div>
              )}

              {/* Checkpoint Name */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Checkpoint Name *
                </Label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Main Entrance Boom Barrier"
                  className="h-10 text-xs sm:text-sm font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl"
                />
              </div>

              {/* Scan Order (Sequence) */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Scan Order (Sequence) *
                </Label>
                <Input
                  type="number"
                  min={1}
                  value={formSequence}
                  onChange={(e) => setFormSequence(Number(e.target.value))}
                  placeholder="1"
                  className="h-10 text-xs sm:text-sm font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl"
                />
              </div>

              {/* GPS Geofence Coordinates */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                      <MapPin className="h-4 w-4 text-emerald-500" />
                      <span>Geofence Coordinates & Radius</span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleFetchAddGps}
                      disabled={isCapturingAddGps}
                      className="h-7 text-[11px] gap-1 rounded-lg border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 hover:bg-blue-50"
                    >
                      {isCapturingAddGps ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5 text-blue-600" />}
                      {isCapturingAddGps ? "Acquiring..." : "Fetch Current Location"}
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Latitude *</Label>
                      <Input
                        type="number"
                        step="0.000001"
                        placeholder="28.6139"
                        value={formLat}
                        onChange={(e) => setFormLat(e.target.value)}
                        className="h-9 text-xs font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Longitude *</Label>
                      <Input
                        type="number"
                        step="0.000001"
                        placeholder="77.2090"
                        value={formLng}
                        onChange={(e) => setFormLng(e.target.value)}
                        className="h-9 text-xs font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">
                      Radius Tolerance: <strong className="text-slate-900 dark:text-slate-100 font-mono">{formRadius}m</strong>
                    </Label>
                    <input
                      type="range"
                      min="10"
                      max="200"
                      step="5"
                      value={formRadius}
                      onChange={(e) => setFormRadius(Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer mt-1.5"
                    />
                  </div>
                </div>

              {/* Physical QR Code */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Physical QR Code Value
                  </Label>
                  <div className="relative">
                    <Input
                      value={formQrCode}
                      onChange={(e) => setFormQrCode(e.target.value)}
                      placeholder="Token encoded on physical sticker..."
                      className="h-10 text-xs sm:text-sm font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl pl-9"
                    />
                    <QrCode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-500" />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Token that must match the physical sticker scanned by Field Officers.
                  </p>
                </div>

              {/* Location Hint */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Location Hint / Instructions
                </Label>
                <Textarea
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="e.g. Sticker mounted on the left wall beside the emergency power breaker."
                  rows={2}
                  className="text-xs border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl"
                />
              </div>

              {/* Mandatory Stop Switch */}
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                <div>
                  <Label className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Mandatory Checkpoint Stop
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Officer cannot complete the tour without verifying this stop.
                  </p>
                </div>
                <Switch checked={formIsMandatory} onCheckedChange={setFormIsMandatory} />
              </div>
            </div>

            {/* Pinned Action Footer */}
            <DialogFooter className="p-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 shrink-0 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddModalOpen(false)}
                className="h-9 px-4 text-xs font-medium rounded-xl border-slate-200 dark:border-slate-800"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-4 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                Add Checkpoint
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* 7. EDIT CHECKPOINT MODAL (VIEWPORT CLAMPED) */}
      {/* =================================================================== */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl">
          {/* Pinned Header */}
          <DialogHeader className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800/80 shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
              Edit Checkpoint
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Modify checkpoint name, ordering, or update its unique QR Code.
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable Form Body */}
          <form onSubmit={handleEditSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4 custom-scrollbar">
              {/* Checkpoint Name */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Checkpoint Name *
                </Label>
                <Input
                  value={editFormName}
                  onChange={(e) => setEditFormName(e.target.value)}
                  placeholder="e.g. Main Entrance Boom Barrier"
                  className="h-10 text-xs sm:text-sm font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl"
                />
              </div>

              {/* Scan Order (Sequence) */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Scan Order (Sequence) *
                </Label>
                <Input
                  type="number"
                  min={1}
                  value={editFormSequence}
                  onChange={(e) => setEditFormSequence(Number(e.target.value))}
                  placeholder="1"
                  className="h-10 text-xs sm:text-sm font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl"
                />
                <p className="text-[11px] text-muted-foreground">
                  Defines the sequential position of this stop during tour verification.
                </p>
              </div>

              {/* QR Code Value */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  QR Code Value
                </Label>
                <div className="relative">
                    <Input
                    value={editFormQrCode}
                    onChange={(e) => setEditFormQrCode(e.target.value)}
                    placeholder="e.g. MG_QR"
                    className="h-10 text-xs sm:text-sm font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl pl-9"
                  />
                  <QrCode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-500" />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Unique token string encoded into the physical checkpoint sticker.
                </p>
              </div>

              {/* GPS Geofence Coordinates */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                      <MapPin className="h-4 w-4 text-emerald-500" />
                      <span>Geofence Coordinates & Radius</span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleFetchEditGps}
                      disabled={isCapturingEditGps}
                      className="h-7 text-[11px] gap-1 rounded-lg border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 hover:bg-blue-50"
                    >
                      {isCapturingEditGps ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5 text-blue-600" />}
                      {isCapturingEditGps ? "Acquiring..." : "Fetch Current Location"}
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Latitude *</Label>
                      <Input
                        type="number"
                        step="0.000001"
                        placeholder="28.6139"
                        value={editFormLat}
                        onChange={(e) => setEditFormLat(e.target.value)}
                        className="h-9 text-xs font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Longitude *</Label>
                      <Input
                        type="number"
                        step="0.000001"
                        placeholder="77.2090"
                        value={editFormLng}
                        onChange={(e) => setEditFormLng(e.target.value)}
                        className="h-9 text-xs font-mono border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-[11px] text-muted-foreground">
                      Radius Tolerance: <strong className="text-slate-900 dark:text-slate-100 font-mono">{editFormRadius}m</strong>
                    </Label>
                    <input
                      type="range"
                      min="10"
                      max="200"
                      step="5"
                      value={editFormRadius}
                      onChange={(e) => setEditFormRadius(Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer mt-1.5"
                    />
                  </div>
                </div>

              {/* Location Hint */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Location Hint / Instructions
                </Label>
                <Textarea
                  value={editFormDesc}
                  onChange={(e) => setEditFormDesc(e.target.value)}
                  placeholder="e.g. Sticker mounted on the left wall beside the emergency power breaker."
                  rows={2}
                  className="text-xs border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl"
                />
              </div>

              {/* Mandatory Stop Switch */}
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                <div>
                  <Label className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Mandatory Checkpoint Stop
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Officer cannot complete the tour without verifying this stop.
                  </p>
                </div>
                <Switch checked={editFormMandatory} onCheckedChange={setEditFormMandatory} />
              </div>
            </div>

            {/* Pinned Action Footer */}
            <DialogFooter className="p-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 shrink-0 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditModalOpen(false)}
                className="h-9 px-4 text-xs font-medium rounded-xl border-slate-200 dark:border-slate-800"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-4 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                Update Checkpoint
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* 8. QR CODE PREVIEW MODAL */}
      {/* =================================================================== */}
      {previewQrItem && (
        <Dialog open={Boolean(previewQrItem)} onOpenChange={() => setPreviewQrItem(null)}>
          <DialogContent className="w-[95vw] sm:max-w-sm text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                {previewQrItem.checkpoint_name}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                Physical checkpoint QR token for {previewQrItem.tourName}
              </DialogDescription>
            </DialogHeader>
            <div className="p-6 bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center gap-3 my-2 shadow-xs">
              <QRCodeCanvas
                value={previewQrItem.qr_code_value && !previewQrItem.qr_code_value.startsWith("VIGILO-CP-") ? previewQrItem.qr_code_value : deriveCheckpointQrCode(previewQrItem.checkpoint_name)}
                size={180}
                level="H"
                includeMargin={true}
              />
              <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-3 py-1 rounded-md border border-slate-200">
                {previewQrItem.qr_code_value && !previewQrItem.qr_code_value.startsWith("VIGILO-CP-") ? previewQrItem.qr_code_value : deriveCheckpointQrCode(previewQrItem.checkpoint_name)}
              </span>
            </div>
            {previewQrItem.target_latitude && previewQrItem.target_longitude && (
              <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-center space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
                  🔒 GPS Geofence Attached
                </span>
                <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {Number(previewQrItem.target_latitude).toFixed(6)}, {Number(previewQrItem.target_longitude).toFixed(6)}
                </span>
                <span className="text-[10px] text-muted-foreground block">
                  Allowed Radius: ±{previewQrItem.geofence_radius_meters || 30}m
                </span>
              </div>
            )}

          </DialogContent>
        </Dialog>
      )}

      {/* =================================================================== */}
      {/* 9. DELETE CHECKPOINT CONFIRMATION DIALOG */}
      {/* =================================================================== */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="w-[95vw] sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600 font-bold">
              <AlertTriangle className="h-5 w-5" />
              Delete Checkpoint Stop?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              Are you sure you want to delete checkpoint <strong>"{deleteTarget?.checkpoint_name}"</strong> from tour <strong>"{deleteTarget?.tourName}"</strong>?
              All attached questions and inspection criteria will also be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="rounded-xl border-slate-200 dark:border-slate-800 text-xs">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-xs"
            >
              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Confirm Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
