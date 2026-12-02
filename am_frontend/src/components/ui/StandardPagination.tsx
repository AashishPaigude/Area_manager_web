import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface StandardPaginationProps {
  currentPage: number;
  totalPages?: number;
  totalRecords?: number;
  totalItems?: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  unit?: string;
  itemName?: string;
  className?: string;
  disabled?: boolean;
}

export function StandardPagination({
  currentPage,
  totalPages: propTotalPages,
  totalRecords: propTotalRecords,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  unit = "records",
  itemName,
  className,
  disabled = false,
}: StandardPaginationProps) {
  const resolvedTotalRecords = propTotalRecords ?? totalItems ?? 0;
  const resolvedUnit = itemName ?? unit;
  const totalPages = propTotalPages !== undefined 
    ? Math.max(1, propTotalPages) 
    : Math.max(1, Math.ceil(resolvedTotalRecords / (pageSize || 1)));

  const safeCurrentPage = Math.max(1, Math.min(currentPage, totalPages));
  const startRecord = resolvedTotalRecords === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endRecord = Math.min(safeCurrentPage * pageSize, resolvedTotalRecords);

  // Helper to generate numbered buttons
  const getPageNumbers = (): (number | string)[] => {
    if (totalPages <= 1) return [1];
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (safeCurrentPage <= 4) {
      return [1, 2, 3, 4, 5, "...", totalPages];
    }
    if (safeCurrentPage >= totalPages - 3) {
      return [
        1,
        "...",
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
      ];
    }
    return [
      1,
      "...",
      safeCurrentPage - 1,
      safeCurrentPage,
      safeCurrentPage + 1,
      "...",
      totalPages,
    ];
  };

  const pageNumbers = getPageNumbers();

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 px-4 py-3 border-t border-border bg-card/60 select-none transition-all duration-150",
        className
      )}
    >
      {/* Row 1: Left = Record summary | Right = Page X of Y */}
      <div className="flex items-center justify-between gap-4 text-xs sm:text-sm text-muted-foreground w-full">
        <div className="font-normal text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
          Showing{" "}
          <span className="font-semibold text-foreground">{startRecord}</span> to{" "}
          <span className="font-semibold text-foreground">{endRecord}</span> of{" "}
          <span className="font-semibold text-foreground">{resolvedTotalRecords}</span>{" "}
          {resolvedUnit}
        </div>

        <div className="text-xs font-medium text-muted-foreground whitespace-nowrap shrink-0">
          Page <span className="font-semibold text-foreground">{safeCurrentPage}</span> of{" "}
          <span className="font-semibold text-foreground">{Math.max(1, totalPages)}</span>
        </div>
      </div>

      {/* Row 2: Left = Per page selector | Right = Navigation buttons */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-4 w-full pt-1 border-t border-border/40 sm:border-0 sm:pt-0">
        {/* Left: Per page selector */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onPageSizeChange ? (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                Per page:
              </span>
              <Select
                value={String(pageSize)}
                onValueChange={(val) => onPageSizeChange(Number(val))}
                disabled={disabled}
              >
                <SelectTrigger
                  className="h-8 w-[72px] text-xs bg-background border-border/80 rounded-md font-medium shadow-none focus:ring-1 focus:ring-primary"
                  aria-label="Records per page"
                >
                  <SelectValue placeholder={String(pageSize)} />
                </SelectTrigger>
                <SelectContent side="top">
                  {pageSizeOptions.map((opt) => (
                    <SelectItem key={opt} value={String(opt)} className="text-xs">
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div />
          )}
        </div>

        {/* Right: Navigation controls */}
        <nav
          className="flex items-center gap-1 shrink-0 overflow-x-auto max-w-full py-0.5 self-end sm:self-auto"
          aria-label="Pagination navigation"
        >
          {/* First page button */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-full border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-35 disabled:cursor-not-allowed shrink-0 focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onPageChange(1)}
            disabled={disabled || safeCurrentPage <= 1}
            title="First page"
            aria-label="Go to first page"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </Button>

          {/* Previous page button */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-full border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-35 disabled:cursor-not-allowed shrink-0 focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
            disabled={disabled || safeCurrentPage <= 1}
            title="Previous page"
            aria-label="Go to previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>

          {/* Numbered buttons */}
          <div className="flex items-center gap-1 shrink-0">
            {pageNumbers.map((p, idx) => {
              if (typeof p === "string") {
                return (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-1 text-xs text-muted-foreground select-none shrink-0"
                    aria-hidden="true"
                  >
                    •••
                  </span>
                );
              }
              const isActive = p === safeCurrentPage;
              return (
                <Button
                  key={p}
                  type="button"
                  variant={isActive ? "default" : "outline"}
                  size="icon"
                  className={cn(
                    "h-8 w-8 rounded-full text-xs font-semibold shrink-0 transition-all focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white shadow-sm ring-1 ring-slate-900/20 dark:ring-white/20"
                      : "border-border/80 text-foreground hover:bg-muted/80 hover:text-foreground"
                  )}
                  onClick={() => onPageChange(p)}
                  disabled={disabled}
                  aria-label={`Page ${p}`}
                  aria-current={isActive ? "page" : undefined}
                >
                  {p}
                </Button>
              );
            })}
          </div>

          {/* Next page button */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-full border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-35 disabled:cursor-not-allowed shrink-0 focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onPageChange(Math.min(totalPages, safeCurrentPage + 1))}
            disabled={disabled || safeCurrentPage >= totalPages || totalPages === 0}
            title="Next page"
            aria-label="Go to next page"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>

          {/* Last page button */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-full border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-35 disabled:cursor-not-allowed shrink-0 focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onPageChange(totalPages)}
            disabled={disabled || safeCurrentPage >= totalPages || totalPages === 0}
            title="Last page"
            aria-label="Go to last page"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </Button>
        </nav>
      </div>
    </div>
  );
}

export default StandardPagination;
