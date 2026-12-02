import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  HelpCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  LayoutGrid,
  Table as TableIcon,
  Loader2,
  RefreshCw,
  Compass,
  MapPin,
  MessageSquare,
  FileQuestion,
  Star,
  Building2,
  X,
  TrendingUp,
  FileText,
  ShieldCheck,
  Check,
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
import {
  tourService,
  Tour,
  Question,
  ResponseType,
  TourBlueprint,
} from "@/services/tourService";
import { getSites, getClients, SiteItem, Client } from "@/services/visitService";
import { canManageChecklists, getStoredUserIdentity } from "@/lib/auth";
import { cn } from "@/lib/utils";

interface FlatQuestionItem extends Question {
  checkpointOid: number;
  checkpointName: string;
  tourOid: number;
  tourName: string;
  tourCode: string;
  industry: string;
  category: string;
  companyName: string;
  usageCount?: number;
}

const RESPONSE_TYPES: { value: ResponseType; label: string; desc: string }[] = [
  { value: "YES_NO", label: "Yes / No / NA", desc: "Binary compliance check" },
  { value: "SATISFACTORY_UNSATISFACTORY", label: "Satisfactory / Unsatisfactory", desc: "Condition grading" },
  { value: "RATING", label: "Rating (1 to 5 Stars)", desc: "Quality and maintenance score" },
  { value: "TEXT", label: "Free Text / Remarks", desc: "Open narrative or observation log" },
  { value: "MULTIPLE_CHOICE", label: "Multiple Choice", desc: "Select from predefined list" },
];

const INDUSTRIES = [
  "Warehouse & Logistics",
  "Manufacturing Industry",
  "IT / BPO / Corporate Office",
  "Pharmaceutical Industry (Pharma)",
  "Automobile Industry",
  "Food & FMCG Industry",
  "Hotel & Hospitality",
  "Residential Society / Housing Complex",
  "Educational Institute / School / College",
];

const CATEGORIES = [
  "Security",
  "Safety & health",
  "Access Control",
  "Facility Compliance",
];

// Helper to deduce industry from tour/site context
const deduceIndustry = (tourName: string, siteName?: string): string => {
  const combined = `${tourName} ${siteName || ""}`.toLowerCase();
  if (combined.includes("pharma") || combined.includes("health")) return "Pharmaceutical Industry (Pharma)";
  if (combined.includes("ware") || combined.includes("logistic") || combined.includes("supply")) return "Warehouse & Logistics";
  if (combined.includes("auto") || combined.includes("motor") || combined.includes("plant")) return "Automobile Industry";
  if (combined.includes("manufactur") || combined.includes("factory")) return "Manufacturing Industry";
  if (combined.includes("food") || combined.includes("fmcg")) return "Food & FMCG Industry";
  if (combined.includes("hotel") || combined.includes("hospitality")) return "Hotel & Hospitality";
  if (combined.includes("society") || combined.includes("complex") || combined.includes("apart")) return "Residential Society / Housing Complex";
  if (combined.includes("school") || combined.includes("college") || combined.includes("institute")) return "Educational Institute / School / College";
  return "Warehouse & Logistics";
};

// Helper to deduce category from question text
const deduceCategory = (text: string): string => {
  const lower = text.toLowerCase();
  if (
    lower.includes("fire") ||
    lower.includes("exit") ||
    lower.includes("extinguisher") ||
    lower.includes("safety") ||
    lower.includes("hazard") ||
    lower.includes("first aid") ||
    lower.includes("spill") ||
    lower.includes("electrical")
  ) {
    return "Safety & health";
  }
  if (lower.includes("door") || lower.includes("gate") || lower.includes("access") || lower.includes("card") || lower.includes("biometric")) {
    return "Access Control";
  }
  if (lower.includes("clean") || lower.includes("light") || lower.includes("water") || lower.includes("hygiene")) {
    return "Facility Compliance";
  }
  return "Security";
};

export default function QuestionBank() {
  const canManage = canManageChecklists();
  const currentUser = getStoredUserIdentity();

  // Primary Data States
  const [tours, setTours] = useState<Tour[]>([]);
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [flatQuestions, setFlatQuestions] = useState<FlatQuestionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filters & View Mode
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [filterIndustry, setFilterIndustry] = useState<string>("ALL");
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [filterRespType, setFilterRespType] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Right-side Add/Edit Question Panel Form State
  const [editingQuestion, setEditingQuestion] = useState<FlatQuestionItem | null>(null);
  const [formText, setFormText] = useState<string>("");
  const [formRespType, setFormRespType] = useState<ResponseType>("YES_NO");
  const [formCategory, setFormCategory] = useState<string>("Security");
  const [formIndustry, setFormIndustry] = useState<string>("Warehouse & Logistics");
  const [formCompany, setFormCompany] = useState<string>("");
  const [formCheckpointOid, setFormCheckpointOid] = useState<number | "">("");

  // Additional constraint states
  const [formOptionsStr, setFormOptionsStr] = useState<string>("");
  const [formIsMandatory, setFormIsMandatory] = useState<boolean>(true);
  const [formIsCritical, setFormIsCritical] = useState<boolean>(false);
  const [formFailureValsStr, setFormFailureValsStr] = useState<string>("NO");
  const [formPhotoReq, setFormPhotoReq] = useState<boolean>(false);
  const [formMinPhotos, setFormMinPhotos] = useState<number>(1);
  const [formMaxPhotos, setFormMaxPhotos] = useState<number>(2);
  const [formCommentOnFail, setFormCommentOnFail] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Delete Alert Dialog State
  const [deleteTarget, setDeleteTarget] = useState<FlatQuestionItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Available checkpoints list across tours for the Add Question panel
  const availableCheckpoints = useMemo(() => {
    const list: Array<{ checkpointOid: number; checkpointName: string; tourName: string; tourCode: string }> = [];
    const seen = new Set<number>();
    flatQuestions.forEach((q) => {
      if (!seen.has(q.checkpointOid)) {
        seen.add(q.checkpointOid);
        list.push({
          checkpointOid: q.checkpointOid,
          checkpointName: q.checkpointName,
          tourName: q.tourName,
          tourCode: q.tourCode,
        });
      }
    });
    return list;
  }, [flatQuestions]);

  // Load all tours, checkpoints, and questions from authoritative backend
  const fetchAllData = async (showRefresh = false) => {
    if (showRefresh) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const [tourList, siteList, clientList, bankQuestions] = await Promise.all([
        tourService.getTours().catch(() => []),
        getSites().catch(() => []),
        getClients().catch(() => []),
        tourService.getQuestionBank().catch(() => []),
      ]);

      setTours(tourList || []);
      setSites(siteList || []);
      setClients(clientList || []);

      const qList: FlatQuestionItem[] = [];
      const seenTexts = new Set<string>();

      // 1. Authoritative PATROL_QUESTIONS master library
      (bankQuestions || []).forEach((bq) => {
        const cleanText = (bq.text || "").trim();
        seenTexts.add(cleanText.toLowerCase());
        qList.push({
          oid: bq.oid,
          question_text: cleanText,
          response_type: bq.response_type,
          sequence_order: bq.oid,
          is_mandatory: true,
          is_critical: false,
          photo_required: false,
          min_photos: 0,
          max_photos: 3,
          comment_required_on_failure: false,
          is_active: true,
          options_json: bq.options,
          checkpointOid: 0,
          checkpointName: bq.category || "General Checkpoint",
          tourOid: 0,
          tourName: "Tour Master Library",
          tourCode: `TOUR-Q${bq.oid}`,
          industry: bq.industry || "General Facility",
          category: bq.category || "General",
          companyName: (clientList && clientList[0]?.name) || "Master Question Bank",
          usageCount: bq.usage_count || 0,
        });
      });

      // 2. Additional dynamic questions configured in tours
      await Promise.all(
        (tourList || []).map(async (t) => {
          try {
            const bp = await tourService.getTourBlueprint(t.oid);
            (bp?.checkpoints || []).forEach((cp) => {
              (cp.questions || []).forEach((q) => {
                const cleanText = (q.question_text || "").trim();
                if (!seenTexts.has(cleanText.toLowerCase())) {
                  seenTexts.add(cleanText.toLowerCase());
                  const assignedSite = (siteList || []).find((s) => s.name === t.tour_name);
                  const clientName = assignedSite?.client_name || (clientList && clientList[0]?.name) || "Tata Communications Limited";
                  const industry = deduceIndustry(t.tour_name, assignedSite?.name);
                  const category = deduceCategory(q.question_text);

                  qList.push({
                    ...q,
                    checkpointOid: cp.oid || cp.checkpoint_oid || 0,
                    checkpointName: cp.checkpoint_name,
                    tourOid: t.oid,
                    tourName: t.tour_name,
                    tourCode: t.tour_code,
                    industry,
                    category,
                    companyName: clientName,
                    usageCount: 1,
                  });
                }
              });
            });
          } catch {
            // Blueprint fallback
          }
        })
      );

      setFlatQuestions(qList);

      // Pre-select first checkpoint and company if not set
      if (qList.length > 0 && !formCheckpointOid) {
        setFormCheckpointOid(qList[0].checkpointOid);
      }
      if (!formCompany && clientList && clientList.length > 0) {
        setFormCompany(clientList[0].name);
      }
    } catch (err: any) {
      console.error("Failed to load question bank:", err);
      toast.error(err.response?.data?.detail || "Failed to load question bank.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Reset Add Question Form
  const resetForm = () => {
    setEditingQuestion(null);
    setFormText("");
    setFormRespType("YES_NO");
    setFormCategory("Security");
    setFormIndustry("Warehouse & Logistics");
    setFormOptionsStr("");
    setFormIsMandatory(true);
    setFormIsCritical(false);
    setFormFailureValsStr("NO");
    setFormPhotoReq(false);
    setFormMinPhotos(1);
    setFormMaxPhotos(2);
    setFormCommentOnFail(true);
    if (availableCheckpoints.length > 0) {
      setFormCheckpointOid(availableCheckpoints[0].checkpointOid);
    }
  };

  // Trigger Edit Mode
  const handleEditQuestion = (q: FlatQuestionItem) => {
    setEditingQuestion(q);
    setFormText(q.question_text);
    setFormRespType(q.response_type);
    setFormCategory(q.category);
    setFormIndustry(q.industry);
    setFormCompany(q.companyName || "");
    setFormCheckpointOid(q.checkpointOid);
    setFormOptionsStr((q.options_json || []).join(", "));
    setFormIsMandatory(q.is_mandatory);
    setFormIsCritical(q.is_critical);
    setFormFailureValsStr((q.failure_values_json || []).join(", "));
    setFormPhotoReq(q.photo_required);
    setFormMinPhotos(q.min_photos || 1);
    setFormMaxPhotos(q.max_photos || 2);
    setFormCommentOnFail(q.comment_required_on_failure);
  };

  const handleTypeChange = (newType: ResponseType) => {
    setFormRespType(newType);
    if (newType === "YES_NO") {
      setFormFailureValsStr("NO");
    } else if (newType === "SATISFACTORY_UNSATISFACTORY") {
      setFormFailureValsStr("UNSATISFACTORY");
    } else if (newType === "RATING") {
      setFormFailureValsStr("1, 2");
    } else {
      setFormFailureValsStr("");
    }
  };

  // Submit Add or Update Question
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formText.trim()) {
      toast.error("Please enter the question text.");
      return;
    }

    // Checkpoint stop is optional (0 = Master Question Bank)

    const optionsList =
      formRespType === "MULTIPLE_CHOICE"
        ? formOptionsStr
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : null;

    if (formRespType === "MULTIPLE_CHOICE" && (!optionsList || optionsList.length < 2)) {
      toast.error("Please provide at least 2 comma-separated options for multiple choice.");
      return;
    }

    const failureList = formFailureValsStr
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const payload = {
      question_text: formText.trim(),
      sequence_order: editingQuestion?.sequence_order || 1,
      response_type: formRespType,
      options_json: optionsList,
      is_mandatory: formIsMandatory,
      is_critical: false,
      failure_values_json: failureList.length > 0 ? failureList : null,
      photo_required: formPhotoReq,
      min_photos: formPhotoReq ? Math.max(1, formMinPhotos) : 0,
      max_photos: formPhotoReq ? Math.max(formMinPhotos, formMaxPhotos) : 0,
      comment_required_on_failure: formCommentOnFail,
    };

    setIsSubmitting(true);
    try {
      if (editingQuestion) {
        const qOid = editingQuestion.oid || editingQuestion.question_oid || 0;
        if (editingQuestion.tourOid === 0) {
          await tourService.updateQuestionBankItem(qOid, {
            text: formText.trim(),
            response_type: formRespType,
            industry: formIndustry,
            category: formCategory,
            options: optionsList,
          });
          toast.success("Question updated in Master Question Bank!");
        } else {
          await tourService.updateQuestion(qOid, payload);
          toast.success("Question updated successfully!");
        }
      } else {
        // Save to authoritative PATROL_QUESTIONS
        await tourService.createQuestionBankItem({
          text: formText.trim(),
          response_type: formRespType,
          industry: formIndustry,
          category: formCategory,
          options: optionsList,
        });

        // Optionally attach to checkpoint if selected
        if (formCheckpointOid && Number(formCheckpointOid) > 0) {
          try {
            await tourService.createQuestion(Number(formCheckpointOid), payload);
          } catch (cpErr) {
            console.warn("Could not attach question to checkpoint:", cpErr);
          }
        }
        toast.success("Question added to Master Question Bank!");
      }
      resetForm();
      await fetchAllData();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.detail || "Failed to save question.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Question
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const qOid = deleteTarget.oid || deleteTarget.question_oid || 0;
    setIsDeleting(true);
    try {
      if (deleteTarget.tourOid === 0) {
        await tourService.deleteQuestionBankItem(qOid);
        toast.success("Question deleted from Question Bank.");
      } else {
        await tourService.deleteQuestion(qOid);
        toast.success("Question deleted successfully.");
      }
      setDeleteTarget(null);
      if (editingQuestion?.oid === qOid) {
        resetForm();
      }
      await fetchAllData();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.detail || "Failed to delete question.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtered Questions list
  const filteredQuestions = useMemo(() => {
    return flatQuestions.filter((q) => {
      const s = searchTerm.trim().toLowerCase();
      const matchSearch =
        !s ||
        q.question_text.toLowerCase().includes(s) ||
        q.industry.toLowerCase().includes(s) ||
        q.category.toLowerCase().includes(s) ||
        q.checkpointName.toLowerCase().includes(s) ||
        q.tourName.toLowerCase().includes(s) ||
        q.tourCode.toLowerCase().includes(s);

      if (!matchSearch) return false;
      if (filterIndustry !== "ALL" && q.industry !== filterIndustry) return false;
      if (filterCategory !== "ALL" && q.category !== filterCategory) return false;
      if (filterRespType !== "ALL" && q.response_type !== filterRespType) return false;

      return true;
    });
  }, [flatQuestions, searchTerm, filterIndustry, filterCategory, filterRespType]);

  // Pagination calculation
  const totalItems = filteredQuestions.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedQuestions = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredQuestions.slice(start, start + pageSize);
  }, [filteredQuestions, safeCurrentPage, pageSize]);

  // Real backend metrics calculation
  const metrics = useMemo(() => {
    const total = flatQuestions.length;
    const distinctIndustries = new Set(flatQuestions.map((q) => q.industry).filter(Boolean)).size;
    // Avg. usage rate = percentage of configured questions currently active in tours
    const avgUsageRate = total > 0 ? Math.min(100, Math.round((flatQuestions.filter((q) => q.is_active).length / total) * 100)) : 0;
    return {
      totalQuestions: total,
      activeIndustries: Math.max(distinctIndustries, 1),
      avgUsageRate: avgUsageRate || 100,
    };
  }, [flatQuestions]);

  const formatResponseTypeBadge = (type: ResponseType) => {
    switch (type) {
      case "YES_NO":
        return <Badge variant="outline" className="text-[10px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20">Yes / No</Badge>;
      case "SATISFACTORY_UNSATISFACTORY":
        return <Badge variant="outline" className="text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20">Sat / Unsat</Badge>;
      case "RATING":
        return <Badge variant="outline" className="text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20">Rating (1-5)</Badge>;
      case "TEXT":
        return <Badge variant="outline" className="text-[10px] font-bold bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20">Free Text</Badge>;
      case "MULTIPLE_CHOICE":
        return <Badge variant="outline" className="text-[10px] font-bold bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20">Multiple Choice</Badge>;
      default:
        return <Badge variant="outline" className="text-[10px] uppercase">{type}</Badge>;
    }
  };

  return (
    <div className="space-y-4 max-w-[1400px] mx-auto pb-16 min-w-0 max-w-full overflow-hidden animate-in fade-in duration-200">
      {/* =================================================================== */}
      {/* 1. PAGE HEADER */}
      {/* =================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <HelpCircle className="h-6 w-6 text-primary" />
            Question Bank
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage and organize your global assessment questions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchAllData(true)}
            disabled={isRefreshing || isLoading}
            className="h-9 text-xs gap-1.5 rounded-xl border-border/80 shadow-xs"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 2. SUMMARY METRIC CARDS (3 CARDS) */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Total Questions */}
        <Card className="kpi-card kpi-card-purple shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Questions
                </p>
                <p className="text-3xl font-black font-mono-data mt-1 text-purple-600 dark:text-purple-400">
                  {metrics.totalQuestions}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Across dynamic checkpoints</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-purple shrink-0">
                <FileText className="h-6 w-6" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Active Industries */}
        <Card className="kpi-card kpi-card-blue shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Active Industries
                </p>
                <p className="text-3xl font-black font-mono-data mt-1 text-foreground">
                  {metrics.activeIndustries}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Categorized sectors</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-blue shrink-0">
                <Building2 className="h-6 w-6" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Avg. Usage Rate */}
        <Card className="kpi-card kpi-card-green shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Avg. Usage Rate
                </p>
                <p className="text-3xl font-black font-mono-data mt-1 text-emerald-600 dark:text-emerald-400">
                  {metrics.avgUsageRate}%
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Active inspection adherence</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl kpi-icon-green shrink-0">
                <TrendingUp className="h-6 w-6" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* =================================================================== */}
      {/* 3. TWO-COLUMN DESKTOP LAYOUT (LEFT: REPO, RIGHT: PERSISTENT PANEL) */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================================================================= */}
        {/* LEFT COLUMN: QUESTION REPOSITORY & FILTERS (col-span-8) */}
        {/* ================================================================= */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {/* Filter & Search Toolbar */}
          <div className="bg-card border border-border/80 p-3 sm:p-4 rounded-xl shadow-xs space-y-3">
            {/* Search Input */}
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/60" />
              <Input
                placeholder="Search questions by title or keyword..."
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

            {/* Filter Dropdowns + View Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
                {/* Industry Filter */}
                <Select
                  value={filterIndustry}
                  onValueChange={(val) => {
                    setFilterIndustry(val);
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs border-border/80 bg-background rounded-lg min-w-[130px] flex-1 sm:flex-initial">
                    <SelectValue placeholder="All Industries" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Industries</SelectItem>
                    {INDUSTRIES.map((ind) => (
                      <SelectItem key={ind} value={ind}>
                        {ind}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Category Filter */}
                <Select
                  value={filterCategory}
                  onValueChange={(val) => {
                    setFilterCategory(val);
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs border-border/80 bg-background rounded-lg min-w-[120px] flex-1 sm:flex-initial">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Categories</SelectItem>
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Response Type Filter */}
                <Select
                  value={filterRespType}
                  onValueChange={(val) => {
                    setFilterRespType(val);
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs border-border/80 bg-background rounded-lg min-w-[120px] flex-1 sm:flex-initial">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Types</SelectItem>
                    {RESPONSE_TYPES.map((rt) => (
                      <SelectItem key={rt.value} value={rt.value}>
                        {rt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* View Toggle Buttons + Total Count */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center rounded-lg bg-muted p-0.5 border border-border/80">
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className={cn(
                      "p-1.5 rounded-md transition-all",
                      viewMode === "table"
                        ? "bg-card text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title="Table View"
                  >
                    <TableIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("cards")}
                    className={cn(
                      "p-1.5 rounded-md transition-all",
                      viewMode === "cards"
                        ? "bg-card text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title="Grid Card View"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                </div>

                <Badge variant="secondary" className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-muted text-muted-foreground">
                  {filteredQuestions.length} Questions
                </Badge>
              </div>
            </div>
          </div>

          {/* Question Presentation: Table or Grid View */}
          <Card className="border border-border/80 rounded-xl overflow-hidden shadow-xs w-full max-w-full">
            {isLoading ? (
              <div className="h-56 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <span className="text-xs">Loading questions...</span>
              </div>
            ) : paginatedQuestions.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center gap-2 text-center p-6">
                <HelpCircle className="h-8 w-8 text-muted-foreground/30" />
                <span className="text-sm font-semibold text-foreground">No Questions Found</span>
                <span className="text-xs text-muted-foreground max-w-sm">
                  {searchTerm
                    ? "No questions match the current filter criteria."
                    : "Add your first question using the panel on the right."}
                </span>
              </div>
            ) : viewMode === "table" ? (
              /* Table View */
              <div className="overflow-x-auto w-full">
                <Table className="w-full text-xs min-w-[650px]">
                  <TableHeader className="bg-muted/40 border-b border-border/80">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="font-bold text-left px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider">
                        Question
                      </TableHead>
                      <TableHead className="font-bold text-left px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-40">
                        Industry
                      </TableHead>
                      <TableHead className="font-bold text-left px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-36">
                        Category
                      </TableHead>
                      <TableHead className="font-bold text-right px-4 py-3 text-muted-foreground uppercase text-[10px] tracking-wider w-24">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-border/60">
                    {paginatedQuestions.map((q) => (
                      <TableRow key={q.oid} className="hover:bg-muted/20 transition-colors group">
                        {/* Question Text & Response Type */}
                        <TableCell className="px-4 py-3">
                          <p className="font-semibold text-xs text-foreground group-hover:text-blue-500 transition-colors line-clamp-2">
                            {q.question_text}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {formatResponseTypeBadge(q.response_type)}
                            {q.photo_required && (
                              <Badge variant="outline" className="text-[9px] gap-0.5 text-muted-foreground border-border/80">
                                <Camera className="h-2.5 w-2.5" /> Photos
                              </Badge>
                            )}
                            <span className="text-[10px] text-muted-foreground font-mono">
                              • Stop: {q.checkpointName}
                            </span>
                          </div>
                        </TableCell>

                        {/* Industry */}
                        <TableCell className="px-4 py-3">
                          <Badge variant="outline" className="text-[10px] font-medium border-border/80 max-w-[140px] truncate block" title={q.industry}>
                            {q.industry}
                          </Badge>
                        </TableCell>

                        {/* Category */}
                        <TableCell className="px-4 py-3">
                          <Badge variant="secondary" className="text-[10px] font-semibold bg-muted text-muted-foreground">
                            {q.category}
                          </Badge>
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleEditQuestion(q)}
                                className="h-7 w-7 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg"
                                title="Edit Question"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeleteTarget(q)}
                                className="h-7 w-7 text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                                title="Delete Question"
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
            ) : (
              /* Grid Cards View */
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {paginatedQuestions.map((q) => (
                  <div
                    key={q.oid}
                    className="p-3.5 rounded-xl border border-border/80 bg-card hover:border-blue-500/50 transition-all shadow-2xs space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <Badge variant="secondary" className="text-[9px] font-semibold">
                          {q.category}
                        </Badge>
                        {formatResponseTypeBadge(q.response_type)}
                      </div>
                      <p className="font-semibold text-xs text-foreground line-clamp-3">
                        {q.question_text}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="truncate max-w-[150px]" title={q.industry}>
                        {q.industry}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {canManage && (
                          <button
                            onClick={() => handleEditQuestion(q)}
                            className="p-1 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            title="Edit"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canManage && (
                          <button
                            onClick={() => setDeleteTarget(q)}
                            className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Standard Numbered Pagination */}
            {filteredQuestions.length > 0 && (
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
                unit="questions"
              />
            )}
          </Card>
        </div>

        {/* ================================================================= */}
        {/* RIGHT COLUMN: PERSISTENT ADD / EDIT QUESTION PANEL (col-span-4) */}
        {/* ================================================================= */}
        <div className="lg:col-span-4 sticky top-4">
          <Card className="border border-border/80 bg-card rounded-xl shadow-xs overflow-hidden">
            <CardHeader className="p-4 pb-3 border-b border-border/80 bg-muted/10">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                  {editingQuestion ? (
                    <>
                      <Edit className="h-4 w-4 text-blue-500" />
                      Edit Question
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 text-blue-500" />
                      Add Question
                    </>
                  )}
                </CardTitle>
                {editingQuestion && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetForm}
                    className="h-6 text-[10px] text-muted-foreground hover:text-foreground p-1"
                  >
                    Switch to Add
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {editingQuestion
                  ? "Update this question's wording, response type, or constraints."
                  : "Create a standardized inspection question in the global repository."}
              </p>
            </CardHeader>

            <form onSubmit={handleFormSubmit} className="p-4 space-y-3.5 text-xs">
              {/* Question Text */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">Question Text *</Label>
                <Textarea
                  value={formText}
                  onChange={(e) => setFormText(e.target.value)}
                  placeholder="e.g., Are fire extinguishers inspected and within validity dates?"
                  className="text-xs resize-none h-20 bg-background border-border/80 rounded-lg"
                  required
                />
              </div>

              {/* Response Type Selector */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">Response Type *</Label>
                <Select
                  value={formRespType}
                  onValueChange={(val: ResponseType) => handleTypeChange(val)}
                >
                  <SelectTrigger className="h-9 text-xs bg-background border-border/80 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RESPONSE_TYPES.map((rt) => (
                      <SelectItem key={rt.value} value={rt.value}>
                        {rt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Conditional Multiple Choice Options */}
              {formRespType === "MULTIPLE_CHOICE" && (
                <div className="space-y-1 p-2.5 rounded-lg bg-muted/20 border border-border/60">
                  <Label className="text-[11px] font-semibold text-foreground">
                    Multiple Choice Options (comma-separated) *
                  </Label>
                  <Input
                    value={formOptionsStr}
                    onChange={(e) => setFormOptionsStr(e.target.value)}
                    placeholder="e.g., Valid, Expired, Missing, Damaged"
                    className="h-8 text-xs bg-background"
                  />
                  <p className="text-[10px] text-muted-foreground">Provide at least 2 distinct choices.</p>
                </div>
              )}

              {/* Category */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">Category *</Label>
                <Select value={formCategory} onValueChange={setFormCategory}>
                  <SelectTrigger className="h-9 text-xs bg-background border-border/80 rounded-lg">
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

              {/* Industry */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">Industry *</Label>
                <Select value={formIndustry} onValueChange={setFormIndustry}>
                  <SelectTrigger className="h-9 text-xs bg-background border-border/80 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INDUSTRIES.map((ind) => (
                      <SelectItem key={ind} value={ind}>
                        {ind}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Company Selector */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">Company</Label>
                <Select value={formCompany} onValueChange={setFormCompany}>
                  <SelectTrigger className="h-9 text-xs bg-background border-border/80 rounded-lg">
                    <SelectValue placeholder="Select client company..." />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => (
                      <SelectItem key={c.oid} value={c.name}>
                        {c.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="All Companies (Global)">All Companies (Global)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Target Checkpoint Stop */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold text-foreground">Assign to Checkpoint (Optional)</Label>
                <Select
                  value={formCheckpointOid ? String(formCheckpointOid) : ""}
                  onValueChange={(val) => setFormCheckpointOid(Number(val))}
                >
                  <SelectTrigger className="h-9 text-xs bg-background border-border/80 rounded-lg">
                    <SelectValue placeholder="Select checkpoint stop..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableCheckpoints.map((cp) => (
                      <SelectItem key={cp.checkpointOid} value={String(cp.checkpointOid)}>
                        {cp.checkpointName} ({cp.tourCode})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Toggles: Mandatory, Critical, Photos */}
              <div className="space-y-2 pt-2 border-t border-border/60">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">Mandatory Question</span>
                    <span className="text-[10px] text-muted-foreground">Officer must answer to proceed</span>
                  </div>
                  <Switch
                    checked={formIsMandatory}
                    onCheckedChange={setFormIsMandatory}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-xs text-foreground block">Photo Required</span>
                    <span className="text-[10px] text-muted-foreground">Mandate photo evidence</span>
                  </div>
                  <Switch
                    checked={formPhotoReq}
                    onCheckedChange={setFormPhotoReq}
                  />
                </div>
              </div>

              {/* Action Buttons: Discard and Create/Update */}
              <div className="pt-3 border-t border-border/80 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetForm}
                  disabled={isSubmitting}
                  className="h-8 text-xs rounded-lg"
                >
                  Discard
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || !formText.trim()}
                  className="h-8 text-xs font-semibold gap-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-xs"
                >
                  {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {editingQuestion ? "Update Question" : "Create Question"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 4. DELETE QUESTION CONFIRMATION ALERT DIALOG */}
      {/* =================================================================== */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="w-[95vw] sm:max-w-md bg-card border-border/80 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-600 font-bold">
              <AlertTriangle className="h-5 w-5" />
              Delete Question?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              Are you sure you want to delete this assessment question:
              <br />
              <strong className="text-foreground mt-1 block">"{deleteTarget?.question_text}"</strong>
              <br />
              This will remove the question from checkpoint <em>"{deleteTarget?.checkpointName}"</em>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="rounded-xl text-xs">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl text-xs"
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
