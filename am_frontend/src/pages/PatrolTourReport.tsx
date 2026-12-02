import { resolveMediaUrl } from "@/lib/media";
import React, { useState, useEffect, useMemo } from "react";

import { renderToString } from "react-dom/server";

import html2pdf from "html2pdf.js";
import { jsPDF } from "jspdf";

import { useParams, useNavigate } from "react-router-dom";

import {

  FileText,

  MapPin,

  Compass,

  Clock,

  User,

  ShieldCheck,

  CheckCircle2,

  ListTodo,

  Download,

  Eye,

  Battery,

  ExternalLink,

  ShieldAlert,

  Calendar,

  CheckSquare,

  Search,

  Filter,

  ArrowRight,

  ChevronRight,

  TrendingUp,

  Building2,

  Info,

  ChevronDown,

  CheckCircle,

  XCircle,

  HelpCircle,

  ArrowLeft,

  RefreshCw,

  ClipboardList,

  Loader2,

} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { StandardPagination } from "@/components/ui/StandardPagination";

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

} from "@/components/ui/dialog";

import {

  Select,

  SelectContent,

  SelectItem,

  SelectTrigger,

  SelectValue,

} from "@/components/ui/select";



import { toast } from "sonner";

import api from "@/services/api";

import JSZip from "jszip";

import ExcelJS from "exceljs";



// Unique Delta Force Security Pvt. Ltd. Custom SVG Logo

export function UniqueDeltaLogo({ className = "h-14 w-auto", hideText = false }: { className?: string; hideText?: boolean }) {

  return (

    <svg viewBox={hideText ? "0 0 800 400" : "0 0 800 500"} className={className} xmlns="http://www.w3.org/2000/svg">

      {/* Left swallowtail banner */}

      <path d="M 20 170 L 320 170 L 320 220 L 40 220 Z" fill="#0B5C95" />

      <path d="M 40 220 L 320 220 L 320 270 L 60 270 L 80 245 Z" fill="#1A1A1A" />

      <path d="M 60 270 L 320 270 L 320 320 L 20 320 Z" fill="#E52521" />



      {/* Left banner stars */}

      <polygon points="160,235 163,243 172,243 165,248 167,256 160,251 153,256 155,248 148,243 157,243" fill="#FFFFFF" />

      <polygon points="230,235 233,243 242,243 235,248 237,256 230,251 223,256 225,248 218,243 227,243" fill="#FFFFFF" />



      {/* Right swallowtail banner */}

      <path d="M 480 170 L 780 170 L 760 220 L 480 220 Z" fill="#0B5C95" />

      <path d="M 480 220 L 760 220 L 720 245 L 740 270 L 480 270 Z" fill="#1A1A1A" />

      <path d="M 480 270 L 740 270 L 780 320 L 480 320 Z" fill="#E52521" />



      {/* Right banner stars */}

      <polygon points="570,235 573,243 582,243 575,248 577,256 570,251 563,256 565,248 558,243 567,243" fill="#FFFFFF" />

      <polygon points="640,235 643,243 652,243 645,248 647,256 640,251 633,256 635,248 628,243 637,243" fill="#FFFFFF" />



      {/* Center Turquoise Star */}

      <path

        d="M 400 40 L 452 165 L 585 170 L 480 255 L 515 385 L 400 310 L 285 385 L 320 255 L 215 170 L 348 165 Z"

        fill="#00B5D8"

      />



      {/* Letter U */}

      <text

        x="400"

        y="262"

        fontFamily="Times New Roman, Georgia, serif"

        fontSize="190"

        fontWeight="bold"

        fill="#FFFFFF"

        textAnchor="middle"

        dominantBaseline="middle"

      >

        U

      </text>



      {/* Bottom Text */}

      {!hideText && (

        <text

          x="400"

          y="450"

          fontFamily="Arial, Helvetica, sans-serif"

          fontSize="38"

          fontWeight="900"

          fill="#000000"

          textAnchor="middle"

        >

          Unique Delta Force Security Pvt. Ltd.

        </text>

      )}

    </svg>

  );

}



// --- Interfaces ---------------------------------------------------------------



interface ChecklistAnswer {

  question: string;

  response: "Yes" | "No" | "N/A";

  comment?: string;

  requiresPhoto?: boolean;

  photoUrl?: string;

  photoUrls?: string[];

}



interface CheckpointSequenceItem {

  seq: number;

  name: string;

  scanned: boolean;

  scanTime: string;

  targetOrder: number;

  gpsStatus: string;

  gpsRange: string;

  coordinates: string;

  checklistTitle?: string;

  checklistCompleted: boolean;

  answers?: ChecklistAnswer[];

  scannedByName?: string;

  scannedByCode?: string;

}



interface AdHocIncident {

  id: string;

  reportedTime: string;

  category: string;

  description: string;

  risk: "Low" | "Medium" | "High";

  photoUrl: string;

  videoUrl: string;

  hasVideo: boolean;

  status: "Pending" | "Resolved";

  resolutionTime?: string;

}



// --- API Response Types --------------------------------------------------------



interface TourSummary {

  shift_id: number;

  tour_name?: string;

  tour_code?: string | null;

  summary_notes?: string | null;

  site_oid?: number | null;

  guard_name: string;

  guard_emp_code: string;

  guard_role: string;

  company_name: string | null;

  company_short_name: string | null;

  site_name: string;

  client_name: string;

  start_time: string | null;

  end_time: string | null;

  duration_mins: number | null;

  scan_count: number;

  total_checkpoints: number;

  incident_count: number;

  status: string;

  started_by_name?: string;

  started_by_code?: string;

  ended_by_name?: string;

  ended_by_code?: string;

  checkpoints?: ApiCheckpoint[];

}



interface ApiAnswer {

  question: string;

  response: string;

  comment: string | null;

  requires_photo: boolean;

  photo_urls: string[];

}



interface ApiChecklist {

  title: string;

  completed: boolean;

  answers: ApiAnswer[];

}



interface ApiCheckpoint {

  seq: number;

  id: number;

  name: string;

  scanned: boolean;

  scan_time: string | null;

  coordinates: string;

  gps_status: string;

  checklist: ApiChecklist | null;

  scanned_by_name?: string | null;

  scanned_by_code?: string | null;

}



interface ApiIncident {

  id: string;

  reported_time: string;

  category: string;

  description: string;

  risk: string;

  photo_url: string | null;

  video_url?: string | null;

  has_video: boolean;

  status: string;

  resolution_time: string | null;

}



interface TourDetail {

  shift_id: number;

  tour_name?: string;

  tour_code?: string | null;

  summary_notes?: string | null;

  report_id: string;

  guard_name: string;

  guard_emp_code: string;

  guard_role: string;

  company_name: string | null;

  company_short_name: string | null;

  site_name: string;

  client_name: string;

  start_time: string | null;

  end_time: string | null;

  duration_mins: number | null;

  start_gps: string;

  end_gps: string;

  start_latitude: number | null;

  start_longitude: number | null;

  end_latitude: number | null;

  end_longitude: number | null;

  total_checkpoints: number;

  scanned_count: number;

  completion_pct: number;

  status: string;

  checkpoints: ApiCheckpoint[];

  incidents: ApiIncident[];

  incident_stats: {

    total: number;

    high: number;

    medium: number;

    low: number;

    resolved: number;

    pending: number;

  };

}



interface SiteInfo {

  id: number;

  name: string;

  client_name?: string | null;

}



// --- Helpers ------------------------------------------------------------------



const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];



function formatDateTime(iso: string | null): string {

  if (!iso) return "-";

  const d = new Date(iso);

  const pad = (n: number) => n.toString().padStart(2, "0");

  let h = d.getHours();

  const ampm = h >= 12 ? "PM" : "AM";

  h = h % 12 || 12;

  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(h)}:${pad(d.getMinutes())} ${ampm}`;

}



function splitDateTime(iso: string | null): { date: string; time: string } {

  if (!iso) return { date: "-", time: "-" };

  const formatted = formatDateTime(iso);

  if (formatted === "-") return { date: "-", time: "-" };

  const parts = formatted.split(" ");

  return {

    date: parts[0],

    time: parts.slice(1).join(" ")

  };

}



function normalizeResponse(val: string): "Yes" | "No" | "N/A" {

  const v = (val || "").trim().toLowerCase();

  if (v === "yes") return "Yes";

  if (v === "no") return "No";

  return "N/A";

}



function mapApiCheckpoints(apiCps: ApiCheckpoint[]): CheckpointSequenceItem[] {

  return apiCps.map((cp) => ({

    seq: cp.seq,

    name: cp.name,

    scanned: cp.scanned,

    scanTime: cp.scanned && cp.scan_time ? formatDateTime(cp.scan_time) : "—",

    targetOrder: cp.seq,

    gpsStatus: cp.scanned ? cp.gps_status : "MISSED",

    gpsRange: cp.scanned ? "within range" : "—",

    coordinates: cp.scanned ? (cp.coordinates || "—") : "—",

    checklistTitle: cp.checklist?.title,

    checklistCompleted: cp.checklist?.completed ?? false,

    scannedByName: cp.scanned_by_name ?? undefined,

    scannedByCode: cp.scanned_by_code ?? undefined,

    answers: cp.checklist?.answers?.map((a) => ({

      question: a.question,

      response: normalizeResponse(a.response),

      comment: a.comment ?? undefined,

      requiresPhoto: a.requires_photo,

      photoUrl: a.photo_urls?.[0] ?? undefined,

      photoUrls: a.photo_urls ?? [],

    })) ?? [],

  }));

}



function mapApiIncidents(apiIncs: ApiIncident[]): AdHocIncident[] {

  return apiIncs.map((i) => ({

    id: i.id,

    reportedTime: formatDateTime(i.reported_time),

    category: i.category,

    description: i.description,

    risk: (["Low", "Medium", "High"].includes(i.risk) ? i.risk : "Medium") as "Low" | "Medium" | "High",

    photoUrl: i.photo_url ?? "",

    videoUrl: i.video_url ?? "",

    hasVideo: i.has_video,

    status: (i.status === "Resolved" ? "Resolved" : "Pending") as "Pending" | "Resolved",

    resolutionTime: i.resolution_time ? formatDateTime(i.resolution_time) : undefined,

  }));

}



const CARD_TINTS = [

  {

    // Blue

    bg: "rgba(59, 130, 246, 0.08)",

    bgEnd: "rgba(59, 130, 246, 0.02)",

    border: "border-blue-500/10 hover:border-blue-500/30",

    text: "text-blue-500",

    iconBg: "bg-blue-500/10",

  },

  {

    // Green

    bg: "rgba(16, 185, 129, 0.08)",

    bgEnd: "rgba(16, 185, 129, 0.02)",

    border: "border-emerald-500/10 hover:border-emerald-500/30",

    text: "text-emerald-500",

    iconBg: "bg-emerald-500/10",

  },

  {

    // Purple

    bg: "rgba(139, 92, 246, 0.08)",

    bgEnd: "rgba(139, 92, 246, 0.02)",

    border: "border-purple-500/10 hover:border-purple-500/30",

    text: "text-purple-500",

    iconBg: "bg-purple-500/10",

  },

  {

    // Orange

    bg: "rgba(245, 158, 11, 0.08)",

    bgEnd: "rgba(245, 158, 11, 0.02)",

    border: "border-amber-500/10 hover:border-amber-500/30",

    text: "text-amber-500",

    iconBg: "bg-amber-500/10",

  },

  {

    // Pink

    bg: "rgba(236, 72, 153, 0.08)",

    bgEnd: "rgba(236, 72, 153, 0.02)",

    border: "border-pink-500/10 hover:border-pink-500/30",

    text: "text-pink-500",

    iconBg: "bg-pink-500/10",

  }

];



// --- Component ----------------------------------------------------------------



export default function PatrolTourReport() {

  const { siteId, shiftId } = useParams<{ siteId?: string; shiftId?: string }>();

  const navigate = useNavigate();

  const decodedSiteId = siteId ? decodeURIComponent(siteId) : "";

  const queryParams = new URLSearchParams(window.location.search);

  

  const [currentPrintTime] = useState(() => {

    const d = new Date();

    const pad = (n: number) => n.toString().padStart(2, "0");

    let hours = d.getHours();

    const minutes = pad(d.getMinutes());

    const ampm = hours >= 12 ? "PM" : "AM";

    hours = hours % 12;

    hours = hours ? hours : 12;

    return `${pad(hours)}:${minutes} ${ampm}`;

  });



  const [selectedCheckpoint, setSelectedCheckpoint] = useState<CheckpointSequenceItem | null>(null);

  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const [zoomVideo, setZoomVideo] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");

  const [remarks, setRemarks] = useState("");



  // Completed tours list, sites list, loading states

  const [toursList, setToursList] = useState<TourSummary[]>([]);

  const [sitesList, setSitesList] = useState<SiteInfo[]>([]);

  const [loadingList, setLoadingList] = useState(true);

  const [tourDetail, setTourDetail] = useState<TourDetail | null>(null);

  const [loadingDetail, setLoadingDetail] = useState(false);

  const [listSearch, setListSearch] = useState("");

  const [dateFilter, setDateFilter] = useState("today");

  const [customFrom, setCustomFrom] = useState("");

  const [customTo, setCustomTo] = useState("");



  const [selectedShiftIds, setSelectedShiftIds] = useState<number[]>([]);

  const [bulkExporting, setBulkExporting] = useState(false);

  const [bulkToursDetails, setBulkToursDetails] = useState<TourDetail[]>([]);

  const [showSelectionAlert, setShowSelectionAlert] = useState(false);



  // Pagination state for completed tours table

  const [toursCurrentPage, setToursCurrentPage] = useState(1);

  const [toursPageSize, setToursPageSize] = useState(10);



  // Reset selected rows & page when site or filters change

  useEffect(() => {

    setSelectedShiftIds([]);

    setToursCurrentPage(1);

  }, [siteId, listSearch, dateFilter, customFrom, customTo]);



  // Derive rendered data from tourDetail (or empty fallback)

  const TOUR_CHECKPOINTS: CheckpointSequenceItem[] = tourDetail

    ? mapApiCheckpoints(tourDetail.checkpoints)

    : [];



  // -- Fetch tours & sites list on mount --------------------------------------

  useEffect(() => {

    fetchData();

  }, []);



  const fetchData = async () => {

    setLoadingList(true);

    try {

      const [toursResp, sitesResp] = await Promise.all([

        api.get("/api/v1/patrol/tours"),

        api.get("/api/v1/assessments/sites"),

      ]);

      const completedOnly = (toursResp.data || []).filter(
        (t: any) => (t.status || "").toUpperCase() === "COMPLETED"
      );
      setToursList(completedOnly);

      setSitesList(sitesResp.data);

    } catch {

      toast.error("Failed to load completed tours or sites list");

    } finally {

      setLoadingList(false);

    }

  };



  // -- Fetch tour details when shiftId changes ------------------------------

  useEffect(() => {

    if (shiftId) {

      fetchTourDetail(Number(shiftId));

    } else {

      setTourDetail(null);

    }

  }, [shiftId]);



  const fetchTourDetail = async (id: number) => {

    setLoadingDetail(true);

    try {

      const resp = await api.get(`/api/v1/patrol/tours/${id}`);

      setTourDetail(resp.data);

      const missed = (resp.data.total_checkpoints || 0) - (resp.data.scanned_count || 0);
      const note = missed > 0
        ? `${resp.data.scanned_count}/${resp.data.total_checkpoints} checkpoint(s) scanned (${missed} missed).`
        : `All ${resp.data.scanned_count}/${resp.data.total_checkpoints} checkpoint(s) scanned and verified.`;
      setRemarks(`Tour completed by ${resp.data.guard_name} at ${resp.data.site_name}. ${note}`);

    } catch {

      toast.error("Failed to load tour detail");

    } finally {

      setLoadingDetail(false);

    }

  };



  // -- Export handlers --------------------------------------------------------

  const handleExportPDF = () => {

    toast.success("Preparing Tour Detail PDF report...");

    const originalTitle = document.title;

    document.title = kpiReportId.replace(/\//g, "-");

    window.print();

    setTimeout(() => {

      document.title = originalTitle;

    }, 1000);

  };



  const getAbsoluteUrl = (url: string): string => { if (!url) return ""; return resolveMediaUrl(url); };



  const styleRange = (

    sheet: ExcelJS.Worksheet,

    range: string,

    style: {

      font?: Partial<ExcelJS.Font>;

      fill?: ExcelJS.Fill;

      border?: Partial<ExcelJS.Borders>;

      alignment?: Partial<ExcelJS.Alignment>;

    }

  ) => {

    const [start, end] = range.split(":");

    const startCol = start.match(/[A-Z]+/)?.[0] || "";

    const startRow = parseInt(start.match(/\d+/)?.[0] || "1", 10);

    const endCol = end ? (end.match(/[A-Z]+/)?.[0] || "") : startCol;

    const endRow = end ? parseInt(end.match(/\d+/)?.[0] || "1", 10) : startRow;



    const colToNum = (col: string) => {

      let num = 0;

      for (let i = 0; i < col.length; i++) {

        num = num * 26 + col.charCodeAt(i) - 64;

      }

      return num;

    };



    const startColNum = colToNum(startCol);

    const endColNum = colToNum(endCol);



    for (let r = startRow; r <= endRow; r++) {

      for (let c = startColNum; c <= endColNum; c++) {

        const cell = sheet.getCell(r, c);

        if (style.font) cell.font = style.font;

        if (style.fill) cell.fill = style.fill;

        if (style.border) cell.border = style.border;

        if (style.alignment) cell.alignment = style.alignment;

      }

    }

  };



  // -- Filename & Folder Helpers ----------------------------------------------

  const cleanNameForFilename = (text: string): string => {

    if (!text) return "Evidence";

    return text

      .replace(/[^a-zA-Z0-9\s-_]/g, "")

      .split(/[\s-_]+/)

      .filter((w) => w.length > 0)

      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())

      .join("");

  };



  const cleanNameForFolder = (text: string): string => {

    if (!text) return "Unknown_Folder";

    return text.replace(/[^a-zA-Z0-9\s]/g, "").trim().replace(/\s+/g, "_");

  };



  const getQuestionMeaning = (text: string): string => {

    if (!text) return "Evidence";

    const stopWords = new Set([

      "is", "are", "the", "a", "an", "of", "to", "in", "for", "on", "at", "by", "with",

      "and", "or", "correctly", "properly", "all", "our", "their", "your", "my", "any",

      "were", "was", "been", "have", "has", "do", "does", "did"

    ]);

    const words = text

      .replace(/[^a-zA-Z0-9\s]/g, "")

      .split(/\s+/)

      .filter((w) => w.length > 0);



    const filtered = words.filter((w) => !stopWords.has(w.toLowerCase()));

    const finalWords = filtered.length > 0 ? filtered : words;



    return finalWords

      .slice(0, 4)

      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())

      .join("");

  };



  const getQuestionShortName = (qText: string): string => {

    if (!qText) return "Evidence";

    const text = qText.toLowerCase();

    if (text.includes("cctv")) return "CCTV";

    if (text.includes("fire extinguisher")) return "FireExtinguisher";

    if (text.includes("ups battery") || text.includes("ups status")) return "UPSStatus";

    if (text.includes("dining area") || text.includes("cleanliness") || text.includes("clean")) return "Cleanliness";

    if (text.includes("rack")) return "RackLock";

    if (text.includes("temperature")) return "Temperature";

    if (text.includes("register") || text.includes("entry/exit") || text.includes("entry exit")) return "Registers";



    // Clean fallback: capitalize non-stopwords

    const stopWords = new Set([

      "is", "are", "the", "a", "an", "of", "to", "in", "for", "on", "at", "by", "with",

      "and", "or", "correctly", "properly", "all", "our", "their", "your", "my", "any",

      "were", "was", "been", "have", "has", "do", "does", "did"

    ]);

    const words = qText

      .replace(/[^a-zA-Z0-9\s]/g, "")

      .split(/\s+/)

      .filter((w) => w.length > 0);



    const filtered = words.filter((w) => !stopWords.has(w.toLowerCase()));

    const finalWords = filtered.length > 0 ? filtered : words;



    return finalWords

      .slice(0, 3)

      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())

      .join("");

  };



  const getCheckpointEvidenceNames = (cpName: string, qText: string, urls: string[]): string[] => {

    if (!urls || urls.length === 0) return [];

    const cleanCp = cleanNameForFilename(cpName);

    const cleanQ = getQuestionShortName(qText);



    if (urls.length === 1) {

      const url = urls[0];

      const ext = url.split("?")[0].split(".").pop() || "jpg";

      return [`${cleanCp}_${cleanQ}.${ext}`];

    } else {

      return urls.map((url, index) => {

        const ext = url.split("?")[0].split(".").pop() || "jpg";

        return `${cleanCp}_${cleanQ}_${index + 1}.${ext}`;

      });

    }

  };



  const getCheckpointPhotoName = (cpName: string, qText: string, ansIdx: number, url: string) => {

    const cleanCp = cleanNameForFilename(cpName);

    const cleanQ = getQuestionShortName(qText);

    const ext = url.split("?")[0].split(".").pop() || "jpg";

    return `${cleanCp}_${cleanQ}.${ext}`;

  };







  const buildExcelForSingleTour = (

    workbook: ExcelJS.Workbook,

    detail: TourDetail,

    prefix: string

  ) => {

    const TOUR_CHECKPOINTS = mapApiCheckpoints(detail.checkpoints);

    const kpiReportId = getFormattedReportId(detail, "TR");



    // ---------------------------------------------------------

    // SHEET 1: EXECUTIVE SUMMARY

    // ---------------------------------------------------------

    const sheet1Name = prefix ? `${prefix} Executive Summary` : "Tour Executive Summary";

    const sheet1 = workbook.addWorksheet(sheet1Name, {

      views: [{ showGridLines: false }]

    });



    // Setup columns widths initially

    sheet1.columns = [

      { width: 6 },   // A: Spacer/Margin

      { width: 6 },   // B: Seq

      { width: 26 },  // C: Checkpoint Name

      { width: 18 },  // D: Scan Time

      { width: 16 },  // E: GPS Status

      { width: 14 },  // F: Questions

      { width: 14 },  // G: Pass %

      { width: 18 }   // H: Evidence Count

    ];



    // Sheet 1 Heading Bar - Tour Report Summary

    sheet1.getRow(1).height = 20;

    sheet1.getRow(2).height = 20;

    sheet1.getRow(3).height = 6;

    sheet1.mergeCells("B1:H2");

    styleRange(sheet1, "B1:H2", {

      font: { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } },

      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF5B7086" } },

      alignment: { horizontal: "center", vertical: "middle" }

    });

    sheet1.getCell("B1").value = "Tour Report Summary";



    // Set bottom thin border across the title block for columns B to H on row 2

    for (let c = 2; c <= 8; c++) {

      sheet1.getCell(2, c).border = {

        bottom: { style: "thin", color: { argb: "FF5B7086" } }

      };

    }



    // Metadata Details

    sheet1.getRow(4).height = 6; // Spacer row

    sheet1.getRow(5).height = 24;

    sheet1.getCell("B5").value = "TOUR GENERAL INFORMATION";

    sheet1.getCell("B5").font = { bold: true, size: 10, name: "Arial", color: { argb: "FF1E293B" } };

    sheet1.getCell("B5").alignment = { vertical: "middle" };



    const addMetaRow = (

      label1: string,

      val1: string | number | null | undefined,

      label2: string,

      val2: string | number | null | undefined,

      rowIndex: number

    ) => {

      sheet1.getRow(rowIndex).height = 24; // Expanded height for spacing



      sheet1.mergeCells(`B${rowIndex}:C${rowIndex}`);

      sheet1.getCell(`B${rowIndex}`).value = label1;

      sheet1.getCell(`B${rowIndex}`).font = { bold: true, name: "Arial", size: 9.5, color: { argb: "FF1E293B" } };

      sheet1.getCell(`B${rowIndex}`).alignment = { horizontal: "left", vertical: "middle" };



      sheet1.mergeCells(`D${rowIndex}:E${rowIndex}`);

      sheet1.getCell(`D${rowIndex}`).value = val1;

      styleRange(sheet1, `D${rowIndex}:E${rowIndex}`, {

        font: { name: "Arial", size: 9.5, color: { argb: "FF64748B" } }, // Secondary text

        alignment: { horizontal: "left", vertical: "middle" }

      });



      sheet1.getCell(`F${rowIndex}`).value = label2;

      sheet1.getCell(`F${rowIndex}`).font = { bold: true, name: "Arial", size: 9.5, color: { argb: "FF1E293B" } };

      sheet1.getCell(`F${rowIndex}`).alignment = { horizontal: "left", vertical: "middle" };



      sheet1.mergeCells(`G${rowIndex}:H${rowIndex}`);

      sheet1.getCell(`G${rowIndex}`).value = val2;

      styleRange(sheet1, `G${rowIndex}:H${rowIndex}`, {

        font: { name: "Arial", size: 9.5, color: { argb: "FF64748B" } },

        alignment: { horizontal: "left", vertical: "middle" }

      });



      // Apply thin bottom border to cells B, C, D, E, F, G, H

      ["B", "C", "D", "E", "F", "G", "H"].forEach((col) => {

        sheet1.getCell(`${col}${rowIndex}`).border = {

          bottom: { style: "thin", color: { argb: "FFE2E8F0" } }

        };

        sheet1.getCell(`${col}${rowIndex}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };

      });

    };



    addMetaRow("Report ID:", kpiReportId, "Tour Date:", formatDateTime(detail.end_time).split(" ")[0], 6);

    addMetaRow("Client Name:", detail.client_name, "Start Time:", formatDateTime(detail.start_time), 7);

    addMetaRow("Site Name:", detail.site_name, "End Time:", formatDateTime(detail.end_time), 8);

    const scanningGuards = TOUR_CHECKPOINTS

      .filter((cp) => cp.scanned && cp.scannedByName)

      .map((cp) => cp.scannedByName);

    const uniqueGuardsList = Array.from(new Set(scanningGuards));

    const officerNameStr = uniqueGuardsList.length > 1

      ? "Multiple Officers"

      : (uniqueGuardsList[0] || detail.guard_name);



    const scanningGuardCodes = TOUR_CHECKPOINTS

      .filter((cp) => cp.scanned && cp.scannedByCode)

      .map((cp) => cp.scannedByCode);

    const uniqueCodesList = Array.from(new Set(scanningGuardCodes));

    const guardCodesStr = uniqueCodesList.length > 1

      ? "Multiple IDs"

      : (uniqueCodesList[0] || detail.guard_emp_code);



    addMetaRow("Officer Name:", officerNameStr, "Duration:", `${detail.duration_mins ?? "-"} Minutes`, 9);

    addMetaRow("Employee ID:", guardCodesStr, "Tour Code:", detail.tour_code || "N/A", 10);



    // KPI Section Header

    sheet1.getRow(11).height = 24; // Spacer row

    sheet1.getRow(12).height = 24;

    sheet1.getCell("B12").value = "PERFORMANCE OVERVIEW";

    sheet1.getCell("B12").font = { bold: true, size: 10, name: "Arial", color: { argb: "FF1E293B" } };

    sheet1.getCell("B12").alignment = { vertical: "middle" };



    // Calculate KPI values

    const totalCheckpointsVal = detail.total_checkpoints;

    const completedChecksVal = detail.scanned_count;

    const gpsVerifiedVal = `${Math.round((detail.scanned_count / detail.total_checkpoints) * 100)}%`;

    const totalQuestionsVal = TOUR_CHECKPOINTS.reduce((acc, c) => acc + (c.checklistCompleted && c.answers ? c.answers.length : 0), 0);

    const passRateVal = (() => {

      let yesCount = 0;

      let answered = 0;

      TOUR_CHECKPOINTS.forEach((cp) => {

        if (cp.checklistCompleted && cp.answers) {

          cp.answers.forEach((a) => {

            if (a.response === "Yes" || a.response === "No") {

              answered++;

              if (a.response === "Yes") yesCount++;

            }

          });

        }

      });

      return answered > 0 ? `${Math.round((yesCount / answered) * 100)}%` : "100%";

    })();



    // Draw KPI Cards (3x2 grid)

    const drawKpiCard = (

      rangeTitle: string,

      rangeValue: string,

      titleText: string,

      valText: string | number,

      accentColor: string

    ) => {

      sheet1.mergeCells(rangeTitle);

      sheet1.mergeCells(rangeValue);



      styleRange(sheet1, rangeTitle, {

        font: { name: "Arial", size: 8.5, bold: true, color: { argb: "FF64748B" } },

        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } }, // White background

        alignment: { horizontal: "center", vertical: "middle" },

        border: {

          top: { style: "medium", color: { argb: accentColor } }, // colored accent top line

          left: { style: "thin", color: { argb: "FFE2E8F0" } },

          right: { style: "thin", color: { argb: "FFE2E8F0" } }

        }

      });



      styleRange(sheet1, rangeValue, {

        font: { name: "Arial", size: 13, bold: true, color: { argb: "FF1E293B" } },

        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } }, // White background

        alignment: { horizontal: "center", vertical: "middle" },

        border: {

          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

          left: { style: "thin", color: { argb: "FFE2E8F0" } },

          right: { style: "thin", color: { argb: "FFE2E8F0" } }

        }

      });



      const titleStartCell = rangeTitle.split(":")[0];

      const valueStartCell = rangeValue.split(":")[0];

      sheet1.getCell(titleStartCell).value = titleText;

      sheet1.getCell(valueStartCell).value = valText;

    };



    sheet1.getRow(13).height = 22; // Expanded

    sheet1.getRow(14).height = 26; // Expanded

    sheet1.getRow(15).height = 24; // Spacer

    sheet1.getRow(16).height = 22; // Expanded

    sheet1.getRow(17).height = 26; // Expanded



    drawKpiCard("B13:C13", "B14:C14", "TOTAL CHECKPOINTS", totalCheckpointsVal, "FF2563EB"); // Blue top accent

    drawKpiCard("D13:E13", "D14:E14", "COMPLETED CHECKS", completedChecksVal, "FF16A34A");   // Green top accent

    drawKpiCard("F13:H13", "F14:H14", "GPS VERIFICATION", gpsVerifiedVal, "FF16A34A");     // Green top accent

    drawKpiCard("C16:D16", "C17:D17", "TOTAL QUESTIONS", totalQuestionsVal, "FF2563EB");    // Blue top accent

    drawKpiCard("E16:G16", "E17:G17", "PASS RATE", passRateVal, "FF2563EB");              // Blue top accent



    // Checkpoint Summary Table Header

    sheet1.getRow(18).height = 28; // Spacer

    sheet1.getRow(19).height = 24;

    sheet1.getCell("B19").value = "CHECKPOINT SUMMARY";

    sheet1.getCell("B19").font = { bold: true, size: 10, name: "Arial", color: { argb: "FF1E293B" } };

    sheet1.getCell("B19").alignment = { vertical: "middle" };



    const tblHeaderRow = sheet1.getRow(20);

    tblHeaderRow.values = [

      "",

      "Seq",

      "Checkpoint Name",

      "Officer Name",

      "Scan Time",

      "GPS Status",

      "Questions",

      "Pass %",

      "Evidence Count"

    ];

    tblHeaderRow.font = { bold: true, color: { argb: "FF1E293B" }, size: 9.5, name: "Arial" };

    tblHeaderRow.height = 28; // Expanded

    for (let c = 2; c <= 9; c++) {

      const cell = tblHeaderRow.getCell(c);

      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } }; // Header Background: #F1F5F9

      cell.alignment = { horizontal: c === 2 || c >= 6 ? "center" : "left", vertical: "middle" };

      cell.border = {

        top: { style: "thin", color: { argb: "FFE2E8F0" } },

        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

        left: { style: "thin", color: { argb: "FFE2E8F0" } },

        right: { style: "thin", color: { argb: "FFE2E8F0" } }

      };

    }



    // Populate Checkpoint rows

    const startRow = 21;

    TOUR_CHECKPOINTS.forEach((cp, idx) => {

      const row = sheet1.getRow(startRow + idx);

      row.height = 24; // Expanded row height



      const questionsCount = cp.checklistCompleted && cp.answers ? cp.answers.length : 0;



      let passRateStr = "-";

      if (questionsCount > 0 && cp.answers) {

        let yes = 0;

        let validAns = 0;

        cp.answers.forEach((a) => {

          if (a.response === "Yes" || a.response === "No") {

            validAns++;

            if (a.response === "Yes") yes++;

          }

        });

        passRateStr = validAns > 0 ? `${Math.round((yes / validAns) * 100)}%` : "100%";

      }



      const evidenceCount = cp.checklistCompleted && cp.answers

        ? cp.answers.filter((a) => a.photoUrl).length

        : 0;



      row.values = [

        "",

        cp.seq,

        cp.name,

        cp.scannedByName || "-",

        cp.scanned ? cp.scanTime : "-",

        cp.scanned ? "VERIFIED" : "MISSED",

        questionsCount,

        passRateStr,

        evidenceCount

      ];

      row.font = { name: "Arial", size: 9.5, color: { argb: "FF1E293B" } };



      const isEven = idx % 2 === 0;

      const rowBgColor = isEven ? "FFFFFFFF" : "FFF8FAFC"; // Alternate row shading: White / #F8FAFC



      for (let c = 2; c <= 9; c++) {

        const cell = row.getCell(c);

        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rowBgColor } };

        cell.border = {

          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

          left: { style: "thin", color: { argb: "FFE2E8F0" } },

          right: { style: "thin", color: { argb: "FFE2E8F0" } }

        };

        cell.alignment = { horizontal: c === 2 || c >= 6 ? "center" : "left", vertical: "middle" };



        if (c === 6) {

          if (cp.scanned) {

            cell.font = { bold: true, color: { argb: "FF16A34A" }, name: "Arial", size: 9.5 }; // Green text, no box

          } else {

            cell.font = { bold: true, color: { argb: "FFDC2626" }, name: "Arial", size: 9.5 }; // Red text, no box

          }

        }

      }

    });



    const nextSectionStart = startRow + TOUR_CHECKPOINTS.length;

    sheet1.getRow(nextSectionStart).height = 28; // Expanded spacer



    const gpsHeaderRow = nextSectionStart + 1;

    sheet1.getRow(gpsHeaderRow).height = 24;

    sheet1.getCell(`B${gpsHeaderRow}`).value = "GPS SUMMARY";

    sheet1.getCell(`B${gpsHeaderRow}`).font = { bold: true, size: 10, name: "Arial", color: { argb: "FF1E293B" } };

    sheet1.getCell(`B${gpsHeaderRow}`).alignment = { vertical: "middle" };



    const startGpsRow = gpsHeaderRow + 1;

    sheet1.getRow(startGpsRow).height = 24; // Expanded

    sheet1.mergeCells(`B${startGpsRow}:C${startGpsRow}`);

    sheet1.getCell(`B${startGpsRow}`).value = "Tour Start GPS:";

    sheet1.getCell(`B${startGpsRow}`).font = { bold: true, name: "Arial", size: 9.5, color: { argb: "FF1E293B" } };

    sheet1.getCell(`B${startGpsRow}`).alignment = { horizontal: "left", vertical: "middle" };



    sheet1.mergeCells(`D${startGpsRow}:E${startGpsRow}`);

    sheet1.getCell(`D${startGpsRow}`).value = detail.start_gps;

    styleRange(sheet1, `D${startGpsRow}:E${startGpsRow}`, {

      font: { name: "Arial", size: 9.5, color: { argb: "FF64748B" } },

      alignment: { horizontal: "left", vertical: "middle" }

    });



    sheet1.getCell(`F${startGpsRow}`).value = "GPS Status:";

    sheet1.getCell(`F${startGpsRow}`).font = { bold: true, name: "Arial", size: 9.5, color: { argb: "FF1E293B" } };

    sheet1.getCell(`F${startGpsRow}`).alignment = { horizontal: "left", vertical: "middle" };



    sheet1.mergeCells(`G${startGpsRow}:H${startGpsRow}`);

    sheet1.getCell(`G${startGpsRow}`).value = "VERIFIED";

    styleRange(sheet1, `G${startGpsRow}:H${startGpsRow}`, {

      font: { bold: true, color: { argb: "FF16A34A" }, name: "Arial", size: 9.5 }, // Bold Green Text, no fill/box/badge

      alignment: { horizontal: "left", vertical: "middle" }

    });



    const endGpsRow = gpsHeaderRow + 2;

    sheet1.getRow(endGpsRow).height = 24; // Expanded

    sheet1.mergeCells(`B${endGpsRow}:C${endGpsRow}`);

    sheet1.getCell(`B${endGpsRow}`).value = "Tour End GPS:";

    sheet1.getCell(`B${endGpsRow}`).font = { bold: true, name: "Arial", size: 9.5, color: { argb: "FF1E293B" } };

    sheet1.getCell(`B${endGpsRow}`).alignment = { horizontal: "left", vertical: "middle" };



    sheet1.mergeCells(`D${endGpsRow}:E${endGpsRow}`);

    sheet1.getCell(`D${endGpsRow}`).value = detail.end_gps;

    styleRange(sheet1, `D${endGpsRow}:E${endGpsRow}`, {

      font: { name: "Arial", size: 9.5, color: { argb: "FF64748B" } },

      alignment: { horizontal: "left", vertical: "middle" }

    });



    for (let r = startGpsRow; r <= endGpsRow; r++) {

      ["B", "C", "D", "E", "F", "G", "H"].forEach((col) => {

        sheet1.getCell(`${col}${r}`).border = {

          bottom: { style: "thin", color: { argb: "FFE2E8F0" } }

        };

      });

    }



    // Add visual footer to bottom of Sheet 1

    const footerStartRow = endGpsRow + 3;

    sheet1.getRow(footerStartRow).height = 20;

    sheet1.getRow(footerStartRow + 1).height = 20;



    sheet1.mergeCells(`A${footerStartRow}:H${footerStartRow}`);

    styleRange(sheet1, `A${footerStartRow}:H${footerStartRow}`, {

      font: { name: "Arial", size: 8.5, color: { argb: "FF64748B" }, italic: true },

      alignment: { horizontal: "center", vertical: "middle" }

    });

    sheet1.getCell(`A${footerStartRow}`).value = "Generated by Operations Platform";



    sheet1.mergeCells(`A${footerStartRow + 1}:H${footerStartRow + 1}`);

    styleRange(sheet1, `A${footerStartRow + 1}:H${footerStartRow + 1}`, {

      font: { name: "Arial", size: 8.5, color: { argb: "FF64748B" }, italic: true },

      alignment: { horizontal: "center", vertical: "middle" }

    });

    sheet1.getCell(`A${footerStartRow + 1}`).value = `Generated On: ${formatDateTime(new Date().toISOString())}`;



    // Auto-filters on Checkpoint Summary Table (row 20)

    sheet1.autoFilter = {

      from: { row: 20, column: 2 },

      to: { row: startRow + TOUR_CHECKPOINTS.length - 1, column: 8 }

    };



    // ---------------------------------------------------------

    // SHEET 2: DETAILED AUDIT LOG

    // ---------------------------------------------------------

    const sheet2Name = prefix ? `${prefix} Detailed Audit Log` : "Tour Detailed Audit Log";

    const sheet2 = workbook.addWorksheet(sheet2Name, {

      views: [{ showGridLines: false }]

    });



    sheet2.columns = [

      { width: 8 },   // A: Sr

      { width: 45 },  // B: Question / Audit Parameter

      { width: 15 },  // C: Response

      { width: 35 },  // D: Remark

      { width: 45 }   // E: Evidence

    ];



    sheet2.getRow(1).height = 20;

    sheet2.getRow(2).height = 20;

    sheet2.getRow(3).height = 6;

    sheet2.mergeCells("A1:E2");

    styleRange(sheet2, "A1:E2", {

      font: { name: "Arial", size: 12, bold: true, color: { argb: "FFFFFFFF" } },

      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF5B7086" } },

      alignment: { horizontal: "center", vertical: "middle" }

    });

    sheet2.getCell("A1").value = "Tour Detailed Log";



    for (let c = 1; c <= 5; c++) {

      sheet2.getCell(2, c).border = {

        bottom: { style: "thin", color: { argb: "FF5B7086" } }

      };

    }



    sheet2.getRow(4).height = 8; // Spacer row for breathing room

    let currentLogLine = 5;



    TOUR_CHECKPOINTS.forEach((cp) => {

      // Checkpoint Header Block

      const headerRowIndex = currentLogLine;

      sheet2.getRow(headerRowIndex).height = 30; // Expanded height

      sheet2.mergeCells(`A${headerRowIndex}:E${headerRowIndex}`);



      for (let col = 1; col <= 5; col++) {

        const cell = sheet2.getCell(headerRowIndex, col);

        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };

        cell.border = {

          top: { style: "thin", color: { argb: "FFE2E8F0" } },

          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

          left: col === 1 ? { style: "medium", color: { argb: "FF3B82F6" } } : undefined,

          right: col === 5 ? { style: "thin", color: { argb: "FFE2E8F0" } } : undefined

        };

      }



      const headCell = sheet2.getCell(`A${headerRowIndex}`);

      const guardSuffix = cp.scanned && cp.scannedByName ? `  (GUARD: ${cp.scannedByName.toUpperCase()})` : "";

      headCell.value = `?  ${cp.name.toUpperCase()}${guardSuffix}`;

      headCell.font = { bold: true, color: { argb: "FF1E293B" }, size: 10, name: "Arial" };

      headCell.alignment = { horizontal: "left", vertical: "middle" };

      currentLogLine++;



      // Checkpoint Metadata

      sheet2.getRow(currentLogLine).height = 24; // Expanded height

      sheet2.mergeCells(`A${currentLogLine}:E${currentLogLine}`);

      styleRange(sheet2, `A${currentLogLine}:E${currentLogLine}`, {

        alignment: { horizontal: "left", vertical: "middle", indent: 1 },

        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } },

        border: {

          bottom: { style: "thin", color: { argb: "FFE2E8F0" } }

        }

      });



      const scanTimeStr = cp.scanned ? cp.scanTime : "MISSED";

      const gpsStatusStr = cp.scanned ? "VERIFIED" : "MISSED";

      const coordsStr = cp.scanned ? cp.coordinates : "N/A";



      sheet2.getCell(`A${currentLogLine}`).value = {

        richText: [

          { text: "Scan Time: ", font: { name: "Arial", size: 9, color: { argb: "FF64748B" } } },

          { text: scanTimeStr, font: { name: "Arial", size: 9, bold: true, color: { argb: "FF1E293B" } } },

          { text: "  |  GPS Status: ", font: { name: "Arial", size: 9, color: { argb: "FF64748B" } } },

          { text: gpsStatusStr, font: { name: "Arial", size: 9, bold: true, color: { argb: cp.scanned ? "FF16A34A" : "FFDC2626" } } },

          { text: "  |  Coordinates: ", font: { name: "Arial", size: 9, color: { argb: "FF64748B" } } },

          { text: coordsStr, font: { name: "Arial", size: 9, bold: true, color: { argb: "FF1E293B" } } },

          { text: "  |  Scanned By: ", font: { name: "Arial", size: 9, color: { argb: "FF64748B" } } },

          { text: cp.scannedByName || "-", font: { name: "Arial", size: 9, bold: true, color: { argb: "FF1E293B" } } }

        ]

      };

      currentLogLine++;



      // Check for Checklist Questions

      if (cp.checklistCompleted && cp.answers && cp.answers.length > 0) {

        // Table Headers row

        const qHeaderRow = sheet2.getRow(currentLogLine);

        qHeaderRow.values = ["Sr", "Question / Audit Parameter", "Response", "Remark", "Evidence"];

        qHeaderRow.font = { bold: true, size: 9, color: { argb: "FF1E293B" }, name: "Arial" };

        qHeaderRow.height = 26;



        for (let col = 1; col <= 5; col++) {

          const cell = qHeaderRow.getCell(col);

          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };

          cell.border = {

            top: { style: "thin", color: { argb: "FFE2E8F0" } },

            bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

            left: { style: "thin", color: { argb: "FFE2E8F0" } },

            right: { style: "thin", color: { argb: "FFE2E8F0" } }

          };

          cell.alignment = { horizontal: col === 1 || col === 3 ? "center" : "left", vertical: "middle" };

        }

        currentLogLine++;



        // Render Questions

        cp.answers.forEach((ans, idx) => {

          const qRow = sheet2.getRow(currentLogLine);

          qRow.height = 28;



          const urls = ans.photoUrls || (ans.photoUrl ? [ans.photoUrl] : []);

          const filenames = getCheckpointEvidenceNames(cp.name, ans.question, urls);

          const evidenceStr = filenames.length > 0 ? filenames.join("; ") : "-";



          qRow.values = [

            idx + 1,

            ans.question,

            ans.response,

            ans.comment || "-",

            evidenceStr

          ];

          qRow.font = { size: 9, name: "Arial", color: { argb: "FF1E293B" } };



          // Wrap text

          qRow.getCell(2).alignment = { wrapText: true, vertical: "middle", horizontal: "left" };

          qRow.getCell(4).alignment = { wrapText: true, vertical: "middle", horizontal: "left" };

          qRow.getCell(5).alignment = { wrapText: true, vertical: "middle", horizontal: "left" };



          const bgShading = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";



          for (let col = 1; col <= 5; col++) {

            const cell = qRow.getCell(col);

            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgShading } };

            cell.border = {

              bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

              left: { style: "thin", color: { argb: "FFE2E8F0" } },

              right: { style: "thin", color: { argb: "FFE2E8F0" } }

            };

            if (col === 1 || col === 3) {

              cell.alignment = { horizontal: "center", vertical: "middle" };

            }



            // Status colors

            if (col === 3) {

              const resUpper = String(ans.response || "").toUpperCase();

              if (resUpper === "YES" || resUpper === "Y") {

                cell.font = { bold: true, color: { argb: "FF16A34A" }, size: 9, name: "Arial" };

              } else if (resUpper === "NO" || resUpper === "N") {

                cell.font = { bold: true, color: { argb: "FFDC2626" }, size: 9, name: "Arial" };

              } else {

                cell.font = { bold: true, color: { argb: "FFD97706" }, size: 9, name: "Arial" };

              }

            }

          }

          currentLogLine++;

        });

      } else {

        // No checklist message

        sheet2.mergeCells(`A${currentLogLine}:E${currentLogLine}`);

        const infoCell = sheet2.getCell(`A${currentLogLine}`);

        infoCell.value = cp.scanned

          ? "No checklist questionnaire required for this scan."

          : "Checkpoint missed. Audit log unavailable.";

        infoCell.font = { italic: true, size: 9, color: { argb: "FF64748B" }, name: "Arial" };

        infoCell.alignment = { horizontal: "center", vertical: "middle" };

        sheet2.getRow(currentLogLine).height = 24;



        for (let col = 1; col <= 5; col++) {

          sheet2.getCell(currentLogLine, col).border = {

            top: { style: "thin", color: { argb: "FFE2E8F0" } },

            bottom: { style: "thin", color: { argb: "FFE2E8F0" } }

          };

          sheet2.getCell(currentLogLine, col).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };

        }

        currentLogLine++;

      }



      // Spacing between checkpoint blocks

      sheet2.getRow(currentLogLine).height = 24;

      currentLogLine++;

    });



    // Auto-fit Column widths in Detailed Audit Log

    sheet2.columns.forEach((column, index) => {

      let maxLen = 0;

      column.eachCell?.({ includeEmpty: true }, (cell) => {

        if (Number(cell.row) <= 3) return;

        const val = cell.value ? String(cell.value) : "";

        if (val.length > maxLen) {

          maxLen = val.length;

        }

      });

      if (index === 1 || index === 3 || index === 4) {

        column.width = Math.min(Math.max(maxLen + 4, 15), 45);

      } else {

        column.width = Math.min(Math.max(maxLen + 4, 10), 30);

      }

    });



    sheet2.views = [

      { showGridLines: false }

    ];



    // ---------------------------------------------------------

    // SHEET 3: DATA

    // ---------------------------------------------------------

    const sheet3Name = prefix ? `${prefix} Data` : "Tour Data";

    const sheet3 = workbook.addWorksheet(sheet3Name, {

      views: [{ showGridLines: true }]

    });



    const headers3 = [

      "Report ID",

      "Site Name",

      "Officer Name",

      "Scan Date",

      "Scan Time",

      "Checkpoint Name",

      "Checklist Name",

      "Question",

      "Response",

      "Remark",

      "GPS Status",

      "Evidence Count",

      "Evidence Available",

      "Image Evidence Names",

      "Video Evidence Names"

    ];



    sheet3.columns = headers3.map(() => ({}));

    sheet3.getRow(1).values = headers3;



    const headerRow3 = sheet3.getRow(1);

    headerRow3.height = 24;

    for (let colIdx = 1; colIdx <= 15; colIdx++) {

      const cell = headerRow3.getCell(colIdx);

      cell.fill = {

        type: "pattern",

        pattern: "solid",

        fgColor: { argb: "FFF1F5F9" }

      };

      cell.font = {

        name: "Arial",

        size: 10,

        bold: true,

        color: { argb: "FF1E293B" }

      };

      cell.border = {

        top: { style: "thin", color: { argb: "FFE2E8F0" } },

        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

        left: { style: "thin", color: { argb: "FFE2E8F0" } },

        right: { style: "thin", color: { argb: "FFE2E8F0" } }

      };

      cell.alignment = { vertical: "middle", horizontal: "left" };

    }



    let currentRow = 2;

    let recordIndex = 0;



    TOUR_CHECKPOINTS.forEach((cp) => {

      if (cp.checklistCompleted && cp.answers && cp.answers.length > 0) {

        let scanDate = "-";

        let scanTime = "-";

        if (cp.scanned && cp.scanTime && cp.scanTime !== "-") {

          const parts = cp.scanTime.split(" ");

          scanDate = parts[0];

          scanTime = parts.slice(1).join(" ");

        }



        const gpsStatus = (cp.gpsStatus || "").trim().toLowerCase() === "verified" ? "Verified" : "Failed";



        cp.answers.forEach((ans) => {

          const responseVal = ans.response === "Yes" ? "Pass" : (ans.response === "No" ? "Fail" : "N/A");

          const remarkVal = ans.comment || "";



          const urls = ans.photoUrls || (ans.photoUrl ? [ans.photoUrl] : []);

          const filenames = getCheckpointEvidenceNames(cp.name, ans.question, urls);

          const evidenceCount = urls.length;

          const evidenceAvailable = evidenceCount > 0 ? "Yes" : "No";



          const count = filenames.length > 1 ? filenames.length : 1;

          const startRow = currentRow;

          const endRow = currentRow + count - 1;



          const isEven = recordIndex % 2 === 0;

          const rowBgColor = isEven ? "FFF8FAFC" : "FFFFFFFF";

          recordIndex++;



          for (let i = 0; i < count; i++) {

            const filename = filenames[i] || "";

            const url = urls[i];

            let imageFilename = "";

            let videoFilename = "";

            if (url) {

              const ext = url.split("?")[0].split(".").pop() || "jpg";

              const isVideo = [".mp4", ".mov", ".avi", ".mkv", ".3gp", ".webm", ".m4v"].some(e => ext.toLowerCase().endsWith(e) || `.${ext.toLowerCase()}` === e);

              if (isVideo) {

                videoFilename = filename;

              } else {

                imageFilename = filename;

              }

            }



            const rowData = [

              kpiReportId,

              detail.site_name,

              cp.scannedByName || detail.guard_name,

              scanDate,

              scanTime,

              cp.name,

              cp.checklistTitle || "-",

              ans.question,

              responseVal,

              remarkVal,

              gpsStatus,

              evidenceCount,

              evidenceAvailable,

              imageFilename,

              videoFilename

            ];



            const row = sheet3.getRow(currentRow + i);

            row.values = rowData;

            row.height = 20;



            for (let colIdx = 1; colIdx <= 15; colIdx++) {

              const cell = row.getCell(colIdx);

              cell.fill = {

                type: "pattern",

                pattern: "solid",

                fgColor: { argb: rowBgColor }

              };

              cell.font = {

                name: "Arial",

                size: 9.5,

                color: { argb: "FF1E293B" }

              };

              cell.border = {

                top: { style: "thin", color: { argb: "FFE2E8F0" } },

                bottom: { style: "thin", color: { argb: "FFE2E8F0" } },

                left: { style: "thin", color: { argb: "FFE2E8F0" } },

                right: { style: "thin", color: { argb: "FFE2E8F0" } }

              };

              cell.alignment = { vertical: "middle", horizontal: "left" };

            }

          }



          if (count > 1) {

            for (let colIdx = 1; colIdx <= 13; colIdx++) {

              sheet3.mergeCells(startRow, colIdx, endRow, colIdx);

            }

          }



          currentRow += count;

        });

      }

    });



    sheet3.autoFilter = {

      from: { row: 1, column: 1 },

      to: { row: currentRow - 1, column: 15 }

    };



    sheet3.columns.forEach((column) => {

      let maxLen = 0;

      column.eachCell?.({ includeEmpty: true }, (cell) => {

        const val = cell.value ? String(cell.value) : "";

        if (val.length > maxLen) {

          maxLen = val.length;

        }

      });

      column.width = Math.min(Math.max(maxLen + 4, 12), 50);

    });



    sheet3.views = [

      { state: "frozen", ySplit: 1, xSplit: 0, showGridLines: true }

    ];

  };



  const handleExportExcel = async () => {

    if (!tourDetail) return;

    const workbook = new ExcelJS.Workbook();

    buildExcelForSingleTour(workbook, tourDetail, "Tour");



    const buffer = await workbook.xlsx.writeBuffer();

    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

    const downloadUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = downloadUrl;

    link.download = `${kpiReportId.replace(/\//g, "-")}.xlsx`;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    URL.revokeObjectURL(downloadUrl);

    toast.success("Excel report downloaded successfully.");

  };



  const fetchAllSelectedDetails = async () => {

    setBulkExporting(true);

    const toastId = toast.loading(`Fetching details for ${selectedShiftIds.length} report(s)...`);

    try {

      const details = await Promise.all(

        selectedShiftIds.map(async (id) => {

          const resp = await api.get(`/api/v1/patrol/tours/${id}`);

          return resp.data;

        })

      );

      toast.success("Details loaded successfully.", { id: toastId });

      return details;

    } catch (err) {

      toast.error("Failed to load details for one or more reports.", { id: toastId });

      throw err;

    } finally {

      setBulkExporting(false);

    }

  };



  const buildPdfForSingleTour = (detail: TourDetail): ArrayBuffer => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    const checkPageBreak = (neededHeight: number) => {
      if (y + neededHeight > pageHeight - 15) {
        doc.addPage();
        y = margin;
        drawHeader(true);
      }
    };

    const drawHeader = (isContinuation = false) => {
      doc.setFillColor(11, 92, 149);
      doc.rect(margin, y, contentWidth, 1.2, "F");
      y += 4;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      const company = (detail.company_name || (detail.company_short_name === "EISPL" ? "EAGLE INDUSTRIAL SERVICES PVT. LTD." : "UNIQUE DELTA FORCE SECURITY PVT. LTD.")).toUpperCase();
      doc.text(company, margin, y);

      y += 5;
      doc.setFontSize(15);
      doc.setTextColor(11, 92, 149);
      doc.text(isContinuation ? "TOUR DETAIL REPORT (CONT.)" : "TOUR DETAIL REPORT", margin, y);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const kpiId = getFormattedReportId(detail, "TR");
      const reportId = `REPORT ID: ${kpiId}`;
      const dateStr = `DATE: ${detail.end_time ? formatDateTime(detail.end_time) : (detail.start_time ? formatDateTime(detail.start_time) : "N/A")}`;
      doc.text(reportId, pageWidth - margin - doc.getTextWidth(reportId), y - 5);
      doc.text(dateStr, pageWidth - margin - doc.getTextWidth(dateStr), y);

      y += 5;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;
    };

    drawHeader(false);

    // 1. Executive Summary
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(11, 92, 149);
    doc.text("1. EXECUTIVE SUMMARY", margin, y);
    y += 4;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, 26, 2, 2, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);

    doc.text("SITE NAME", margin + 4, y + 5);
    doc.text("CLIENT NAME", margin + contentWidth / 2 + 4, y + 5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text((detail.site_name || "N/A").slice(0, 45), margin + 4, y + 10);
    doc.text((detail.client_name || "N/A").slice(0, 45), margin + contentWidth / 2 + 4, y + 10);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("TIME & DURATION", margin + 4, y + 17);
    doc.text("CHECKPOINT COVERAGE", margin + contentWidth / 2 + 4, y + 17);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    const startTime = detail.start_time ? formatDateTime(detail.start_time) : "";
    const endTime = detail.end_time ? formatDateTime(detail.end_time) : "";
    const timeStr = `${startTime} - ${endTime} (${detail.duration_mins ?? 0} mins)`;
    const coverageStr = `${detail.scanned_count ?? 0} / ${detail.total_checkpoints ?? 0} Checked (${detail.completion_pct ?? 0}%)`;
    doc.text(timeStr.slice(0, 50), margin + 4, y + 22);
    doc.setTextColor(16, 149, 102);
    doc.text(coverageStr, margin + contentWidth / 2 + 4, y + 22);

    y += 32;

    // 2. Checkpoint Sequence Logs
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(11, 92, 149);
    doc.text("2. CHECKPOINT SEQUENCE LOGS", margin, y);
    y += 4;

    const checkpoints = mapApiCheckpoints(detail.checkpoints || []);
    for (let i = 0; i < checkpoints.length; i++) {
      const cp = checkpoints[i];
      checkPageBreak(25);

      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, y, contentWidth, 7, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(11, 92, 149);
      doc.text(`${cp.seq || i + 1}. ${(cp.name || "Checkpoint").slice(0, 45)}`, margin + 3, y + 4.8);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      const coords = cp.coordinates || "-";
      const gpsStatus = cp.scanned ? `GPS: ${cp.gpsStatus || "MATCHED"}` : "MISSED";
      const headerRight = `${coords}  |  ${gpsStatus}`;
      doc.text(headerRight, pageWidth - margin - doc.getTextWidth(headerRight) - 3, y + 4.8);

      y += 7;

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      const scanTimeStr = `Scan Time: ${cp.scanTime || "-"}`;
      const officerStr = cp.scannedByName ? `Scanned By: ${cp.scannedByName} ${cp.scannedByCode ? `(${cp.scannedByCode})` : ""}` : "";

      doc.rect(margin, y, contentWidth, 8, "FD");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text(scanTimeStr, margin + 3, y + 5.2);
      if (officerStr) {
        doc.text(officerStr.slice(0, 50), margin + 70, y + 5.2);
      }
      y += 8;

      if (cp.checklistCompleted && Array.isArray(cp.answers) && cp.answers.length > 0) {
        for (const ans of cp.answers) {
          checkPageBreak(12);
          doc.setFillColor(250, 250, 250);
          doc.rect(margin, y, contentWidth, 7, "FD");

          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.5);
          doc.setTextColor(30, 41, 59);
          const qText = `Q: ${ans.question || "Question"}`;
          doc.text(qText.slice(0, 80), margin + 4, y + 4.5);

          const resp = (ans.response || "YES").toUpperCase();
          doc.setFont("helvetica", "bold");
          if (resp === "YES") doc.setTextColor(16, 149, 102);
          else if (resp === "NO") doc.setTextColor(220, 38, 38);
          else doc.setTextColor(100, 116, 139);
          doc.text(resp, pageWidth - margin - 15, y + 4.5);
          y += 7;
        }
      }
      y += 4;
    }

    // 3. Auditor Summary & Signatures
    checkPageBreak(35);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(11, 92, 149);
    doc.text("3. AUDITOR REMARKS & SIGNATURES", margin, y);
    y += 4;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, 24, 2, 2, "FD");

    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const remarks = `"${detail.summary_notes || `Tour completed by ${detail.guard_name || "Officer"} at ${detail.site_name || "Site"}. All ${detail.scanned_count ?? 0}/${detail.total_checkpoints ?? 0} checkpoint(s) scanned.`}"`;
    doc.text(remarks.slice(0, 120), margin + 4, y + 6);

    y += 14;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("Field Officer Signature: _______________________", margin + 4, y + 6);
    doc.text("Area Manager Signature: _______________________", margin + contentWidth / 2 + 4, y + 6);

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(`Page ${p} of ${totalPages}`, pageWidth / 2, pageHeight - 6, { align: "center" });
      doc.text("CONFIDENTIAL - VIGILO TOUR REPORT", margin, pageHeight - 6);
    }

    return doc.output("arraybuffer");
  };

  const handleBulkExportPDF = async () => {
    if (selectedShiftIds.length === 0) return;

    try {
      const details = await fetchAllSelectedDetails();
      if (!details || details.length === 0) return;

      setBulkToursDetails(details);
      const toastId = toast.loading(`Generating separate PDFs for ${details.length} report(s)...`);
      const zip = new JSZip();

      for (let i = 0; i < details.length; i++) {
        const detail = details[i];
        const reportId = getFormattedReportId(detail, "TR");
        const filename = `${reportId.replace(/\//g, "-")}_Tour_${detail.shift_id}.pdf`;

        const pdfBuffer = buildPdfForSingleTour(detail);
        zip.file(filename, pdfBuffer);
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const downloadUrl = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `Bulk_Tour_PDF_Reports_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      toast.success("Bulk PDF reports downloaded successfully as a ZIP archive.", { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate bulk PDF reports.");
    }
  };



  const handleBulkExportExcel = async () => {

    try {

      const details = await fetchAllSelectedDetails();

      if (!details || details.length === 0) return;



      const toastId = toast.loading("Generating bulk Excel reports...");

      const zip = new JSZip();



      for (let i = 0; i < details.length; i++) {

        const detail = details[i];

        const reportId = getFormattedReportId(detail, "TR");

        const filename = `${reportId.replace(/\//g, "-")}_Tour_${detail.shift_id}.xlsx`;



        const workbook = new ExcelJS.Workbook();

        buildExcelForSingleTour(workbook, detail, "Tour");



        const buffer = await workbook.xlsx.writeBuffer();

        zip.file(filename, buffer);

      }



      const zipBlob = await zip.generateAsync({ type: "blob" });

      const downloadUrl = URL.createObjectURL(zipBlob);

      const link = document.createElement("a");

      link.href = downloadUrl;

      link.download = `Bulk_Tour_Excel_Reports_${new Date().toISOString().slice(0, 10)}.zip`;

      document.body.appendChild(link);

      link.click();

      document.body.removeChild(link);

      URL.revokeObjectURL(downloadUrl);



      toast.success("Bulk Excel reports downloaded successfully as a ZIP archive.", { id: toastId });

    } catch (err) {

      console.error(err);

      toast.error("Failed to generate bulk Excel reports.");

    }

  };

  const downloadAuthenticatedMediaZip = async (
    shiftIds: number[],
    fallbackFilename: string,
    loadingLabel: string
  ) => {
    const toastId = toast.loading(loadingLabel);
    try {
      const response = await api.post(
        "/api/v1/patrol/media-zip",
        { shift_ids: shiftIds },
        { responseType: "blob" }
      );
      const blob = response.data as Blob;
      const disposition = response.headers?.["content-disposition"] || "";
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const filename = match?.[1] || fallbackFilename;

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      toast.success("Media files exported successfully as ZIP archive.", { id: toastId });
    } catch (error: any) {
      console.error("Zipping media failed:", error);
      const status = error?.response?.status;
      if (status === 404) {
        toast.error("No image or video attachments found in the selected reports.", { id: toastId });
      } else if (status === 403) {
        toast.error("Access denied: you are not authorized to export these attachments.", { id: toastId });
      } else {
        toast.error("Failed to bundle and download media files.", { id: toastId });
      }
    }
  };

  const handleBulkExportMedia = async () => {
    if (!selectedShiftIds || selectedShiftIds.length === 0) return;
    setBulkExporting(true);
    try {
      await downloadAuthenticatedMediaZip(
        selectedShiftIds,
        "Bulk_Patrol_Media.zip",
        `Zipping media for ${selectedShiftIds.length} report(s), please wait...`
      );
    } finally {
      setBulkExporting(false);
    }
  };

  const handleExportMedia = async () => {
    if (!tourDetail) return;
    const siteFolder = cleanNameForFolder(tourDetail.site_name);
    await downloadAuthenticatedMediaZip(
      [tourDetail.shift_id],
      `${siteFolder}_Media.zip`,
      "Zipping report photos and videos, please wait..."
    );
  };



  const handleOpenChecklistAnswers = (cp: CheckpointSequenceItem) => {

    if (cp.checklistCompleted && cp.answers) {

      setSelectedCheckpoint(cp);

      setDialogOpen(true);

    }

  };



  const filteredCheckpoints = TOUR_CHECKPOINTS.filter(

    (cp) =>

      cp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||

      (cp.checklistTitle && cp.checklistTitle.toLowerCase().includes(searchQuery.toLowerCase()))

  );



  const getResponseBadge = (response: "Yes" | "No" | "N/A") => {

    switch (response) {

      case "Yes":

        return <Badge className="bg-status-active/10 text-status-active border border-status-active/20 font-black text-[10px]">YES</Badge>;

      case "No":

        return <Badge className="bg-status-critical/10 text-status-critical border border-status-critical/20 font-black text-[10px]">NO</Badge>;

      case "N/A":

        return <Badge className="bg-muted text-muted-foreground border border-border/80 font-black text-[10px]">N/A</Badge>;

    }

  };







  // KPI values from tour detail

  const kpiRouteName = tourDetail?.tour_name ?? tourDetail?.site_name ?? "-";

  const kpiGuard = tourDetail?.guard_name ?? "-";

  const kpiSite = tourDetail?.site_name ?? "-";

  const kpiDuration = tourDetail?.duration_mins != null ? `${tourDetail.duration_mins} Minutes` : "-";

  const kpiCheckpoints = tourDetail

    ? `${tourDetail.scanned_count} / ${tourDetail.total_checkpoints} Points (${tourDetail.completion_pct}%)`

    : "- / -";

  const kpiCompletionPct = tourDetail?.completion_pct ?? 0;



  const getFormattedReportId = (detail: TourDetail | null | undefined, type: "TR" | "IR" = "TR") => {

    if (!detail) return "-";

    const clientName = detail.client_name || "Client";

    const siteName = detail.site_name || "Site";



    const dateObj = detail.end_time ? new Date(detail.end_time) : (detail.start_time ? new Date(detail.start_time) : new Date());

    const dd = String(dateObj.getDate()).padStart(2, "0");

    const mm = String(dateObj.getMonth() + 1).padStart(2, "0");

    const yyyy = dateObj.getFullYear();



    return `TR-${clientName}-${siteName}/${type}/${dd}/${mm}/${yyyy}`;

  };



  const kpiReportId = tourDetail ? getFormattedReportId(tourDetail, "TR") : "-";

  const kpiGeneratedAt = tourDetail ? formatDateTime(tourDetail.end_time) : "-";

  const kpiStartGps = tourDetail?.start_gps ?? "N/A";

  const kpiEndGps = tourDetail?.end_gps ?? "N/A";



  // Derive Site Cards dataset (matching assessments sites list with tours)

  const siteCards = React.useMemo(() => {

    const cards = sitesList.map((site) => {

      const matches = toursList.filter((t) => t.site_name === site.name);

      let lastTime: string | null = null;

      matches.forEach((t) => {

        if (t.end_time && (!lastTime || new Date(t.end_time) > new Date(lastTime))) {

          lastTime = t.end_time;

        }

      });

      return {

        id: site.id,

        name: site.name,

        client_name: site.client_name || "Client",

        total_reports: matches.length,

        last_tour_time: lastTime,

      };

    });



    // Fallback: if sitesList is empty, extract site cards dynamically from toursList

    if (cards.length === 0 && toursList.length > 0) {

      const uniqueNames = Array.from(new Set(toursList.map((t) => t.site_name)));

      return uniqueNames.map((name, idx) => {

        const matches = toursList.filter((t) => t.site_name === name);

        let lastTime: string | null = null;

        matches.forEach((t) => {

          if (t.end_time && (!lastTime || new Date(t.end_time) > new Date(lastTime))) {

            lastTime = t.end_time;

          }

        });

        return {

          id: matches[0]?.site_oid || idx + 1,

          name: name,

          client_name: matches[0]?.client_name || "Client",

          total_reports: matches.length,

          last_tour_time: lastTime,

        };

      });

    }



    return cards;

  }, [sitesList, toursList]);



  // Level 1: Filtered Site Cards

  const filteredCards = siteCards.filter(

    (site) =>

      site.name.toLowerCase().includes(listSearch.toLowerCase()) ||

      site.client_name.toLowerCase().includes(listSearch.toLowerCase())

  );



  const [expandedClient, setExpandedClient] = useState<string | null>(null);

  const [clientFilter, setClientFilter] = useState<string>("all");



  const groupedClients = React.useMemo(() => {

    const groups: Record<string, typeof siteCards> = {};

    const query = listSearch.trim().toLowerCase();



    siteCards.forEach((site) => {

      const cName = (site.client_name || "Client").trim();

      const siteTours = toursList.filter((t) => t.site_name === site.name && (t.status || "").toUpperCase() === "COMPLETED");



      const matchesSearch =

        !query ||

        site.name.toLowerCase().includes(query) ||

        cName.toLowerCase().includes(query) ||

        siteTours.some((t) =>

          Array.isArray(t.checkpoints) &&

          t.checkpoints.some((cp: any) =>

            (cp.name || cp.checkpoint_name || "").toLowerCase().includes(query)

          )

        );



      if (matchesSearch) {

        if (!groups[cName]) {

          groups[cName] = [];

        }

        groups[cName].push(site);

      }

    });



    return groups;

  }, [siteCards, listSearch, toursList]);



  // Level 2: Look up site name by parameter (id or name) to filter completed tours

  const currentSite = siteCards.find(

    (s) => s.id === Number(siteId) || s.name === decodedSiteId

  );

  const resolvedSiteName = currentSite ? currentSite.name : decodedSiteId;

  const clientName = currentSite ? currentSite.client_name : "";



  const siteTours = toursList.filter((t) => t.site_name === resolvedSiteName && (t.status || "").toUpperCase() === "COMPLETED");



  const filteredSiteTours = siteTours.filter((t) => {

    const query = listSearch.trim().toLowerCase();

    const { date, time } = splitDateTime(t.start_time);

    const durationStr = t.duration_mins != null ? `${t.duration_mins} min` : "";

    const checkpointsStr = `${t.scan_count} / ${t.total_checkpoints}`;



    const matchesSearch =

      !query ||

      (t.guard_name || "").toLowerCase().includes(query) ||

      (t.guard_emp_code || "").toLowerCase().includes(query) ||

      date.toLowerCase().includes(query) ||

      time.toLowerCase().includes(query) ||

      durationStr.toLowerCase().includes(query) ||

      checkpointsStr.toLowerCase().includes(query) ||

      "completed".includes(query);



    if (!matchesSearch) return false;



    if (dateFilter === "all") return true;



    if (!t.start_time) return false;

    const tourTime = new Date(t.start_time).getTime();

    const now = new Date();

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const startOfToday = today.getTime();



    const yesterday = new Date(today);

    yesterday.setDate(yesterday.getDate() - 1);

    const startOfYesterday = yesterday.getTime();



    if (dateFilter === "today") {

      return tourTime >= startOfToday;

    }

    if (dateFilter === "yesterday") {

      return tourTime >= startOfYesterday && tourTime < startOfToday;

    }

    if (dateFilter === "weekly") {

      return tourTime >= Date.now() - 7 * 24 * 60 * 60 * 1000;

    }

    if (dateFilter === "monthly") {

      return tourTime >= Date.now() - 30 * 24 * 60 * 60 * 1000;

    }

    if (dateFilter === "yearly") {

      return tourTime >= Date.now() - 365 * 24 * 60 * 60 * 1000;

    }

    if (dateFilter === "custom") {

      if (customFrom) {

        const fromDate = new Date(customFrom);

        fromDate.setHours(0, 0, 0, 0);

        if (tourTime < fromDate.getTime()) return false;

      }

      if (customTo) {

        const toDate = new Date(customTo);

        toDate.setHours(23, 59, 59, 999);

        if (tourTime > toDate.getTime()) return false;

      }

      return true;

    }



    return true;

  });



  const totalToursPages = Math.max(1, Math.ceil(filteredSiteTours.length / toursPageSize));



  // Keep toursCurrentPage valid

  useEffect(() => {

    if (toursCurrentPage > totalToursPages && totalToursPages > 0) {

      setToursCurrentPage(totalToursPages);

    }

  }, [totalToursPages, toursCurrentPage]);



  const paginatedSiteTours = filteredSiteTours.slice(

    (toursCurrentPage - 1) * toursPageSize,

    toursCurrentPage * toursPageSize

  );



  

  // -- Loading detail spinner -------------------------------------------------

  if (shiftId && (!tourDetail || loadingDetail)) {

    return (

      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 print:hidden">

        <Loader2 className="h-10 w-10 animate-spin text-primary" />

        <p className="text-sm text-muted-foreground font-medium">Loading tour report...</p>

      </div>

    );

  }



  // -- LEVEL 3: Patrol Detail Report ------------------------------------------

  if (shiftId) {

    return (

      <div className="space-y-8 pb-16">

        {/* INTERACTIVE WEB VIEW */}

        <div className="print:hidden space-y-8">



          {/* Breadcrumb Navigation */}

          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold">

            <button

              onClick={() => navigate("/patrol-reports")}

              className="hover:text-primary transition-colors flex items-center gap-1"

            >

              <Building2 className="h-3.5 w-3.5" /> Reports

            </button>

            <ChevronRight className="h-3.5 w-3.5" />

            <button

              onClick={() => navigate(`/patrol-reports/site/${currentSite ? currentSite.id : encodeURIComponent(decodedSiteId)}`)}

              className="hover:text-primary transition-colors font-bold"

            >

              {resolvedSiteName}

            </button>

            <ChevronRight className="h-3.5 w-3.5" />

            <span className="text-foreground font-bold">Tour Report</span>

          </nav>



          {/* Report Header */}

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-border pb-6 bg-card p-6 rounded-2xl shadow-sm">

            <div className="flex flex-col items-start space-y-3">

              <Button

                className="h-9 px-4 text-xs font-semibold gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center self-start"

                onClick={() => navigate(`/patrol-reports/site/${currentSite ? currentSite.id : encodeURIComponent(decodedSiteId)}`)}

              >

                <ArrowLeft className="h-3.5 w-3.5" /> Back to Tour Report

              </Button>

              <div className="flex flex-wrap items-center gap-2 justify-start">

                

                <span className="text-xs text-muted-foreground font-mono">Report ID: {kpiReportId}</span>

              </div>

              <h1 className="text-2xl font-bold tracking-tight text-foreground">Tour Detail Report</h1>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 justify-start text-xs text-muted-foreground font-semibold">

                <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Generated: {kpiGeneratedAt}</span>

                <span className="hidden sm:inline">&bull;</span>

                <span className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> Site: {kpiSite}</span>

              </div>

            </div>



            <div className="flex flex-col items-end gap-2 shrink-0 print:hidden">

              <div className="flex items-center gap-2">

                <Button variant="outline" size="sm" className="h-9 px-4 font-semibold text-sm border-border hover:bg-muted" onClick={handleExportPDF}>

                  <FileText className="mr-2 h-4 w-4 text-muted-foreground" /> Export PDF

                </Button>

                <Button variant="outline" size="sm" className="h-9 px-4 font-semibold text-sm border-border hover:bg-muted" onClick={handleExportExcel}>

                  <FileText className="mr-2 h-4 w-4 text-muted-foreground" /> Export Excel

                </Button>

              </div>
              <Button variant="outline" size="sm" className="h-9 w-full px-4 font-semibold text-sm border-border hover:bg-muted justify-center" onClick={handleExportMedia}>
                <Download className="mr-2 h-4 w-4 text-muted-foreground" /> Export Images/Videos
              </Button>

              

            </div>

          </div>



          {/* 1. Executive Summary KPI Dashboard Cards */}

          <div className="space-y-3">

            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">

              <TrendingUp className="h-4.5 w-4.5 text-primary" /> Executive Summary

            </h2>

            <div className="grid gap-4 grid-cols-2 md:grid-cols-4 lg:grid-cols-4">

              <Card className="kpi-card kpi-card-blue">

                <CardContent className="p-3 flex items-center gap-2">

                  <div className="h-9 w-9 rounded-xl kpi-icon-blue flex items-center justify-center shrink-0">

                    <Compass className="h-4.5 w-4.5" />

                  </div>

                  <div className="flex-1 min-w-0">

                    <span className="text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider block whitespace-nowrap">Route Name</span>

                    <p className="text-xs font-bold text-foreground mt-0.5 break-words" title={kpiRouteName}>{kpiRouteName}</p>

                  </div>

                </CardContent>

              </Card>



              <Card className="kpi-card kpi-card-purple">

                <CardContent className="p-3 flex items-center gap-2">

                  <div className="h-9 w-9 rounded-xl kpi-icon-purple flex items-center justify-center shrink-0">

                    <MapPin className="h-4.5 w-4.5" />

                  </div>

                  <div className="flex-1 min-w-0">

                    <span className="text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider block whitespace-nowrap">Tour Site</span>

                    <p className="text-xs font-bold text-foreground mt-0.5 break-words">{kpiSite}</p>

                  </div>

                </CardContent>

              </Card>



              <Card className="kpi-card kpi-card-amber">

                <CardContent className="p-3 flex items-center gap-2">

                  <div className="h-9 w-9 rounded-xl kpi-icon-amber flex items-center justify-center shrink-0">

                    <Clock className="h-4.5 w-4.5" />

                  </div>

                  <div className="flex-1 min-w-0">

                    <span className="text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider block whitespace-nowrap">Duration</span>

                    <p className="text-xs font-bold text-foreground mt-0.5 break-words">{kpiDuration}</p>

                  </div>

                </CardContent>

              </Card>



              <Card className="kpi-card kpi-card-green col-span-2 md:col-span-1">

                <CardContent className="p-3 flex items-center justify-between gap-2">

                  <div className="flex-1 min-w-0">

                    <span className="text-[10px] font-semibold text-muted-foreground/80 uppercase tracking-wider block whitespace-nowrap">Completed Checks</span>

                    <p className="text-xs font-bold text-foreground mt-0.5 break-words">{kpiCheckpoints}</p>

                  </div>

                  <div className="relative h-9 w-9 flex items-center justify-center shrink-0">

                    <svg className="h-full w-full transform -rotate-90">

                      <circle cx="18" cy="18" r="14" stroke="currentColor" strokeWidth="3" className="text-muted/20" fill="transparent" />

                      <circle cx="18" cy="18" r="14" stroke="currentColor" strokeWidth="3" className="text-status-active" fill="transparent"

                        strokeDasharray={2 * Math.PI * 14}

                        strokeDashoffset={(2 * Math.PI * 14) * (1 - kpiCompletionPct / 100)}

                      />

                    </svg>

                    <span className="absolute text-[8px] font-bold text-foreground">{kpiCompletionPct}%</span>

                  </div>

                </CardContent>

              </Card>

            </div>

          </div>







          {/* Checkpoint Presentation (Sequence View) */}

          <div className="space-y-6">

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-4 rounded-xl border">

              <div className="relative flex-1 w-full max-w-md">

                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />

                <Input

                  placeholder="Search checkpoints or checklists..."

                  className="pl-9 bg-muted/30 border-border"

                  value={searchQuery}

                  onChange={(e) => setSearchQuery(e.target.value)}

                />

              </div>

              <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground bg-muted/50 border px-3 py-2 rounded-lg">

                <ListTodo className="h-4 w-4" /> {filteredCheckpoints.length} Sequence Locations

              </div>

            </div>



            {/* Tour Route Timeline */}

            {filteredCheckpoints.length === 0 ? (

              <Card className="p-8 text-center text-muted-foreground">

                {TOUR_CHECKPOINTS.length === 0

                  ? "No checkpoint data found for this tour."

                  : "No checkpoints match the search criteria."}

              </Card>

            ) : (

              <div className="relative" style={{ paddingLeft: "60px" }}>

                <div className="space-y-6">

                  {filteredCheckpoints.map((cp, index) => {

                    const isCompleted = cp.scanned;

                    const circleColor = isCompleted ? "#22C55E" : "#d1d5db";

                    const textColor = isCompleted ? "#ffffff" : "#374151";

                    const glowStyle = isCompleted

                      ? { boxShadow: "0 0 0 3px rgba(34,197,94,0.12), 0 0 8px rgba(34,197,94,0.18)" }

                      : {};



                    const isFirst = index === 0;

                    const isLast = index === filteredCheckpoints.length - 1;

                    const showLine = filteredCheckpoints.length > 1;



                    // Circle positioning style

                    const circleStyle: React.CSSProperties = {

                      position: "absolute",

                      left: "-45px",

                      width: "30px",

                      height: "30px",

                      borderRadius: "50%",

                      backgroundColor: circleColor,

                      color: textColor,

                      display: "flex",

                      alignItems: "center",

                      justifyContent: "center",

                      fontWeight: 700,

                      fontSize: "12px",

                      zIndex: 10,

                      ...glowStyle,

                      transition: "box-shadow 0.3s ease",

                    };



                    if (isFirst) {

                      circleStyle.top = "14px";

                    } else if (isLast) {

                      if (cp.checklistCompleted && cp.answers && cp.answers.length > 0) {

                        circleStyle.bottom = "24px";

                      } else {

                        circleStyle.top = "14px";

                      }

                    } else {

                      circleStyle.top = "50%";

                      circleStyle.transform = "translateY(-50%)";

                    }



                    // Line segment positioning style

                    const lineStyle: React.CSSProperties = {

                      position: "absolute",

                      left: "-31px",

                      width: "2px",

                      backgroundColor: "#22C55E",

                      zIndex: 0,

                    };



                    if (isFirst) {

                      lineStyle.top = "29px";

                      lineStyle.bottom = "-24px"; // reaches top of next row (space-y-6 adds 24px margin)

                    } else if (isLast) {

                      lineStyle.top = "0px";

                      if (cp.checklistCompleted && cp.answers && cp.answers.length > 0) {

                        lineStyle.bottom = "39px"; // center of last circle (24px + 15px = 39px from bottom)

                      } else {

                        lineStyle.height = "29px"; // center of last circle (14px + 15px = 29px from top)

                      }

                    } else {

                      lineStyle.top = "0px";

                      lineStyle.bottom = "-24px";

                    }



                    return (

                      <div key={cp.seq} className="relative">

                        {showLine && <div style={lineStyle} />}

                        {/* Numbered circle */}

                        <div style={circleStyle}>

                          {cp.seq}

                        </div>



                        <Card className="border-border bg-card shadow-sm hover:border-primary/20 transition-all duration-200">

                          <CardHeader className="pb-3 border-b bg-muted/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">

                            <div className="flex items-center gap-3">

                              <div>

                                <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2 flex-wrap">

                                  <span>{cp.name}</span>

                                  {cp.scanned && cp.scannedByName && (

                                    <span className="text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">

                                      Scanned by: {cp.scannedByName} {cp.scannedByCode ? `(${cp.scannedByCode})` : ""}

                                    </span>

                                  )}

                                </CardTitle>

                                <span className="text-[10px] text-muted-foreground font-mono">GPS Coordinates: {cp.coordinates}</span>

                              </div>

                            </div>



                            <div className="text-right flex flex-col items-end justify-center">

                              <span className="text-muted-foreground text-[9px] font-bold uppercase">Scan Timestamp</span>

                              <span className="font-bold text-foreground text-xs">{cp.scanTime}</span>

                              {cp.scanned && (

                                <span className="text-status-active font-bold text-[10px] uppercase tracking-wider mt-1 flex items-center gap-1">

                                  <span className="h-1.5 w-1.5 rounded-full bg-status-active animate-pulse shrink-0" />

                                  GPS: {cp.gpsStatus} ({cp.gpsRange})

                                </span>

                              )}

                              {!cp.scanned && (

                                <span className="text-status-critical font-bold text-[10px] uppercase tracking-wider mt-1 flex items-center gap-1">

                                  <span className="h-1.5 w-1.5 rounded-full bg-status-critical shrink-0" />

                                  MISSED

                                </span>

                              )}

                            </div>

                          </CardHeader>



                          <CardContent className="p-4 space-y-4">

                            {cp.checklistTitle ? (

                              <div className="space-y-3">

                                <div className="flex justify-between items-center border-b pb-2">

                                  <span className="text-xs font-black text-foreground uppercase tracking-wide flex items-center gap-1">

                                    <CheckCircle2 className="h-4 w-4 text-status-active" /> {cp.checklistTitle}

                                  </span>

                                  <span className={`font-bold text-[10px] uppercase tracking-wider ${cp.checklistCompleted ? "text-status-active" : "text-amber-500"}`}>

                                    {cp.checklistCompleted ? "VERIFIED" : "PENDING"}

                                  </span>

                                </div>



                                {cp.checklistCompleted && cp.answers && (

                                  <div className="space-y-1">

                                    {cp.answers.map((ans, idx) => (

                                      <div key={idx} className="py-3 border-b last:border-b-0 border-border/50 space-y-2">

                                        <div className="flex items-start justify-between gap-4 text-xs font-semibold">

                                          <span>{idx + 1}. {ans.question}</span>

                                          {getResponseBadge(ans.response)}

                                        </div>



                                        {ans.comment && (

                                          <div className="text-[11px] bg-muted/40 p-2.5 rounded-lg border border-border/50 leading-relaxed">

                                            <span className="font-bold text-muted-foreground block text-[9px] uppercase tracking-wider mb-0.5">Guard Comment</span>

                                            <p className="text-foreground/95 font-medium">{ans.comment}</p>

                                          </div>

                                        )}



                                        {(ans.photoUrl || (ans.photoUrls && ans.photoUrls.length > 0)) && (

                                          <div className="pt-2.5 space-y-2">

                                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-wider block">Media Evidence Attachments</span>

                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">

                                              {(() => {

                                                const urls = ans.photoUrls && ans.photoUrls.length > 0 ? ans.photoUrls : [ans.photoUrl!];

                                                return urls.map((url, uIdx) => {

                                                  const absUrl = getAbsoluteUrl(url);

                                                  const ext = (url.split("?")[0].split(".").pop() || "jpg").toLowerCase();

                                                  const isVideo = ["mp4", "mov", "avi", "mkv", "3gp", "webm", "m4v"].includes(ext);



                                                  return (

                                                    <div key={uIdx} className="space-y-1.5">

                                                      <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-900 aspect-video relative group transition-all duration-200 flex items-center justify-center">

                                                        {isVideo ? (

                                                          <div className="relative w-full h-full flex items-center justify-center cursor-pointer" onClick={() => setZoomVideo(absUrl)}>

                                                            <video src={absUrl} className="w-full h-full object-cover" muted />

                                                            <div className="absolute inset-0 bg-black/20 flex items-center justify-center group-hover:bg-black/35 transition duration-200">

                                                              <div className="h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-slate-800 shadow-md group-hover:scale-105 transition duration-200">

                                                                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current ml-0.5">

                                                                  <path d="M8 5v14l11-7z" />

                                                                </svg>

                                                              </div>

                                                            </div>

                                                            <span className="absolute bottom-1 right-1 bg-black/60 text-white font-mono text-[8px] px-1 py-0.5 rounded">

                                                              Video

                                                            </span>

                                                          </div>

                                                        ) : (

                                                          <div className="relative w-full h-full cursor-zoom-in" onClick={() => setZoomImage(absUrl)}>

                                                            <img src={absUrl} alt="evidence" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />

                                                            <div className="absolute inset-0 bg-black/5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">

                                                              <Eye className="h-4 w-4 text-white" />

                                                            </div>

                                                          </div>

                                                        )}

                                                      </div>

                                                      <div className="text-[9px] text-muted-foreground leading-tight px-0.5">

                                                        <p className="font-semibold text-slate-700 truncate" title={getCheckpointEvidenceNames(cp.name, ans.question, urls)[uIdx] || `Evidence_${uIdx + 1}`}>

                                                          {getCheckpointEvidenceNames(cp.name, ans.question, urls)[uIdx] || `Evidence_${uIdx + 1}`}

                                                        </p>

                                                      </div>

                                                    </div>

                                                  );

                                                });

                                              })()}

                                            </div>

                                          </div>

                                        )}

                                      </div>

                                    ))}

                                  </div>

                                )}

                              </div>

                            ) : (

                              <div className="text-xs text-muted-foreground italic flex items-center gap-1.5 py-1">

                                <Info className="h-4 w-4 text-status-info" /> Standard tour sequence checkpoint scan. No checklist answers required.

                              </div>

                            )}

                          </CardContent>

                        </Card>

                      </div>

                    );

                  })}

                </div>

              </div>

            )}

          </div>



          {/* Tour Completion Notes */}
          <div className="space-y-4 pt-4">
            <h3 className="text-lg font-semibold text-foreground">Officer Tour Notes</h3>
            <Card className="border-border bg-card shadow-sm">
              <CardHeader className="pb-3 border-b bg-muted/20 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-bold flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-primary" /> Completion Notes &amp; Summary
                </CardTitle>
                <Badge variant="outline" className="text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 border-emerald-300">Verified</Badge>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                <p className="text-sm text-foreground italic">
                  {tourDetail?.summary_notes || `Tour completed by ${tourDetail?.guard_name || 'Field Officer'} (${tourDetail?.guard_emp_code || 'EMP'}) at ${tourDetail?.site_name || 'Site'}. All ${tourDetail?.scanned_count || 0}/${tourDetail?.total_checkpoints || 0} checkpoints scanned and verified.`}
                </p>
                <div className="flex items-center gap-1 text-xs text-muted-foreground font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 text-status-active" /> All inspection checkpoints sequence validated.
                </div>
              </CardContent>
            </Card>
          </div>

        </div>



        {/* STATIC PRINT-ONLY PDF VIEW */}

        <div className="hidden print:block space-y-6 text-black bg-white p-4 leading-relaxed">

          <style dangerouslySetInnerHTML={{

            __html: `

              @media print {

                @page {

                  size: A4;

                  margin: 0mm !important;

                }

                body {

                  margin: 1.5cm !important;

                }

                body, html, #root, .app-layout, main, .space-y-8, .pb-16 {

                  padding: 0 !important;

                  background-color: white !important;

                  background: white !important;

                  color: black !important;

                  overflow: visible !important;

                  -webkit-print-color-adjust: exact !important;

                  print-color-adjust: exact !important;

                }

                html, body, #root, .app-layout, main, div, section, aside {

                  overflow: visible !important;

                  height: auto !important;

                  max-height: none !important;

                  scrollbar-width: none !important;

                }

                ::-webkit-scrollbar {

                  display: none !important;

                }

                .page-break-inside-avoid {

                  page-break-inside: avoid !important;

                  break-inside: avoid !important;

                }

                .page-break-before-always {

                  page-break-before: always !important;

                  break-before: page !important;

                }

              }

            `}} />







          {/* PDF Header with Brand Logo */}

          <div className="border-b-2 border-[#0B5C95] pb-3.5 space-y-3.5">

            <div className="flex items-center gap-2.5">

              {tourDetail?.company_short_name === "EISPL" ? (

                <img src="/eagle_logo.png" alt="Eagle Industrial Services Pvt. Ltd." className="h-10 w-auto object-contain" />

              ) : (

                <UniqueDeltaLogo className="h-10 w-auto" hideText={true} />

              )}

              <span className="text-sm font-bold text-slate-900 tracking-wide">

                {tourDetail?.company_name || "Unique Delta Force Security Pvt. Ltd."}

              </span>

            </div>



            <div className="flex justify-between items-end">

              <div className="space-y-1">

                <h1 className="text-xl font-extrabold text-[#0B5C95] tracking-tight uppercase leading-none">

                  Tour Detail Report

                </h1>

              </div>

              <div className="text-left font-mono text-[10px] font-bold text-slate-800 uppercase space-y-0.5">

                <div>REPORT ID : {kpiReportId}</div>

                <div>DATE      : {formatDateTime(tourDetail?.end_time ?? null)}  {currentPrintTime}</div>

              </div>

            </div>

          </div>



          {/* 1. Executive Summary Table */}

          <div className="space-y-2">

            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b pb-1">1. Executive Summary</h2>

            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 border rounded-xl page-break-inside-avoid">

              <div>

                <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Route / Site Name</span>

                <p className="text-xs font-semibold text-slate-900 mt-0.5">{kpiSite}</p>

              </div>

              <div>

                <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Client</span>

                <p className="text-xs font-semibold text-slate-900 mt-0.5">{tourDetail?.client_name}</p>

              </div>

              <div>

                <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Shift Schedule &amp; Time</span>

                <p className="text-xs font-semibold text-slate-900 mt-0.5">{formatDateTime(tourDetail?.start_time ?? null)} - {formatDateTime(tourDetail?.end_time ?? null)} ({tourDetail?.duration_mins ?? "-"} Mins)</p>

              </div>

              <div>

                <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Checkpoint Coverage</span>

                <p className="text-xs font-bold text-emerald-700 mt-0.5">{tourDetail?.scanned_count} / {tourDetail?.total_checkpoints} Checked ({tourDetail?.completion_pct}%)</p>

              </div>

            </div>

          </div>





          {/* Checkpoint Sequence & Expanded Answers (Inline in PDF) */}

          <div className="space-y-4">

            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b pb-1">2. Checkpoint Sequence Logs</h2>



            <div className="space-y-5">

              {TOUR_CHECKPOINTS.map((cp) => (

                <div key={cp.seq} className="border rounded-xl overflow-hidden bg-white shadow-sm page-break-inside-avoid">

                  {/* Checkpoint row header */}

                  <div className="bg-slate-50 border-b px-4 py-2 flex justify-between items-center text-xs font-semibold text-slate-700">

                    <div className="flex items-center gap-2">

                      <span className="h-5 w-5 rounded-full border border-[#0B5C95] text-[#0B5C95] flex items-center justify-center text-[10px] font-bold">{cp.seq}</span>

                      <span className="text-[#0B5C95] font-bold">

                        {cp.name}

                        {cp.scanned && cp.scannedByName && (

                          <span className="text-slate-500 font-medium text-[11px] ml-3 italic">

                            &bull; Scanned by: {cp.scannedByName} {cp.scannedByCode ? `(${cp.scannedByCode})` : ""}

                          </span>

                        )}

                      </span>

                    </div>

                    <div className="text-right">

                      <span className="text-slate-500 font-normal text-[9px] block font-mono">{cp.coordinates}</span>

                      <span className={`text-[9px] uppercase font-bold ${cp.scanned ? "text-emerald-700" : "text-red-700"}`}>

                        {cp.scanned ? `GPS: ${cp.gpsStatus}` : "MISSED"}

                      </span>

                    </div>

                  </div>



                  <div className="p-4 space-y-3">

                    <div className="flex justify-between items-center text-xs">

                      <span className="text-slate-500">Scan Time: <span className="font-semibold text-slate-800">{cp.scanTime}</span></span>

                    </div>



                    {/* Inline Expanded Checklist Answers */}

                    {cp.checklistCompleted && cp.answers && (

                      <div className="mt-3 border-t pt-3 space-y-3">

                        <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-widest mb-1.5">Checklist Responses:</p>



                        <div className="space-y-2.5 divide-y divide-slate-100">

                          {cp.answers.map((ans, idx) => (

                            <div key={idx} className="pt-2.5 first:pt-0 text-xs">

                              <div className="flex justify-between items-center">

                                <span className="text-slate-700 font-normal">Q: {ans.question}</span>

                                <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${ans.response === "Yes" ? "bg-emerald-50 text-emerald-700" :

                                  ans.response === "No" ? "bg-red-50 text-red-700" :

                                    "bg-slate-100 text-slate-500"

                                  }`}>

                                  {ans.response === "Yes" ? "YES" : ans.response === "No" ? "NO" : "N/A"}

                                </span>

                              </div>

                              {ans.comment && (

                                <p className="text-[11px] text-slate-500 mt-1 italic pl-2 border-l-2 border-slate-300 font-normal">

                                  Remark: {ans.comment}

                                </p>

                              )}

                              {(() => {

                                const urls = ans.photoUrls && ans.photoUrls.length > 0 ? ans.photoUrls : (ans.photoUrl ? [ans.photoUrl] : []);

                                if (urls.length === 0) return null;

                                const filenames = getCheckpointEvidenceNames(cp.name, ans.question, urls);

                                return filenames.map((fname, fIdx) => (

                                  <div key={fIdx} className="mt-2 text-xs font-semibold text-slate-750 flex items-center gap-1.5 pl-4">

                                    <span className="text-[#0B5C95] font-black">&bull;</span>

                                    <span className="font-mono text-slate-800">{fname}</span>

                                  </div>

                                ));

                              })()}

                            </div>

                          ))}

                        </div>

                      </div>

                    )}

                  </div>

                </div>

              ))}

            </div>

          </div>



          {/* Auditor Remarks Section for PDF */}

          <div className="border-t pt-4 page-break-inside-avoid mt-6">

            <div className="space-y-2">

              <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">

                Auditor Verification &amp; Remarks

              </span>

              <div className="border rounded-xl p-3 bg-slate-50 text-xs text-slate-700 min-h-[80px] leading-relaxed">

                <div className="flex justify-between items-center mb-2.5 border-b pb-1.5 border-slate-200/80">

                  <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">COMMAND CENTER AUDIT</span>

                  <div className="border rounded border-dashed border-emerald-400 bg-emerald-50 px-2 py-0.5 text-[8px] text-emerald-700 font-bold tracking-wider uppercase shrink-0">

                    APPROVED

                  </div>

                </div>

                <p className="italic">"{remarks}"</p>

              </div>

            </div>

          </div>



        </div>



        {/* Zoom Lightbox */}

        <Dialog open={!!zoomImage} onOpenChange={() => setZoomImage(null)}>

          <DialogContent className="max-w-[90vw] max-h-[90vh] p-1 border-none bg-black/95">

            {zoomImage && (

              <div className="relative w-full h-full flex items-center justify-center">

                <img src={zoomImage} alt="magnified evidence" className="max-w-full max-h-[85vh] object-contain rounded" />

              </div>

            )}

          </DialogContent>

        </Dialog>



        {/* Video Lightbox */}

        <Dialog open={!!zoomVideo} onOpenChange={() => setZoomVideo(null)}>

          <DialogContent className="max-w-[90vw] max-h-[90vh] p-1 border-none bg-black/95">

            {zoomVideo && (

              <div className="relative w-full h-full flex items-center justify-center p-2">

                <video src={zoomVideo} className="max-w-full max-h-[80vh] object-contain rounded" controls autoPlay />

              </div>

            )}

          </DialogContent>

        </Dialog>

      </div>

    );

  }



  // -- LEVEL 2: Site Tour History -------------------------------------------

  if (siteId) {

    return (

      <>

        <div className="space-y-6 pb-16 print:hidden">

          {/* Breadcrumb Navigation */}

          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold">

            <button

              onClick={() => navigate("/patrol-reports")}

              className="hover:text-primary transition-colors flex items-center gap-1"

            >

              <Building2 className="h-3.5 w-3.5" /> Reports

            </button>

            <ChevronRight className="h-3.5 w-3.5" />

            <span className="text-foreground font-bold">{resolvedSiteName}</span>

          </nav>



          {/* Header */}

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6 bg-card p-6 rounded-2xl shadow-sm">

            <div className="space-y-3">

              <Button

                className="h-9 px-4 text-xs font-semibold gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center self-start"

                onClick={() => navigate("/patrol-reports")}

              >

                <ArrowLeft className="h-3.5 w-3.5" /> Back to Sites

              </Button>

              <div className="flex items-center gap-2">

                <ClipboardList className="h-5 w-5 text-primary" />

                <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2 flex-wrap">
                  <span>Tour Report</span>
                  <span className="text-muted-foreground/50 font-light text-xl">|</span>
                  <span className="text-primary">{resolvedSiteName}</span>
                </h1>

              </div>

              <p className="text-sm text-muted-foreground">

                Showing completed tours for {resolvedSiteName} ({clientName}).

              </p>

            </div>

            <Button

              variant="outline"

              size="sm"

              className="h-9 px-4 font-semibold text-sm border-border hover:bg-muted"

              onClick={fetchData}

              disabled={loadingList}

            >

              <RefreshCw className={`mr-2 h-4 w-4 text-muted-foreground ${loadingList ? "animate-spin" : ""}`} />

              Refresh

            </Button>

          </div>



          {/* Search & Date Filter */}

          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">

            <div className="relative w-full max-w-md">

              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />

              <Input

                placeholder="Search by guard or employee ID..."

                className="pl-9 bg-muted/30 border-border"

                value={listSearch}

                onChange={(e) => setListSearch(e.target.value)}

              />

            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">

              <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">Filter by Period:</span>

              <select

                value={dateFilter}

                onChange={(e) => setDateFilter(e.target.value)}

                className="h-9 rounded-md border border-input bg-card px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-sm cursor-pointer"

              >

                <option value="today">Today</option>

                <option value="yesterday">Yesterday</option>

                <option value="weekly">Weekly</option>

                <option value="all">All Dates</option>

                <option value="custom">Custom Range</option>

              </select>

              {dateFilter === "custom" && (

                <div className="flex items-center gap-2">

                  <input

                    type="date"

                    value={customFrom}

                    onChange={(e) => setCustomFrom(e.target.value)}

                    className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-sm cursor-pointer dark:[color-scheme:dark]"

                  />

                  <span className="text-[10px] font-bold text-muted-foreground uppercase">to</span>

                  <input

                    type="date"

                    value={customTo}

                    onChange={(e) => setCustomTo(e.target.value)}

                    className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-sm cursor-pointer dark:[color-scheme:dark]"

                  />

                </div>

              )}

            </div>

          </div>



          {/* Bulk Actions Toolbar */}

          <div className="flex flex-col sm:flex-row items-center justify-between bg-blue-500/5 dark:bg-blue-500/10 border border-blue-500/20 p-4 rounded-xl shadow-sm gap-4 mb-4">

            <div className="flex items-center gap-3">

              <span className="text-sm font-bold text-blue-600 dark:text-blue-400">

                {selectedShiftIds.length} Report(s) Selected

              </span>

              {selectedShiftIds.length > 0 && (

                <Button

                  variant="ghost"

                  size="sm"

                  className="h-7 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted"

                  onClick={() => setSelectedShiftIds([])}

                >

                  Clear Selection

                </Button>

              )}

            </div>

            <div className="flex flex-wrap items-center gap-2">

              <Button

                variant="outline"

                size="sm"

                disabled={bulkExporting}

                className="h-8 text-xs font-bold gap-1.5 bg-background border-border hover:bg-muted text-foreground"

                onClick={() => {

                  if (selectedShiftIds.length === 0) {

                    setShowSelectionAlert(true);

                  } else {

                    handleBulkExportPDF();

                  }

                }}

              >

                {bulkExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5 text-red-500" />}

                Bulk PDF

              </Button>

              <Button

                variant="outline"

                size="sm"

                disabled={bulkExporting}

                className="h-8 text-xs font-bold gap-1.5 bg-background border-border hover:bg-muted text-foreground"

                onClick={() => {

                  if (selectedShiftIds.length === 0) {

                    setShowSelectionAlert(true);

                  } else {

                    handleBulkExportExcel();

                  }

                }}

              >

                {bulkExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 text-emerald-600" />}

                Bulk Excel

              </Button>

              <Button

                variant="outline"

                size="sm"

                disabled={bulkExporting}

                className="h-8 text-xs font-bold gap-1.5 bg-background border-border hover:bg-muted text-foreground"

                onClick={() => {

                  if (selectedShiftIds.length === 0) {

                    setShowSelectionAlert(true);

                  } else {

                    handleBulkExportMedia();

                  }

                }}

              >

                {bulkExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 text-blue-500" />}

                Bulk Media ZIP

              </Button>

            </div>

          </div>



          {/* Tours Table */}

          {loadingList ? (

            <Card className="p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">

              <Loader2 className="h-8 w-8 animate-spin text-primary" />

              <p className="text-sm font-medium">Loading completed tours...</p>

            </Card>

          ) : filteredSiteTours.length === 0 ? (

            <Card className="p-12 flex flex-col items-center justify-center gap-4 text-center">

              <ClipboardList className="h-10 w-10 text-muted-foreground/50" />

              <div>

                <p className="font-semibold text-foreground">No completed tours found for this site</p>

                <p className="text-sm text-muted-foreground mt-1">

                  Tours appear here once a guard ends their shift on the mobile app.

                </p>

              </div>

              <Button variant="outline" size="sm" onClick={fetchData}>

                <RefreshCw className="mr-2 h-3.5 w-3.5" /> Refresh

              </Button>

            </Card>

          ) : (

            <Card className="border-border shadow-sm overflow-hidden">

              <Table>

                <TableHeader>

                  <TableRow className="bg-muted/30">

                    <TableHead className="w-[5%] text-center">

                      <input

                        type="checkbox"

                        checked={

                          filteredSiteTours.length > 0 &&

                          filteredSiteTours.every((t) => selectedShiftIds.includes(t.shift_id))

                        }

                        onChange={(e) => {

                          if (e.target.checked) {

                            setSelectedShiftIds(filteredSiteTours.map((t) => t.shift_id));

                          } else {

                            setSelectedShiftIds([]);

                          }

                        }}

                        className="h-4 w-4 rounded border-gray-300 text-primary cursor-pointer"

                      />

                    </TableHead>

                    <TableHead className="w-[19%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Started By</TableHead>

                    <TableHead className="w-[19%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Ended By</TableHead>

                    <TableHead className="w-[12%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Date</TableHead>

                    <TableHead className="w-[12%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">Time</TableHead>

                    <TableHead className="w-[14%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground text-center whitespace-nowrap">Checkpoints</TableHead>

                    <TableHead className="w-[12%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground text-center whitespace-nowrap">Duration</TableHead>

                    <TableHead className="w-[12%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground text-center whitespace-nowrap">Status</TableHead>

                  </TableRow>

                </TableHeader>

                <TableBody>

                  {paginatedSiteTours.map((tour) => {

                    const { date, time } = splitDateTime(tour.start_time);

                    return (

                      <TableRow

                        key={tour.shift_id}

                        className="hover:bg-blue-50/70 dark:hover:bg-blue-950/30 transition-all duration-200 cursor-pointer"

                        onClick={() => navigate(`/patrol-reports/site/${currentSite ? currentSite.id : encodeURIComponent(tour.site_name)}/tour/${tour.shift_id}`)}

                      >

                        <TableCell className="w-[5%] text-center" onClick={(e) => e.stopPropagation()}>

                          <input

                            type="checkbox"

                            checked={selectedShiftIds.includes(tour.shift_id)}

                            onChange={(e) => {

                              if (e.target.checked) {

                                setSelectedShiftIds((prev) => [...prev, tour.shift_id]);

                              } else {

                                setSelectedShiftIds((prev) => prev.filter((id) => id !== tour.shift_id));

                              }

                            }}

                            className="h-4 w-4 rounded border-gray-300 text-primary cursor-pointer"

                          />

                        </TableCell>

                        <TableCell className="text-xs text-foreground whitespace-nowrap">

                          <span className="font-bold">{tour.started_by_name ?? tour.guard_name}</span>

                          <span className="text-muted-foreground font-mono text-[10px] ml-1.5">({tour.started_by_code ?? tour.guard_emp_code})</span>

                        </TableCell>

                        <TableCell className="text-xs text-foreground whitespace-nowrap">

                          <span className="font-bold">{tour.ended_by_name ?? tour.guard_name ?? "-"}</span>

                          {(tour.ended_by_code ?? tour.guard_emp_code) && (

                            <span className="text-muted-foreground font-mono text-[10px] ml-1.5">({tour.ended_by_code ?? tour.guard_emp_code})</span>

                          )}

                        </TableCell>

                        <TableCell className="text-xs font-mono text-foreground whitespace-nowrap">

                          {date}

                        </TableCell>

                        <TableCell className="text-xs font-mono text-foreground whitespace-nowrap">

                          {time}

                        </TableCell>

                        <TableCell className="text-center">

                          <span className={`text-xs font-bold ${tour.scan_count === tour.total_checkpoints ? "text-status-active" : "text-amber-500"}`}>

                            {tour.scan_count} / {tour.total_checkpoints}

                          </span>

                        </TableCell>

                        <TableCell className="text-center text-xs text-muted-foreground font-mono">

                          {tour.duration_mins != null ? `${tour.duration_mins} min` : "-"}

                        </TableCell>

                        <TableCell className="text-center">

                          <Badge className={

                            (tour.status || "").toUpperCase() === "COMPLETED"

                              ? "bg-status-active/10 text-status-active border-status-active/20 font-bold text-[10px] uppercase"

                              : "bg-amber-500/10 text-amber-500 border-amber-500/20 font-bold text-[10px] uppercase"

                          }>

                            {tour.status || "Completed"}

                          </Badge>

                        </TableCell>

                      </TableRow>

                    );

                  })}

                </TableBody>

              </Table>

              {/* Standard Pagination Component */}

              <StandardPagination

                currentPage={toursCurrentPage}

                totalPages={totalToursPages}

                totalRecords={filteredSiteTours.length}

                pageSize={toursPageSize}

                onPageChange={(p) => setToursCurrentPage(p)}

                onPageSizeChange={(newSize) => {

                  setToursPageSize(newSize);

                  setToursCurrentPage(1);

                }}

                pageSizeOptions={[10, 25, 50, 100]}

                unit="tours"

              />

            </Card>

          )}

        </div>

        {/* Bulk Print View */}

        <div id="bulk-print-pdf-container" className="hidden print:block space-y-8 bg-white text-black p-4">

          <style dangerouslySetInnerHTML={{

            __html: `

              @media print {

                @page {

                  size: A4;

                  margin: 0mm !important;

                }

                body {

                  margin: 1.5cm !important;

                }

                body, html, #root, .app-layout, main, .space-y-8, .pb-16 {

                  padding: 0 !important;

                  background-color: white !important;

                  background: white !important;

                  color: black !important;

                  overflow: visible !important;

                  -webkit-print-color-adjust: exact !important;

                  print-color-adjust: exact !important;

                }

                html, body, #root, .app-layout, main, div, section, aside {

                  overflow: visible !important;

                  height: auto !important;

                  max-height: none !important;

                  scrollbar-width: none !important;

                }

                ::-webkit-scrollbar {

                  display: none !important;

                }

                .page-break-inside-avoid {

                  page-break-inside: avoid !important;

                  break-inside: avoid !important;

                }

                .page-break-before-always {

                  page-break-before: always !important;

                  break-before: page !important;

                }

              }

            `}} />



          {bulkToursDetails.map((detail, idx) => {

            const bulkKpiReportId = getFormattedReportId(detail, "TR");

            const bulkKpiGeneratedAt = formatDateTime(detail.end_time);

            const bulkCheckpoints = mapApiCheckpoints(detail.checkpoints);

            const bulkRemarks = `Tour completed by ${detail.guard_name} at ${detail.site_name}. All ${detail.scanned_count}/${detail.total_checkpoints} checkpoint(s) scanned.`;

            const currentPrintTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });



            return (

              <div key={detail.shift_id} className={idx > 0 ? "page-break-before-always space-y-6 bg-white text-black p-4 leading-relaxed" : "space-y-6 bg-white text-black p-4 leading-relaxed"}>





                {/* PDF Header with Brand Logo */}

                <div className="border-b-2 border-[#0B5C95] pb-3.5 space-y-3.5">

                  <div className="flex items-center gap-2.5">

                    {detail.company_short_name === "EISPL" ? (

                      <img src="/eagle_logo.png" alt="Eagle Industrial Services Pvt. Ltd." className="h-10 w-auto object-contain" />

                    ) : (

                      <UniqueDeltaLogo className="h-10 w-auto" hideText={true} />

                    )}

                    <span className="text-sm font-bold text-slate-900 tracking-wide">

                      {detail.company_name || "Unique Delta Force Security Pvt. Ltd."}

                    </span>

                  </div>



                  <div className="flex justify-between items-end">

                    <div className="space-y-1">

                      <h1 className="text-xl font-extrabold text-[#0B5C95] tracking-tight uppercase leading-none">

                        Tour Detail Report

                      </h1>

                    </div>

                    <div className="text-left font-mono text-[10px] font-bold text-slate-800 uppercase space-y-0.5">

                      <div>REPORT ID : {bulkKpiReportId}</div>

                      <div>DATE      : {formatDateTime(detail.end_time)}  {currentPrintTime}</div>

                    </div>

                  </div>

                </div>



                {/* 1. Executive Summary Table */}

                <div className="space-y-2">

                  <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b pb-1">1. Executive Summary</h2>

                  <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 border rounded-xl page-break-inside-avoid">

                    <div>

                      <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Route / Site Name</span>

                      <p className="text-xs font-semibold text-slate-900 mt-0.5">{detail.site_name}</p>

                    </div>

                    <div>

                      <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Client</span>

                      <p className="text-xs font-semibold text-slate-900 mt-0.5">{detail.client_name}</p>

                    </div>

                    <div>

                      <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Shift Schedule &amp; Time</span>

                      <p className="text-xs font-semibold text-slate-900 mt-0.5">{formatDateTime(detail.start_time)} - {formatDateTime(detail.end_time)} ({detail.duration_mins ?? "-"} Mins)</p>

                    </div>

                    <div>

                      <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">Checkpoint Coverage</span>

                      <p className="text-xs font-bold text-emerald-700 mt-0.5">{detail.scanned_count} / {detail.total_checkpoints} Checked ({detail.completion_pct}%)</p>

                    </div>

                  </div>

                </div>





                {/* 2. Checkpoint Sequence Logs */}

                <div className="space-y-4">

                  <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b pb-1">2. Checkpoint Sequence Logs</h2>

                  <div className="space-y-5">

                    {bulkCheckpoints.map((cp) => (

                      <div key={cp.seq} className="border rounded-xl overflow-hidden bg-white shadow-sm page-break-inside-avoid">

                        {/* Checkpoint row header */}

                        <div className="bg-slate-50 border-b px-4 py-2 flex justify-between items-center text-xs font-semibold text-slate-700">

                          <div className="flex items-center gap-2">

                            <span className="h-5 w-5 rounded-full border border-[#0B5C95] text-[#0B5C95] flex items-center justify-center text-[10px] font-bold">{cp.seq}</span>

                            <span className="text-[#0B5C95] font-bold">

                              {cp.name}

                              {cp.scanned && cp.scannedByName && (

                                <span className="text-slate-500 font-medium text-[11px] ml-3 italic">

                                  &bull; Scanned by: {cp.scannedByName} {cp.scannedByCode ? `(${cp.scannedByCode})` : ""}

                                </span>

                              )}

                            </span>

                          </div>

                          <div className="text-right">

                            <span className="text-slate-500 font-normal text-[9px] block font-mono">{cp.coordinates}</span>

                            <span className={`text-[9px] uppercase font-bold ${cp.scanned ? "text-emerald-700" : "text-red-700"}`}>

                              {cp.scanned ? `GPS: ${cp.gpsStatus}` : "MISSED"}

                            </span>

                          </div>

                        </div>



                        <div className="p-4 space-y-3">

                          <div className="flex justify-between items-center text-xs">

                            <span className="text-slate-500">Scan Time: <span className="font-semibold text-slate-800">{cp.scanTime}</span></span>

                          </div>



                          {/* Inline Expanded Checklist Answers */}

                          {cp.checklistCompleted && cp.answers && (

                            <div className="mt-3 border-t pt-3 space-y-3">

                              <p className="text-[9px] font-semibold text-slate-500 uppercase tracking-widest mb-1.5">Checklist Responses:</p>



                              <div className="space-y-2.5 divide-y divide-slate-100">

                                {cp.answers.map((ans, idx) => (

                                  <div key={idx} className="pt-2.5 first:pt-0 text-xs">

                                    <div className="flex justify-between items-center">

                                      <span className="text-slate-700 font-normal">Q: {ans.question}</span>

                                      <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${ans.response === "Yes" ? "bg-emerald-50 text-emerald-700" :

                                        ans.response === "No" ? "bg-red-50 text-red-700" :

                                          "bg-slate-100 text-slate-500"

                                        }`}>

                                        {ans.response === "Yes" ? "YES" : ans.response === "No" ? "NO" : "N/A"}

                                      </span>

                                    </div>

                                    {ans.comment && (

                                      <p className="text-[11px] text-slate-500 mt-1 italic pl-2 border-l-2 border-slate-300 font-normal">

                                        Remark: {ans.comment}

                                      </p>

                                    )}

                                    {(() => {

                                      const urls = ans.photoUrls && ans.photoUrls.length > 0 ? ans.photoUrls : (ans.photoUrl ? [ans.photoUrl] : []);

                                      if (urls.length === 0) return null;

                                      const filenames = getCheckpointEvidenceNames(cp.name, ans.question, urls);

                                      return filenames.map((fname, fIdx) => (

                                        <div key={fIdx} className="mt-2 text-xs font-semibold text-slate-750 flex items-center gap-1.5 pl-4">

                                          <span className="text-[#0B5C95] font-black">&bull;</span>

                                          <span className="font-mono text-slate-800">{fname}</span>

                                        </div>

                                      ));

                                    })()}

                                  </div>

                                ))}

                              </div>

                            </div>

                          )}

                        </div>

                      </div>

                    ))}

                  </div>

                </div>



                {/* Auditor Remarks Section for PDF */}

                <div className="border-t pt-4 page-break-inside-avoid mt-6">

                  <div className="space-y-2">

                    <span className="text-[9px] font-semibold text-slate-500 uppercase block tracking-wider">

                      Auditor Verification &amp; Remarks

                    </span>

                    <div className="border rounded-xl p-3 bg-slate-50 text-xs text-slate-700 min-h-[80px] leading-relaxed">

                      <div className="flex justify-between items-center mb-2.5 border-b pb-1.5 border-slate-200/80">

                        <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">COMMAND CENTER AUDIT</span>

                        <div className="border rounded border-dashed border-emerald-400 bg-emerald-50 px-2 py-0.5 text-[8px] text-emerald-700 font-bold tracking-wider uppercase shrink-0">

                          APPROVED

                        </div>

                      </div>

                      <p className="italic">"{bulkRemarks}"</p>

                    </div>

                  </div>

                </div>

              </div>

            );

          })}

        </div>

        {showSelectionAlert && (

          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">

            <div className="bg-card border border-border p-6 rounded-2xl shadow-xl max-w-xs sm:max-w-sm w-full mx-4 text-center space-y-5 animate-in zoom-in-95 duration-200">

              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">

                <span className="text-amber-600 dark:text-amber-500 text-xl">??</span>

              </div>

              <div className="space-y-2">

                <h3 className="text-lg font-bold text-foreground">Selection Required</h3>

                <p className="text-sm text-muted-foreground leading-relaxed">

                  Please select at least one report checkbox from the list below to perform bulk actions.

                </p>

              </div>

              <button

                onClick={() => setShowSelectionAlert(false)}

                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md active:scale-[0.98] transition-all"

              >

                OK

              </button>

            </div>

          </div>

        )}

      </>

    );

  }



  // -- LEVEL 1: Site Listing (Collapsible Client Accordions) -----------------

  return (

    <div className="space-y-6 pb-16 print:hidden">

      {/* Header */}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6 bg-card p-6 rounded-2xl shadow-sm">

        <div className="space-y-1">

          <div className="flex items-center gap-2">

            <ClipboardList className="h-5 w-5 text-primary" />

            <h1 className="text-2xl font-bold tracking-tight text-foreground">Tour Reports</h1>

          </div>

          <p className="text-sm text-muted-foreground">

            Select a site below to view its completed tours.

          </p>

        </div>

      </div>



      {/* Search & Filter Toolbar */}

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">

        <div className="relative flex-1 w-full max-w-md">

          <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />

          <Input

            placeholder="Search site properties..."

            className="pl-10 bg-muted/30 border-border h-10 rounded-full text-sm"

            value={listSearch}

            onChange={(e) => setListSearch(e.target.value)}

          />

        </div>



        <div className="flex items-center gap-3 w-full sm:w-auto">

          <Select value={clientFilter} onValueChange={setClientFilter}>

            <SelectTrigger className="h-10 min-w-[180px] bg-card border-border rounded-full font-semibold text-sm px-4">

              <div className="flex items-center gap-2">

                <Filter className="h-4 w-4 text-muted-foreground shrink-0" />

                <SelectValue placeholder="All Clients" />

              </div>

            </SelectTrigger>

            <SelectContent className="bg-popover text-popover-foreground border-border max-h-[300px] z-50 rounded-xl">

              <SelectItem value="all" className="font-semibold cursor-pointer">

                All Clients

              </SelectItem>

              {Object.keys(groupedClients).map((cName) => (

                <SelectItem key={cName} value={cName} className="font-semibold cursor-pointer">

                  {cName}

                </SelectItem>

              ))}

            </SelectContent>

          </Select>

        </div>

      </div>



      {/* Accordion Client List */}

      {loadingList ? (

        <Card className="p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">

          <Loader2 className="h-8 w-8 animate-spin text-primary" />

          <p className="text-sm font-medium">Loading sites list...</p>

        </Card>

      ) : Object.keys(groupedClients).length === 0 ? (

        <Card className="p-12 flex flex-col items-center justify-center gap-4 text-center">

          <ClipboardList className="h-10 w-10 text-muted-foreground/50" />

          <div>

            <p className="font-semibold text-foreground">No site properties found</p>

            <p className="text-sm text-muted-foreground mt-1">

              Tours appear here once a guard ends their shift on the mobile app.

            </p>

          </div>

          <Button variant="outline" size="sm" onClick={fetchData}>

            <RefreshCw className="mr-2 h-3.5 w-3.5" /> Refresh

          </Button>

        </Card>

      ) : (

        <div className="space-y-3.5">

          {(Object.entries(groupedClients) as [string, any[]][])

            .filter(([cName]) => clientFilter === "all" || clientFilter === cName)

            .map(([cName, clientSites], clientIdx) => {

              const isExpanded = expandedClient === cName;

              return (

                <div

                  key={cName}

                  className="border border-border/60 rounded-2xl bg-card overflow-hidden shadow-sm transition-all duration-200"

                >

                  {/* Client Header Section */}

                  <div

                    className="flex items-center justify-between p-4 cursor-pointer select-none hover:bg-muted/40 transition-colors group/header"

                    onClick={() => setExpandedClient(isExpanded ? null : cName)}

                  >

                    <div className="flex items-center gap-3.5">

                      <div className="p-2 rounded-xl bg-primary/10 text-primary">

                        <Building2 className="h-5 w-5" />

                      </div>

                      <div>

                        <div className="flex items-center gap-2.5">

                          <h2 className="text-base font-black text-foreground tracking-tight uppercase">

                            {cName}

                          </h2>

                          <Badge variant="secondary" className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-muted/80 text-muted-foreground border border-border/40">

                            {clientSites.length} {clientSites.length === 1 ? "Site" : "Sites"}

                          </Badge>

                        </div>

                      </div>

                    </div>



                    <div className="text-muted-foreground group-hover/header:text-primary transition-colors">

                      {isExpanded ? (

                        <ChevronDown className="h-5 w-5" />

                      ) : (

                        <ChevronRight className="h-5 w-5" />

                      )}

                    </div>

                  </div>



                  {/* Expanded Sites Grid */}

                  {isExpanded && (

                    <div className="p-4 pt-2 border-t border-border/40 bg-muted/10 animate-in fade-in slide-in-from-top-1 duration-200">

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">

                        {clientSites.map((site, sIdx) => {

                          const tint = CARD_TINTS[(clientIdx * 3 + sIdx) % CARD_TINTS.length];

                          return (

                            <div

                              key={site.id}

                              style={{

                                background: `linear-gradient(135deg, ${tint.bg}, ${tint.bgEnd})`,

                              }}

                              className={`group flex items-center justify-between p-4 rounded-xl border ${tint.border} hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer`}

                              onClick={() => navigate(`/patrol-reports/site/${site.id}`)}

                            >

                              <div className="flex items-center gap-3 min-w-0 flex-1">

                                <div className={`p-2.5 rounded-xl ${tint.iconBg} ${tint.text} shrink-0`}>

                                  <Building2 className="h-5 w-5" />

                                </div>

                                <div className="min-w-0 flex-1">

                                  <h4 className="font-extrabold text-sm text-foreground truncate group-hover:text-primary transition-colors">

                                    {site.name}

                                  </h4>

                                </div>

                              </div>



                              <div className="flex items-center gap-2 shrink-0 ml-2">

                                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />

                              </div>

                            </div>

                          );

                        })}

                      </div>

                    </div>

                  )}

                </div>

              );

            })}

        </div>

      )}



      {showSelectionAlert && (

        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">

          <div className="bg-card border border-border p-6 rounded-2xl shadow-xl max-w-xs sm:max-w-sm w-full mx-4 text-center space-y-5 animate-in zoom-in-95 duration-200">

            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">

              <span className="text-amber-600 dark:text-amber-500 text-xl">??</span>

            </div>

            <div className="space-y-2">

              <h3 className="text-lg font-bold text-foreground">Selection Required</h3>

              <p className="text-sm text-muted-foreground leading-relaxed">

                Please select at least one report checkbox from the list below to perform bulk actions.

              </p>

            </div>

            <button

              onClick={() => setShowSelectionAlert(false)}

              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md active:scale-[0.98] transition-all"

            >

              OK

            </button>

          </div>

        </div>

      )}

    </div>

  );

}
