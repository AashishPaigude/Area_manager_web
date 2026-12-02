import React, { useState, useEffect, useMemo } from "react";

import { useSearchParams, useNavigate } from "react-router-dom";

import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";

import {

  Search,

  Plus,

  Trash2,

  Camera,

  Video,

  FileText,

  MessageSquare,

  GripVertical,

  Check,

  ChevronRight,

  ChevronLeft,

  ClipboardList,

  Edit2,

  Printer,

  QrCode,

  X,

  ListFilter,

  MapPin,

  Loader2,

  Clock,

  ArrowLeft,

  Copy,

  Layers,

  CheckCircle2,

  Navigation,

  ShieldCheck,

  RefreshCw,
} from "lucide-react";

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

  Dialog,

  DialogContent,

  DialogHeader,

  DialogTitle,

  DialogFooter,

  DialogDescription,

} from "@/components/ui/dialog";

import { toast } from "sonner";

import {

  DndContext,

  closestCenter,

  KeyboardSensor,

  PointerSensor,

  useSensor,

  useSensors,

  DragEndEvent,

} from "@dnd-kit/core";

import {

  arrayMove,

  SortableContext,

  sortableKeyboardCoordinates,

  useSortable,

  verticalListSortingStrategy,

} from "@dnd-kit/sortable";

import { CSS } from "@dnd-kit/utilities";

import { SiteSelect, SiteOption } from "@/components/ui/site-select";

import {

  tourService,

  Tour,

  Checkpoint,

  Question,

  ResponseType,

  VerificationMode,

} from "@/services/tourService";

import { getSites, getClients, SiteItem, Client } from "@/services/visitService";

import { getStoredUserIdentity } from "@/lib/auth";
import { deriveCheckpointQrCode } from "@/lib/utils";

// =============================================================================

// TYPES & DATA STRUCTURES

// =============================================================================

export interface WorkspaceQuestion {

  tempId: string;

  oid?: number;

  question_text: string;

  response_type: ResponseType;

  options_json?: string[] | null;

  is_mandatory: boolean;

  is_critical: boolean;

  failure_values_json?: string[] | null;

  photo_required: boolean;

  requires_video?: boolean;

  requires_doc?: boolean;

  requires_comment?: boolean;

  min_photos: number;

  max_photos: number;

  comment_required_on_failure: boolean;

  checkpoint_id: string; // tempId of linked checkpoint

  category?: string;

  industry?: string;

}

export interface WorkspaceCheckpoint {

  tempId: string;

  oid?: number;

  sequence_order?: number;

  checkpoint_name: string;

  description?: string;

  verification_mode: VerificationMode;

  target_latitude?: number | null;

  target_longitude?: number | null;

  geofence_radius_meters?: number;

  qr_code_value?: string;

  is_mandatory: boolean;

  is_critical?: boolean;

  is_deleted?: boolean;

}

const CATEGORIES = ["General", "Security", "Safety & health", "Operational", "Compliance", "Facility"];

const INDUSTRIES = ["General Facility", "Manufacturing & Plant", "Corporate & IT", "Hospitality & Healthcare", "Retail & Banking"];

const DEFAULT_STANDARD_QUESTIONS: any[] = [];

// =============================================================================

// SUB-COMPONENTS: SORTABLE ITEMS

// =============================================================================

function MediaToggle({

  active,

  onClick,

  icon,

  label,

}: {

  active: boolean;

  onClick: () => void;

  icon: React.ReactNode;

  label: string;

}) {

  return (

    <button

      type="button"

      onClick={onClick}

      className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded border transition-colors ${

        active

          ? "bg-blue-600 text-white border-blue-600 font-normal"

          : "bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80"

      }`}

    >

      {icon} <span className="text-[11px] font-normal">{label}</span>

    </button>

  );

}

function SortableQuestionItem({

  item,

  index,

  onRemove,

  onToggleRule,

}: {

  item: WorkspaceQuestion;

  index: number;

  onRemove: (tempId: string) => void;

  onToggleRule: (tempId: string, rule: string) => void;

}) {

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({

    id: item.tempId,

  });

  const style = {

    transform: CSS.Transform.toString(transform),

    transition,

    opacity: isDragging ? 0.5 : 1,

  };

  const getFormatBadge = (type: ResponseType) => {

    switch (type) {

      case "YES_NO":

        return "Yes / No";

      case "SATISFACTORY_UNSATISFACTORY":

        return "Pass / Fail";

      case "RATING":

        return "Rating (1-5)";

      case "MULTIPLE_CHOICE":

        return "Multiple Choice";

      case "TEXT":
      default:
        return "Remarks / Text";

    }

  };

  return (

    <div

      ref={setNodeRef}

      style={style}

      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs relative group flex flex-col gap-3 transition-all duration-200 hover:border-slate-300 dark:hover:border-slate-700"

    >

      <div className="flex items-start gap-3">

        <button

          type="button"

          {...attributes}

          {...listeners}

          className="mt-1 cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-0.5"

          title="Drag to reorder"

        >

          <GripVertical className="h-4 w-4" />

        </button>

        <div className="flex-1 min-w-0">

          <p className="font-normal text-sm leading-snug text-slate-800 dark:text-slate-200 break-words">

            {index + 1}. {item.question_text}

          </p>

          <div className="flex items-center gap-2 mt-1.5 flex-wrap">

            <span className="inline-block text-[11px] font-normal uppercase tracking-wider text-muted-foreground/80">

              Type: {getFormatBadge(item.response_type)}

            </span>

            {item.options_json && item.options_json.length > 0 && (

              <span className="text-[10px] text-muted-foreground font-mono">

                [{item.options_json.join(", ")}]

              </span>

            )}

          </div>

        </div>

        <Button

          variant="ghost"

          size="icon"

          className="text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 h-8 w-8 rounded-lg shrink-0"

          onClick={() => onRemove(item.tempId)}

        >

          <Trash2 className="h-4 w-4" />

        </Button>

      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs border-t border-slate-100 dark:border-slate-800/80 pt-3">

        <div className="flex flex-wrap gap-1">

          <MediaToggle

            active={item.photo_required}

            onClick={() => onToggleRule(item.tempId, "photo_required")}

            icon={<Camera className="h-3 w-3" />}

            label="Photo"

          />

          <MediaToggle

            active={Boolean(item.requires_video)}

            onClick={() => onToggleRule(item.tempId, "requires_video")}

            icon={<Video className="h-3 w-3" />}

            label="Video"

          />

          <MediaToggle

            active={Boolean(item.requires_doc)}

            onClick={() => onToggleRule(item.tempId, "requires_doc")}

            icon={<FileText className="h-3 w-3" />}

            label="Doc"

          />

          <MediaToggle

            active={Boolean(item.requires_comment || item.comment_required_on_failure)}

            onClick={() => onToggleRule(item.tempId, "requires_comment")}

            icon={<MessageSquare className="h-3 w-3" />}

            label="Comment"

          />

        </div>

      </div>

    </div>

  );

}

function SortableCheckpointItem({

  cp,

  idx,

  taskCount,

  isSelectedQR,

  onSelectQR,

  onEdit,

  onDelete,

}: {

  cp: WorkspaceCheckpoint;

  idx: number;

  taskCount: number;

  isSelectedQR: boolean;

  onSelectQR: () => void;

  onEdit: () => void;

  onDelete: () => void;

}) {

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({

    id: cp.tempId,

  });

  const style = {

    transform: CSS.Transform.toString(transform),

    transition,

    opacity: isDragging ? 0.5 : 1,

  };

  return (

    <div

      ref={setNodeRef}

      style={style}

      className={`bg-white dark:bg-slate-900 border rounded-xl p-4 shadow-xs flex items-center justify-between gap-4 transition-all duration-200 hover:border-slate-300 dark:hover:border-slate-700 select-none ${

        isSelectedQR

          ? "border-blue-500 ring-1 ring-blue-500/30"

          : "border-slate-200 dark:border-slate-800"

      }`}

    >

      <div className="flex items-center gap-3 flex-1 min-w-0">

        <button

          type="button"

          {...attributes}

          {...listeners}

          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-grab active:cursor-grabbing p-1 shrink-0"

          title="Drag to reorder sequence"

        >

          <GripVertical className="h-4 w-4" />

        </button>

        <div className="flex-1 min-w-0">

          <div className="flex items-center gap-2 flex-wrap">

            <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">

              Sequence #{cp.sequence_order || idx + 1}

            </span>

            <span className="text-slate-300 dark:text-slate-700">|</span>

            <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">

              {cp.checkpoint_name}

            </h4>

          </div>

          <div className="flex items-center gap-2 mt-1.5 flex-wrap">

            <Badge variant="outline" className="text-[11px] font-normal bg-slate-50 dark:bg-slate-950">

              {taskCount} Questions

            </Badge>

            {cp.target_latitude && cp.target_longitude && (

              <Badge

                variant="outline"

                className="text-[11px] font-normal border-emerald-500/30 text-emerald-600 bg-emerald-50/50 dark:text-emerald-400 dark:bg-emerald-950/20"

              >

                📍 {Number(cp.target_latitude).toFixed(4)}, {Number(cp.target_longitude).toFixed(4)} ({cp.geofence_radius_meters || 30}m)

              </Badge>

            )}

            {cp.qr_code_value && (

              <Badge

                variant="outline"

                className="text-[11px] font-normal border-purple-500/30 text-purple-600 bg-purple-50/50 dark:text-purple-400 dark:bg-purple-950/20 font-mono"

              >

                QR: {cp.qr_code_value}

              </Badge>

            )}

            {cp.is_mandatory && (

              <Badge variant="secondary" className="text-[11px] font-normal bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400">

                Required

              </Badge>

            )}

          </div>

        </div>

      </div>

      <div className="flex items-center gap-1.5 shrink-0">

        <Button

          type="button"

          variant={isSelectedQR ? "default" : "outline"}

          size="sm"

          onClick={onSelectQR}

          className={`h-8 text-xs font-semibold ${

            isSelectedQR

              ? "bg-blue-600 text-white hover:bg-blue-700"

              : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"

          }`}

        >

          View QR

        </Button>

        <Button

          type="button"

          variant="ghost"

          size="icon"

          onClick={onEdit}

          className="h-8 w-8 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg"

          title="Edit Checkpoint"

        >

          <Edit2 className="h-4 w-4" />

        </Button>

        <Button

          type="button"

          variant="ghost"

          size="icon"

          onClick={onDelete}

          className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg"

          title="Remove from tour"

        >

          <Trash2 className="h-4 w-4" />

        </Button>

      </div>

    </div>

  );

}

// =============================================================================

// MAIN COMPONENT: CHECKLIST WORKSPACE

// =============================================================================

export default function ChecklistWorkspace() {

  const [searchParams] = useSearchParams();

  const navigate = useNavigate();

  const tourOidParam = searchParams.get("tourOid") || searchParams.get("edit") || searchParams.get("editTour");
  const stepParam = searchParams.get("step");

  // Authentication & Branch Scope

  const currentUser = useMemo(() => getStoredUserIdentity(), []);

  // Wizard Step State

  const [activeStep, setActiveStep] = useState<number>(() => {
    if (stepParam && [1, 2, 3, 4].includes(Number(stepParam))) {
      return Number(stepParam);
    }
    return 1;
  });

  const [isLoading, setIsLoading] = useState<boolean>(Boolean(tourOidParam));

  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Available Data lists

  const [sites, setSites] = useState<SiteItem[]>([]);

  const [clients, setClients] = useState<Client[]>([]);

  const [existingTours, setExistingTours] = useState<Tour[]>([]);

  // Step 1: Site Context & Metadata States

  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [selectedSiteName, setSelectedSiteName] = useState<string>("");

  const [selectedClientName, setSelectedClientName] = useState<string>("All Clients");

  const [checklistTitle, setChecklistTitle] = useState<string>("");

  const [category, setCategory] = useState<string>("General");

  const [description, setDescription] = useState<string>("");

  const [estimatedDuration, setEstimatedDuration] = useState<number>(45);

  const [tourCode, setTourCode] = useState<string>("");

  // Step 2: Checkpoints States

  const [checkpoints, setCheckpoints] = useState<WorkspaceCheckpoint[]>([]);

  const [selectedQRCheckpoint, setSelectedQRCheckpoint] = useState<WorkspaceCheckpoint | null>(null);

  // Step 3: Questions States

  const [questions, setQuestions] = useState<WorkspaceQuestion[]>([]);

  const [activeCheckpointId, setActiveCheckpointId] = useState<string | null>(null);

  const [questionSearch, setQuestionSearch] = useState<string>("");

  const [filterCategory, setFilterCategory] = useState<string>("all");

  const [filterIndustry, setFilterIndustry] = useState<string>("all");

  const [filterResponseType, setFilterResponseType] = useState<string>("all");

  // Global Question Bank Library

  const [questionBank, setQuestionBank] = useState<Array<{

    text: string;

    type: ResponseType;

    category: string;

    industry: string;

    is_critical: boolean;

    photo: boolean;

    options?: string[];

  }>>([]);

  // Modals

  const [checkpointModalOpen, setCheckpointModalOpen] = useState<boolean>(false);

  const [editingCheckpoint, setEditingCheckpoint] = useState<WorkspaceCheckpoint | null>(null);

  const [cpFormName, setCpFormName] = useState<string>("");

  const [cpFormMode, setCpFormMode] = useState<VerificationMode>("GPS_AND_QR");

  const [cpFormLat, setCpFormLat] = useState<string>("");

  const [cpFormLng, setCpFormLng] = useState<string>("");

  const [cpFormRadius, setCpFormRadius] = useState<number>(30);

  const [cpFormQr, setCpFormQr] = useState<string>("");

  const [cpFormDesc, setCpFormDesc] = useState<string>("");

  const [cpFormMandatory, setCpFormMandatory] = useState<boolean>(true);

  const [cpFormCritical, setCpFormCritical] = useState<boolean>(false);

  const [isCapturingCpGps, setIsCapturingCpGps] = useState<boolean>(false);

  const handleFetchCurrentCpGps = () => {

    if (!navigator.geolocation) {

      toast.error("Geolocation is not supported by your browser.");

      return;

    }

    setIsCapturingCpGps(true);

    navigator.geolocation.getCurrentPosition(

      (pos) => {

        setIsCapturingCpGps(false);

        setCpFormLat(pos.coords.latitude.toFixed(6));

        setCpFormLng(pos.coords.longitude.toFixed(6));

        toast.success(`Captured GPS: ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)} (±${Math.round(pos.coords.accuracy)}m)`);

      },

      (err) => {

        setIsCapturingCpGps(false);

        toast.error(`Could not acquire GPS: ${err.message}`);

      },

      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }

    );

  };

  const [questionModalOpen, setQuestionModalOpen] = useState<boolean>(false);

  const [qFormText, setQFormText] = useState<string>("");

  const [qFormType, setQFormType] = useState<ResponseType>("YES_NO");

  const [qFormCategory, setQFormCategory] = useState<string>("Security");

  const [qFormIndustry, setQFormIndustry] = useState<string>("General Facility");

  const [qFormOptions, setQFormOptions] = useState<string>("");

  const [qFormFailureVals, setQFormFailureVals] = useState<string>("NO");

  const [qFormMandatory, setQFormMandatory] = useState<boolean>(true);

  const [qFormCritical, setQFormCritical] = useState<boolean>(false);

  const [qFormPhoto, setQFormPhoto] = useState<boolean>(false);

  // Bulk Modals

  const [copyModalOpen, setCopyModalOpen] = useState<boolean>(false);

  const [selectedTourToCopy, setSelectedTourToCopy] = useState<string>("");

  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);

  const [importText, setImportText] = useState<string>("");

  const [applyTemplateModalOpen, setApplyTemplateModalOpen] = useState<boolean>(false);

  const [selectExistingCpOpen, setSelectExistingCpOpen] = useState<boolean>(false);
  const [existingCheckpointsLibrary, setExistingCheckpointsLibrary] = useState<any[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState<boolean>(false);
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>("");

  // DnD Sensors

  const sensors = useSensors(

    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),

    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })

  );

  // Active checkpoints excluding soft-deleted

  const fetchLibraryCheckpoints = async () => {
    setIsLoadingLibrary(true);
    try {
      const data = await tourService.getCheckpointsLibrary();
      setExistingCheckpointsLibrary(data || []);
    } catch (err) {
      console.warn("Failed to refresh checkpoints library", err);
    } finally {
      setIsLoadingLibrary(false);
    }
  };

  const handleImportCheckpoint = (cp: any) => {
    const nextSeq = activeCheckpoints.length + 1;
    const newTempId = `cp-import-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const importedCp: WorkspaceCheckpoint = {
      tempId: newTempId,
      oid: undefined,
      sequence_order: nextSeq,
      checkpoint_name: cp.checkpoint_name,
      description: cp.description || undefined,
      verification_mode: cp.verification_mode || "GPS_AND_QR",
      target_latitude: cp.target_latitude || null,
      target_longitude: cp.target_longitude || null,
      geofence_radius_meters: cp.geofence_radius_meters || 30,
      qr_code_value: cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-") ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name),
      is_mandatory: cp.is_mandatory !== false,
      is_deleted: false,
    };

    const importedQuestions: WorkspaceQuestion[] = (cp.questions || []).map((q: any, qIdx: number) => ({
      tempId: `q-import-${Date.now()}-${qIdx}`,
      checkpoint_id: newTempId,
      question_text: q.question_text,
      response_type: q.response_type || "YES_NO",
      options_json: q.options_json || null,
      is_mandatory: q.is_mandatory !== false,
      is_critical: q.is_critical || false,
      failure_values_json: q.failure_values_json || null,
      photo_required: q.photo_required || false,
      requires_video: false,
      requires_doc: false,
      requires_comment: q.comment_required_on_failure || false,
      min_photos: q.min_photos || 0,
      max_photos: q.max_photos || 3,
      comment_required_on_failure: q.comment_required_on_failure || false,
      category: "General",
    }));

    setCheckpoints((prev) => [...prev, importedCp]);
    if (importedQuestions.length > 0) {
      setQuestions((prev) => [...prev, ...importedQuestions]);
    }
    setActiveCheckpointId(newTempId);
    setSelectedQRCheckpoint(importedCp);

    toast.success(`Added "${cp.checkpoint_name}" with ${importedQuestions.length} question(s) to tour route!`);
  };

  const filteredLibraryCheckpoints = useMemo(() => {
    let list = existingCheckpointsLibrary;
    if (selectedSiteId) {
      list = [...list].sort((a, b) => {
        const aMatch = Number(a.site_id) === Number(selectedSiteId);
        const bMatch = Number(b.site_id) === Number(selectedSiteId);
        if (aMatch && !bMatch) return -1;
        if (!aMatch && bMatch) return 1;
        return (a.checkpoint_name || "").localeCompare(b.checkpoint_name || "");
      });
    }
    if (!librarySearchQuery.trim()) return list;
    const q = librarySearchQuery.toLowerCase().trim();
    return list.filter(
      (cp) =>
        cp.checkpoint_name?.toLowerCase().includes(q) ||
        cp.tour_name?.toLowerCase().includes(q) ||
        cp.site_name?.toLowerCase().includes(q) ||
        cp.qr_code_value?.toLowerCase().includes(q)
    );
  }, [existingCheckpointsLibrary, librarySearchQuery, selectedSiteId]);

  const activeCheckpoints = useMemo(() => {

    return checkpoints.filter((cp) => !cp.is_deleted);

  }, [checkpoints]);

  // Sync activeCheckpointId when checkpoints change

  useEffect(() => {

    if (activeCheckpoints.length > 0) {

      if (!activeCheckpointId || !activeCheckpoints.some((c) => c.tempId === activeCheckpointId)) {

        setActiveCheckpointId(activeCheckpoints[0].tempId);

      }

    } else {

      setActiveCheckpointId(null);

    }

  }, [activeCheckpoints, activeCheckpointId]);

  // Questions for active checkpoint

  const activeCheckpointQuestions = useMemo(() => {

    if (!activeCheckpointId) return [];

    return questions.filter((q) => q.checkpoint_id === activeCheckpointId);

  }, [questions, activeCheckpointId]);

  // Map of client_oid -> client_name

  const clientMap = useMemo(() => {

    const map = new Map<number, string>();

    clients.forEach((c) => {

      map.set(c.oid, c.name);

    });

    return map;

  }, [clients]);

  // Clients options list for dropdown

  const clientOptions = useMemo(() => {

    const set = new Set<string>();

    sites.forEach((s) => {

      const cName = s.client_name || (s.client_oid ? clientMap.get(s.client_oid) : null);

      if (cName && cName.trim()) set.add(cName.trim());

    });

    clients.forEach((c) => {

      if (c.name && c.name.trim()) set.add(c.name.trim());

    });

    return Array.from(set).sort((a, b) => a.localeCompare(b));

  }, [sites, clients, clientMap]);

  // Sites filtered by client

  const filteredSites: SiteOption[] = useMemo(() => {

    return sites

      .filter((s) => {

        if (!selectedClientName || selectedClientName === "All Clients") return true;

        const cName = s.client_name || (s.client_oid ? clientMap.get(s.client_oid) : null);

        return cName === selectedClientName;

      })

      .map((s) => {

        const cName = s.client_name || (s.client_oid ? clientMap.get(s.client_oid) : null);

        return {

          id: s.oid,

          name: s.name,

          client_name: cName || null,

          company: cName || null,

          address: cName ? `Client: ${cName}` : "",

        };

      });

  }, [sites, selectedClientName, clientMap]);

  const targetSiteDisplayName = useMemo(() => {
    if (selectedSiteName) return selectedSiteName;
    if (!selectedSiteId) return "All Assigned Sites";
    const s = sites.find((item) => Number(item.oid ?? (item as any).id) === Number(selectedSiteId));
    return s?.name || (s as any)?.site_name || `Site #${selectedSiteId}`;
  }, [selectedSiteName, selectedSiteId, sites]);

  // =============================================================================

  // DATA FETCHING & INITIALIZATION

  // =============================================================================

  useEffect(() => {

    const loadInitialData = async () => {

      try {

        const [sitesData, clientsData, toursData, patrolQuestionsData, checkpointsLibData] = await Promise.all([
          getSites(),
          getClients(),
          tourService.getTours(),
          tourService.getQuestionBank().catch(() => []),
          tourService.getCheckpointsLibrary().catch(() => []),
        ]);
        setExistingCheckpointsLibrary(checkpointsLibData || []);

        setSites(sitesData || []);

        setClients(clientsData || []);

        setExistingTours(toursData || []);

        // Build Question Bank Library from authoritative PATROL_QUESTIONS

        const bankMap = new Map<string, any>();

        (patrolQuestionsData || []).forEach((pq) => {

          bankMap.set(pq.text.toLowerCase().trim(), {

            text: pq.text,

            type: pq.response_type,

            category: pq.category || "General",

            industry: pq.industry || "General Facility",

            is_critical: false,

            photo: false,

            options: pq.options || undefined,

          });

        });

        // Add questions already present in existing tours

        toursData.forEach((t) => {

          if (t.checkpoints) {

            t.checkpoints.forEach((cp) => {

              if (cp.questions) {

                cp.questions.forEach((q) => {

                  const key = q.question_text.toLowerCase().trim();

                  if (!bankMap.has(key)) {

                    bankMap.set(key, {

                      text: q.question_text,

                      type: q.response_type,

                      category: "Security",

                      industry: "General Facility",

                      is_critical: false,

                      photo: q.photo_required,

                      options: q.options_json || undefined,

                    });

                  }

                });

              }

            });

          }

        });

        // Fallback to default templates only if library is empty

        if (bankMap.size === 0) {

          DEFAULT_STANDARD_QUESTIONS.forEach((q) => {

            bankMap.set(q.text.toLowerCase().trim(), q);

          });

        }

        setQuestionBank(Array.from(bankMap.values()));

        // If editing existing tour, load its complete blueprint

        if (tourOidParam) {

          const tourOid = Number(tourOidParam);

          const [tourDetails, blueprint] = await Promise.all([

            tourService.getTour(tourOid),

            tourService.getTourBlueprint(tourOid),

          ]);

          setChecklistTitle(tourDetails.tour_name);

          setTourCode(tourDetails.tour_code);

          setDescription(tourDetails.description || "");

          setEstimatedDuration(tourDetails.estimated_duration_minutes || 45);

          // Find associated site if assigned

          const assignments = await tourService.getAssignments({ tour_oid: tourOid });

          if (assignments && assignments.length > 0) {

            const asgn = assignments[0];

            setSelectedSiteId(asgn.site_oid);

            if (asgn.site_name) {
              setSelectedSiteName(asgn.site_name);
            }
            const matchingSite = sitesData?.find((s) => Number(s.oid ?? (s as any).id) === Number(asgn.site_oid));
            if (matchingSite) {
              setSelectedSiteName(matchingSite.name || (matchingSite as any).site_name || asgn.site_name || "");
            }

            const cName = asgn.client_name || matchingSite?.client_name || (matchingSite?.client_oid ? clientsData?.find((c) => c.oid === matchingSite.client_oid)?.name : null);

            if (cName) {

              setSelectedClientName(cName);

            }

          } else if ((tourDetails as any).site_oid) {

            const sOid = (tourDetails as any).site_oid;

            setSelectedSiteId(sOid);

            const matchingSite = sitesData?.find((s) => Number(s.oid ?? (s as any).id) === Number(sOid));
            if (matchingSite) {
              setSelectedSiteName(matchingSite.name || (matchingSite as any).site_name || "");
            }

            const cName = matchingSite?.client_name || (matchingSite?.client_oid ? clientsData?.find((c) => c.oid === matchingSite.client_oid)?.name : null);

            if (cName) {

              setSelectedClientName(cName);

            }

          }

          // Populate checkpoints and questions from blueprint with strict sequence sorting

          const loadedCps: WorkspaceCheckpoint[] = [];

          const loadedQs: WorkspaceQuestion[] = [];

          // Sort checkpoints strictly by sequence_order ascending
          const sortedCheckpoints = [...(blueprint.checkpoints || [])].sort((a, b) => {
            const seqA = a.sequence_order !== undefined && a.sequence_order !== null ? Number(a.sequence_order) : 999999;
            const seqB = b.sequence_order !== undefined && b.sequence_order !== null ? Number(b.sequence_order) : 999999;
            if (seqA !== seqB) return seqA - seqB;
            return ((a.oid || a.checkpoint_oid || 0) as number) - ((b.oid || b.checkpoint_oid || 0) as number);
          });

          sortedCheckpoints.forEach((cp, cpIdx) => {

            const cpTempId = `cp-${cp.oid || cp.checkpoint_oid || cpIdx + 1}`;
            const cpSeq = cp.sequence_order !== undefined && cp.sequence_order !== null ? Number(cp.sequence_order) : cpIdx + 1;

            loadedCps.push({

              tempId: cpTempId,

              oid: cp.oid || cp.checkpoint_oid,

              sequence_order: cpSeq,

              checkpoint_name: cp.checkpoint_name,

              description: cp.description || undefined,

              verification_mode: cp.verification_mode || "GPS_AND_QR",

              target_latitude: cp.target_latitude,

              target_longitude: cp.target_longitude,

              geofence_radius_meters: cp.geofence_radius_meters || 30,

              qr_code_value: cp.qr_code_value || undefined,

              is_mandatory: cp.is_mandatory !== false,

              is_deleted: false,

            });

            // Sort questions strictly by sequence_order ascending
            const sortedQuestions = [...(cp.questions || [])].sort((a, b) => {
              const seqA = a.sequence_order !== undefined && a.sequence_order !== null ? Number(a.sequence_order) : 999999;
              const seqB = b.sequence_order !== undefined && b.sequence_order !== null ? Number(b.sequence_order) : 999999;
              if (seqA !== seqB) return seqA - seqB;
              return ((a.oid || a.question_oid || 0) as number) - ((b.oid || b.question_oid || 0) as number);
            });

            sortedQuestions.forEach((q, qIdx) => {

              const qTempId = `q-${q.oid || q.question_oid || `${cpTempId}-${qIdx + 1}`}`;

              loadedQs.push({

                tempId: qTempId,

                oid: q.oid || q.question_oid,

                question_text: q.question_text,

                response_type: q.response_type,

                options_json: q.options_json,

                is_mandatory: q.is_mandatory !== false,

                is_critical: q.is_critical || false,

                failure_values_json: q.failure_values_json,

                photo_required: q.photo_required || false,

                requires_video: false,

                requires_doc: false,

                requires_comment: q.comment_required_on_failure || false,

                min_photos: q.min_photos || 0,

                max_photos: q.max_photos || 3,

                comment_required_on_failure: q.comment_required_on_failure || false,

                checkpoint_id: cpTempId,

                category: "Security",

              });

            });

          });

          setCheckpoints(loadedCps);

          setQuestions(loadedQs);

          if (loadedCps.length > 0) {

            setSelectedQRCheckpoint(loadedCps[0]);

            setActiveCheckpointId(loadedCps[0].tempId);

          }

        }

      } catch (err: any) {

        console.error("Failed to load tour composer data:", err);

        toast.error("Failed to load tour details");

      } finally {

        setIsLoading(false);

      }

    };

    loadInitialData();

  }, [tourOidParam, currentUser]);

  // =============================================================================

  // WIZARD STEP NAVIGATION & VALIDATION

  // =============================================================================

  const validateStep = (stepNumber: number): boolean => {

    if (stepNumber === 1) {

      if (!checklistTitle.trim()) {

        toast.error("Please enter a Tour Title before proceeding.");

        return false;

      }

      if (!selectedSiteId) {
        toast.error("Please select a Target Site for this tour.");
        return false;
      }

      return true;

    }

    if (stepNumber === 2) {

      if (activeCheckpoints.length === 0) {

        toast.error("Please configure at least one checkpoint stop in Step 2.");

        return false;

      }

      return true;

    }

    return true;

  };

  const handleStepClick = (targetStep: number) => {

    if (targetStep > activeStep) {

      for (let s = activeStep; s < targetStep; s++) {

        if (!validateStep(s)) return;

      }

    }

    setActiveStep(targetStep);

  };

  // =============================================================================

  // STEP 2: CHECKPOINT OPERATIONS

  // =============================================================================

  const openAddCheckpointModal = () => {

    setEditingCheckpoint(null);

    setCpFormName("");

    setCpFormMode("GPS_AND_QR");

    setCpFormLat("");

    setCpFormLng("");

    setCpFormRadius(30);

    setCpFormQr("CP_QR");

    setCpFormDesc("");

    setCpFormMandatory(true);

    setCpFormCritical(false);

    setCheckpointModalOpen(true);

  };

  const openEditCheckpointModal = (cp: WorkspaceCheckpoint) => {

    setEditingCheckpoint(cp);

    setCpFormName(cp.checkpoint_name);

    setCpFormMode(cp.verification_mode);

    setCpFormLat(cp.target_latitude !== null && cp.target_latitude !== undefined ? String(cp.target_latitude) : "");

    setCpFormLng(cp.target_longitude !== null && cp.target_longitude !== undefined ? String(cp.target_longitude) : "");

    setCpFormRadius(cp.geofence_radius_meters || 30);

    setCpFormQr(cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-") ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name));

    setCpFormDesc(cp.description || "");

    setCpFormMandatory(cp.is_mandatory);

    setCpFormCritical(Boolean(cp.is_critical));

    setCheckpointModalOpen(true);

  };

  const handleSaveCheckpointForm = (e: React.FormEvent) => {

    e.preventDefault();

    if (!cpFormName.trim()) {

      toast.error("Checkpoint Name is required");

      return;

    }

    const numLat = cpFormLat.trim() && !isNaN(parseFloat(cpFormLat)) ? parseFloat(cpFormLat) : undefined;

    const numLng = cpFormLng.trim() && !isNaN(parseFloat(cpFormLng)) ? parseFloat(cpFormLng) : undefined;

    if (numLat === undefined || numLng === undefined) {

      // Optional coordinates

      // Coordinates can be recorded later or during physical inspection

    }

    if (editingCheckpoint) {

      const resolvedQr = (cpFormQr.trim() && !cpFormQr.startsWith("VIGILO-CP-") && cpFormQr !== "CP_QR") ? cpFormQr.trim() : deriveCheckpointQrCode(cpFormName.trim());

      setCheckpoints((prev) =>

        prev.map((c) =>

          c.tempId === editingCheckpoint.tempId

            ? {

                ...c,

                checkpoint_name: cpFormName.trim(),

                description: cpFormDesc.trim() || undefined,

                verification_mode: (numLat !== undefined && numLng !== undefined) ? "GPS_AND_QR" : "QR_ONLY",

                target_latitude: numLat,

                target_longitude: numLng,

                geofence_radius_meters: cpFormRadius,

                qr_code_value: resolvedQr,

                is_mandatory: cpFormMandatory,

                is_critical: cpFormCritical,

              }

            : c

        )

      );

      toast.success("Checkpoint updated");

    } else {

      const nextSeq = activeCheckpoints.length + 1;
      const resolvedQr = (cpFormQr.trim() && !cpFormQr.startsWith("VIGILO-CP-") && cpFormQr !== "CP_QR") ? cpFormQr.trim() : deriveCheckpointQrCode(cpFormName.trim());

      const newCp: WorkspaceCheckpoint = {

        tempId: `cp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,

        sequence_order: nextSeq,

        checkpoint_name: cpFormName.trim(),

        description: cpFormDesc.trim() || undefined,

        verification_mode: (numLat !== undefined && numLng !== undefined) ? "GPS_AND_QR" : "QR_ONLY",

        target_latitude: numLat,

        target_longitude: numLng,

        geofence_radius_meters: cpFormRadius,

        qr_code_value: resolvedQr,

        is_mandatory: cpFormMandatory,

        is_critical: cpFormCritical,

        is_deleted: false,

      };

      setCheckpoints((prev) => [...prev, newCp]);

      if (!selectedQRCheckpoint) {

        setSelectedQRCheckpoint(newCp);

      }

      setActiveCheckpointId(newCp.tempId);

      toast.success(`Added "${cpFormName.trim()}" at Sequence #${nextSeq}`);

    }

    setCheckpointModalOpen(false);

  };

  const handleDeleteCheckpoint = (tempId: string) => {

    setCheckpoints((prev) =>

      prev.map((c) => (c.tempId === tempId ? { ...c, is_deleted: true } : c))

    );

    if (selectedQRCheckpoint?.tempId === tempId) {

      setSelectedQRCheckpoint(null);

    }

    toast.success("Checkpoint moved to removed section");

  };

  const handleRestoreCheckpoint = (tempId: string) => {

    setCheckpoints((prev) =>

      prev.map((c) => (c.tempId === tempId ? { ...c, is_deleted: false } : c))

    );

    toast.success("Checkpoint restored to tour sequence");

  };

  const handleCheckpointDragEnd = (event: DragEndEvent) => {

    const { active, over } = event;

    if (over && active.id !== over.id) {

      setCheckpoints((items) => {

        const activeList = items.filter((c) => !c.is_deleted);

        const oldIndex = activeList.findIndex((item) => item.tempId === active.id);

        const newIndex = activeList.findIndex((item) => item.tempId === over.id);

        const reorderedActive = arrayMove(activeList, oldIndex, newIndex).map((c, idx) => ({
          ...c,
          sequence_order: idx + 1,
        }));

        const deletedList = items.filter((c) => c.is_deleted);

        return [...reorderedActive, ...deletedList];

      });

    }

  };

  // =============================================================================

  // STEP 3: QUESTION OPERATIONS

  // =============================================================================

  const handleAddQuestionFromBank = (bankItem: any) => {

    if (!activeCheckpointId) {

      toast.error("Please select a checkpoint first");

      return;

    }

    const newQ: WorkspaceQuestion = {

      tempId: `q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,

      checkpoint_id: activeCheckpointId,

      question_text: bankItem.text,

      response_type: bankItem.type,

      options_json: bankItem.options || null,

      is_mandatory: true,

      is_critical: bankItem.is_critical || false,

      failure_values_json: bankItem.type === "YES_NO" ? ["NO"] : bankItem.type === "SATISFACTORY_UNSATISFACTORY" ? ["UNSATISFACTORY"] : null,

      photo_required: bankItem.photo || false,

      min_photos: bankItem.photo ? 1 : 0,

      max_photos: 3,

      comment_required_on_failure: true,

      category: bankItem.category,

      industry: bankItem.industry,

    };

    setQuestions((prev) => [...prev, newQ]);

    toast.success("Question added to checkpoint");

  };

  const handleRemoveQuestion = (tempId: string) => {

    setQuestions((prev) => prev.filter((q) => q.tempId !== tempId));

  };

  const handleToggleQuestionRule = (tempId: string, rule: string) => {

    setQuestions((prev) =>

      prev.map((q) => {

        if (q.tempId !== tempId) return q;

        if (rule === "is_critical") return { ...q, is_critical: !q.is_critical };

        if (rule === "photo_required") return { ...q, photo_required: !q.photo_required, min_photos: !q.photo_required ? 1 : 0 };

        if (rule === "requires_video") return { ...q, requires_video: !q.requires_video };

        if (rule === "requires_doc") return { ...q, requires_doc: !q.requires_doc };

        if (rule === "requires_comment") return { ...q, requires_comment: !q.requires_comment, comment_required_on_failure: !q.requires_comment };

        return q;

      })

    );

  };

  const handleToggleRuleForAll = (rule: string) => {

    if (!activeCheckpointId) return;

    const allActive = activeCheckpointQuestions.every((q: any) => q[rule]);

    setQuestions((prev) =>

      prev.map((q) => {

        if (q.checkpoint_id !== activeCheckpointId) return q;

        if (rule === "photo_required") return { ...q, photo_required: !allActive, min_photos: !allActive ? 1 : 0 };

        if (rule === "requires_video") return { ...q, requires_video: !allActive };

        if (rule === "requires_doc") return { ...q, requires_doc: !allActive };

        if (rule === "requires_comment") return { ...q, requires_comment: !allActive, comment_required_on_failure: !allActive };

        return q;

      })

    );

  };

  const handleApplyToAllCheckpoints = () => {

    if (!activeCheckpointId || activeCheckpointQuestions.length === 0) {

      toast.error("Active checkpoint has no questions to apply");

      return;

    }

    const currentQuestions = [...activeCheckpointQuestions];

    setQuestions((prev) => {

      // Remove questions from other checkpoints and replicate

      const otherCps = activeCheckpoints.filter((c) => c.tempId !== activeCheckpointId);

      let updated = [...prev];

      otherCps.forEach((targetCp) => {

        // Filter out existing from target

        updated = updated.filter((q) => q.checkpoint_id !== targetCp.tempId);

        // Append clones

        currentQuestions.forEach((q) => {

          updated.push({

            ...q,

            tempId: `q-${Date.now()}-${Math.floor(Math.random() * 10000)}`,

            checkpoint_id: targetCp.tempId,

            oid: undefined,

          });

        });

      });

      return updated;

    });

    toast.success(`Applied ${currentQuestions.length} questions across all ${activeCheckpoints.length} checkpoints`);

    setApplyTemplateModalOpen(false);

  };

  const handleCreateCustomQuestion = (e: React.FormEvent) => {

    e.preventDefault();

    if (!qFormText.trim()) {

      toast.error("Question text is required");

      return;

    }

    if (!activeCheckpointId) {

      toast.error("Please select a target checkpoint");

      return;

    }

    let parsedOptions: string[] | null = null;

    if (qFormType === "MULTIPLE_CHOICE" && qFormOptions.trim()) {

      parsedOptions = qFormOptions.split(",").map((s) => s.trim()).filter(Boolean);

    }

    let parsedFailure: string[] | null = null;

    if (qFormFailureVals.trim()) {

      parsedFailure = qFormFailureVals.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);

    }

    const newQ: WorkspaceQuestion = {

      tempId: `q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,

      checkpoint_id: activeCheckpointId,

      question_text: qFormText.trim(),

      response_type: qFormType,

      options_json: parsedOptions,

      is_mandatory: qFormMandatory,

      is_critical: qFormCritical,

      failure_values_json: parsedFailure,

      photo_required: qFormPhoto,

      min_photos: qFormPhoto ? 1 : 0,

      max_photos: 3,

      comment_required_on_failure: true,

      category: qFormCategory,

      industry: qFormIndustry,

    };

    setQuestions((prev) => [...prev, newQ]);

    // Also add to question bank so it can be reused

    setQuestionBank((prev) => [

      ...prev,

      {

        text: newQ.question_text,

        type: newQ.response_type,

        category: qFormCategory,

        industry: qFormIndustry,

        is_critical: newQ.is_critical,

        photo: newQ.photo_required,

        options: parsedOptions || undefined,

      },

    ]);

    toast.success("Question created and added");

    setQuestionModalOpen(false);

  };

  const handleQuestionDragEnd = (event: DragEndEvent) => {

    const { active, over } = event;

    if (over && active.id !== over.id && activeCheckpointId) {

      setQuestions((prev) => {

        const cpQuestions = prev.filter((q) => q.checkpoint_id === activeCheckpointId);

        const otherQuestions = prev.filter((q) => q.checkpoint_id !== activeCheckpointId);

        const oldIndex = cpQuestions.findIndex((item) => item.tempId === active.id);

        const newIndex = cpQuestions.findIndex((item) => item.tempId === over.id);

        const reordered = arrayMove(cpQuestions, oldIndex, newIndex);

        return [...otherQuestions, ...reordered];

      });

    }

  };

  // Filtered Question Bank

  const filteredQuestionBank = useMemo(() => {

    return questionBank.filter((q) => {

      const matchSearch =

        !questionSearch.trim() ||

        q.text.toLowerCase().includes(questionSearch.toLowerCase().trim());

      const matchCategory =

        filterCategory === "all" || !filterCategory || q.category === filterCategory;

      const matchIndustry =

        filterIndustry === "all" || !filterIndustry || q.industry === filterIndustry;

      const matchType =

        filterResponseType === "all" || !filterResponseType || q.type === filterResponseType;

      return matchSearch && matchCategory && matchIndustry && matchType;

    });

  }, [questionBank, questionSearch, filterCategory, filterIndustry, filterResponseType]);

  // =============================================================================

  // STEP 4: SAVE & PUBLISH TOUR (API INTEGRATION)

  // =============================================================================

  const handleSaveTour = async (mode: "draft" | "active") => {

    if (!checklistTitle.trim()) {

      toast.error("Tour Title is required");

      setActiveStep(1);

      return;

    }

    if (!selectedSiteId) {

      toast.error("Please select a target site for this tour");

      setActiveStep(1);

      return;

    }

    if (activeCheckpoints.length === 0) {

      toast.error("Please add at least one checkpoint in Step 2");

      setActiveStep(2);

      return;

    }

    setIsSaving(true);

    try {

      const selectedSite = sites.find((s) => Number(s.oid ?? (s as any).id) === Number(selectedSiteId));

      const branchOid = selectedSite?.branch_oid || currentUser?.branch_oid || 6;

      let targetTourOid = tourOidParam ? Number(tourOidParam) : 0;

      // 1. Create or Update Tour Template

      if (targetTourOid) {

        await tourService.updateTour(targetTourOid, {

          tour_name: checklistTitle.trim(),

          description: description.trim() || null,

          estimated_duration_minutes: estimatedDuration || 45,

          is_active: mode === "active",

          site_oid: selectedSiteId || undefined,

        });

      } else {

        const customCode = tourCode.trim();
        const codeToSend = customCode && !customCode.startsWith("TOUR-") ? customCode : undefined;

        const created = await tourService.createTour({

          branch_oid: branchOid,

          tour_code: codeToSend,

          tour_name: checklistTitle.trim(),

          description: description.trim() || null,

          estimated_duration_minutes: estimatedDuration || 45,

          is_mandatory: true,

          allow_ad_hoc_execution: true,

          site_oid: selectedSiteId || undefined,

        });

        targetTourOid = created.oid;
        if (created.tour_code) {
          setTourCode(created.tour_code);
        }

        if (mode === "active") {

          await tourService.activateTour(targetTourOid);

        } else {

          await tourService.deactivateTour(targetTourOid);

        }

      }

      // 2. Persist Checkpoints

      const checkpointMap = new Map<string, number>();

      for (let i = 0; i < activeCheckpoints.length; i++) {

        const cp = activeCheckpoints[i];

        let savedCpOid = cp.oid;

        if (savedCpOid) {

          await tourService.updateCheckpoint(savedCpOid, {

            checkpoint_name: cp.checkpoint_name,

            description: cp.description || null,

            sequence_order: i + 1,

            verification_mode: cp.verification_mode,

            target_latitude: cp.target_latitude || null,

            target_longitude: cp.target_longitude || null,

            geofence_radius_meters: cp.geofence_radius_meters || 30,

            qr_code_value: (cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-")) ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name),

            is_mandatory: cp.is_mandatory,

          });

        } else {

          const newCp = await tourService.createCheckpoint(targetTourOid, {

            checkpoint_name: cp.checkpoint_name,

            description: cp.description || null,

            sequence_order: i + 1,

            verification_mode: cp.verification_mode,

            target_latitude: cp.target_latitude || null,

            target_longitude: cp.target_longitude || null,

            geofence_radius_meters: cp.geofence_radius_meters || 30,

            qr_code_value: (cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-")) ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name),

            is_mandatory: cp.is_mandatory,

          });

          savedCpOid = newCp.oid || newCp.checkpoint_oid;

        }

        if (savedCpOid) {

          checkpointMap.set(cp.tempId, savedCpOid);

        }

      }

      // 3. Persist Questions for each Checkpoint

      for (let i = 0; i < activeCheckpoints.length; i++) {

        const cp = activeCheckpoints[i];

        const cpOid = checkpointMap.get(cp.tempId) || cp.oid;

        if (!cpOid) continue;

        const cpQuestions = questions.filter((q) => q.checkpoint_id === cp.tempId);

        for (let qIdx = 0; qIdx < cpQuestions.length; qIdx++) {

          const q = cpQuestions[qIdx];

          if (q.oid) {

            await tourService.updateQuestion(q.oid, {

              question_text: q.question_text,

              sequence_order: qIdx + 1,

              response_type: q.response_type,

              options_json: q.options_json || null,

              is_mandatory: q.is_mandatory,

              is_critical: q.is_critical,

              failure_values_json: q.failure_values_json || null,

              photo_required: q.photo_required,

              min_photos: q.min_photos,

              max_photos: q.max_photos,

              comment_required_on_failure: q.comment_required_on_failure,

            });

          } else {

            await tourService.createQuestion(cpOid, {

              question_text: q.question_text,

              sequence_order: qIdx + 1,

              response_type: q.response_type,

              options_json: q.options_json || null,

              is_mandatory: q.is_mandatory,

              is_critical: q.is_critical,

              failure_values_json: q.failure_values_json || null,

              photo_required: q.photo_required,

              min_photos: q.min_photos,

              max_photos: q.max_photos,

              comment_required_on_failure: q.comment_required_on_failure,

            });

          }

        }

      }

      // 4. Site Assignment if site chosen

      if (selectedSiteId && targetTourOid) {

        try {

          await tourService.assignTourToSites({

            tour_oid: targetTourOid,

            site_oids: [selectedSiteId],

            branch_oid: branchOid,

            assignment_frequency: "EVERY_VISIT",

          });

        } catch (assignErr) {

          console.warn("Site assignment verified", assignErr);

        }

      }

      toast.success(

        mode === "active"

          ? "Dynamic Tour successfully published and deployed!"

          : "Tour draft saved successfully!"

      );

      navigate("/checklists");

    } catch (err: any) {

      console.error("Failed to save tour:", err);

      toast.error(err.response?.data?.detail || "Failed to save tour blueprint");

    } finally {

      setIsSaving(false);

    }

  };

  // =============================================================================

  // RENDER

  // =============================================================================

  if (isLoading) {

    return (

      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">

        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />

        <p className="text-sm text-slate-500 font-medium">Loading Tour Composer...</p>

      </div>

    );

  }

  return (

    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 lg:p-8 space-y-6">

      <div className="max-w-7xl mx-auto space-y-6">

        {/* Back navigation & Page Title */}

        <div className="flex items-center justify-between">

          <div className="flex items-center gap-3">

            <Button

              variant="ghost"

              size="sm"

              onClick={() => navigate("/checklists")}

              className="h-9 px-3 gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"

            >

              <ArrowLeft className="h-4 w-4" /> Back to Tours

            </Button>

            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">

              {tourOidParam ? "Edit Tour Blueprint" : "Create Tour Blueprint"}

            </h1>

          </div>

          {checklistTitle && (

            <Badge variant="outline" className="text-xs font-semibold px-3 py-1 bg-white dark:bg-slate-900">

              {checklistTitle}

            </Badge>

          )}

        </div>

        {/* 4-Step Horizontal Progress Stepper */}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl py-4 px-6 shadow-xs flex items-center justify-center">

          <div className="flex items-center gap-8 md:gap-12 w-full max-w-3xl justify-between relative">

            {/* Background line */}

            <div className="absolute top-4 left-[38px] right-[20px] h-0.5 bg-slate-200 dark:bg-slate-800 z-0" />

            {/* Active progress line */}

            <div

              className="absolute top-4 left-[38px] h-0.5 bg-emerald-500 transition-all duration-300 z-0"

              style={{

                width: `calc(${((activeStep - 1) / 3) * 100}% - ${((activeStep - 1) / 3) * 58}px)`,

              }}

            />

            {/* Step 1 Button */}

            <button

              type="button"

              onClick={() => handleStepClick(1)}

              className="flex flex-col items-center gap-1.5 relative z-10 group"

            >

              <div

                className={`h-8 w-8 rounded-full flex items-center justify-center border-2 transition-all text-xs font-bold ${

                  activeStep >= 1

                    ? "bg-emerald-500 border-emerald-500 text-white"

                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400"

                }`}

              >

                {activeStep > 1 ? <Check className="h-4 w-4" /> : "1"}

              </div>

              <span

                className={`text-xs ${

                  activeStep === 1

                    ? "text-blue-600 dark:text-blue-400 font-bold"

                    : "text-slate-500 dark:text-slate-400 font-normal"

                }`}

              >

                Site Context

              </span>

            </button>

            {/* Step 2 Button */}

            <button

              type="button"

              onClick={() => handleStepClick(2)}

              className="flex flex-col items-center gap-1.5 relative z-10 group"

            >

              <div

                className={`h-8 w-8 rounded-full flex items-center justify-center border-2 transition-all text-xs font-bold ${

                  activeStep >= 2

                    ? "bg-emerald-500 border-emerald-500 text-white"

                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400"

                }`}

              >

                {activeStep > 2 ? <Check className="h-4 w-4" /> : "2"}

              </div>

              <span

                className={`text-xs ${

                  activeStep === 2

                    ? "text-blue-600 dark:text-blue-400 font-bold"

                    : "text-slate-500 dark:text-slate-400 font-normal"

                }`}

              >

                Checkpoints

              </span>

            </button>

            {/* Step 3 Button */}

            <button

              type="button"

              onClick={() => handleStepClick(3)}

              className="flex flex-col items-center gap-1.5 relative z-10 group"

            >

              <div

                className={`h-8 w-8 rounded-full flex items-center justify-center border-2 transition-all text-xs font-bold ${

                  activeStep >= 3

                    ? "bg-emerald-500 border-emerald-500 text-white"

                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400"

                }`}

              >

                {activeStep > 3 ? <Check className="h-4 w-4" /> : "3"}

              </div>

              <span

                className={`text-xs ${

                  activeStep === 3

                    ? "text-blue-600 dark:text-blue-400 font-bold"

                    : "text-slate-500 dark:text-slate-400 font-normal"

                }`}

              >

                Questions

              </span>

            </button>

            {/* Step 4 Button */}

            <button

              type="button"

              onClick={() => handleStepClick(4)}

              className="flex flex-col items-center gap-1.5 relative z-10 group"

            >

              <div

                className={`h-8 w-8 rounded-full flex items-center justify-center border-2 transition-all text-xs font-bold ${

                  activeStep >= 4

                    ? "bg-emerald-500 border-emerald-500 text-white"

                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400"

                }`}

              >

                4

              </div>

              <span

                className={`text-xs ${

                  activeStep === 4

                    ? "text-blue-600 dark:text-blue-400 font-bold"

                    : "text-slate-500 dark:text-slate-400 font-normal"

                }`}

              >

                Review

              </span>

            </button>

          </div>

        </div>

        {/* =================================================================== */}

        {/* STEP 1: SITE CONTEXT & METADATA (FULL WIDTH, NO ROLES, NO LOOP TYPE) */}

        {/* =================================================================== */}

        {activeStep === 1 && (

          <div className="w-full animate-in fade-in duration-200 space-y-6">

            <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl overflow-hidden bg-white dark:bg-slate-900">

              <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-6">

                <CardTitle className="text-lg font-bold text-slate-900 dark:text-slate-100">

                  Step 1: Site Context & Metadata

                </CardTitle>

                <p className="text-sm text-slate-500 dark:text-slate-400 font-normal">

                  Establish the fundamental scope and identity of your new inspection checklist. This metadata ensures correct reporting and categorization across the industrial workspace.

                </p>

              </CardHeader>

              <CardContent className="p-6 space-y-5">

                {/* Select Client */}

                <div className="space-y-1.5">

                  <Label className="text-xs font-normal text-slate-700 dark:text-slate-300 uppercase tracking-wider">

                    Select Target Client <span className="text-red-500">*</span>

                  </Label>

                  <Select

                    value={selectedClientName}

                    onValueChange={(val) => {

                      setSelectedClientName(val);

                      setSelectedSiteId(null);

                    }}

                  >

                    <SelectTrigger className="h-11 border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-normal text-sm">

                      <SelectValue placeholder="Select a client..." />

                    </SelectTrigger>

                    <SelectContent>

                      <SelectItem value="All Clients">All Clients (Show All Sites)</SelectItem>

                      {clientOptions.map((client) => (

                        <SelectItem key={client} value={client}>

                          {client}

                        </SelectItem>

                      ))}

                    </SelectContent>

                  </Select>

                </div>

                {/* Select Site */}

                <div className="space-y-1.5">

                  <Label className="text-xs font-normal text-slate-700 dark:text-slate-300 uppercase tracking-wider">

                    Select Target Site <span className="text-red-500">*</span>

                  </Label>

                  <SiteSelect

                    sites={filteredSites}

                    value={selectedSiteId ? String(selectedSiteId) : null}

                    onValueChange={(v) => {

                      const sId = v === "ALL" || !v ? null : Number(v);

                      setSelectedSiteId(sId);

                      if (sId) {

                        const matched = sites.find((s) => Number(s.oid ?? (s as any).id) === Number(sId));
                        if (matched) {
                          setSelectedSiteName(matched.name || (matched as any).site_name || "");
                        }

                        const cName = matched?.client_name || (matched?.client_oid ? clientMap.get(matched.client_oid) : null);

                        if (cName && (!selectedClientName || selectedClientName === "All Clients")) {

                          setSelectedClientName(cName);

                        }

                      }

                    }}

                    placeholder="Search facilities, warehouses, or security posts..."

                    triggerClassName="w-full h-11 border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-normal text-sm"

                  />

                  <p className="text-[11px] text-muted-foreground">

                    Assigning a site now establishes physical checkpoint discovery for officers.

                  </p>

                </div>

                {/* Checklist Title & Category */}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                  <div className="space-y-1.5">

                    <Label className="text-xs font-normal text-slate-700 dark:text-slate-300 uppercase tracking-wider">

                      Tour Title <span className="text-red-500">*</span>

                    </Label>

                    <Input

                      value={checklistTitle}

                      onChange={(e) => setChecklistTitle(e.target.value)}

                      placeholder="e.g., Q3 Structural Integrity Audit"

                      className="h-11 border-slate-200 dark:border-slate-800 rounded-xl font-normal text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"

                    />

                  </div>

                  <div className="space-y-1.5">

                    <Label className="text-xs font-normal text-slate-700 dark:text-slate-300 uppercase tracking-wider">

                      Category

                    </Label>

                    <Select value={category} onValueChange={setCategory}>

                      <SelectTrigger className="h-11 border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 font-normal text-sm text-slate-900 dark:text-slate-100">

                        <SelectValue placeholder="Select Category..." />

                      </SelectTrigger>

                      <SelectContent>

                        {CATEGORIES.map((cat) => (

                          <SelectItem key={cat} value={cat}>

                            {cat}

                          </SelectItem>

                        ))}

                      </SelectContent>

                    </Select>

                  </div>

                </div>

                {/* Description */}

                <div className="space-y-1.5">

                  <Label className="text-xs font-normal text-slate-700 dark:text-slate-300 uppercase tracking-wider">

                    Description

                  </Label>

                  <Textarea

                    value={description}

                    onChange={(e) => setDescription(e.target.value)}

                    placeholder="Provide context, intended frequency, or specific standards (e.g., ISO 9001) that this checklist adheres to..."

                    className="min-h-[120px] border-slate-200 dark:border-slate-800 rounded-xl font-normal text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"

                  />

                </div>

              </CardContent>

            </Card>

          </div>

        )}

        {/* =================================================================== */}

        {/* STEP 2: STRUCTURE DEFINITION (CHECKPOINTS & QR PREVIEW) */}

        {/* =================================================================== */}

        {activeStep === 2 && (

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">

            {/* Left 8 Cols: Checkpoints Structure */}

            <div className="lg:col-span-8 space-y-6">

              <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl overflow-hidden bg-white dark:bg-slate-900">

                <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-6 flex flex-row items-center justify-between">

                  <CardTitle className="text-lg font-bold text-slate-900 dark:text-slate-100">

                    Structure Definition

                  </CardTitle>



                </CardHeader>

                <CardContent className="p-6 space-y-4">

                  {/* Sequence Heading */}

                  <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl mb-4 text-xs space-y-1">

                    <span className="font-semibold text-slate-700 dark:text-slate-300 uppercase block tracking-wider">

                      Checkpoint Inspection Sequence (Drag to Reorder)

                    </span>

                    <span className="text-slate-500 dark:text-slate-400 font-normal block leading-relaxed">

                      Rearrange checkpoints using the grip handles to define the inspection path.

                    </span>

                  </div>

                  {activeCheckpoints.length === 0 ? (

                    <div className="text-center py-12 px-4 text-slate-400 font-normal text-sm border-2 border-dashed rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-center gap-3">

                      <p>No checkpoints linked to this tour route yet.</p>

                      <div className="flex flex-wrap items-center justify-center gap-2">

                        <Button

                          size="sm"

                          variant="outline"

                          onClick={() => setSelectExistingCpOpen(true)}

                          className="text-xs h-8 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800"

                        >

                          <ListFilter className="h-3.5 w-3.5 mr-1.5" /> Select Existing Checkpoint

                        </Button>

                        <Button

                          size="sm"

                          onClick={openAddCheckpointModal}

                          className="text-xs h-8 bg-blue-600 hover:bg-blue-700 text-white"

                        >

                          <Plus className="h-3.5 w-3.5 mr-1.5" /> Add New Checkpoint

                        </Button>

                      </div>

                    </div>

                  ) : (

                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCheckpointDragEnd}>

                      <SortableContext

                        items={activeCheckpoints.map((cp) => cp.tempId)}

                        strategy={verticalListSortingStrategy}

                      >

                        <div className="space-y-3">

                          {activeCheckpoints.map((cp, idx) => {

                            const taskCount = questions.filter((q) => q.checkpoint_id === cp.tempId).length;

                            return (

                              <SortableCheckpointItem

                                key={cp.tempId}

                                cp={cp}

                                idx={idx}

                                taskCount={taskCount}

                                isSelectedQR={selectedQRCheckpoint?.tempId === cp.tempId}

                                onSelectQR={() => setSelectedQRCheckpoint(cp)}

                                onEdit={() => openEditCheckpointModal(cp)}

                                onDelete={() => handleDeleteCheckpoint(cp.tempId)}

                              />

                            );

                          })}

                        </div>

                      </SortableContext>

                    </DndContext>

                  )}

                  {/* Add Checkpoint Bottom Dashed Buttons - only show when checkpoints already exist */}

                  {activeCheckpoints.length > 0 && (

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-2">

                    <Button

                      variant="outline"

                      onClick={() => setSelectExistingCpOpen(true)}

                      className="flex-1 py-3.5 h-auto rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-blue-300 dark:hover:border-blue-700 hover:text-blue-600 transition-all font-normal flex items-center justify-center gap-2 text-sm bg-white dark:bg-slate-900"

                    >

                      <ListFilter className="h-4 w-4" /> Select Existing Checkpoint

                    </Button>

                    <Button

                      variant="outline"

                      onClick={openAddCheckpointModal}

                      className="flex-1 py-3.5 h-auto rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-700 transition-all font-normal flex items-center justify-center gap-2 text-sm bg-white dark:bg-slate-900"

                    >

                      <Plus className="h-4 w-4" /> Add New Checkpoint

                    </Button>

                  </div>

                  )}

                  {/* Removed Checkpoints Section */}

                  {checkpoints.some((cp) => cp.is_deleted) && (

                    <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">

                      <div className="flex items-center gap-1.5 text-slate-400">

                        <Trash2 className="h-4 w-4" />

                        <h4 className="text-xs font-bold uppercase tracking-wider">

                          Removed Checkpoints (Inactive in Tour, Preserved in Repository)

                        </h4>

                      </div>

                      <div className="space-y-2 opacity-75">

                        {checkpoints

                          .filter((cp) => cp.is_deleted)

                          .map((cp) => (

                            <div

                              key={cp.tempId}

                              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-4"

                            >

                              <h5 className="font-bold text-xs text-slate-500 dark:text-slate-400 truncate">

                                {cp.checkpoint_name}

                              </h5>

                              <Button

                                variant="outline"

                                size="sm"

                                className="h-7 text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50/50 dark:text-blue-400 border-slate-200 dark:border-slate-800"

                                onClick={() => handleRestoreCheckpoint(cp.tempId)}

                              >

                                Restore

                              </Button>

                            </div>

                          ))}

                      </div>

                    </div>

                  )}

                </CardContent>

              </Card>

            </div>

            {/* Right 4 Cols: QR Preview Panel */}

            <div className="lg:col-span-4 space-y-6">

              <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl overflow-hidden bg-white dark:bg-slate-900 p-6 flex flex-col items-center justify-center min-h-[340px]">

                {selectedQRCheckpoint ? (

                  <div className="flex flex-col items-center text-center space-y-4 w-full relative">

                    <button

                      type="button"

                      onClick={() => setSelectedQRCheckpoint(null)}

                      className="absolute right-0 top-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"

                      title="Close QR Preview"

                    >

                      <X className="h-4 w-4" />

                    </button>

                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">

                      QR Preview

                    </div>

                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-center">

                      <QRCodeSVG

                        id="qr-preview-svg"

                        value={selectedQRCheckpoint.qr_code_value && !selectedQRCheckpoint.qr_code_value.startsWith("VIGILO-CP-") ? selectedQRCheckpoint.qr_code_value : deriveCheckpointQrCode(selectedQRCheckpoint.checkpoint_name)}

                        size={180}

                        level="H"

                        includeMargin={true}

                      />

                    </div>

                    <div className="space-y-1">

                      <div className="text-base font-bold text-slate-800 dark:text-slate-100">

                        {selectedQRCheckpoint.checkpoint_name}

                      </div>

                      <div className="text-xs font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full inline-block">

                        {selectedQRCheckpoint.qr_code_value && !selectedQRCheckpoint.qr_code_value.startsWith("VIGILO-CP-") ? selectedQRCheckpoint.qr_code_value : deriveCheckpointQrCode(selectedQRCheckpoint.checkpoint_name)}

                      </div>

                      {selectedQRCheckpoint.target_latitude && selectedQRCheckpoint.target_longitude && (

                        <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/20 px-2 py-1 rounded-md mt-1">

                          📍 GPS Geofence: {Number(selectedQRCheckpoint.target_latitude).toFixed(4)}, {Number(selectedQRCheckpoint.target_longitude).toFixed(4)} (±{selectedQRCheckpoint.geofence_radius_meters || 30}m)

                        </div>

                      )}

                    </div>

                    <Button

                      type="button"

                      className="w-full bg-blue-600 hover:bg-blue-700 text-white font-normal text-sm shadow-xs h-10 rounded-xl"

                      onClick={() => {

                        const printWindow = window.open("", "_blank");

                        if (!printWindow) return;

                        const siteName = targetSiteDisplayName || "Facility";

                        printWindow.document.write(`

                          <html>

                            <head>

                              <title>Print QR - ${selectedQRCheckpoint.checkpoint_name}</title>

                              <style>

                                body { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; font-family: system-ui, sans-serif; text-align: center; }

                                .qr-container { border: 2px solid #e2e8f0; padding: 32px; border-radius: 20px; background: white; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); display: inline-block; }

                                h1 { margin-top: 32px; font-size: 32px; color: #0f172a; font-weight: 800; }

                                p { font-size: 16px; color: #64748b; margin-top: 8px; }

                                .site-name { font-size: 16px; color: #3b82f6; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em; }

                              </style>

                            </head>

                            <body>

                              <div class="qr-container"><div id="qr-target"></div></div>

                              <br/>

                              <div class="site-name">${siteName}</div>

                              <h1>${selectedQRCheckpoint.checkpoint_name}</h1>

                              <p>Scan this QR code using the Vigilo Field Officer App</p>

                              <script>

                                const svgMarkup = \`${document.getElementById("qr-preview-svg")?.outerHTML || ""}\`;

                                document.getElementById("qr-target").innerHTML = svgMarkup;

                                window.onload = () => { window.print(); window.close(); };

                              </script>

                            </body>

                          </html>

                        `);

                        printWindow.document.close();

                      }}

                    >

                      <Printer className="h-4 w-4 mr-2" /> Print QR Code

                    </Button>

                  </div>

                ) : (

                  <div className="text-center text-slate-400 dark:text-slate-500 max-w-xs space-y-2">

                    <QrCode className="h-12 w-12 text-slate-300 dark:text-slate-700 mx-auto" />

                    <p className="text-sm font-semibold">No Checkpoint Selected</p>

                    <p className="text-xs">

                      Select a checkpoint from the sequence list by clicking "View QR" to generate or print its scan tag.

                    </p>

                  </div>

                )}

              </Card>

            </div>

          </div>

        )}

        {/* =================================================================== */}

        {/* STEP 3: QUESTIONS / CHECKLIST EDITOR */}

        {/* =================================================================== */}

        {activeStep === 3 && (

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">

            {/* Left 4 Cols: Checkpoint Index & Bulk Actions */}

            <div className="lg:col-span-4 space-y-4">

              {/* Checkpoint Index Card */}

              <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl overflow-hidden bg-white dark:bg-slate-900">

                <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-5">

                  <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">

                    Checkpoint Index ({activeCheckpoints.length})

                  </CardTitle>

                </CardHeader>

                <CardContent className="p-4 flex flex-col gap-1.5">

                  {activeCheckpoints.map((cp, idx) => {

                    const taskCount = questions.filter((q) => q.checkpoint_id === cp.tempId).length;

                    const isActive = activeCheckpointId === cp.tempId;

                    return (

                      <button

                        key={cp.tempId}

                        type="button"

                        onClick={() => setActiveCheckpointId(cp.tempId)}

                        className={`text-left p-3.5 rounded-xl border transition-all flex items-center justify-between ${

                          isActive

                            ? "bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-950/30 dark:border-blue-500 dark:text-blue-300"

                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50"

                        }`}

                      >

                        <div className="min-w-0 flex-1 pr-2">

                          <span className="text-[11px] font-normal uppercase tracking-wider block opacity-70">

                            Checkpoint #{cp.sequence_order || idx + 1}

                          </span>

                          <span className="font-semibold text-xs block mt-0.5 break-words">

                            {cp.sequence_order || idx + 1}. {cp.checkpoint_name}

                          </span>

                        </div>

                        <Badge

                          variant="outline"

                          className={`text-[11px] font-normal shrink-0 ${

                            isActive

                              ? "bg-blue-600 text-white border-blue-600"

                              : "bg-slate-50 dark:bg-slate-800"

                          }`}

                        >

                          {taskCount} Questions

                        </Badge>

                      </button>

                    );

                  })}

                </CardContent>

              </Card>

              {/* Bulk Actions Card */}

              <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl bg-white dark:bg-slate-900">

                <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-5">

                  <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">

                    Bulk Actions

                  </CardTitle>

                </CardHeader>

                <CardContent className="p-5 space-y-2">

                  <button

                    type="button"

                    onClick={() => setCopyModalOpen(true)}

                    className="w-full flex items-center justify-between text-sm px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-normal hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"

                  >

                    <span>Copy from existing checklist</span>

                    <ChevronRight className="h-4 w-4 text-slate-400" />

                  </button>

                  <button

                    type="button"

                    onClick={() => setImportModalOpen(true)}

                    className="w-full flex items-center justify-between text-sm px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-normal hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"

                  >

                    <span>Import from text / list</span>

                    <ChevronRight className="h-4 w-4 text-slate-400" />

                  </button>

                  <button

                    type="button"

                    onClick={() => setApplyTemplateModalOpen(true)}

                    className="w-full flex items-center justify-between text-sm px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-normal hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"

                  >

                    <span>Apply template to all checkpoints</span>

                    <ChevronRight className="h-4 w-4 text-slate-400" />

                  </button>

                </CardContent>

              </Card>

            </div>

            {/* Right 8 Cols: Add Questions & Configured List */}

            <div className="lg:col-span-8 space-y-6">

              {/* Question Bank Explorer Card */}

              <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl overflow-hidden bg-white dark:bg-slate-900">

                <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-6">

                  <div className="flex items-center justify-between">

                    <div>

                      <CardTitle className="text-lg font-bold text-slate-900 dark:text-slate-100">

                        Add Questions

                      </CardTitle>

                      <p className="text-sm text-slate-500 dark:text-slate-400 font-normal mt-0.5">

                        Add existing questions from bank or create a new custom question for{" "}

                        <span className="font-semibold text-slate-800 dark:text-slate-200">

                          {activeCheckpoints.find((x) => x.tempId === activeCheckpointId)?.checkpoint_name || "selected checkpoint"}

                        </span>

                      </p>

                    </div>

                    <Badge variant="default" className="bg-blue-600 text-xs font-bold px-2 py-0.5 rounded-md">

                      STEP 3 OF 4

                    </Badge>

                  </div>

                </CardHeader>

                <CardContent className="p-6 space-y-4">

                  {/* Search and New Question Button */}

                  <div className="flex gap-3">

                    <div className="relative flex-1">

                      <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />

                      <Input

                        placeholder="Search existing questions from bank..."

                        className="pl-9 h-11 border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-normal text-sm"

                        value={questionSearch}

                        onChange={(e) => setQuestionSearch(e.target.value)}

                      />

                    </div>

                    <Button

                      type="button"

                      onClick={() => {

                        setQFormText("");

                        setQFormType("YES_NO");

                        setQFormOptions("");

                        setQFormFailureVals("NO");

                        setQFormMandatory(true);

                        setQFormCritical(false);

                        setQFormPhoto(false);

                        setQuestionModalOpen(true);

                      }}

                      className="h-11 bg-blue-600 hover:bg-blue-700 text-white font-normal text-sm px-4 rounded-xl shrink-0"

                    >

                      <Plus className="h-4 w-4 mr-1.5" /> Add New Question

                    </Button>

                  </div>

                  {/* Filters Grid */}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">

                    <Select value={filterIndustry} onValueChange={setFilterIndustry}>

                      <SelectTrigger className="h-9 text-xs border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-normal">

                        <SelectValue placeholder="Industry" />

                      </SelectTrigger>

                      <SelectContent>

                        <SelectItem value="all">All Industries</SelectItem>

                        {INDUSTRIES.map((ind) => (

                          <SelectItem key={ind} value={ind}>

                            {ind}

                          </SelectItem>

                        ))}

                      </SelectContent>

                    </Select>

                    <Select value={filterCategory} onValueChange={setFilterCategory}>

                      <SelectTrigger className="h-9 text-xs border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-normal">

                        <SelectValue placeholder="Category" />

                      </SelectTrigger>

                      <SelectContent>

                        <SelectItem value="all">All Categories</SelectItem>

                        {CATEGORIES.map((cat) => (

                          <SelectItem key={cat} value={cat}>

                            {cat}

                          </SelectItem>

                        ))}

                      </SelectContent>

                    </Select>

                    <Select value={filterResponseType} onValueChange={setFilterResponseType}>

                      <SelectTrigger className="h-9 text-xs border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-normal">

                        <SelectValue placeholder="Response Type" />

                      </SelectTrigger>

                      <SelectContent>

                        <SelectItem value="all">All Types</SelectItem>

                        <SelectItem value="YES_NO">Yes / No</SelectItem>

                        <SelectItem value="SATISFACTORY_UNSATISFACTORY">Pass / Fail</SelectItem>

                        <SelectItem value="RATING">Rating (1-5)</SelectItem>

                        <SelectItem value="MULTIPLE_CHOICE">Multiple Choice</SelectItem>

                        <SelectItem value="TEXT">Free Remarks</SelectItem>

                      </SelectContent>

                    </Select>

                  </div>

                  {/* Scrollable Question Bank List */}

                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/40">

                    <div className="flex items-center justify-between text-[11px] font-normal uppercase tracking-wider text-slate-400 px-4 py-2 border-b border-slate-100 dark:border-slate-800">

                      <span>Existing Question Bank ({filteredQuestionBank.length})</span>

                      {(filterIndustry !== "all" || filterCategory !== "all" || filterResponseType !== "all") && (

                        <button

                          type="button"

                          onClick={() => {

                            setFilterIndustry("all");

                            setFilterCategory("all");

                            setFilterResponseType("all");

                          }}

                          className="text-blue-600 dark:text-blue-400 hover:underline capitalize font-semibold"

                        >

                          Clear Filters

                        </button>

                      )}

                    </div>

                    <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 custom-scrollbar">

                      {filteredQuestionBank.length === 0 ? (

                        <div className="p-6 text-center text-sm text-slate-400 font-normal italic">

                          No matching questions found in the bank. Click "Add New Question" to create one.

                        </div>

                      ) : (

                        filteredQuestionBank.map((qb, idx) => {

                          const isAdded = activeCheckpointQuestions.some(

                            (q) => q.question_text.toLowerCase().trim() === qb.text.toLowerCase().trim()

                          );

                          return (

                            <div

                              key={idx}

                              className="p-3.5 flex items-center justify-between gap-4 bg-white dark:bg-slate-900 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"

                            >

                              <div className="min-w-0">

                                <p className="text-sm font-normal text-slate-800 dark:text-slate-200 leading-snug break-words pr-2">

                                  {qb.text}

                                </p>

                                <div className="flex gap-1.5 mt-1.5 flex-wrap">

                                  <Badge variant="outline" className="text-[10px] font-normal px-1.5 py-0 bg-slate-50 dark:bg-slate-900">

                                    {qb.type}

                                  </Badge>

                                  {qb.category && (

                                    <Badge variant="secondary" className="text-[10px] font-normal px-1.5 py-0 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">

                                      {qb.category}

                                    </Badge>

                                  )}

                                </div>

                              </div>

                              {isAdded ? (

                                <Badge

                                  variant="outline"

                                  className="h-8 text-xs font-normal px-3 rounded-lg border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400 shrink-0 flex items-center gap-1"

                                >

                                  <Check className="h-3.5 w-3.5" /> Added

                                </Badge>

                              ) : (

                                <Button

                                  type="button"

                                  size="sm"

                                  variant="outline"

                                  onClick={() => handleAddQuestionFromBank(qb)}

                                  className="h-8 text-xs font-normal px-3 rounded-lg border-slate-200 dark:border-slate-800 text-blue-600 hover:text-blue-700 hover:bg-blue-50/50 shrink-0"

                                >

                                  <Plus className="h-3 w-3 mr-1" /> Add

                                </Button>

                              )}

                            </div>

                          );

                        })

                      )}

                    </div>

                  </div>

                </CardContent>

              </Card>

              {/* Configured Questions List for Active Checkpoint */}

              <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl overflow-hidden bg-white dark:bg-slate-900">

                <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-5 flex flex-row items-center justify-between">

                  <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">

                    Checklists ({activeCheckpointQuestions.length})

                  </CardTitle>

                  <Button

                    type="button"

                    size="sm"

                    onClick={handleApplyToAllCheckpoints}

                    className="h-8 text-xs font-normal bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-4 shadow-xs"

                  >

                    Apply to all checkpoints

                  </Button>

                </CardHeader>

                <CardContent className="p-5">

                  {activeCheckpointQuestions.length === 0 ? (

                    <div className="text-center py-12 text-slate-400 font-normal text-sm border-2 border-dashed rounded-xl border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">

                      No questions configured for this checkpoint yet. Use the question bank above or click "Add New Question".

                    </div>

                  ) : (

                    <div className="space-y-4">

                      {/* Bulk Toggles */}

                      <div className="bg-slate-50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/80 rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">

                        <span className="font-semibold text-slate-700 dark:text-slate-300">

                          Bulk Toggle (Apply to all questions below):

                        </span>

                        <div className="flex flex-wrap gap-2">

                          <Button

                            type="button"

                            variant="outline"

                            size="sm"

                            onClick={() => handleToggleRuleForAll("photo_required")}

                            className={`flex items-center gap-1.5 px-3 py-1.5 h-8 rounded-lg text-xs font-normal border transition-colors ${

                              activeCheckpointQuestions.every((item) => item.photo_required)

                                ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700"

                                : "bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50"

                            }`}

                          >

                            <Camera className="h-3.5 w-3.5" /> Photo

                          </Button>

                          <Button

                            type="button"

                            variant="outline"

                            size="sm"

                            onClick={() => handleToggleRuleForAll("requires_video")}

                            className={`flex items-center gap-1.5 px-3 py-1.5 h-8 rounded-lg text-xs font-normal border transition-colors ${

                              activeCheckpointQuestions.every((item) => item.requires_video)

                                ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700"

                                : "bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50"

                            }`}

                          >

                            <Video className="h-3.5 w-3.5" /> Video

                          </Button>

                          <Button

                            type="button"

                            variant="outline"

                            size="sm"

                            onClick={() => handleToggleRuleForAll("requires_doc")}

                            className={`flex items-center gap-1.5 px-3 py-1.5 h-8 rounded-lg text-xs font-normal border transition-colors ${

                              activeCheckpointQuestions.every((item) => item.requires_doc)

                                ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700"

                                : "bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50"

                            }`}

                          >

                            <FileText className="h-3.5 w-3.5" /> Doc

                          </Button>

                          <Button

                            type="button"

                            variant="outline"

                            size="sm"

                            onClick={() => handleToggleRuleForAll("requires_comment")}

                            className={`flex items-center gap-1.5 px-3 py-1.5 h-8 rounded-lg text-xs font-normal border transition-colors ${

                              activeCheckpointQuestions.every((item) => item.requires_comment)

                                ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:border-blue-700"

                                : "bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50"

                            }`}

                          >

                            <MessageSquare className="h-3.5 w-3.5" /> Comment

                          </Button>

                        </div>

                      </div>

                      {/* Sortable Question List */}

                      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleQuestionDragEnd}>

                        <SortableContext

                          items={activeCheckpointQuestions.map((q) => q.tempId)}

                          strategy={verticalListSortingStrategy}

                        >

                          <div className="space-y-3">

                            {activeCheckpointQuestions.map((item, idx) => (

                              <SortableQuestionItem

                                key={item.tempId}

                                item={item}

                                index={idx}

                                onRemove={handleRemoveQuestion}

                                onToggleRule={handleToggleQuestionRule}

                              />

                            ))}

                          </div>

                        </SortableContext>

                      </DndContext>

                    </div>

                  )}

                </CardContent>

              </Card>

            </div>

          </div>

        )}

        {/* =================================================================== */}

        {/* STEP 4: REVIEW & PUBLISH */}

        {/* =================================================================== */}

        {activeStep === 4 && (

          <div className="w-full animate-in fade-in duration-200 space-y-6">

            <Card className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl overflow-hidden bg-white dark:bg-slate-900">

              <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-6 flex flex-row items-center justify-between">

                <div>

                  <CardTitle className="text-lg font-bold text-slate-900 dark:text-slate-100">

                    Final Review & Publish

                  </CardTitle>

                  <p className="text-sm text-slate-500 dark:text-slate-400 font-normal mt-0.5">

                    Please review your checklist structure and configuration before deploying to mobile officers.

                  </p>

                </div>

                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/40 text-xs font-bold px-3 py-1 uppercase tracking-wider">

                  Ready to Deploy

                </Badge>

              </CardHeader>

              <CardContent className="p-6 space-y-6">

                {/* Overview Info Bar */}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 border-b border-slate-100 dark:border-slate-800/80 pb-6">

                  <div className="space-y-1">

                    <span className="text-[11px] font-normal text-slate-400 uppercase block">Checklist Title</span>

                    <span className="text-base font-extrabold text-slate-900 dark:text-slate-100">

                      {checklistTitle || "Untitled Tour"}

                    </span>

                  </div>

                  <div className="space-y-1">

                    <span className="text-[11px] font-normal text-slate-400 uppercase block">Target Site</span>

                    <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">

                      {targetSiteDisplayName}

                    </span>

                  </div>

                  <div className="space-y-1">

                    <span className="text-[11px] font-normal text-slate-400 uppercase block">Category / Type</span>

                    <span className="text-sm font-normal text-slate-900 dark:text-slate-100">

                      {category || "General"}

                    </span>

                  </div>

                  <div className="space-y-1">

                    <span className="text-[11px] font-normal text-slate-400 uppercase block">Structure Count</span>

                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">

                      {activeCheckpoints.length} Checkpoints · {questions.length} Questions

                    </span>

                  </div>

                </div>

                {/* Structure Summary */}

                <div className="space-y-4">

                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">

                    <ClipboardList className="h-4 w-4 text-blue-600" /> Structure Summary

                  </h3>

                  <div className="space-y-4">

                    {activeCheckpoints.map((cp, idx) => {

                      const cpQuestions = questions.filter((q) => q.checkpoint_id === cp.tempId);

                      return (

                        <Card

                          key={cp.tempId}

                          className="border border-slate-200 dark:border-slate-800 shadow-xs rounded-xl overflow-hidden bg-slate-50/20 dark:bg-slate-900/20"

                        >

                          <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/80 p-4 flex flex-row items-center justify-between">

                            <div className="flex items-center gap-2">

                              <span className="text-sm font-normal text-slate-400">#{cp.sequence_order || idx + 1}</span>

                              <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">

                                {cp.checkpoint_name}

                              </h4>

                            </div>

                            <span className="text-sm font-normal text-slate-500">

                              {cpQuestions.length} Questions

                            </span>

                          </CardHeader>

                          <CardContent className="p-4 space-y-2.5">

                            {cpQuestions.length === 0 ? (

                              <p className="text-sm text-slate-400 font-normal italic">

                                No questions assigned to this checkpoint.

                              </p>

                            ) : (

                              cpQuestions.map((q, qIdx) => (

                                <div

                                  key={q.tempId}

                                  className="flex justify-between items-center p-3 rounded-lg border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 text-sm font-normal"

                                >

                                  <span className="font-normal text-slate-800 dark:text-slate-200">

                                    {qIdx + 1}. {q.question_text}

                                  </span>

                                  <div className="flex items-center gap-2 shrink-0">

                                    <Badge variant="outline" className="text-[10px] font-normal uppercase px-1.5 py-0 bg-slate-50 dark:bg-slate-800">

                                      {q.response_type}

                                    </Badge>

                                    {q.photo_required && (

                                      <Badge variant="outline" className="text-[10px] font-normal text-blue-600 border-blue-200 dark:border-blue-900 px-1.5 py-0">

                                        Photo

                                      </Badge>

                                    )}

                                  </div>

                                </div>

                              ))

                            )}

                          </CardContent>

                        </Card>

                      );

                    })}

                  </div>

                </div>

              </CardContent>

            </Card>

          </div>

        )}

        {/* =================================================================== */}

        {/* BOTTOM STEPPER CONTROLS & ACTIONS */}

        {/* =================================================================== */}

        <div className="flex items-center justify-between py-4 border-t border-slate-200 dark:border-slate-800">

          {activeStep === 1 ? (

            <Button

              type="button"

              variant="outline"

              onClick={() => navigate("/checklists")}

              className="h-10 text-sm font-normal gap-1 rounded-xl text-slate-700 dark:text-slate-300"

            >

              Cancel

            </Button>

          ) : (

            <Button

              type="button"

              variant="outline"

              onClick={() => setActiveStep((prev) => prev - 1)}

              className="h-10 text-sm font-normal gap-1 rounded-xl text-slate-700 dark:text-slate-300"

            >

              <ChevronLeft className="h-4 w-4" /> Back

            </Button>

          )}

          {activeStep < 4 ? (

            <Button

              type="button"

              onClick={() => {

                if (validateStep(activeStep)) {

                  setActiveStep((prev) => prev + 1);

                }

              }}

              className="h-10 text-sm font-normal gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white"

            >

              Save & Continue <ChevronRight className="h-4 w-4" />

            </Button>

          ) : (

            <div className="flex gap-2">

              <Button

                type="button"

                variant="outline"

                disabled={isSaving}

                onClick={() => handleSaveTour("draft")}

                className="h-10 font-normal text-sm rounded-xl text-slate-700 dark:text-slate-300"

              >

                Save Draft

              </Button>

              <Button

                type="button"

                disabled={isSaving}

                onClick={() => handleSaveTour("active")}

                className="h-10 bg-blue-600 hover:bg-blue-700 text-white font-normal text-sm rounded-xl"

              >

                {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}

                Publish & Deploy

              </Button>

            </div>

          )}

        </div>

      </div>

      {/* =================================================================== */}

      {/* ADD / EDIT CHECKPOINT MODAL (VIEWPORT FIX ENFORCED) */}

      {/* =================================================================== */}

      <Dialog

        open={checkpointModalOpen}

        onOpenChange={(o) => {

          if (!o) {

            setCheckpointModalOpen(false);

            setEditingCheckpoint(null);

          }

        }}

      >

        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">

          <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

            <DialogTitle className="text-base font-bold">

              {editingCheckpoint ? "Edit Checkpoint Stop" : "Add New Checkpoint Stop"}

            </DialogTitle>

            <DialogDescription className="text-xs">

              Configure geofence coordinates, verification technology, and physical QR token.

            </DialogDescription>

          </DialogHeader>

          <form onSubmit={handleSaveCheckpointForm} className="flex flex-col flex-1 min-h-0 overflow-hidden">

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">

              <div className="space-y-1.5">

                <Label className="text-xs font-semibold">Checkpoint Name *</Label>

                <Input

                  value={cpFormName}

                  onChange={(e) => {
                    const val = e.target.value;
                    setCpFormName(val);
                    if (!cpFormQr || cpFormQr === "CP_QR" || cpFormQr.startsWith("VIGILO-CP-") || cpFormQr === deriveCheckpointQrCode(cpFormName)) {
                      setCpFormQr(deriveCheckpointQrCode(val));
                    }
                  }}

                  placeholder="e.g. Server Room Fire Suppression Panel"

                  className="text-sm font-medium"

                />

              </div>

              <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">

                  <div className="flex items-center justify-between">

                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">

                      <MapPin className="h-4 w-4 text-emerald-500" />

                      <span>Geofence Coordinates & Radius</span>

                    </div>

                    <Button

                      type="button"

                      variant="outline"

                      size="sm"

                      onClick={handleFetchCurrentCpGps}

                      disabled={isCapturingCpGps}

                      className="h-7 text-[11px] gap-1 rounded-lg border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 hover:bg-blue-50"

                    >

                      {isCapturingCpGps ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5 text-blue-600" />}

                      {isCapturingCpGps ? "Acquiring..." : "Fetch Current Location"}

                    </Button>

                  </div>

                  <div className="grid grid-cols-2 gap-2">

                    <div>

                      <Label className="text-[11px] text-muted-foreground">Latitude *</Label>

                      <Input

                        type="number"

                        step="0.000001"

                        placeholder="28.6139"

                        value={cpFormLat}

                        onChange={(e) => setCpFormLat(e.target.value)}

                        className="text-xs font-mono"

                      />

                    </div>

                    <div>

                      <Label className="text-[11px] text-muted-foreground">Longitude *</Label>

                      <Input

                        type="number"

                        step="0.000001"

                        placeholder="77.2090"

                        value={cpFormLng}

                        onChange={(e) => setCpFormLng(e.target.value)}

                        className="text-xs font-mono"

                      />

                    </div>

                  </div>

                  <div>

                    <Label className="text-[11px] text-muted-foreground">

                      Radius Tolerance: {cpFormRadius} meters

                    </Label>

                    <input

                      type="range"

                      min="10"

                      max="200"

                      step="5"

                      value={cpFormRadius}

                      onChange={(e) => setCpFormRadius(Number(e.target.value))}

                      className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer mt-1"

                    />

                  </div>

                </div>

                <div className="p-3 rounded-xl border border-border/80 bg-muted/20 space-y-2">

                  <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">

                    <QrCode className="h-4 w-4 text-purple-500" />

                    <span>Physical QR Code Value</span>

                  </div>

                  <Input

                    value={cpFormQr}

                    onChange={(e) => setCpFormQr(e.target.value)}

                    placeholder="Token encoded on physical sticker..."

                    className="text-xs font-mono"

                  />

                  <p className="text-[10px] text-muted-foreground">

                    Token that must match the physical sticker scanned by Field Officers.

                  </p>

                </div>

              <div className="space-y-1.5">

                <Label className="text-xs font-semibold">Location Hint / Instructions</Label>

                <Textarea

                  value={cpFormDesc}

                  onChange={(e) => setCpFormDesc(e.target.value)}

                  placeholder="e.g. Sticker mounted on the left wall beside the emergency power breaker."

                  rows={2}

                  className="text-xs"

                />

              </div>

              <div className="flex items-center justify-between p-3 rounded-xl border border-border/80 bg-muted/10">

                <div>

                  <Label className="text-xs font-semibold">Mandatory Checkpoint Stop</Label>

                  <p className="text-[11px] text-muted-foreground">

                    Officer cannot complete the tour without verifying this stop.

                  </p>

                </div>

                <Switch checked={cpFormMandatory} onCheckedChange={setCpFormMandatory} />

              </div>

            </div>

            <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">

              <Button

                type="button"

                variant="outline"

                onClick={() => setCheckpointModalOpen(false)}

              >

                Cancel

              </Button>

              <Button

                type="submit"

                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"

              >

                {editingCheckpoint ? "Update Checkpoint" : "Add Checkpoint"}

              </Button>

            </DialogFooter>

          </form>

        </DialogContent>

      </Dialog>

      {/* =================================================================== */}

      {/* ADD NEW QUESTION MODAL (VIEWPORT FIX ENFORCED) */}

      {/* =================================================================== */}

      <Dialog open={questionModalOpen} onOpenChange={setQuestionModalOpen}>

        <DialogContent className="w-[95vw] sm:max-w-xl max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">

          <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

            <DialogTitle className="text-base font-bold">

              Add New Checkpoint Question

            </DialogTitle>

            <DialogDescription className="text-xs">

              Configure question text, response type, failure triggers, and required evidence.

            </DialogDescription>

          </DialogHeader>

          <form onSubmit={handleCreateCustomQuestion} className="flex flex-col flex-1 min-h-0 overflow-hidden">

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">

              <div className="space-y-1.5">

                <Label className="text-xs font-semibold">Question Text *</Label>

                <Input

                  value={qFormText}

                  onChange={(e) => setQFormText(e.target.value)}

                  placeholder="e.g. Is emergency fire exit unlocked and unobstructed?"

                  className="text-sm font-medium"

                />

              </div>

              <div className="grid grid-cols-2 gap-3">

                <div className="space-y-1.5">

                  <Label className="text-xs font-semibold">Response Type</Label>

                  <Select

                    value={qFormType}

                    onValueChange={(val: ResponseType) => {

                      setQFormType(val);

                      if (val === "YES_NO") setQFormFailureVals("NO");

                      else if (val === "SATISFACTORY_UNSATISFACTORY") setQFormFailureVals("UNSATISFACTORY");

                      else if (val === "RATING") setQFormFailureVals("1, 2");

                      else setQFormFailureVals("");

                    }}

                  >

                    <SelectTrigger className="text-xs">

                      <SelectValue />

                    </SelectTrigger>

                    <SelectContent>

                      <SelectItem value="YES_NO">Yes / No / NA</SelectItem>

                      <SelectItem value="SATISFACTORY_UNSATISFACTORY">Pass / Fail (Satisfactory)</SelectItem>

                      <SelectItem value="RATING">Rating (1 to 5 Stars)</SelectItem>

                      <SelectItem value="TEXT">Free Text / Remarks</SelectItem>

                      <SelectItem value="MULTIPLE_CHOICE">Multiple Choice</SelectItem>

                    </SelectContent>

                  </Select>

                </div>

                <div className="space-y-1.5">

                  <Label className="text-xs font-semibold">Category</Label>

                  <Select value={qFormCategory} onValueChange={setQFormCategory}>

                    <SelectTrigger className="text-xs">

                      <SelectValue />

                    </SelectTrigger>

                    <SelectContent>

                      {CATEGORIES.map((cat) => (

                        <SelectItem key={cat} value={cat}>

                          {cat}

                        </SelectItem>

                      ))}

                    </SelectContent>

                  </Select>

                </div>

              </div>

              {qFormType === "MULTIPLE_CHOICE" && (

                <div className="space-y-1.5 p-3 rounded-xl border border-border/80 bg-muted/20">

                  <Label className="text-xs font-semibold">Multiple Choice Options (comma-separated) *</Label>

                  <Input

                    value={qFormOptions}

                    onChange={(e) => setQFormOptions(e.target.value)}

                    placeholder="e.g. Functional, Degraded, Inoperative"

                    className="text-xs"

                  />

                </div>

              )}

              <div className="space-y-1.5">

                <Label className="text-xs font-semibold">Defect Trigger Values</Label>

                <Input

                  value={qFormFailureVals}

                  onChange={(e) => setQFormFailureVals(e.target.value)}

                  placeholder="e.g. NO, UNSATISFACTORY, 1, 2"

                  className="text-xs font-mono"

                />

                <p className="text-[10px] text-muted-foreground">

                  Triggers defect notification if officer answers with any of these values.

                </p>

              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">

                <div className="flex items-center justify-between p-3 rounded-xl border border-border/80 bg-muted/10">

                  <div>

                    <Label className="text-xs font-semibold">Mandatory</Label>

                    <p className="text-[10px] text-muted-foreground">Required to answer</p>

                  </div>

                  <Switch checked={qFormMandatory} onCheckedChange={setQFormMandatory} />

                </div>

                <div className="flex items-center justify-between p-3 rounded-xl border border-border/80 bg-muted/10">

                  <div>

                    <Label className="text-xs font-semibold">Photo Evidence Required</Label>

                    <p className="text-[10px] text-muted-foreground">Forces officer to attach photo snapshot</p>

                  </div>

                  <Switch checked={qFormPhoto} onCheckedChange={setQFormPhoto} />

                </div>

              </div>

            </div>

            <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">

              <Button type="button" variant="outline" onClick={() => setQuestionModalOpen(false)}>

                Cancel

              </Button>

              <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold">

                Add Question

              </Button>

            </DialogFooter>

          </form>

        </DialogContent>

      </Dialog>

      {/* =================================================================== */}

      {/* SELECT EXISTING CHECKPOINT MODAL */}

      {/* =================================================================== */}

      <Dialog open={selectExistingCpOpen} onOpenChange={(open) => {
        setSelectExistingCpOpen(open);
        if (open && existingCheckpointsLibrary.length === 0) {
          fetchLibraryCheckpoints();
        }
      }}>
        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">
          <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-base font-bold text-foreground">Select Existing Checkpoint</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Choose from master checkpoints already registered across sites and tours.
                </DialogDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={fetchLibraryCheckpoints}
                disabled={isLoadingLibrary}
                className="h-8 w-8 p-0"
                title="Refresh library"
              >
                <RefreshCw className={cn("h-4 w-4", isLoadingLibrary && "animate-spin")} />
              </Button>
            </div>
            {/* Search Input */}
            <div className="relative mt-3">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search checkpoint by name, tour, or QR code..."
                value={librarySearchQuery}
                onChange={(e) => setLibrarySearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </DialogHeader>

          <div className="p-4 space-y-2.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {isLoadingLibrary ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                <p className="text-xs">Loading checkpoint repository...</p>
              </div>
            ) : filteredLibraryCheckpoints.length === 0 ? (
              <div className="text-center py-10 px-4 space-y-2">
                <p className="text-xs text-muted-foreground italic">
                  {librarySearchQuery ? "No checkpoints match your search." : "No existing checkpoints found in library."}
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    setSelectExistingCpOpen(false);
                    openAddCheckpointModal();
                  }}
                  className="text-xs bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Create New Checkpoint
                </Button>
              </div>
            ) : (
              filteredLibraryCheckpoints.map((cp) => {
                const isAlreadyAdded = activeCheckpoints.some(
                  (acp) => acp.checkpoint_name.trim().toLowerCase() === cp.checkpoint_name.trim().toLowerCase()
                );

                return (
                  <div
                    key={cp.oid}
                    className="p-3.5 border border-border/80 rounded-xl flex items-center justify-between gap-3 bg-card hover:bg-muted/10 transition-colors shadow-2xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-foreground truncate">{cp.checkpoint_name}</span>
                        <Badge variant="outline" className="text-[10px] font-mono py-0 h-4 border-slate-300">
                          {cp.verification_mode || "GPS_AND_QR"}
                        </Badge>
                        {cp.qr_code_value && (
                          <Badge variant="secondary" className="text-[10px] font-mono py-0 h-4">
                            QR: {cp.qr_code_value}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                        {cp.site_id && Number(cp.site_id) === Number(selectedSiteId) && (
                          <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200">
                            Current Target Site
                          </Badge>
                        )}
                        {cp.tour_name && (
                          <span>{cp.source === "site" ? "Site: " : "Tour: "}<strong className="text-foreground">{cp.tour_name}</strong></span>
                        )}
                        <span>{cp.questions_count ?? (cp.questions?.length || 0)} Questions attached</span>
                        {cp.target_latitude && cp.target_longitude && (
                          <span>📍 GPS Configured</span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isAlreadyAdded ? (
                        <Badge variant="secondary" className="text-xs bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300">
                          Already in Tour
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => handleImportCheckpoint(cp)}
                          className="h-8 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white gap-1"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add to Tour
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <DialogFooter className="p-3.5 border-t border-border/80 shrink-0 bg-muted/10 flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">
              {filteredLibraryCheckpoints.length} checkpoint(s) available in library
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectExistingCpOpen(false)}
              className="text-xs rounded-xl"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}

      {/* COPY FROM EXISTING CHECKLIST MODAL */}

      {/* =================================================================== */}

      <Dialog open={copyModalOpen} onOpenChange={setCopyModalOpen}>

        <DialogContent className="w-[95vw] sm:max-w-md max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">

          <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

            <DialogTitle className="text-base font-bold">Copy Questions from Tour</DialogTitle>

            <DialogDescription className="text-xs">

              Import all configured inspection questions from an existing published tour.

            </DialogDescription>

          </DialogHeader>

          <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar">

            <div className="space-y-1.5">

              <Label className="text-xs font-semibold">Select Source Tour</Label>

              <Select value={selectedTourToCopy} onValueChange={setSelectedTourToCopy}>

                <SelectTrigger className="text-xs">

                  <SelectValue placeholder="Choose a published tour..." />

                </SelectTrigger>

                <SelectContent>

                  {existingTours.map((t) => (

                    <SelectItem key={t.oid} value={String(t.oid)}>

                      {t.tour_code} - {t.tour_name}

                    </SelectItem>

                  ))}

                </SelectContent>

              </Select>

            </div>

          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">

            <Button variant="outline" onClick={() => setCopyModalOpen(false)}>

              Cancel

            </Button>

            <Button

              className="bg-blue-600 hover:bg-blue-700 text-white"

              disabled={!selectedTourToCopy}

              onClick={async () => {

                if (!selectedTourToCopy || !activeCheckpointId) return;

                try {

                  const bp = await tourService.getTourBlueprint(Number(selectedTourToCopy));

                  let importedCount = 0;

                  const newQuestions: WorkspaceQuestion[] = [];

                  bp.checkpoints.forEach((cp) => {

                    (cp.questions || []).forEach((q) => {

                      importedCount++;

                      newQuestions.push({

                        tempId: `q-${Date.now()}-${Math.floor(Math.random() * 10000)}`,

                        checkpoint_id: activeCheckpointId,

                        question_text: q.question_text,

                        response_type: q.response_type,

                        options_json: q.options_json,

                        is_mandatory: q.is_mandatory !== false,

                        is_critical: q.is_critical || false,

                        failure_values_json: q.failure_values_json,

                        photo_required: q.photo_required || false,

                        min_photos: q.min_photos || 0,

                        max_photos: q.max_photos || 3,

                        comment_required_on_failure: q.comment_required_on_failure || false,

                        category: "Security",

                      });

                    });

                  });

                  setQuestions((prev) => [...prev, ...newQuestions]);

                  toast.success(`Imported ${importedCount} questions from ${bp.tour_name}`);

                  setCopyModalOpen(false);

                } catch (err) {

                  toast.error("Failed to copy questions");

                }

              }}

            >

              Copy Questions

            </Button>

          </DialogFooter>

        </DialogContent>

      </Dialog>

      {/* =================================================================== */}

      {/* IMPORT QUESTIONS TEXT MODAL */}

      {/* =================================================================== */}

      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>

        <DialogContent className="w-[95vw] sm:max-w-md max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">

          <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

            <DialogTitle className="text-base font-bold">Import Questions from Text</DialogTitle>

            <DialogDescription className="text-xs">

              Paste a list of question prompts (one question per line).

            </DialogDescription>

          </DialogHeader>

          <div className="p-5 space-y-3 flex-1 min-h-0 overflow-y-auto custom-scrollbar">

            <Textarea

              value={importText}

              onChange={(e) => setImportText(e.target.value)}

              placeholder="Check perimeter fence for gaps&#10;Verify security lighting status&#10;Confirm fire exits are unlocked"

              rows={6}

              className="text-xs"

            />

          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">

            <Button variant="outline" onClick={() => setImportModalOpen(false)}>

              Cancel

            </Button>

            <Button

              className="bg-blue-600 hover:bg-blue-700 text-white"

              onClick={() => {

                if (!importText.trim() || !activeCheckpointId) return;

                const lines = importText

                  .split("\n")

                  .map((l) => l.trim())

                  .filter(Boolean);

                const newQs: WorkspaceQuestion[] = lines.map((line) => ({

                  tempId: `q-${Date.now()}-${Math.floor(Math.random() * 10000)}`,

                  checkpoint_id: activeCheckpointId,

                  question_text: line,

                  response_type: "YES_NO",

                  options_json: null,

                  is_mandatory: true,

                  is_critical: false,

                  failure_values_json: ["NO"],

                  photo_required: false,

                  min_photos: 0,

                  max_photos: 3,

                  comment_required_on_failure: true,

                  category: "General",

                }));

                setQuestions((prev) => [...prev, ...newQs]);

                toast.success(`Imported ${newQs.length} questions`);

                setImportText("");

                setImportModalOpen(false);

              }}

            >

              Import Questions

            </Button>

          </DialogFooter>

        </DialogContent>

      </Dialog>

      {/* =================================================================== */}

      {/* APPLY TEMPLATE TO ALL CHECKPOINTS MODAL */}

      {/* =================================================================== */}

      <Dialog open={applyTemplateModalOpen} onOpenChange={setApplyTemplateModalOpen}>

        <DialogContent className="w-[95vw] sm:max-w-md max-h-[calc(100vh-2.5rem)] flex flex-col p-0 md:p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl">

          <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

            <DialogTitle className="text-base font-bold">Apply Questions to All Checkpoints</DialogTitle>

            <DialogDescription className="text-xs">

              Replicate all {activeCheckpointQuestions.length} questions from the current checkpoint across all other checkpoints in this tour.

            </DialogDescription>

          </DialogHeader>

          <div className="p-5 space-y-3">

            <p className="text-xs text-muted-foreground leading-relaxed">

              This will overwrite or append these standard questions to all {activeCheckpoints.length} stops in this tour sequence.

            </p>

          </div>

          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">

            <Button variant="outline" onClick={() => setApplyTemplateModalOpen(false)}>

              Cancel

            </Button>

            <Button

              className="bg-blue-600 hover:bg-blue-700 text-white"

              onClick={handleApplyToAllCheckpoints}

            >

              Confirm & Apply

            </Button>

          </DialogFooter>

        </DialogContent>

      </Dialog>

    </div>

  );

}
