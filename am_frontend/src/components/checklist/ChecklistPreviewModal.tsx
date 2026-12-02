import React, { useState, useMemo } from "react";
import {
  Camera,
  Video,
  FileText,
  MessageSquare,
  ClipboardList,
  Search,
  X,
  MapPin,
  HelpCircle,
  CheckCircle2,
  Layers,
  Star,
  Check,
  Building2,
  Calendar,
  ArrowRight,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export interface ComposerItem {
  question_id: number;
  text: string;
  checkpoint_name?: string;
  response_type?: string;
  is_critical?: boolean;
  requires_photo?: boolean;
  requires_video?: boolean;
  requires_doc?: boolean;
  requires_comment?: boolean;
  options_json?: any;
}

interface ChecklistPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  items: ComposerItem[];
  industry?: string | null;
  companyName?: string | null;
  clientName?: string | null;
  siteName?: string | null;
  checkpointName?: string | null;
  roles?: string[];
  loopType?: string;
  description?: string | null;
  createdBy?: string;
  updatedAt?: string | null;
  createdAt?: string | null;
}

const formatJustDate = (dateStr: string | null | undefined) => {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export default function ChecklistPreviewModal({
  open,
  onOpenChange,
  title,
  items,
  industry,
  companyName,
  clientName,
  siteName,
  checkpointName,
  roles,
  loopType,
  description,
  createdBy,
  updatedAt,
  createdAt,
}: ChecklistPreviewModalProps) {
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCheckpointFilter, setSelectedCheckpointFilter] = useState<string>("ALL");

  // Distinct checkpoints present in the items
  const checkpointFilters = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => {
      if (it.checkpoint_name && it.checkpoint_name.trim()) {
        set.add(it.checkpoint_name.trim());
      }
    });
    return Array.from(set);
  }, [items]);

  // Filtered items based on search query & selected checkpoint
  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (selectedCheckpointFilter !== "ALL" && it.checkpoint_name !== selectedCheckpointFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const textMatch = (it.text || "").toLowerCase().includes(q);
      const cpMatch = (it.checkpoint_name || "").toLowerCase().includes(q);
      const typeMatch = (it.response_type || "").toLowerCase().includes(q);
      return textMatch || cpMatch || typeMatch;
    });
  }, [items, searchQuery, selectedCheckpointFilter]);

  const MetaField = ({
    label,
    value,
    accent = false,
  }: {
    label: string;
    value: string;
    accent?: boolean;
  }) => (
    <div className="flex justify-between items-center py-2 border-b border-border/50 last:border-b-0">
      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider shrink-0">
        {label}
      </span>
      <span
        className={`text-xs font-semibold leading-tight break-words text-right max-w-[65%] truncate ${
          accent ? "text-blue-600 dark:text-blue-400 font-bold" : "text-foreground/90"
        }`}
        title={value}
      >
        {value || "—"}
      </span>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl lg:max-w-6xl w-[96vw] max-h-[90vh] h-[86vh] p-0 gap-0 rounded-2xl overflow-hidden shadow-2xl border border-border flex flex-col bg-card [&>button:last-child]:hidden">
        
        {/* ── Header Banner ── */}
        <DialogHeader className="p-0 flex-shrink-0">
          <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 px-6 py-3.5 relative overflow-hidden flex items-center justify-between">
            <div className="flex items-center gap-3 relative z-10">
              <div className="flex-shrink-0 h-9 w-9 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center border border-white/20 shadow-xs">
                <ClipboardList className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-white text-base md:text-lg font-bold tracking-tight leading-tight">
                  {title || "Untitled Checklist"}
                </DialogTitle>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-white/80 text-[10px] uppercase tracking-widest font-semibold">
                    Checklist Sheet Preview
                  </span>
                  <span className="text-white/40">•</span>
                  <span className="text-white/90 text-[11px] font-medium bg-white/15 px-2 py-0.2 rounded-full border border-white/20">
                    {items.length} {items.length === 1 ? "Question" : "Questions"}
                  </span>
                </div>
              </div>
            </div>

            {/* Prominent High-Contrast Close Button */}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="relative z-10 h-8 w-8 rounded-full bg-white/20 hover:bg-white/35 active:scale-95 text-white flex items-center justify-center border border-white/30 transition-all cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-white/60 shrink-0"
              title="Close Preview"
              aria-label="Close Preview"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </DialogHeader>

        {/* ── Split Layout Container ── */}
        <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden bg-background">
          
          {/* ── Left Sidebar (Checklist Metadata) ── */}
          <div className="w-full md:w-72 lg:w-80 flex-shrink-0 border-b md:border-b-0 md:border-r border-border bg-card p-5 flex flex-col justify-between gap-4 overflow-y-auto custom-scrollbar">
            
            {/* Info Fields */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h4 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-blue-500" /> Checklist Scope
                </h4>
                <Badge variant="outline" className="text-[10px] font-mono font-semibold">
                  {checkpointFilters.length || 1} Stop{checkpointFilters.length > 1 ? "s" : ""}
                </Badge>
              </div>

              <div className="flex flex-col divide-y divide-border/40 text-xs">
                <MetaField label="Client" value={clientName || "—"} />
                <MetaField label="Company" value={companyName || clientName || "—"} />
                <MetaField label="Target Site" value={siteName || "—"} accent />
                <MetaField label="Checkpoints" value={checkpointName || `${checkpointFilters.length || 1} Stops`} />
                <MetaField
                  label="Required Roles"
                  value={Array.isArray(roles) && roles.length > 0 ? roles.join(", ") : "All Roles"}
                />
                <MetaField label="Tour Mode" value={loopType || "Sequential"} accent />
                <MetaField label="Industry" value={industry || "General Security"} />
                <MetaField label="Created By" value={createdBy || "Administrator"} />
                {(updatedAt || createdAt) && (
                  <MetaField
                    label="Date"
                    value={
                      updatedAt
                        ? formatJustDate(updatedAt)
                        : createdAt
                        ? formatJustDate(createdAt)
                        : "—"
                    }
                  />
                )}
              </div>

              {/* Description if present */}
              {description && (
                <div className="pt-3 border-t border-border space-y-1">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Tour Notes
                  </span>
                  <p className="text-xs text-muted-foreground leading-relaxed break-words bg-muted/30 p-2.5 rounded-lg border border-border/60">
                    {description}
                  </p>
                </div>
              )}
            </div>


          </div>

          {/* ── Right Panel (Questions Section) ── */}
          <div className="flex-1 min-w-0 flex flex-col bg-muted/10 overflow-hidden">
            
            {/* Top Toolbar: Title, Total, Search, Checkpoint Filters */}
            <div className="p-4 border-b border-border bg-card shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                  Checklist Questions
                </h4>
                <Badge variant="secondary" className="text-xs font-semibold px-2 py-0.5 rounded-full font-mono">
                  {filteredItems.length} of {items.length}
                </Badge>
              </div>

              <div className="flex items-center gap-2 flex-1 sm:max-w-md justify-end">
                {/* Search Bar */}
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter questions..."
                    className="h-8 pl-8 pr-7 text-xs rounded-lg border-border/80 bg-background"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Checkpoint Filter Tabs if multiple */}
                {checkpointFilters.length > 1 && (
                  <select
                    value={selectedCheckpointFilter}
                    onChange={(e) => setSelectedCheckpointFilter(e.target.value)}
                    className="h-8 px-2 text-xs border border-border/80 rounded-lg bg-background text-foreground font-medium"
                  >
                    <option value="ALL">All Stops ({checkpointFilters.length})</option>
                    {checkpointFilters.map((cp) => (
                      <option key={cp} value={cp}>{cp}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Questions List Container */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 custom-scrollbar">
              {filteredItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-20 text-muted-foreground gap-3 bg-card border border-dashed border-border rounded-2xl m-2">
                  <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
                    <ClipboardList className="h-6 w-6 opacity-40" />
                  </div>
                  <div className="text-center space-y-1">
                    <p className="text-sm font-bold text-foreground">
                      {searchQuery ? "No matching questions found" : "No questions configured yet"}
                    </p>
                    <p className="text-xs text-muted-foreground max-w-xs">
                      {searchQuery
                        ? "Try adjusting your search query or clear the filter."
                        : "Open the tour in the Composer workspace to attach questions to this checklist."}
                    </p>
                  </div>
                  {searchQuery && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSearchQuery("")}
                      className="text-xs h-7 rounded-lg"
                    >
                      Clear Search
                    </Button>
                  )}
                </div>
              ) : (
                filteredItems.map((item, index) => {
                  const respType = item.response_type || "YES_NO";
                  return (
                    <div
                      key={item.question_id || index}
                      className="p-3 rounded-xl border border-border/80 bg-card hover:border-blue-500/40 hover:shadow-xs transition-all flex flex-col gap-2 group"
                    >
                      {/* Top Row: Index, Checkpoint Tag, Question Text, Type Badge */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <span className="inline-flex items-center justify-center h-5 w-6 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-[11px] font-bold border border-blue-500/20 shrink-0 mt-0.5">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.checkpoint_name && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground bg-muted px-1.5 py-0.2 rounded border border-border/60">
                                  <MapPin className="h-2.5 w-2.5 text-emerald-500" />
                                  {item.checkpoint_name}
                                </span>
                              )}
                              <Badge
                                variant="outline"
                                className="text-[9px] font-mono uppercase font-bold px-1.5 py-0 h-4 border-border/80 text-muted-foreground"
                              >
                                {respType.replace(/_/g, " ")}
                              </Badge>
                            </div>
                            
                            <p className="text-xs font-semibold text-foreground leading-snug break-words">
                              {item.text}
                            </p>
                          </div>
                        </div>

                        {/* Right: Requirements Indicators */}
                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          {item.requires_photo && (
                            <Badge
                              variant="outline"
                              className="text-[9px] gap-1 px-1.5 py-0 h-4.5 rounded-md bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                              title="Photo evidence required"
                            >
                              <Camera className="h-2.5 w-2.5" /> Photo
                            </Badge>
                          )}
                          {item.requires_comment && (
                            <Badge
                              variant="outline"
                              className="text-[9px] gap-1 px-1.5 py-0 h-4.5 rounded-md bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                              title="Comment required on failure"
                            >
                              <MessageSquare className="h-2.5 w-2.5" /> Comment
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Bottom Row: Compact Response Preview Pills */}
                      <div className="pl-8 flex items-center gap-1.5 pt-0.5 border-t border-border/40">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mr-1">
                          Response:
                        </span>

                        {respType === "YES_NO" && (
                          <div className="inline-flex rounded-lg border border-border/80 bg-muted/30 p-0.5 gap-1">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                              Yes
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20">
                              No
                            </span>
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded text-muted-foreground">
                              N/A
                            </span>
                          </div>
                        )}

                        {respType === "SATISFACTORY_UNSATISFACTORY" && (
                          <div className="inline-flex rounded-lg border border-border/80 bg-muted/30 p-0.5 gap-1">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                              Satisfactory
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                              Unsatisfactory
                            </span>
                          </div>
                        )}

                        {respType === "RATING" && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-border/80 bg-muted/30">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <span key={star} className="text-[10px] font-mono font-bold text-amber-500 flex items-center">
                                ★ {star}
                              </span>
                            ))}
                          </div>
                        )}

                        {respType === "TEXT" && (
                          <span className="text-[10px] font-mono text-muted-foreground bg-muted/40 border border-dashed border-border px-2 py-0.5 rounded-md">
                            [ Free Text / Notes Field ]
                          </span>
                        )}

                        {respType === "MULTIPLE_CHOICE" && (
                          <div className="flex items-center gap-1 flex-wrap">
                            {Array.isArray(item.options_json) && item.options_json.length > 0 ? (
                              item.options_json.slice(0, 3).map((opt: string, optIdx: number) => (
                                <span key={optIdx} className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
                                  {opt}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] font-mono text-muted-foreground">[ Multiple Options ]</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
