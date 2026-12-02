import React, { useState, useMemo } from "react";
import Fuse from "fuse.js";
import { Check, ChevronsUpDown, Search, MapPin, X, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface SiteOption {
  id: number | string;
  name: string;
  client_name?: string | null;
  company?: string | null;
  address?: string | null;
  [key: string]: any;
}

interface SiteSelectProps {
  sites: SiteOption[];
  value: string | number | null;
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  showAllOption?: boolean;
  allOptionLabel?: string;
  allOptionValue?: string;
}

export function SiteSelect({
  sites,
  value,
  onValueChange,
  placeholder = "Select a site...",
  disabled = false,
  className,
  triggerClassName,
  showAllOption = false,
  allOptionLabel = "All Sites",
  allOptionValue = "ALL",
}: SiteSelectProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const selectedSite = useMemo(() => {
    if (!value || value === allOptionValue) return null;
    return sites.find((s) => String(s.id) === String(value)) || null;
  }, [sites, value, allOptionValue]);

  // Fuse.js fuzzy search setup
  const fuse = useMemo(() => {
    return new Fuse(sites, {
      keys: [
        { name: "name", weight: 0.6 },
        { name: "client_name", weight: 0.25 },
        { name: "company", weight: 0.25 },
        { name: "address", weight: 0.1 },
      ],
      threshold: 0.4,
      distance: 100,
      ignoreLocation: true,
      minMatchCharLength: 1,
    });
  }, [sites]);

  const filteredSites = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return sites;
    return fuse.search(q).map((result) => result.item);
  }, [fuse, searchQuery, sites]);

  const handleSelect = (val: string) => {
    onValueChange(val);
    setOpen(false);
    setSearchQuery("");
  };

  const currentLabel = useMemo(() => {
    if (value === allOptionValue || (showAllOption && (!value || value === "all" || value === "ALL"))) {
      return allOptionLabel;
    }
    if (selectedSite) {
      const client = selectedSite.client_name || selectedSite.company;
      return client ? `${selectedSite.name} (${client})` : selectedSite.name;
    }
    return placeholder;
  }, [selectedSite, value, showAllOption, allOptionLabel, allOptionValue, placeholder]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "justify-between border-border bg-background/50 text-foreground hover:bg-muted/10 font-normal h-9 px-3 text-sm transition-all duration-200",
            triggerClassName || "w-[220px] sm:w-[280px] lg:w-[320px]",
            className
          )}
        >
          <span className="flex items-center gap-2 truncate text-left flex-1 min-w-0 pr-1">
            <MapPin className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate font-medium text-xs sm:text-sm text-foreground" title={currentLabel}>
              {currentLabel}
            </span>
          </span>
          <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-[320px] sm:w-[420px] md:w-[460px] p-0 shadow-2xl rounded-xl border border-border/70 bg-card/95 backdrop-blur-md z-50"
      >
        {/* Search Header */}
        <div className="p-2.5 border-b border-border/60 bg-muted/20 flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground shrink-0 ml-1" />
          <Input
            placeholder="Fuzzy search site by name or client..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 text-xs sm:text-sm border-none bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 px-1 placeholder:text-muted-foreground"
            autoFocus
          />
          {searchQuery && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 rounded-full hover:bg-muted shrink-0 text-muted-foreground"
              onClick={() => setSearchQuery("")}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        {/* Sites List */}
        <div className="max-h-80 overflow-y-auto p-1.5 space-y-1 scrollbar-thin">
          {showAllOption && (!searchQuery || allOptionLabel.toLowerCase().includes(searchQuery.toLowerCase())) && (
            <div
              onClick={() => handleSelect(allOptionValue)}
              className={cn(
                "flex items-center justify-between p-2.5 rounded-lg text-xs sm:text-sm cursor-pointer transition-colors",
                value === allOptionValue || (!value && showAllOption)
                  ? "bg-primary/10 text-primary font-semibold"
                  : "hover:bg-muted/60 text-foreground"
              )}
            >
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary shrink-0" />
                <span>{allOptionLabel}</span>
              </div>
              {(value === allOptionValue || (!value && showAllOption)) && (
                <Check className="h-4 w-4 text-primary shrink-0 ml-2" />
              )}
            </div>
          )}

          {filteredSites.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">No sites found</p>
              <p className="text-[11px] text-muted-foreground/80">
                No site matches "{searchQuery}". Try searching with different keywords.
              </p>
            </div>
          ) : (
            filteredSites.map((site) => {
              const isSelected = String(site.id) === String(value);
              const client = site.client_name || site.company;

              return (
                <div
                  key={site.id}
                  onClick={() => handleSelect(String(site.id))}
                  className={cn(
                    "flex items-start justify-between p-2.5 rounded-lg cursor-pointer transition-all text-left group",
                    isSelected
                      ? "bg-primary/10 border border-primary/20 text-primary"
                      : "hover:bg-accent/10 hover:text-foreground text-foreground"
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1 pr-2">
                    <MapPin className={cn(
                      "h-4 w-4 mt-0.5 shrink-0 transition-colors",
                      isSelected ? "text-primary" : "text-muted-foreground group-hover:text-primary"
                    )} />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs sm:text-sm font-semibold text-foreground break-words leading-snug">
                        {site.name}
                      </div>
                      {client && (
                        <div className="text-[11px] sm:text-xs text-muted-foreground font-medium break-words leading-tight flex items-center gap-1">
                          <Building2 className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                          <span>{client}</span>
                        </div>
                      )}
                      {site.address && (
                        <div className="text-[10px] text-muted-foreground/70 truncate">
                          {site.address}
                        </div>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="h-4 w-4 text-primary shrink-0 mt-0.5 ml-2" />
                  )}
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
