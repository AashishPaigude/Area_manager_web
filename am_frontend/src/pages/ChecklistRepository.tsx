import React, { useState, useEffect, useMemo, useRef } from "react";

import { useNavigate } from "react-router-dom";

import {

  Plus,

  Search,

  Edit,

  Trash2,

  CheckCircle,

  AlertTriangle,

  Loader2,

  Eye,

  ArrowDownToLine,

  ChevronDown,

  ChevronRight,

  QrCode,

  ShieldCheck,

  FileCheck2,

  RefreshCw,

  Clock,

  Layers,

  Building2,

  X,

  Copy,

  Check,

  HelpCircle,

  FileText,

  Compass,

  MapPin,

  Navigation,

} from "lucide-react";

import { Label } from "@/components/ui/label";

import {

  Dialog,

  DialogContent,

  DialogDescription,

  DialogFooter,

  DialogHeader,

  DialogTitle,

} from "@/components/ui/dialog";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { getSites, SiteItem } from "@/services/visitService";

import {

  tourService,

  Tour,

  TourBlueprint,

  TourAssignment,

  Checkpoint,

  Question,

  VerificationMode,

} from "@/services/tourService";

import { Card, CardContent } from "@/components/ui/card";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Badge } from "@/components/ui/badge";

import { Switch } from "@/components/ui/switch";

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

import { toast } from "sonner";

import { QRCodeCanvas } from "qrcode.react";

import { jsPDF } from "jspdf";

import html2canvas from "html2canvas";



import ChecklistPreviewModal from "@/components/checklist/ChecklistPreviewModal";

import { canManageChecklists, getStoredUserIdentity } from "@/lib/auth";

import { cn, deriveCheckpointQrCode } from "@/lib/utils";



const ASSIGNMENT_FREQUENCIES = [

  { value: "EVERY_VISIT", label: "Every Site Visit (Mandatory)" },

  { value: "DAILY_FIRST_VISIT", label: "Daily First Visit Only" },

  { value: "WEEKLY", label: "Weekly Schedule" },

  { value: "ON_DEMAND", label: "Ad-Hoc / On-Demand" },

];



interface ProviderCompanyInfo {

  code: string;

  name: string;

  headerTitle: string;

  footerText: string;

  logo: string;

}



const getProviderCompany = (params?: {

  companyId?: number | null;

  tourName?: string;

  clientName?: string;

  siteName?: string;

} | string): ProviderCompanyInfo => {

  let compId: number | null | undefined = undefined;

  let combined = "";



  if (typeof params === "string") {

    combined = params.toLowerCase();

  } else if (params) {

    compId = params.companyId;

    combined = `${params.tourName || ""} ${params.clientName || ""} ${params.siteName || ""}`.toLowerCase();

  }



  if (compId === 4) {

    return {

      code: "EAGLE",

      name: "Eagle Industrial Services Pvt. Ltd.",

      headerTitle: "EAGLE OPERATIONS CENTER",

      footerText: "Eagle Operations • Checkpoint QR Directory",

      logo: "/eagle_logo.png",

    };

  }



  if (compId === 1) {

    return {

      code: "UDF",

      name: "Unique Delta Force Security Pvt. Ltd.",

      headerTitle: "UNIQUE DELTA FORCE OPERATIONS CENTER",

      footerText: "UDF Operations • Checkpoint QR Directory",

      logo: "/udf_logo.png",

    };

  }



  if (combined.includes("eagle") || combined.includes("eispl") || combined.includes("hdfc")) {

    return {

      code: "EAGLE",

      name: "Eagle Industrial Services Pvt. Ltd.",

      headerTitle: "EAGLE OPERATIONS CENTER",

      footerText: "Eagle Operations • Checkpoint QR Directory",

      logo: "/eagle_logo.png",

    };

  }



  if (combined.includes("udf") || combined.includes("unique delta")) {

    return {

      code: "UDF",

      name: "Unique Delta Force Security Pvt. Ltd.",

      headerTitle: "UNIQUE DELTA FORCE OPERATIONS CENTER",

      footerText: "UDF Operations • Checkpoint QR Directory",

      logo: "/udf_logo.png",

    };

  }



  return {

    code: "UDF",

    name: "Unique Delta Force Security Pvt. Ltd.",

    headerTitle: "UNIQUE DELTA FORCE OPERATIONS CENTER",

    footerText: "UDF Operations • Dynamic Tour Checkpoint QR Directory",

    logo: "/udf_logo.png",

  };

};



const formatJustDate = (dateStr: string | null | undefined) => {

  if (!dateStr) return "—";

  const d = new Date(dateStr);

  if (isNaN(d.getTime())) return dateStr;

  const pad = (n: number) => n.toString().padStart(2, "0");

  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

};



export default function ChecklistRepository() {

  const navigate = useNavigate();

  const canManage = canManageChecklists();

  const currentUser = getStoredUserIdentity();



  // Primary Data States

  const [tours, setTours] = useState<Tour[]>([]);

  const [blueprintsMap, setBlueprintsMap] = useState<Record<number, TourBlueprint>>({});

  const [assignments, setAssignments] = useState<TourAssignment[]>([]);

  const [sites, setSites] = useState<SiteItem[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);



  // Pagination & Filtering

  const [currentPage, setCurrentPage] = useState<number>(1);

  const [pageSize, setPageSize] = useState<number>(10);

  const [searchTerm, setSearchTerm] = useState<string>("");

  const [statusFilter, setStatusFilter] = useState<string>("ALL");



  // Expanded Tours in Master-Detail Table

  const [expandedTours, setExpandedTours] = useState<Record<number, boolean>>({});



  // Tour Delete State

  const [deleteTourTarget, setDeleteTourTarget] = useState<Tour | null>(null);

  const [isDeleting, setIsDeleting] = useState<boolean>(false);



  // Full Tour Preview State

  const [previewOpen, setPreviewOpen] = useState<boolean>(false);

  const [previewTour, setPreviewTour] = useState<{

    title: string;

    description?: string | null;

    items: Array<{

      question_id: number;

      text: string;

      checkpoint_name?: string;

      response_type?: string;

      is_critical: boolean;

      requires_photo: boolean;

      requires_video: boolean;

      requires_doc: boolean;

      requires_comment: boolean;

    }>;

    checkpointCount: number;

    createdAt?: string | null;

    updatedAt?: string | null;

    clientName?: string | null;

    companyName?: string | null;

    siteName?: string | null;

    checkpointName?: string | null;

    industry?: string | null;

  } | null>(null);



  // QR Directory PDF Generation State

  const [generatingPdfTourOid, setGeneratingPdfTourOid] = useState<number | null>(null);

  const [qrPdfData, setQrPdfData] = useState<{

    tourName: string;

    tourCode: string;

    siteName?: string;

    clientName?: string;

    providerCompany: ProviderCompanyInfo;

    checkpoints: Array<{

      id: number;

      name: string;

      qr_code: string;

      order?: number;

      verification_mode?: string;

      target_latitude?: number | null;

      target_longitude?: number | null;

      geofence_radius_meters?: number | null;

    }>;

  } | null>(null);

  const qrPdfRef = useRef<HTMLDivElement>(null);



  // Tour QR Code Modal State

  const [tourQrTarget, setTourQrTarget] = useState<Tour | null>(null);

  const [copiedTourQr, setCopiedTourQr] = useState<boolean>(false);



  // Checkpoint Questions View Modal State

  const [viewQuestionsCp, setViewQuestionsCp] = useState<{

    checkpointName: string;

    questions: Question[];

  } | null>(null);



  // Edit Checkpoint from Expanded Row State

  const [editCheckpointTarget, setEditCheckpointTarget] = useState<{

    tourOid: number;

    checkpoint: Checkpoint;

  } | null>(null);

  const [editCpForm, setEditCpForm] = useState<{

    name: string;

    sequence: number;

    qrValue: string;

    verificationMode: VerificationMode;

    isMandatory: boolean;

    locationHint: string;

    targetLatitude: string;

    targetLongitude: string;

    geofenceRadius: number;

  }>({

    name: "",

    sequence: 1,

    qrValue: "",

    verificationMode: "GPS_AND_QR",

    isMandatory: true,

    locationHint: "",

    targetLatitude: "",

    targetLongitude: "",

    geofenceRadius: 30,

  });

  const [isUpdatingCp, setIsUpdatingCp] = useState<boolean>(false);

  const [isCapturingGps, setIsCapturingGps] = useState<boolean>(false);



  const handleFetchCurrentGps = () => {

    if (!navigator.geolocation) {

      toast.error("Geolocation is not supported by your browser.");

      return;

    }

    setIsCapturingGps(true);

    navigator.geolocation.getCurrentPosition(

      (pos) => {

        setIsCapturingGps(false);

        setEditCpForm((prev) => ({

          ...prev,

          targetLatitude: pos.coords.latitude.toFixed(6),

          targetLongitude: pos.coords.longitude.toFixed(6),

        }));

        toast.success(`Captured GPS: ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)} (±${Math.round(pos.coords.accuracy)}m)`);

      },

      (err) => {

        setIsCapturingGps(false);

        toast.error(`Could not acquire GPS: ${err.message}`);

      },

      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }

    );

  };



  // Delete Checkpoint from Expanded Row State

  const [deleteCpTarget, setDeleteCpTarget] = useState<{

    tourOid: number;

    checkpoint: Checkpoint;

  } | null>(null);

  const [isDeletingCp, setIsDeletingCp] = useState<boolean>(false);



  // View Tabs: templates vs site assignments

  const [activeTab, setActiveTab] = useState<"templates" | "assignments">("templates");



  // Site Assignments Tab States

  const [isLoadingAssignments, setIsLoadingAssignments] = useState<boolean>(false);

  const [assignmentSearch, setAssignmentSearch] = useState<string>("");

  const [assignmentPage, setAssignmentPage] = useState<number>(1);

  const [assignmentPageSize, setAssignmentPageSize] = useState<number>(10);

  const [deletingAssignmentOid, setDeletingAssignmentOid] = useState<number | null>(null);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState<boolean>(false);

  const [preselectedTourOid, setPreselectedTourOid] = useState<number | null>(null);



  // Data Fetching

  const fetchTours = async (showRefresh = false) => {

    if (showRefresh) setIsRefreshing(true);

    else setIsLoading(true);



    try {

      const data = await tourService.getTours();

      setTours(data || []);



      if (data && data.length > 0) {

        // Fetch blueprints in parallel to calculate total questions and checkpoint counts

        Promise.all(

          data.map(async (t) => {

            try {

              const bp = await tourService.getTourBlueprint(t.oid);

              return { tourOid: t.oid, bp };

            } catch {

              return null;

            }

          })

        ).then((results) => {

          const newMap: Record<number, TourBlueprint> = {};

          results.forEach((r) => {

            if (r) newMap[r.tourOid] = r.bp;

          });

          setBlueprintsMap((prev) => ({ ...prev, ...newMap }));

        });

      }

    } catch (err: any) {

      console.error("Failed to load tours:", err);

      toast.error(err.response?.data?.detail || "Failed to load tour templates.");

    } finally {

      setIsLoading(false);

      setIsRefreshing(false);

    }

  };



  const fetchAssignments = async () => {

    setIsLoadingAssignments(true);

    try {

      const data = await tourService.getAssignments();

      setAssignments(data || []);

    } catch (err: any) {

      console.error("Failed to load tour assignments", err);

    } finally {

      setIsLoadingAssignments(false);

    }

  };



  const fetchSites = async () => {

    try {

      const data = await getSites();

      setSites(data || []);

    } catch (err: any) {

      console.error("Failed to load sites", err);

    }

  };



  useEffect(() => {

    fetchTours();

    fetchAssignments();

    fetchSites();

  }, []);



  // Helper to map tour to assigned site & client names

  const getTourSiteAndClient = (tourOid: number) => {

    const tourAssignments = assignments.filter((a) => a.tour_oid === tourOid);

    if (tourAssignments.length === 0) {

      return {

        siteDisplay: "—",

        siteFull: "Unassigned",

        clientDisplay: "—",

        clientFull: "Unassigned",

      };

    }



    const siteNames = tourAssignments

      .map((a) => a.site_name || sites.find((s) => s.oid === a.site_oid)?.name)

      .filter(Boolean) as string[];



    const clientNames = tourAssignments

      .map((a) => a.client_name || sites.find((s) => s.oid === a.site_oid)?.client_name)

      .filter(Boolean)

      .filter((v, i, self) => self.indexOf(v) === i) as string[];



    const siteDisplay =

      siteNames.length > 1

        ? `${siteNames[0]} (+${siteNames.length - 1} more)`

        : siteNames[0] || "—";



    const clientDisplay =

      clientNames.length > 1

        ? `${clientNames[0]} (+${clientNames.length - 1} more)`

        : clientNames[0] || "—";



    return {

      siteDisplay,

      siteFull: siteNames.join(", ") || "Unassigned",

      clientDisplay,

      clientFull: clientNames.join(", ") || "Unassigned",

    };

  };



  const toggleExpand = async (tourOid: number) => {

    const willExpand = !expandedTours[tourOid];

    setExpandedTours((prev) => ({ ...prev, [tourOid]: willExpand }));



    if (willExpand && !blueprintsMap[tourOid]) {

      try {

        const bp = await tourService.getTourBlueprint(tourOid);

        setBlueprintsMap((prev) => ({ ...prev, [tourOid]: bp }));

      } catch (err) {

        console.error("Failed to load blueprint on expand", err);

      }

    }

  };



  // Status toggle

  const handleToggleActive = async (tour: Tour) => {

    try {

      if (tour.is_active) {

        await tourService.deactivateTour(tour.oid);

        toast.success(`Tour "${tour.tour_name}" deactivated.`);

      } else {

        await tourService.activateTour(tour.oid);

        toast.success(`Tour "${tour.tour_name}" activated.`);

      }

      setTours((prev) =>

        prev.map((t) => (t.oid === tour.oid ? { ...t, is_active: !t.is_active } : t))

      );

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to update tour status.");

    }

  };



  // Delete Tour

  const handleConfirmDelete = async () => {

    if (!deleteTourTarget) return;

    setIsDeleting(true);

    try {

      await tourService.deleteTour(deleteTourTarget.oid);

      toast.success(`Tour "${deleteTourTarget.tour_name}" deleted.`);

      setDeleteTourTarget(null);

      fetchTours();

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to delete tour.");

    } finally {

      setIsDeleting(false);

    }

  };



  // Open Preview Modal

  const handleOpenPreview = async (tour: Tour) => {

    try {

      let bp = blueprintsMap[tour.oid];

      if (!bp) {

        bp = await tourService.getTourBlueprint(tour.oid);

        setBlueprintsMap((prev) => ({ ...prev, [tour.oid]: bp }));

      }



      const items: Array<any> = [];

      (bp?.checkpoints || []).forEach((cp) => {

        (cp.questions || []).forEach((q, qIdx) => {

          items.push({

            question_id: q.oid || qIdx + 1,

            text: q.question_text,

            checkpoint_name: cp.checkpoint_name,

            response_type: q.response_type,

            is_critical: q.is_critical,

            requires_photo: q.photo_required,

            requires_video: false,

            requires_doc: false,

            requires_comment: q.comment_required_on_failure,

          });

        });

      });



      const { siteFull, clientFull } = getTourSiteAndClient(tour.oid);

      const cpCount = bp?.checkpoints?.length || 0;



      setPreviewTour({

        title: tour.tour_name,

        description: tour.description,

        items,

        checkpointCount: cpCount,

        createdAt: tour.created_at,

        updatedAt: tour.updated_at || tour.created_at,

        siteName: siteFull !== '—' ? siteFull : null,

        clientName: clientFull !== '—' ? clientFull : null,

        companyName: clientFull !== '—' ? clientFull : null,

        checkpointName: cpCount > 0 ? `${cpCount} Checkpoints Configured` : "None",

        industry: 'Facility Security & Safety',

      });

      setPreviewOpen(true);

    } catch (err: any) {

      toast.error("Failed to load tour preview details.");

    }

  };



  // Open Checkpoint Questions Modal

  const handleViewCheckpointQuestions = (checkpoint: Checkpoint) => {

    setViewQuestionsCp({

      checkpointName: checkpoint.checkpoint_name,

      questions: checkpoint.questions || [],

    });

  };



  // Open Edit Checkpoint Modal

  const handleOpenEditCheckpoint = (tourOid: number, checkpoint: Checkpoint) => {

    setEditCheckpointTarget({ tourOid, checkpoint });

    let mode: VerificationMode = "GPS_AND_QR";

    const rawMode = String(checkpoint.verification_mode || "");

    if (rawMode === "GPS_ONLY" || rawMode === "GPS_GEOFENCE_ONLY") {

      mode = "GPS_ONLY";

    } else if (rawMode === "QR_ONLY" || rawMode === "PHYSICAL_QR_ONLY") {

      mode = "QR_ONLY";

    } else {

      mode = "GPS_AND_QR";

    }



    setEditCpForm({

      name: checkpoint.checkpoint_name,

      sequence: checkpoint.sequence_order || 1,

      qrValue: checkpoint.qr_code_value && !checkpoint.qr_code_value.startsWith("VIGILO-CP-") ? checkpoint.qr_code_value : deriveCheckpointQrCode(checkpoint.checkpoint_name),

      verificationMode: mode,

      isMandatory: checkpoint.is_mandatory ?? true,

      locationHint: checkpoint.description || "",

      targetLatitude: checkpoint.target_latitude !== null && checkpoint.target_latitude !== undefined ? String(checkpoint.target_latitude) : "",

      targetLongitude: checkpoint.target_longitude !== null && checkpoint.target_longitude !== undefined ? String(checkpoint.target_longitude) : "",

      geofenceRadius: checkpoint.geofence_radius_meters || 30,

    });

  };



  const handleSaveCheckpointEdit = async (e: React.FormEvent) => {

    e.preventDefault();

    if (!editCheckpointTarget) return;



    if (!editCpForm.name.trim()) {

      toast.error("Checkpoint name is required.");

      return;

    }



    const parsedLat = parseFloat(editCpForm.targetLatitude);

    const parsedLng = parseFloat(editCpForm.targetLongitude);



    if (editCpForm.verificationMode === "GPS_ONLY" || editCpForm.verificationMode === "GPS_AND_QR") {

      if (!editCpForm.targetLatitude.trim() || !editCpForm.targetLongitude.trim() || isNaN(parsedLat) || isNaN(parsedLng)) {

        toast.error("Latitude and Longitude are required when GPS verification is enabled.");

        return;

      }

    }



    setIsUpdatingCp(true);

    try {

      await tourService.updateCheckpoint(editCheckpointTarget.checkpoint.oid, {

        checkpoint_name: editCpForm.name.trim(),

        sequence_order: editCpForm.sequence,

        qr_code_value: (editCpForm.verificationMode === "QR_ONLY" || editCpForm.verificationMode === "GPS_AND_QR") ? (editCpForm.qrValue.trim() || null) : null,

        verification_mode: editCpForm.verificationMode,

        target_latitude: (editCpForm.verificationMode === "GPS_ONLY" || editCpForm.verificationMode === "GPS_AND_QR") ? parsedLat : null,

        target_longitude: (editCpForm.verificationMode === "GPS_ONLY" || editCpForm.verificationMode === "GPS_AND_QR") ? parsedLng : null,

        geofence_radius_meters: (editCpForm.verificationMode === "GPS_ONLY" || editCpForm.verificationMode === "GPS_AND_QR") ? editCpForm.geofenceRadius : null,

        is_mandatory: editCpForm.isMandatory,

        description: editCpForm.locationHint.trim() || null,

      });



      toast.success("Checkpoint updated successfully with attached geofence & verification rules.");



      // Refresh this tour's blueprint

      const updatedBp = await tourService.getTourBlueprint(editCheckpointTarget.tourOid);

      setBlueprintsMap((prev) => ({ ...prev, [editCheckpointTarget.tourOid]: updatedBp }));



      setEditCheckpointTarget(null);

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to update checkpoint.");

    } finally {

      setIsUpdatingCp(false);

    }

  };



  // Delete Checkpoint

  const handleConfirmDeleteCheckpoint = async () => {

    if (!deleteCpTarget) return;

    setIsDeletingCp(true);

    try {

      await tourService.deleteCheckpoint(deleteCpTarget.checkpoint.oid);

      toast.success(`Checkpoint "${deleteCpTarget.checkpoint.checkpoint_name}" deleted.`);



      const updatedBp = await tourService.getTourBlueprint(deleteCpTarget.tourOid);

      setBlueprintsMap((prev) => ({ ...prev, [deleteCpTarget.tourOid]: updatedBp }));



      setDeleteCpTarget(null);

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to delete checkpoint.");

    } finally {

      setIsDeletingCp(false);

    }

  };



  // Open Tour QR Code Modal

  const handleOpenTourQr = (tour: Tour) => {

    setTourQrTarget(tour);

    setCopiedTourQr(false);

  };



  const handleCopyTourToken = (token: string) => {

    navigator.clipboard.writeText(token);

    setCopiedTourQr(true);

    toast.success("Tour QR token copied to clipboard!");

    setTimeout(() => setCopiedTourQr(false), 2000);

  };



  // Download Printable QR Directory PDF

  const handleDownloadQrPdf = async (tour: Tour) => {

    const toastId = toast.loading(`Preparing QR Directory for "${tour.tour_name}"...`);

    setGeneratingPdfTourOid(tour.oid);



    try {

      let bp = blueprintsMap[tour.oid];

      if (!bp) {

        bp = await tourService.getTourBlueprint(tour.oid);

        setBlueprintsMap((prev) => ({ ...prev, [tour.oid]: bp }));

      }



      const checkpoints = (bp?.checkpoints || []).map((cp, idx) => ({

        id: cp.oid || idx + 1,

        name: cp.checkpoint_name,

        qr_code: cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-") ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name),

        order: cp.sequence_order || idx + 1,

        verification_mode: cp.verification_mode,

        target_latitude: cp.target_latitude,

        target_longitude: cp.target_longitude,

        geofence_radius_meters: cp.geofence_radius_meters,

      }));



      if (checkpoints.length === 0) {

        toast.error("Tour has no checkpoints to generate QR codes for.", { id: toastId });

        setGeneratingPdfTourOid(null);

        return;

      }



      checkpoints.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));



      const assignment = assignments.find((a) => a.tour_oid === tour.oid);

      const siteName = assignment?.site_name || "";

      const clientName = assignment?.client_name || "";



      const providerCompany = getProviderCompany({

        tourName: tour.tour_name,

        clientName,

        siteName,

      });



      setQrPdfData({

        tourName: tour.tour_name,

        tourCode: tour.tour_code,

        siteName,

        clientName,

        providerCompany,

        checkpoints,

      });



      await new Promise((resolve) => setTimeout(resolve, 450));



      if (!qrPdfRef.current) {

        throw new Error("Printable template element not found in DOM");

      }



      const pageElements = qrPdfRef.current.querySelectorAll<HTMLElement>("[data-pdf-page]");

      if (!pageElements || pageElements.length === 0) {

        throw new Error("No PDF pages generated");

      }



      const cleanCode = (tour.tour_code || "TOUR").replace(/[^a-zA-Z0-9_-]/g, "_");

      const cleanTour = (tour.tour_name || "").replace(/[^a-zA-Z0-9_-]/g, "_");

      const cleanSite = (siteName || "").replace(/[^a-zA-Z0-9_-]/g, "_");

      const filename = [cleanCode, cleanTour, cleanSite, "Checkpoints_QR.pdf"].filter(Boolean).join("_");



      toast.loading(`Rendering ${pageElements.length} A4 pages...`, { id: toastId });



      const pdf = new jsPDF({

        orientation: "portrait",

        unit: "mm",

        format: "a4",

        compress: true,

      });



      for (let i = 0; i < pageElements.length; i++) {

        const pageEl = pageElements[i];

        toast.loading(`Compiling page ${i + 1} of ${pageElements.length}...`, { id: toastId });



        const canvas = await html2canvas(pageEl, {

          scale: 2,

          useCORS: true,

          logging: false,

          backgroundColor: "#ffffff",

          width: 794,

          height: 1123,

          windowWidth: 1000,

          scrollX: 0,

          scrollY: 0,

        });



        const imgData = canvas.toDataURL("image/jpeg", 0.98);

        if (i > 0) {

          pdf.addPage("a4", "portrait");

        }

        pdf.addImage(imgData, "JPEG", 0, 0, 210, 297, undefined, "FAST");

      }



      pdf.save(filename);

      toast.success(`Downloaded "${filename}" with ${checkpoints.length} QR codes!`, { id: toastId });

    } catch (err: any) {

      console.error("PDF generation failed:", err);

      toast.error(err.message || "Failed to generate QR Code PDF.", { id: toastId });

    } finally {

      setGeneratingPdfTourOid(null);

      setQrPdfData(null);

    }

  };



  // Delete Assignment

  const handleDeleteAssignment = async (oid: number) => {

    try {

      await tourService.deleteAssignment(oid);

      toast.success("Site assignment removed.");

      fetchAssignments();

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to remove assignment.");

    } finally {

      setDeletingAssignmentOid(null);

    }

  };



  // Filtered Tours: searches tour name, code, description, checkpoints, site, and client

  const filteredTours = useMemo(() => {

    return tours.filter((t) => {

      const q = searchTerm.trim().toLowerCase();

      const { siteFull, clientFull } = getTourSiteAndClient(t.oid);

      const bp = blueprintsMap[t.oid];

      const checkpointNames = (bp?.checkpoints || [])

        .map((c) => c.checkpoint_name.toLowerCase())

        .join(" ");



      const matchSearch =

        !q ||

        t.tour_name.toLowerCase().includes(q) ||

        t.tour_code.toLowerCase().includes(q) ||

        (t.description || "").toLowerCase().includes(q) ||

        siteFull.toLowerCase().includes(q) ||

        clientFull.toLowerCase().includes(q) ||

        checkpointNames.includes(q);



      if (!matchSearch) return false;



      if (statusFilter === "ACTIVE") return t.is_active;

      if (statusFilter === "DRAFT") return !t.is_active;

      return true;

    });

  }, [tours, searchTerm, statusFilter, assignments, sites, blueprintsMap]);



  // Pagination calculations

  const totalItems = filteredTours.length;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedTours = useMemo(() => {

    const start = (safeCurrentPage - 1) * pageSize;

    return filteredTours.slice(start, start + pageSize);

  }, [filteredTours, safeCurrentPage, pageSize]);



  // Filtered Assignments for assignments tab

  const filteredAssignments = useMemo(() => {

    return assignments.filter((a) => {

      const q = assignmentSearch.toLowerCase().trim();

      if (!q) return true;

      const matchSite = (a.site_name || "").toLowerCase().includes(q) || String(a.site_oid).includes(q);

      const matchTour = (a.tour_name || "").toLowerCase().includes(q) || String(a.tour_oid).includes(q);

      return matchSite || matchTour;

    });

  }, [assignments, assignmentSearch]);



  const totalAssignmentPages = Math.max(1, Math.ceil(filteredAssignments.length / assignmentPageSize));

  const safeAssignmentPage = Math.min(Math.max(1, assignmentPage), totalAssignmentPages);

  const pagedAssignments = useMemo(() => {

    const start = (safeAssignmentPage - 1) * assignmentPageSize;

    return filteredAssignments.slice(start, start + assignmentPageSize);

  }, [filteredAssignments, safeAssignmentPage, assignmentPageSize]);



  // Summary Metrics

  const stats = useMemo(() => {

    const totalTours = tours.length;

    const activeTours = tours.filter((t) => t.is_active).length;

    let totalQuestions = 0;



    Object.values(blueprintsMap).forEach((bp) => {

      (bp?.checkpoints || []).forEach((cp) => {

        totalQuestions += cp?.questions?.length || 0;

      });

    });



    return { totalTours, activeTours, totalQuestions };

  }, [tours, blueprintsMap]);



  return (

    <div className="space-y-4 max-w-[1400px] mx-auto pb-16 min-w-0 max-w-full overflow-hidden animate-in fade-in duration-200">

      {/* =================================================================== */}

      {/* 1. PAGE HEADER */}

      {/* =================================================================== */}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

        <div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">

            <Compass className="h-6 w-6 text-primary" />

            Tour Repository

          </h1>

          <p className="text-xs text-muted-foreground mt-0.5">

            Manage and organize your operational checklists and tour routes.

          </p>

        </div>



        <div className="flex items-center gap-2">

          <Button

            variant="outline"

            size="sm"

            onClick={() => {

              if (activeTab === "templates") fetchTours(true);

              else fetchAssignments();

            }}

            disabled={isRefreshing || isLoading || isLoadingAssignments}

            className="h-9 text-xs gap-1.5 rounded-xl border-border/80 shadow-xs"

          >

            <RefreshCw className={cn("h-3.5 w-3.5", (isRefreshing || isLoadingAssignments) && "animate-spin")} />

            Refresh

          </Button>



          {canManage && activeTab === "assignments" && (

            <Button

              size="sm"

              onClick={() => {

                setPreselectedTourOid(null);

                setIsAssignModalOpen(true);

              }}

              className="h-9 text-xs font-semibold gap-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs"

            >

              <Plus className="h-4 w-4" />

              Assign Tour to Sites

            </Button>

          )}



          {canManage && (

            <Button

              size="sm"

              onClick={() => navigate("/composer")}

              className="h-9 text-xs font-semibold gap-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs"

            >

              <Plus className="h-4 w-4" />

              New Checklist

            </Button>

          )}

        </div>

      </div>



      {/* =================================================================== */}

      {/* 2. SUMMARY METRIC CARDS (3 CARDS) */}

      {/* =================================================================== */}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

        {/* Card 1: Total Checklists */}

        <Card className="kpi-card kpi-card-blue shadow-xs">

          <CardContent className="p-4">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">

                  Total Checklists

                </p>

                <p className="text-3xl font-black font-mono-data mt-1 text-foreground">

                  {stats.totalTours}

                </p>

                <p className="text-[10px] text-muted-foreground mt-0.5">Configured tour checklists</p>

              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-blue shrink-0">

                <FileText className="h-6 w-6" />

              </div>

            </div>

          </CardContent>

        </Card>



        {/* Card 2: Active Checklists */}

        <Card className="kpi-card kpi-card-green shadow-xs">

          <CardContent className="p-4">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">

                  Active Checklists

                </p>

                <p className="text-3xl font-black font-mono-data mt-1 text-emerald-600 dark:text-emerald-400">

                  {stats.activeTours}

                </p>

                <p className="text-[10px] text-muted-foreground mt-0.5">Operational in field roster</p>

              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-green shrink-0">

                <CheckCircle className="h-6 w-6" />

              </div>

            </div>

          </CardContent>

        </Card>



        {/* Card 3: Questions Used */}

        <Card className="kpi-card kpi-card-purple shadow-xs">

          <CardContent className="p-4">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">

                  Questions Used

                </p>

                <p className="text-3xl font-black font-mono-data mt-1 text-purple-600 dark:text-purple-400">

                  {stats.totalQuestions}

                </p>

                <p className="text-[10px] text-muted-foreground mt-0.5">Audit & compliance questions</p>

              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-purple shrink-0">

                <HelpCircle className="h-6 w-6" />

              </div>

            </div>

          </CardContent>

        </Card>

      </div>



      {/* Tabs navigation for Tour Checklists vs Site Assignments */}

      <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)} className="space-y-4">

        <TabsList className="bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 rounded-xl h-auto">

          <TabsTrigger

            value="templates"

            className="gap-2 text-xs font-semibold rounded-lg px-3 py-1.5 data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=inactive]:text-slate-600 dark:data-[state=inactive]:text-slate-400"

          >

            <Compass className="h-3.5 w-3.5" />

            Tour Checklists ({tours.length})

          </TabsTrigger>

          <TabsTrigger

            value="assignments"

            className="gap-2 text-xs font-semibold rounded-lg px-3 py-1.5 data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=inactive]:text-slate-600 dark:data-[state=inactive]:text-slate-400"

          >

            <Building2 className="h-3.5 w-3.5" />

            Site Assignments ({assignments.length})

          </TabsTrigger>

        </TabsList>



        {/* =================================================================== */}

        {/* TAB 1: TOUR TEMPLATES */}

        {/* =================================================================== */}

        <TabsContent value="templates" className="space-y-4 m-0">

          {/* 3. SEARCH & FILTERS TOOLBAR */}

          <div className="bg-card border border-border/80 p-3 sm:p-4 rounded-xl shadow-xs flex flex-wrap items-center justify-between gap-3">

            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">

              {/* Search Tours, Checkpoints, Sites, Clients */}

              <div className="relative flex-1 min-w-[240px] max-w-md">

                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/60" />

                <Input

                  placeholder="Search tours, checkpoints, sites or clients..."

                  value={searchTerm}

                  onChange={(e) => {

                    setSearchTerm(e.target.value);

                    setCurrentPage(1);

                  }}

                  className="pl-9 h-9 text-xs bg-background border-border/80 shadow-none rounded-lg"

                />

                {searchTerm && (

                  <button

                    onClick={() => setSearchTerm("")}

                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"

                  >

                    <X className="h-3.5 w-3.5" />

                  </button>

                )}

              </div>



              {/* Status Selector */}

              <Select

                value={statusFilter}

                onValueChange={(val) => {

                  setStatusFilter(val);

                  setCurrentPage(1);

                }}

              >

                <SelectTrigger className="h-9 w-36 text-xs border-border/80 bg-background rounded-lg">

                  <SelectValue placeholder="All Status" />

                </SelectTrigger>

                <SelectContent>

                  <SelectItem value="ALL">All Status</SelectItem>

                  <SelectItem value="ACTIVE">Active</SelectItem>

                  <SelectItem value="DRAFT">Draft</SelectItem>

                </SelectContent>

              </Select>

            </div>



            {/* Total Tour Count Badge */}

            <div className="flex items-center gap-2">

              <Badge variant="secondary" className="px-3 py-1 text-xs font-semibold rounded-lg bg-muted text-muted-foreground">

                {filteredTours.length} {filteredTours.length === 1 ? "Tour" : "Tours"}

              </Badge>

            </div>

          </div>



          {/* 4. TOUR REPOSITORY TABLE */}

          <Card className="border border-border/80 rounded-xl overflow-hidden shadow-xs w-full max-w-full">

            <div className="overflow-x-auto w-full">

              <Table className="w-full text-xs min-w-[850px]">

                <TableHeader className="bg-muted/40 border-b border-border/80">

                  <TableRow className="hover:bg-transparent">

                    <TableHead className="w-10 px-2 text-center"></TableHead>

                    <TableHead className="font-bold text-left px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider">

                      Tour Name

                    </TableHead>

                    <TableHead className="font-bold text-left px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-44">

                      Client

                    </TableHead>

                    <TableHead className="font-bold text-left px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-44">

                      Site

                    </TableHead>

                    <TableHead className="font-bold text-center px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-36">

                      Status

                    </TableHead>

                    <TableHead className="font-bold text-center px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-32">

                      Created Date

                    </TableHead>

                    <TableHead className="font-bold text-right px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-36">

                      Actions

                    </TableHead>

                  </TableRow>

                </TableHeader>

                <TableBody className="divide-y divide-border/60">

                  {isLoading ? (

                    <TableRow>

                      <TableCell colSpan={7} className="h-44 text-center">

                        <div className="flex flex-col items-center justify-center gap-2">

                          <Loader2 className="h-6 w-6 animate-spin text-primary" />

                          <span className="text-xs text-muted-foreground">Loading tour repository...</span>

                        </div>

                      </TableCell>

                    </TableRow>

                  ) : paginatedTours.length === 0 ? (

                    <TableRow>

                      <TableCell colSpan={7} className="h-44 text-center">

                        <div className="flex flex-col items-center justify-center gap-2">

                          <Compass className="h-8 w-8 text-muted-foreground/30" />

                          <span className="text-sm font-semibold text-foreground">No Tour Checklists Found</span>

                          <span className="text-xs text-muted-foreground">

                            {searchTerm

                              ? "No tours matching current filter criteria."

                              : "Click '+ New Checklist' to create your first tour."}

                          </span>

                        </div>

                      </TableCell>

                    </TableRow>

                  ) : (

                    paginatedTours.map((tour) => {

                      const bp = blueprintsMap[tour.oid];

                      const checkpointCount = bp?.checkpoints?.length ?? (tour.checkpoints?.length || 0);

                      let questionCount = 0;

                      (bp?.checkpoints || []).forEach((c) => {

                        questionCount += c.questions?.length || 0;

                      });



                      const isExpanded = Boolean(expandedTours[tour.oid]);

                      const isGeneratingPdf = generatingPdfTourOid === tour.oid;

                      const { siteDisplay, siteFull, clientDisplay, clientFull } = getTourSiteAndClient(tour.oid);



                      return (

                        <React.Fragment key={tour.oid}>

                          <TableRow onClick={() => toggleExpand(tour.oid)} className="hover:bg-muted/20 transition-colors group cursor-pointer">

                            {/* Expand/Collapse Chevron */}

                            <TableCell className="px-2 text-center">

                              <button

                                onClick={(e) => {

                                  e.stopPropagation();

                                  toggleExpand(tour.oid);

                                }}

                                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"

                                title={isExpanded ? "Collapse Checkpoints" : "Expand Checkpoints"}

                              >

                                {isExpanded ? (

                                  <ChevronDown className="h-4 w-4 text-blue-500" />

                                ) : (

                                  <ChevronRight className="h-4 w-4" />

                                )}

                              </button>

                            </TableCell>



                            {/* Tour Name Column */}

                            <TableCell className="px-4 py-3">

                              <div className="flex items-center gap-2">

                                <span className="font-mono text-xs font-bold text-primary px-1.5 py-0.5 rounded bg-primary/10 border border-primary/20 shrink-0">

                                  {tour.tour_code}

                                </span>

                                <span

                                  onClick={() => toggleExpand(tour.oid)}

                                  className="font-bold text-xs text-foreground group-hover:text-blue-500 cursor-pointer transition-colors"

                                >

                                  {tour.tour_name}

                                </span>

                              </div>

                              <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">

                                <span>{checkpointCount} Checkpoints • {questionCount} Questions</span>

                              </div>

                            </TableCell>



                            {/* Client Column with Tooltip on Truncation */}

                            <TableCell className="px-4 py-3">

                              <span

                                className="truncate block max-w-[150px] text-xs font-semibold text-foreground/90"

                                title={clientFull}

                              >

                                {clientDisplay}

                              </span>

                            </TableCell>



                            {/* Site Column with Tooltip on Truncation */}

                            <TableCell className="px-4 py-3">

                              <span

                                className="truncate block max-w-[150px] text-xs font-semibold text-foreground/90"

                                title={siteFull}

                              >

                                {siteDisplay}

                              </span>

                            </TableCell>



                            {/* Status with Badge and Active/Inactive Switch */}

                            <TableCell className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>

                              <div className="flex items-center justify-center gap-2">

                                {tour.is_active ? (

                                  <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold px-2 py-0.5 rounded-full text-xs">

                                    Active

                                  </Badge>

                                ) : (

                                  <Badge className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-bold px-2 py-0.5 rounded-full text-xs">

                                    Deactive

                                  </Badge>

                                )}

                                <Switch

                                  checked={tour.is_active}

                                  onCheckedChange={() => handleToggleActive(tour)}

                                  disabled={!canManage}

                                  aria-label={`Toggle status for ${tour.tour_name}`}

                                />

                              </div>

                            </TableCell>



                            {/* Created Date Column */}

                            <TableCell className="px-4 py-3 text-center font-mono-data text-xs text-muted-foreground font-semibold">

                              {formatJustDate(tour.created_at)}

                            </TableCell>



                            {/* Actions Column: Edit, Delete (Tour QR removed) */}

                            <TableCell className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>

                              <div className="flex items-center justify-end gap-1">

                                {/* Edit Tour */}

                                {canManage && (

                                  <Button

                                    variant="ghost"

                                    size="icon"

                                    onClick={(e) => {

                                      e.stopPropagation();

                                      navigate(`/composer?tourOid=${tour.oid}`);

                                    }}

                                    className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"

                                    title="Edit Tour"

                                  >

                                    <Edit className="h-4 w-4" />

                                  </Button>

                                )}



                                {/* Delete Tour */}

                                {canManage && (

                                  <Button

                                    variant="ghost"

                                    size="icon"

                                    onClick={() => setDeleteTourTarget(tour)}

                                    className="h-8 w-8 text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"

                                    title="Delete Tour"

                                  >

                                    <Trash2 className="h-4 w-4" />

                                  </Button>

                                )}

                              </div>

                            </TableCell>

                          </TableRow>



                          {/* =================================================================== */}

                          {/* 5. EXPANDABLE TOUR DETAILS: CHECKPOINTS ASSIGNED TO THIS TOUR */}

                          {/* =================================================================== */}

                          {isExpanded && (

                            <TableRow className="bg-muted/10 border-b border-border/80">

                              <TableCell colSpan={7} className="p-4 sm:p-5">

                                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs space-y-3">

                                  {/* Sub-Header */}

                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">

                                    <div className="flex items-center gap-2">

                                      <Layers className="h-4 w-4 text-blue-500" />

                                      <span className="text-xs font-bold uppercase tracking-wider text-foreground">

                                        CHECKPOINTS ASSIGNED TO THIS TOUR ({(bp?.checkpoints || []).length})

                                      </span>

                                    </div>



                                    <div className="flex items-center gap-2">

                                      {/* Preview Blueprint */}

                                      <Button

                                        variant="outline"

                                        size="sm"

                                        onClick={() => handleOpenPreview(tour)}

                                        className="h-8 text-xs font-medium gap-1 rounded-lg border-border/80"

                                      >

                                        <Eye className="h-3.5 w-3.5 text-slate-500" />

                                        Full Preview

                                      </Button>



                                      {/* Download QR PDF */}

                                      <Button

                                        variant="outline"

                                        size="sm"

                                        onClick={() => handleDownloadQrPdf(tour)}

                                        disabled={isGeneratingPdf}

                                        className="h-8 text-xs font-semibold gap-1.5 border-purple-500/30 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-lg"

                                      >

                                        {isGeneratingPdf ? (

                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />

                                        ) : (

                                          <ArrowDownToLine className="h-3.5 w-3.5" />

                                        )}

                                        Download QR PDF

                                      </Button>



                                      {/* Open in Composer */}

                                      {canManage && (

                                        <Button

                                          variant="outline"

                                          size="sm"

                                          onClick={() => navigate(`/composer?tourOid=${tour.oid}&step=2`)}

                                          className="h-8 text-xs font-semibold gap-1.5 border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"

                                        >

                                          <Edit className="h-3.5 w-3.5" />

                                          Composer

                                        </Button>

                                      )}

                                    </div>

                                  </div>



                                  {/* Checkpoint Rows */}

                                  {(!bp?.checkpoints || bp.checkpoints.length === 0) ? (

                                    <p className="text-xs text-muted-foreground py-3 text-center">

                                      No checkpoints have been configured for this tour template yet.

                                    </p>

                                  ) : (

                                    <div className="overflow-x-auto">

                                      <Table className="w-full text-xs">

                                        <TableHeader className="bg-muted/40">

                                          <TableRow className="border-b border-border/60">

                                            <TableHead className="w-16 font-bold py-2 text-muted-foreground uppercase text-[10px]">

                                              Seq #

                                            </TableHead>

                                            <TableHead className="font-bold py-2 text-muted-foreground uppercase text-[10px]">

                                              Checkpoint Name

                                            </TableHead>

                                            <TableHead className="font-bold py-2 text-muted-foreground uppercase text-[10px] text-center w-28">

                                              Questions

                                            </TableHead>

                                            <TableHead className="font-bold py-2 text-muted-foreground uppercase text-[10px] w-48">

                                              QR Code

                                            </TableHead>

                                            <TableHead className="font-bold py-2 text-muted-foreground uppercase text-[10px] text-right w-44">

                                              Actions

                                            </TableHead>

                                          </TableRow>

                                        </TableHeader>

                                        <TableBody className="divide-y divide-border/40">

                                          {bp.checkpoints.map((cp, idx) => (

                                            <TableRow key={cp.oid || idx} className="hover:bg-muted/30 transition-colors">

                                              <TableCell className="py-2.5 font-mono text-xs font-bold text-muted-foreground">

                                                <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold text-xs border border-blue-500/20">

                                                  {cp.sequence_order || idx + 1}

                                                </span>

                                              </TableCell>

                                              <TableCell className="py-2.5">

                                                <div className="flex items-center gap-2">

                                                  <span className="font-semibold text-foreground text-xs">{cp.checkpoint_name}</span>

                                                  {cp.is_mandatory && (

                                                    <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-[9px] font-bold px-1.5 py-0.2">

                                                      Required

                                                    </Badge>

                                                  )}

                                                </div>

                                                {cp.description && (

                                                  <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{cp.description}</p>

                                                )}

                                              </TableCell>

                                              <TableCell className="py-2.5 text-center">

                                                <Badge variant="secondary" className="text-[11px] font-semibold px-2 py-0.5">

                                                  {(cp.questions || []).length} Questions

                                                </Badge>

                                              </TableCell>

                                              <TableCell className="py-2.5 font-mono text-[11px]">

                                                <span className="px-2 py-0.5 rounded bg-muted border border-border/80 text-muted-foreground">

                                                  {cp.qr_code_value && !cp.qr_code_value.startsWith("VIGILO-CP-") ? cp.qr_code_value : deriveCheckpointQrCode(cp.checkpoint_name)}

                                                </span>

                                              </TableCell>

                                              <TableCell className="py-2.5 text-right">

                                                <div className="flex items-center justify-end gap-1">

                                                  <Button

                                                    variant="ghost"

                                                    size="sm"

                                                    onClick={() => handleViewCheckpointQuestions(cp)}

                                                    className="h-7 px-2 text-[11px] font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 gap-1 rounded-md"

                                                  >

                                                    <Eye className="h-3.5 w-3.5" />

                                                    View Questions

                                                  </Button>

                                                  {canManage && (

                                                    <Button

                                                      variant="ghost"

                                                      size="sm"

                                                      onClick={() => handleOpenEditCheckpoint(tour.oid, cp)}

                                                      className="h-7 w-7 p-0 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md"

                                                      title="Edit Checkpoint"

                                                    >

                                                      <Edit className="h-3.5 w-3.5" />

                                                    </Button>

                                                  )}

                                                  {canManage && (

                                                    <Button

                                                      variant="ghost"

                                                      size="sm"

                                                      onClick={() => setDeleteCpTarget({ tourOid: tour.oid, checkpoint: cp })}

                                                      className="h-7 w-7 p-0 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md"

                                                      title="Delete Checkpoint"

                                                    >

                                                      <Trash2 className="h-3.5 w-3.5" />

                                                    </Button>

                                                  )}

                                                </div>

                                              </TableCell>

                                            </TableRow>

                                          ))}

                                        </TableBody>

                                      </Table>

                                    </div>

                                  )}

                                </div>

                              </TableCell>

                            </TableRow>

                          )}

                        </React.Fragment>

                      );

                    })

                  )}

                </TableBody>

              </Table>

            </div>



            {/* Standard Numbered Pagination */}

            {filteredTours.length > 0 && (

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

                unit="tours"

              />

            )}

          </Card>

        </TabsContent>



        {/* ========================================================================= */}

        {/* TAB 2: SITE ASSIGNMENTS */}

        {/* ========================================================================= */}

        <TabsContent value="assignments" className="space-y-4 m-0">

          <Card className="border border-border/80 bg-card p-3 sm:p-4 rounded-xl shadow-xs">

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

              <div className="relative flex-1 max-w-md">

                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground/60" />

                <Input

                  placeholder="Search assignments by site name, tour name, or ID..."

                  value={assignmentSearch}

                  onChange={(e) => {

                    setAssignmentSearch(e.target.value);

                    setAssignmentPage(1);

                  }}

                  className="pl-9 h-9 text-xs"

                />

              </div>

              <div className="text-xs text-muted-foreground">

                Showing <strong>{filteredAssignments.length}</strong> site assignment(s)

              </div>

            </div>

          </Card>



          {isLoadingAssignments ? (

            <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">

              <Loader2 className="h-8 w-8 animate-spin text-primary" />

              <p className="text-sm">Loading site assignments...</p>

            </div>

          ) : filteredAssignments.length === 0 ? (

            <Card className="border-dashed py-14 text-center rounded-xl">

              <CardContent className="space-y-3">

                <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">

                  <Building2 className="h-6 w-6" />

                </div>

                <h3 className="font-bold text-base text-foreground">No Tour Assignments Configured</h3>

                <p className="text-xs text-muted-foreground max-w-sm mx-auto">

                  Assign dynamic security tours to client sites to mandate checkpoint inspections for visiting field officers.

                </p>

                {canManage && (

                  <Button

                    onClick={() => {

                      setPreselectedTourOid(null);

                      setIsAssignModalOpen(true);

                    }}

                    variant="outline"

                    size="sm"

                    className="mt-2 text-xs rounded-xl"

                  >

                    <Plus className="h-4 w-4 mr-1.5" /> Assign Tour to Sites

                  </Button>

                )}

              </CardContent>

            </Card>

          ) : (

            <Card className="border border-border/80 rounded-xl shadow-xs overflow-hidden min-w-0 max-w-full">

              <div className="overflow-x-auto w-full">

                <Table className="w-full text-xs">

                  <TableHeader className="bg-muted/40">

                    <TableRow className="border-b border-border/80">

                      <TableHead className="font-bold py-2.5 px-4 text-muted-foreground uppercase text-[10px] w-24">

                        Seq #

                      </TableHead>

                      <TableHead className="font-bold py-2.5 px-4 text-muted-foreground uppercase text-[10px]">

                        Client Site

                      </TableHead>

                      <TableHead className="font-bold py-2.5 px-4 text-muted-foreground uppercase text-[10px]">

                        Assigned Tour

                      </TableHead>

                      <TableHead className="font-bold py-2.5 px-4 text-muted-foreground uppercase text-[10px] w-48">

                        Frequency

                      </TableHead>

                      <TableHead className="font-bold py-2.5 px-4 text-muted-foreground uppercase text-[10px] text-center w-28">

                        Status

                      </TableHead>

                      <TableHead className="font-bold py-2.5 px-4 text-muted-foreground uppercase text-[10px] text-right w-24">

                        Actions

                      </TableHead>

                    </TableRow>

                  </TableHeader>

                  <TableBody className="divide-y divide-border/60">

                    {pagedAssignments.map((a) => (

                      <TableRow key={a.oid} className="hover:bg-muted/20 transition-colors">

                        <td className="py-3 px-4 font-mono text-xs font-bold text-muted-foreground">

                          #{a.tour_sequence}

                        </td>

                        <td className="py-3 px-4 font-semibold text-foreground">

                          {a.site_name || `Site #${a.site_oid}`}

                        </td>

                        <td className="py-3 px-4 text-primary font-medium">

                          {a.tour_name || `Tour #${a.tour_oid}`}

                        </td>

                        <td className="py-3 px-4">

                          <Badge variant="outline" className="text-[11px] font-normal">

                            {a.assignment_frequency.replace(/_/g, " ")}

                          </Badge>

                        </td>

                        <td className="py-3 px-4 text-center">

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

                          {canManage && (

                            <Button

                              variant="ghost"

                              size="sm"

                              onClick={() => setDeletingAssignmentOid(a.oid)}

                              className="h-7 w-7 p-0 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"

                              title="Delete Assignment"

                            >

                              <Trash2 className="h-3.5 w-3.5" />

                            </Button>

                          )}

                        </td>

                      </TableRow>

                    ))}

                  </TableBody>

                </Table>

              </div>



              {filteredAssignments.length > 0 && (

                <StandardPagination

                  currentPage={safeAssignmentPage}

                  totalPages={totalAssignmentPages}

                  totalRecords={filteredAssignments.length}

                  pageSize={assignmentPageSize}

                  onPageChange={setAssignmentPage}

                  onPageSizeChange={(newSize) => {

                    setAssignmentPageSize(newSize);

                    setAssignmentPage(1);

                  }}

                  unit="assignments"

                />

              )}

            </Card>

          )}

        </TabsContent>

      </Tabs>



      {/* =================================================================== */}

      {/* 6. TOUR QR CODE MODAL */}

      {/* =================================================================== */}

      {tourQrTarget && (

        <Dialog open={Boolean(tourQrTarget)} onOpenChange={(open) => !open && setTourQrTarget(null)}>

          <DialogContent className="w-[95vw] sm:max-w-md bg-card border-border/80 rounded-2xl shadow-2xl">

            <DialogHeader>

              <DialogTitle className="text-base font-bold flex items-center gap-2">

                <QrCode className="h-5 w-5 text-indigo-500" />

                Tour QR Code: {tourQrTarget.tour_name}

              </DialogTitle>

              <DialogDescription className="text-xs text-muted-foreground">

                Scan or print this unique identifier for mobile tour verification.

              </DialogDescription>

            </DialogHeader>



            <div className="p-6 bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center gap-3 my-2 shadow-xs">

              <QRCodeCanvas

                value={tourQrTarget.tour_code || `VIGILO-TOUR-${tourQrTarget.oid}`}

                size={180}

                level="H"

                includeMargin={true}

              />

              <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-3 py-1 rounded-md border border-slate-200">

                {tourQrTarget.tour_code || `VIGILO-TOUR-${tourQrTarget.oid}`}

              </span>

            </div>





          </DialogContent>

        </Dialog>

      )}



      {/* =================================================================== */}

      {/* 7. CHECKPOINT QUESTIONS VIEW MODAL */}

      {/* =================================================================== */}

      {viewQuestionsCp && (

        <Dialog open={Boolean(viewQuestionsCp)} onOpenChange={(open) => !open && setViewQuestionsCp(null)}>

          <DialogContent className="w-[95vw] sm:max-w-xl max-h-[calc(100vh-2.5rem)] flex flex-col p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl rounded-2xl">

            <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

              <DialogTitle className="text-base font-bold flex items-center gap-2">

                <HelpCircle className="h-5 w-5 text-blue-500" />

                Questions for "{viewQuestionsCp.checkpointName}"

              </DialogTitle>

              <DialogDescription className="text-xs text-muted-foreground">

                {viewQuestionsCp.questions.length} questions attached to this checkpoint stop.

              </DialogDescription>

            </DialogHeader>



            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3 custom-scrollbar">

              {viewQuestionsCp.questions.length === 0 ? (

                <p className="text-xs text-muted-foreground text-center py-8">

                  No questions are attached to this checkpoint.

                </p>

              ) : (

                viewQuestionsCp.questions.map((q, idx) => (

                  <div

                    key={q.oid || idx}

                    className="p-3 rounded-xl border border-border/70 bg-muted/10 space-y-2 hover:bg-muted/20 transition-colors"

                  >

                    <div className="flex items-start justify-between gap-2">

                      <span className="font-semibold text-xs text-foreground leading-snug">

                        {idx + 1}. {q.question_text}

                      </span>

                      <Badge variant="outline" className="text-[10px] uppercase font-bold shrink-0">

                        {q.response_type}

                      </Badge>

                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">

                      {q.is_mandatory && (

                        <Badge className="text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20">

                          Mandatory

                        </Badge>

                      )}

                      {q.photo_required && (

                        <Badge className="text-[9px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/20">

                          Photo Required

                        </Badge>

                      )}

                      {q.comment_required_on_failure && (

                        <Badge className="text-[9px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-400 border border-purple-500/20">

                          Comment on Failure

                        </Badge>

                      )}

                    </div>

                  </div>

                ))

              )}

            </div>



            <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0">

              <Button onClick={() => setViewQuestionsCp(null)} className="w-full text-xs font-semibold rounded-xl">

                Close

              </Button>

            </DialogFooter>

          </DialogContent>

        </Dialog>

      )}



      {/* =================================================================== */}

      {/* 8. EDIT CHECKPOINT MODAL (VIEWPORT CLAMPED 3-ZONE LAYOUT) */}

      {/* =================================================================== */}

      {editCheckpointTarget && (

        <Dialog

          open={Boolean(editCheckpointTarget)}

          onOpenChange={(open) => !open && setEditCheckpointTarget(null)}

        >

          <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl rounded-2xl">

            {/* Pinned Header */}

            <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

              <DialogTitle className="text-base font-bold flex items-center gap-2">

                <Edit className="h-5 w-5 text-blue-500" />

                Edit Checkpoint

              </DialogTitle>

              <DialogDescription className="text-xs text-muted-foreground">

                Modify checkpoint name, ordering, or update its unique QR Code.

              </DialogDescription>

            </DialogHeader>



            {/* Scrollable Form Body */}

            <form onSubmit={handleSaveCheckpointEdit} className="flex flex-col flex-1 min-h-0 overflow-hidden">

              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">

                <div className="space-y-1.5">

                  <Label className="text-xs font-semibold">Checkpoint Name *</Label>

                  <Input

                    value={editCpForm.name}

                    onChange={(e) => setEditCpForm((prev) => ({ ...prev, name: e.target.value }))}

                    className="text-xs"

                    required

                  />

                </div>



                <div className="space-y-1.5">

                  <Label className="text-xs font-semibold">Scan Order (Sequence) *</Label>

                  <Input

                    type="number"

                    min="1"

                    value={editCpForm.sequence}

                    onChange={(e) =>

                      setEditCpForm((prev) => ({

                        ...prev,

                        sequence: Math.max(1, parseInt(e.target.value, 10) || 1),

                      }))

                    }

                    className="text-xs"

                    required

                  />

                  <p className="text-[11px] text-muted-foreground">

                    Defines the sequential position of this stop during tour verification.

                  </p>

                </div>



                {(editCpForm.verificationMode === "GPS_AND_QR" || editCpForm.verificationMode === "QR_ONLY") && (

                  <div className="space-y-1.5">

                    <Label className="text-xs font-semibold">QR Code Value</Label>

                    <Input

                      value={editCpForm.qrValue}

                      onChange={(e) => setEditCpForm((prev) => ({ ...prev, qrValue: e.target.value }))}

                      className="text-xs font-mono"

                    />

                    <p className="text-[11px] text-muted-foreground">

                      Unique token string encoded into the physical checkpoint sticker.

                    </p>

                  </div>

                )}



                <div className="space-y-1.5">

                  <Label className="text-xs font-semibold">Verification Mode</Label>

                  <Select

                    value={editCpForm.verificationMode}

                    onValueChange={(val: VerificationMode) =>

                      setEditCpForm((prev) => ({ ...prev, verificationMode: val }))

                    }

                  >

                    <SelectTrigger className="text-xs">

                      <SelectValue />

                    </SelectTrigger>

                    <SelectContent>

                      <SelectItem value="GPS_AND_QR">GPS + QR Code (High Security)</SelectItem>

                      <SelectItem value="GPS_ONLY">GPS Geofence Only</SelectItem>

                      <SelectItem value="QR_ONLY">Physical QR Code Only</SelectItem>

                    </SelectContent>

                  </Select>

                </div>



                {/* Conditional GPS Geofence Coordinates & Radius */}

                {(editCpForm.verificationMode === "GPS_AND_QR" || editCpForm.verificationMode === "GPS_ONLY") && (

                  <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">

                    <div className="flex items-center justify-between">

                      <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">

                        <MapPin className="h-4 w-4 text-emerald-500" />

                        <span>Checkpoint GPS Location & Geofence</span>

                      </div>

                      <Button

                        type="button"

                        variant="outline"

                        size="sm"

                        onClick={handleFetchCurrentGps}

                        disabled={isCapturingGps}

                        className="h-7 text-[11px] gap-1 rounded-lg border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 hover:bg-blue-50"

                      >

                        {isCapturingGps ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Navigation className="h-3.5 w-3.5 text-blue-600" />}

                        {isCapturingGps ? "Acquiring GPS..." : "Fetch Current Location"}

                      </Button>

                    </div>



                    <div className="grid grid-cols-2 gap-2">

                      <div className="space-y-1">

                        <Label className="text-[11px] text-muted-foreground">Target Latitude *</Label>

                        <Input

                          type="number"

                          step="0.000001"

                          placeholder="e.g. 18.520430"

                          value={editCpForm.targetLatitude}

                          onChange={(e) => setEditCpForm((prev) => ({ ...prev, targetLatitude: e.target.value }))}

                          className="h-8 text-xs font-mono"

                        />

                      </div>

                      <div className="space-y-1">

                        <Label className="text-[11px] text-muted-foreground">Target Longitude *</Label>

                        <Input

                          type="number"

                          step="0.000001"

                          placeholder="e.g. 73.856743"

                          value={editCpForm.targetLongitude}

                          onChange={(e) => setEditCpForm((prev) => ({ ...prev, targetLongitude: e.target.value }))}

                          className="h-8 text-xs font-mono"

                        />

                      </div>

                    </div>



                    <div className="space-y-1">

                      <div className="flex items-center justify-between">

                        <Label className="text-[11px] text-muted-foreground">

                          Geofence Radius: <strong className="text-foreground font-mono">{editCpForm.geofenceRadius} meters</strong>

                        </Label>

                        <span className="text-[10px] text-muted-foreground">Allowed scanning tolerance</span>

                      </div>

                      <input

                        type="range"

                        min="10"

                        max="200"

                        step="5"

                        value={editCpForm.geofenceRadius}

                        onChange={(e) => setEditCpForm((prev) => ({ ...prev, geofenceRadius: Number(e.target.value) }))}

                        className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer mt-1"

                      />

                    </div>



                    <div className="text-[11px] text-blue-700 dark:text-blue-300 bg-blue-100/60 dark:bg-blue-900/30 p-2.5 rounded-lg leading-relaxed flex items-start gap-2">

                      <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />

                      <span>

                        <strong>Geofence Verification:</strong> The Field Officer must be physically within <strong>{editCpForm.geofenceRadius}m</strong> of this exact location when scanning the QR code sticker. Scans outside this radius are automatically rejected.

                      </span>

                    </div>

                  </div>

                )}



                <div className="space-y-1.5">

                  <Label className="text-xs font-semibold">Location Hint / Instructions</Label>

                  <Textarea

                    value={editCpForm.locationHint}

                    onChange={(e) => setEditCpForm((prev) => ({ ...prev, locationHint: e.target.value }))}

                    className="text-xs resize-none h-20"

                    placeholder="e.g. Sticker mounted on the left wall beside the breaker..."

                  />

                </div>



                <div className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/10">

                  <div>

                    <Label className="text-xs font-semibold">Mandatory Checkpoint Stop</Label>

                    <p className="text-[11px] text-muted-foreground">

                      Officer cannot complete the tour without verifying this stop.

                    </p>

                  </div>

                  <Switch

                    checked={editCpForm.isMandatory}

                    onCheckedChange={(checked) => setEditCpForm((prev) => ({ ...prev, isMandatory: checked }))}

                  />

                </div>

              </div>



              {/* Pinned Footer */}

              <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">

                <Button

                  type="button"

                  variant="outline"

                  onClick={() => setEditCheckpointTarget(null)}

                  disabled={isUpdatingCp}

                  className="text-xs rounded-xl"

                >

                  Cancel

                </Button>

                <Button

                  type="submit"

                  disabled={isUpdatingCp}

                  className="text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs"

                >

                  {isUpdatingCp ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}

                  Update Checkpoint

                </Button>

              </DialogFooter>

            </form>

          </DialogContent>

        </Dialog>

      )}



      {/* =================================================================== */}

      {/* 9. DELETE CHECKPOINT CONFIRMATION ALERT */}

      {/* =================================================================== */}

      <AlertDialog open={Boolean(deleteCpTarget)} onOpenChange={(open) => !open && setDeleteCpTarget(null)}>

        <AlertDialogContent className="w-[95vw] sm:max-w-md bg-card border-border/80 rounded-2xl">

          <AlertDialogHeader>

            <AlertDialogTitle className="flex items-center gap-2 text-red-600 font-bold">

              <AlertTriangle className="h-5 w-5" />

              Delete Checkpoint Stop?

            </AlertDialogTitle>

            <AlertDialogDescription className="text-xs text-muted-foreground">

              Are you sure you want to delete checkpoint <strong>"{deleteCpTarget?.checkpoint?.checkpoint_name}"</strong>?

              All attached questions and audit rules for this stop will also be removed.

            </AlertDialogDescription>

          </AlertDialogHeader>

          <AlertDialogFooter>

            <AlertDialogCancel disabled={isDeletingCp} className="rounded-xl text-xs">

              Cancel

            </AlertDialogCancel>

            <AlertDialogAction

              onClick={handleConfirmDeleteCheckpoint}

              disabled={isDeletingCp}

              className="bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-xs"

            >

              {isDeletingCp ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}

              Confirm Delete

            </AlertDialogAction>

          </AlertDialogFooter>

        </AlertDialogContent>

      </AlertDialog>



      {/* =================================================================== */}

      {/* 10. DELETE TOUR CONFIRMATION ALERT */}

      {/* =================================================================== */}

      <AlertDialog open={Boolean(deleteTourTarget)} onOpenChange={(open) => !open && setDeleteTourTarget(null)}>

        <AlertDialogContent className="w-[95vw] sm:max-w-md bg-card border-border/80 rounded-2xl">

          <AlertDialogHeader>

            <AlertDialogTitle className="flex items-center gap-2 text-red-600 font-bold">

              <AlertTriangle className="h-5 w-5" />

              Delete Tour Checklist?

            </AlertDialogTitle>

            <AlertDialogDescription className="text-xs text-muted-foreground">

              Are you sure you want to delete tour template <strong>"{deleteTourTarget?.tour_name}"</strong> ({deleteTourTarget?.tour_code})?

              This will safely deactivate the tour from the field officer mobile discovery roster.

            </AlertDialogDescription>

          </AlertDialogHeader>

          <AlertDialogFooter>

            <AlertDialogCancel disabled={isDeleting} className="rounded-xl text-xs">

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



      {/* =================================================================== */}

      {/* 11. DELETE ASSIGNMENT CONFIRMATION ALERT */}

      {/* =================================================================== */}

      <AlertDialog open={Boolean(deletingAssignmentOid)} onOpenChange={(open) => !open && setDeletingAssignmentOid(null)}>

        <AlertDialogContent className="w-[95vw] sm:max-w-md bg-card border-border/80 rounded-2xl">

          <AlertDialogHeader>

            <AlertDialogTitle className="flex items-center gap-2 text-red-600 font-bold">

              <AlertTriangle className="h-5 w-5" />

              Remove Tour Assignment?

            </AlertDialogTitle>

            <AlertDialogDescription className="text-xs text-muted-foreground">

              Are you sure you want to remove this site tour assignment? Field officers visiting this site will no longer be mandated to execute this tour template.

            </AlertDialogDescription>

          </AlertDialogHeader>

          <AlertDialogFooter>

            <AlertDialogCancel className="rounded-xl text-xs">Cancel</AlertDialogCancel>

            <AlertDialogAction

              onClick={() => deletingAssignmentOid && handleDeleteAssignment(deletingAssignmentOid)}

              className="bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-xs"

            >

              Confirm Remove

            </AlertDialogAction>

          </AlertDialogFooter>

        </AlertDialogContent>

      </AlertDialog>



      {/* Assign Tour Modal */}

      <AssignTourModal

        open={isAssignModalOpen}

        onClose={() => {

          setIsAssignModalOpen(false);

          setPreselectedTourOid(null);

        }}

        tours={tours}

        sites={sites}

        preselectedTourOid={preselectedTourOid}

        defaultBranchOid={currentUser?.branch_oid || 1}

        onSuccess={() => {

          fetchAssignments();

        }}

      />



      {/* Preview Modal Component */}

      {previewTour && (

        <ChecklistPreviewModal

          open={previewOpen}

          onOpenChange={setPreviewOpen}

          title={previewTour.title}

          description={previewTour.description}

          items={previewTour.items}

          clientName={previewTour.clientName}

          companyName={previewTour.companyName}

          siteName={previewTour.siteName}

          checkpointName={previewTour.checkpointName}

          industry={previewTour.industry}

          createdAt={previewTour.createdAt}

          updatedAt={previewTour.updatedAt}

        />

      )}



      {/* Off-screen Printable QR Directory Sheet for html2canvas */}

      {qrPdfData && (

        <div style={{ position: "fixed", left: "-9999px", top: "-9999px", zIndex: -100 }}>

          <div ref={qrPdfRef}>

            {(() => {

              const totalCount = qrPdfData.checkpoints.length;

              const checkpointsPerPage = totalCount === 1 ? 1 : totalCount === 2 ? 2 : totalCount <= 4 ? 4 : 6;

              const pages: Array<typeof qrPdfData.checkpoints> = [];

              for (let i = 0; i < qrPdfData.checkpoints.length; i += checkpointsPerPage) {

                pages.push(qrPdfData.checkpoints.slice(i, i + checkpointsPerPage));

              }



              return pages.map((pageCps, pageIdx) => {

                return (

                  <div

                    key={pageIdx}

                    data-pdf-page

                    style={{

                      width: "794px",

                      height: "1123px",

                      padding: "36px",

                      boxSizing: "border-box",

                      backgroundColor: "#ffffff",

                      color: "#0f172a",

                      display: "flex",

                      flexDirection: "column",

                      justifyContent: "space-between",

                    }}

                  >

                    <div>

                      {/* Header */}

                      <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">

                        <div className="flex items-center gap-3">

                          <img

                            src={qrPdfData.providerCompany.logo}

                            alt="Logo"

                            style={{ height: "46px", width: "auto" }}

                          />

                          <div>

                            <h2 className="text-base font-black tracking-wider uppercase text-slate-900 leading-tight">

                              {qrPdfData.providerCompany.headerTitle}

                            </h2>

                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">

                              Dynamic Site Tour Checkpoint QR Code Directory

                            </p>

                          </div>

                        </div>

                        <div className="text-right">

                          <span

                            style={{

                              backgroundColor: "#0f172a",

                              color: "#ffffff",

                              padding: "4px 10px",

                              borderRadius: "6px",

                              fontFamily: "monospace",

                              fontWeight: "900",

                              fontSize: "12px",

                              border: "1px solid #0f172a",

                              display: "inline-block",

                            }}

                          >

                            TOUR #{qrPdfData.tourCode}

                          </span>

                          <p className="text-[10px] text-slate-500 mt-1 font-mono font-medium">

                            Sheet {pageIdx + 1} of {pages.length}

                          </p>

                        </div>

                      </div>



                      {/* Info Bar */}

                      <div className="mt-3 grid grid-cols-4 gap-2.5 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs">

                        <div className="overflow-visible">

                          <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Tour Name</span>

                          <span className="font-extrabold text-slate-900 text-xs block leading-tight break-words">{qrPdfData.tourName}</span>

                        </div>

                        <div className="overflow-visible">

                          <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Site / Facility</span>

                          <span className="font-extrabold text-slate-900 text-xs block leading-tight break-words">{qrPdfData.siteName || "Authorized Site"}</span>

                        </div>

                        <div className="overflow-visible">

                          <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Client Organization</span>

                          <span className="font-extrabold text-slate-900 text-xs block leading-tight break-words">{qrPdfData.clientName || "Unique Delta Force"}</span>

                        </div>

                        <div className="overflow-visible">

                          <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Total Checkpoints</span>

                          <span className="font-extrabold text-slate-900 text-xs block leading-tight">{qrPdfData.checkpoints.length} QR Code(s)</span>

                        </div>

                      </div>

                    </div>



                    {/* Checkpoints Body: Adaptive Layout */}

                    {pageCps.length === 1 ? (

                      /* Single Checkpoint Full Placard */

                      <div

                        className="my-auto w-full max-w-[540px] mx-auto border-[3px] border-[#0f172a] rounded-2xl p-7 bg-white flex flex-col items-center justify-between text-center shadow-xs"

                        style={{ height: "740px" }}

                      >

                        <div className="w-full">

                          <span className="inline-block px-4 py-1 bg-[#0f172a] text-white rounded-full font-mono text-xs font-black uppercase tracking-wider">

                            STOP #{pageCps[0].order || 1} • CHECKPOINT

                          </span>

                          <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tight mt-2.5 break-words">

                            {pageCps[0].name}

                          </h1>

                          <p className="text-[11px] text-slate-500 font-medium mt-0.5">

                            Official Tour Checkpoint & Inspection Post

                          </p>

                        </div>



                        <div className="p-4 bg-white border-2 border-dashed border-slate-300 rounded-2xl flex flex-col items-center justify-center my-auto">

                          <QRCodeCanvas value={pageCps[0].qr_code} size={220} level="H" includeMargin={true} />

                          <div className="mt-2.5 px-3 py-1 bg-slate-100 border border-slate-300 rounded font-mono text-xs font-bold text-slate-800">

                            TOKEN ID: {pageCps[0].qr_code}

                          </div>

                        </div>



                        <div className="w-full space-y-2">

                          {pageCps[0].target_latitude && pageCps[0].target_longitude && (

                            <div className="px-3 py-1 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-800 font-mono text-[11px] font-bold">

                              📍 Verified GPS Target: {Number(pageCps[0].target_latitude).toFixed(5)}, {Number(pageCps[0].target_longitude).toFixed(5)} (±{pageCps[0].geofence_radius_meters || 30}m)

                            </div>

                          )}

                          <div className="w-full text-[10px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-left leading-relaxed">

                            <span className="font-bold text-slate-900 block uppercase tracking-wider text-[9px] mb-0.5">FIELD OFFICER INSTRUCTION:</span>

                            Scan this physical QR code with the Field Officer app upon arrival at this location to verify attendance, log GPS coordinates, and execute checkpoint tasks.

                          </div>

                        </div>

                      </div>

                    ) : pageCps.length === 2 ? (

                      /* Two Checkpoints Stacked Placards */

                      <div className="my-auto flex flex-col gap-4 w-full max-w-[560px] mx-auto">

                        {pageCps.map((cp) => (

                          <div

                            key={cp.id}

                            className="border-2 border-[#0f172a] rounded-xl p-4 bg-white flex items-center justify-between gap-4"

                            style={{ height: "350px" }}

                          >

                            <div className="p-2 bg-white border border-slate-200 rounded-xl flex flex-col items-center shrink-0">

                              <QRCodeCanvas value={cp.qr_code} size={155} level="H" includeMargin={true} />

                              <span className="mt-1 font-mono text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">

                                {cp.qr_code}

                              </span>

                            </div>

                            <div className="flex-1 flex flex-col justify-between h-full py-1 text-left min-w-0">

                              <div>

                                <span className="px-2.5 py-0.5 bg-[#0f172a] text-white rounded font-mono text-[10px] font-bold uppercase tracking-wider inline-block">

                                  STOP #{cp.order || cp.id}

                                </span>

                                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight mt-1.5 break-words">

                                  {cp.name}

                                </h2>

                              </div>

                              <div className="space-y-1.5 mt-auto">

                                {cp.target_latitude && cp.target_longitude && (

                                  <div className="px-2 py-1 bg-emerald-50 border border-emerald-300 rounded text-emerald-800 font-mono text-[9px] font-bold">

                                    📍 GPS: {Number(cp.target_latitude).toFixed(5)}, {Number(cp.target_longitude).toFixed(5)}

                                  </div>

                                )}

                                <div className="text-[9px] text-slate-500 bg-slate-50 p-2 rounded border border-slate-200 leading-tight">

                                  Scan with Field Officer App during active inspection tour.

                                </div>

                              </div>

                            </div>

                          </div>

                        ))}

                      </div>

                    ) : (

                      /* Grid of Checkpoints (3 to 6) */

                      <div

                        className={`grid ${

                          pageCps.length <= 4 ? "grid-cols-2 gap-4" : "grid-cols-3 gap-3.5"

                        } my-auto`}

                      >

                        {pageCps.map((cp) => (

                          <div

                            key={cp.id}

                            className="border-2 border-slate-900 rounded-xl p-3 flex flex-col items-center justify-between text-center bg-white shadow-2xs"

                            style={{ height: pageCps.length <= 4 ? "330px" : "245px" }}

                          >

                            <div className="flex items-center justify-between w-full border-b border-slate-100 pb-1">

                              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-900 bg-slate-100 px-2 py-0.5 rounded">

                                STOP #{cp.order || cp.id}

                              </span>

                              <span className="text-[9px] font-mono text-slate-400">Tour Checkpoint</span>

                            </div>

                            <div className="p-1 bg-white flex items-center justify-center my-auto">

                              <QRCodeCanvas

                                value={cp.qr_code}

                                size={pageCps.length <= 4 ? 160 : 115}

                                level="H"

                                includeMargin={false}

                              />

                            </div>

                            <div className="w-full">

                              <p className="text-xs font-black text-slate-900 line-clamp-2 leading-tight">

                                {cp.name}

                              </p>

                              <p className="text-[9px] font-mono font-bold text-slate-600 mt-0.5 truncate bg-slate-50 py-0.5 rounded border border-slate-100">

                                {cp.qr_code}

                              </p>

                              {cp.target_latitude && cp.target_longitude && (

                                <p className="text-[8px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 rounded px-1 py-0.5 mt-0.5 truncate">

                                  📍 GPS {Number(cp.target_latitude).toFixed(4)}, {Number(cp.target_longitude).toFixed(4)} (±{cp.geofence_radius_meters || 30}m)

                                </p>

                              )}

                            </div>

                          </div>

                        ))}

                      </div>

                    )}



                    {/* Footer */}

                    <div className="border-t border-slate-300 pt-2 flex items-center justify-between text-[10px] text-slate-500 font-mono">

                      <span>{qrPdfData.providerCompany.footerText}</span>

                      <span className="font-semibold text-slate-600">Authoritative Dynamic Site Tour System</span>

                    </div>

                  </div>

                );

              });

            })()}

          </div>

        </div>

      )}

    </div>

  );

}



// =============================================================================

// SUB-COMPONENT: ASSIGN TOUR MODAL

// =============================================================================

function AssignTourModal({

  open,

  onClose,

  tours,

  sites,

  preselectedTourOid,

  defaultBranchOid,

  onSuccess,

}: {

  open: boolean;

  onClose: () => void;

  tours: Tour[];

  sites: SiteItem[];

  preselectedTourOid?: number | null;

  defaultBranchOid: number;

  onSuccess: () => void;

}) {

  const [selectedTourOid, setSelectedTourOid] = useState<number | null>(preselectedTourOid || null);

  const [frequency, setFrequency] = useState<string>("EVERY_VISIT");

  const [sequence, setSequence] = useState<number>(1);

  const [selectedSiteOids, setSelectedSiteOids] = useState<number[]>([]);

  const [siteSearch, setSiteSearch] = useState<string>("");

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);



  useEffect(() => {

    if (preselectedTourOid) {

      setSelectedTourOid(preselectedTourOid);

    } else if (tours.length > 0 && !selectedTourOid) {

      const active = tours.find((t) => t.is_active);

      if (active) setSelectedTourOid(active.oid);

    }

  }, [preselectedTourOid, tours]);



  const filteredSites = useMemo(() => {

    const q = siteSearch.toLowerCase().trim();

    if (!q) return sites;

    return sites.filter((s) => (s.name || "").toLowerCase().includes(q) || String(s.oid).includes(q));

  }, [sites, siteSearch]);



  const handleToggleSite = (siteOid: number) => {

    setSelectedSiteOids((prev) =>

      prev.includes(siteOid) ? prev.filter((id) => id !== siteOid) : [...prev, siteOid]

    );

  };



  const handleSelectAllSites = () => {

    if (selectedSiteOids.length === filteredSites.length && filteredSites.length > 0) {

      setSelectedSiteOids([]);

    } else {

      setSelectedSiteOids(filteredSites.map((s) => s.oid));

    }

  };



  const handleSubmit = async (e: React.FormEvent) => {

    e.preventDefault();

    if (!selectedTourOid) {

      toast.error("Please select a tour template.");

      return;

    }

    if (selectedSiteOids.length === 0) {

      toast.error("Please select at least one client site.");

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

      toast.success(`Tour successfully assigned to ${selectedSiteOids.length} site(s)!`);

      onSuccess();

      onClose();

    } catch (err: any) {

      toast.error(err.response?.data?.detail || "Failed to assign tour to sites.");

    } finally {

      setIsSubmitting(false);

    }

  };



  return (

    <Dialog open={open} onOpenChange={onClose}>

      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col p-0 gap-0 overflow-hidden bg-card border-border/80 shadow-2xl rounded-2xl">

        <DialogHeader className="p-5 pb-3 border-b border-border/80 shrink-0 bg-muted/10">

          <DialogTitle className="text-base font-bold">Assign Dynamic Tour to Sites</DialogTitle>

          <DialogDescription className="text-xs text-muted-foreground">

            Mandate dynamic security inspections for visiting field officers across client sites.

          </DialogDescription>

        </DialogHeader>



        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">

          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 custom-scrollbar">

            {/* Tour Template Select */}

            <div className="space-y-1.5">

              <Label className="text-xs font-semibold">Tour Template *</Label>

              <Select

                value={selectedTourOid ? String(selectedTourOid) : ""}

                onValueChange={(val) => setSelectedTourOid(Number(val))}

              >

                <SelectTrigger className="text-xs">

                  <SelectValue placeholder="Choose a tour template..." />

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



            {/* Frequency and Sequence */}

            <div className="grid grid-cols-2 gap-3">

              <div className="space-y-1.5">

                <Label className="text-xs font-semibold">Inspection Frequency</Label>

                <Select value={frequency} onValueChange={setFrequency}>

                  <SelectTrigger className="text-xs">

                    <SelectValue />

                  </SelectTrigger>

                  <SelectContent>

                    {ASSIGNMENT_FREQUENCIES.map((f) => (

                      <SelectItem key={f.value} value={f.value}>

                        {f.label}

                      </SelectItem>

                    ))}

                  </SelectContent>

                </Select>

              </div>



              <div className="space-y-1.5">

                <Label className="text-xs font-semibold">Sequence / Priority</Label>

                <Input

                  type="number"

                  min="1"

                  max="50"

                  value={sequence}

                  onChange={(e) => setSequence(Math.max(1, parseInt(e.target.value, 10) || 1))}

                  className="text-xs"

                />

              </div>

            </div>



            {/* Sites Multi-Picker */}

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

                  className="h-6 text-[11px] text-blue-600 hover:text-blue-700 p-0"

                >

                  {selectedSiteOids.length === filteredSites.length && filteredSites.length > 0

                    ? "Deselect All"

                    : "Select All"}

                </Button>

              </div>



              <div className="relative">

                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground/60" />

                <Input

                  placeholder="Filter site list..."

                  value={siteSearch}

                  onChange={(e) => setSiteSearch(e.target.value)}

                  className="pl-8 h-8 text-xs"

                />

              </div>



              <div className="border border-border/80 rounded-xl max-h-48 overflow-y-auto divide-y divide-border/40 custom-scrollbar">

                {filteredSites.length === 0 ? (

                  <p className="p-4 text-xs text-center text-muted-foreground">No matching sites found.</p>

                ) : (

                  filteredSites.map((s) => {

                    const isChecked = selectedSiteOids.includes(s.oid);

                    return (

                      <div

                        key={s.oid}

                        onClick={() => handleToggleSite(s.oid)}

                        className={cn(

                          "flex items-center gap-3 p-2.5 text-xs cursor-pointer transition-colors",

                          isChecked ? "bg-primary/5 hover:bg-primary/10" : "hover:bg-muted/40"

                        )}

                      >

                        <input

                          type="checkbox"

                          checked={isChecked}

                          onChange={() => { }}

                          className="rounded border-border text-primary focus:ring-primary h-4 w-4 pointer-events-none"

                        />

                        <div className="min-w-0 flex-1">

                          <p className="font-semibold text-foreground truncate">{s.name}</p>

                          {s.client_name && (

                            <p className="text-[10px] text-muted-foreground truncate">{s.client_name}</p>

                          )}

                        </div>

                      </div>

                    );

                  })

                )}

              </div>

            </div>

          </div>



          <DialogFooter className="p-4 border-t border-border/80 bg-muted/20 shrink-0 flex items-center justify-end gap-2">

            <Button type="button" variant="outline" onClick={onClose} className="text-xs rounded-xl">

              Cancel

            </Button>

            <Button

              type="submit"

              disabled={isSubmitting || selectedSiteOids.length === 0}

              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs"

            >

              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}

              Assign to Sites ({selectedSiteOids.length})

            </Button>

          </DialogFooter>

        </form>

      </DialogContent>

    </Dialog>

  );

}

