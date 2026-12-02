import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { tourService } from "@/services/tourService";
import {
  MapPin,
  Compass,
  Building2,
  Users,
  Search,
  Plus,
  Trash2,
  Shield,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  X,
  Layers,
  Check,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Info,
  UserCheck,
  ExternalLink,
  UserPlus,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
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
import {
  siteAllocationService,
  OfficerAllocationSummary,
  AllocatedSiteDetail,
  AvailableSiteDetail,
  SiteAllocationRecord,
  AssignedOfficerBadge,
} from "@/services/siteAllocationService";
import { getBranches, Branch } from "@/services/visitService";
import { getStoredUserIdentity, ROLE_AREA_MANAGER } from "@/lib/auth";

export default function SiteAllocation() {
  const currentUser = getStoredUserIdentity();
  const isAreaManager = currentUser?.app_role === ROLE_AREA_MANAGER;

  // View Mode: "OFFICERS" (default) or "SITES" (site directory record)
  const [viewMode, setViewMode] = useState<"OFFICERS" | "SITES">("OFFICERS");

  // Master Data State
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>("ALL");
  const [officers, setOfficers] = useState<OfficerAllocationSummary[]>([]);
  const [loadingOfficers, setLoadingOfficers] = useState<boolean>(true);

  // Sites Directory State
  const [sitesList, setSitesList] = useState<SiteAllocationRecord[]>([]);
  const [loadingSites, setLoadingSites] = useState<boolean>(false);
  const [siteSearchQuery, setSiteSearchQuery] = useState<string>("");
  const [siteFilter, setSiteFilter] = useState<"ALL" | "MULTI" | "SINGLE" | "UNALLOCATED">("ALL");
  const [siteClientFilter, setSiteClientFilter] = useState<string>("ALL");
  const [siteCurrentPage, setSiteCurrentPage] = useState<number>(1);
  const [sitePageSize, setSitePageSize] = useState<number>(10);

  // Assign Officer to Site Dialog (from "By Site" view)
  const [assignOfficerSite, setAssignOfficerSite] = useState<SiteAllocationRecord | null>(null);
  const [isAssignOfficerModalOpen, setIsAssignOfficerModalOpen] = useState<boolean>(false);
  const [selectedOfficerOidToAssign, setSelectedOfficerOidToAssign] = useState<number | null>(null);
  const [assignOfficerNotes, setAssignOfficerNotes] = useState<string>("");
  const [isSubmittingOfficerAssign, setIsSubmittingOfficerAssign] = useState<boolean>(false);

  // Search & Filter State (Officers)
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [allocationFilter, setAllocationFilter] = useState<"ALL" | "ALLOCATED" | "UNALLOCATED">("ALL");

  // Pagination State (Officers)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Expanded Row State (Officer OIDs that are currently expanded in table)
  const [expandedOfficerOids, setExpandedOfficerOids] = useState<Record<number, boolean>>({});
  const [expandedOfficerSites, setExpandedOfficerSites] = useState<Record<number, AllocatedSiteDetail[]>>({});
  const [loadingExpandedSites, setLoadingExpandedSites] = useState<Record<number, boolean>>({});

  // Active Focused Officer for Modals
  const [activeOfficer, setActiveOfficer] = useState<OfficerAllocationSummary | null>(null);

  // Manage Sites Dialog State
  const [isManageModalOpen, setIsManageModalOpen] = useState<boolean>(false);
  const [manageSitesList, setManageSitesList] = useState<AllocatedSiteDetail[]>([]);
  const [loadingManageSites, setLoadingManageSites] = useState<boolean>(false);

  // Allocate Modal State
  const [isAllocateModalOpen, setIsAllocateModalOpen] = useState<boolean>(false);
  const [availableSites, setAvailableSites] = useState<AvailableSiteDetail[]>([]);
  const [allocatedSitesForModal, setAllocatedSitesForModal] = useState<AllocatedSiteDetail[]>([]);
  const [loadingAvailable, setLoadingAvailable] = useState<boolean>(false);
  const [loadingModalAllocated, setLoadingModalAllocated] = useState<boolean>(false);
  const [selectedSiteIds, setSelectedSiteIds] = useState<number[]>([]);
  const [modalSearch, setModalSearch] = useState<string>("");
  const [modalClientFilter, setModalClientFilter] = useState<string>("ALL");
  const [allocationNotes, setAllocationNotes] = useState<string>("");
  const [isSubmittingAllocation, setIsSubmittingAllocation] = useState<boolean>(false);

  const navigate = useNavigate();
  const [siteToursModalOpen, setSiteToursModalOpen] = useState<boolean>(false);
  const [selectedSiteForTours, setSelectedSiteForTours] = useState<AllocatedSiteDetail | null>(null);
  const [siteToursData, setSiteToursData] = useState<any>(null);
  const [loadingSiteTours, setLoadingSiteTours] = useState<boolean>(false);

  const handleOpenSiteTours = async (site: AllocatedSiteDetail) => {
    setSelectedSiteForTours(site);
    setSiteToursModalOpen(true);
    setLoadingSiteTours(true);
    try {
      const data = await tourService.getAvailableToursForSite(site.site_oid);
      setSiteToursData(data);
    } catch {
      toast.error("Failed to load tour assignments for this site");
    } finally {
      setLoadingSiteTours(false);
    }
  };

  // Deallocate Confirmation State
  const [deallocatingRecord, setDeallocatingRecord] = useState<{
    allocation_oid: number;
    site_name: string;
    officer_name: string;
    officer_oid?: number;
  } | null>(null);
  const [isDeallocating, setIsDeallocating] = useState<boolean>(false);
  const [deallocateNotes, setDeallocateNotes] = useState<string>("");

  // Reset to first page when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, allocationFilter, selectedBranch]);

  useEffect(() => {
    setSiteCurrentPage(1);
  }, [siteSearchQuery, siteClientFilter, siteFilter, selectedBranch]);

  // Load branches
  useEffect(() => {
    async function loadBranches() {
      try {
        const branchList = await getBranches();
        setBranches(branchList || []);
      } catch (err: any) {
        console.error("Failed to load branches:", err);
      }
    }
    loadBranches();
  }, []);

  // Fetch Officers List
  const fetchOfficers = useCallback(async () => {
    try {
      setLoadingOfficers(true);
      const branchParam = selectedBranch === "ALL" ? null : Number(selectedBranch);
      const data = await siteAllocationService.getOfficersSummary(branchParam);
      setOfficers(data || []);
    } catch (err: any) {
      console.error("Failed to load officers:", err);
      toast.error("Failed to load Field Officers.");
    } finally {
      setLoadingOfficers(false);
    }
  }, [selectedBranch]);

  // Fetch Sites Directory List
  const fetchSites = useCallback(async () => {
    try {
      setLoadingSites(true);
      const branchParam = selectedBranch === "ALL" ? null : Number(selectedBranch);
      const data = await siteAllocationService.getSitesSummary(branchParam);
      setSitesList(data || []);
    } catch (err: any) {
      console.error("Failed to load sites allocation directory:", err);
      toast.error("Failed to load sites directory.");
    } finally {
      setLoadingSites(false);
    }
  }, [selectedBranch]);

  useEffect(() => {
    fetchOfficers();
    fetchSites();
  }, [fetchOfficers, fetchSites]);

  // Toggle Accordion Expansion for an Officer Row
  const toggleRowExpansion = async (officer: OfficerAllocationSummary) => {
    const oid = officer.employee_oid;
    const isCurrentlyExpanded = Boolean(expandedOfficerOids[oid]);

    setExpandedOfficerOids((prev) => ({ ...prev, [oid]: !isCurrentlyExpanded }));

    // If opening and not yet loaded, fetch the allocated sites
    if (!isCurrentlyExpanded && !expandedOfficerSites[oid]) {
      try {
        setLoadingExpandedSites((prev) => ({ ...prev, [oid]: true }));
        const sites = await siteAllocationService.getOfficerAllocatedSites(oid);
        setExpandedOfficerSites((prev) => ({ ...prev, [oid]: sites || [] }));
      } catch (err: any) {
        console.error("Failed to load sites for expansion:", err);
        toast.error("Failed to load allocated sites for officer.");
      } finally {
        setLoadingExpandedSites((prev) => ({ ...prev, [oid]: false }));
      }
    }
  };

  // Open Manage Sites Dialog
  const handleOpenManageModal = async (officer: OfficerAllocationSummary) => {
    setActiveOfficer(officer);
    setIsManageModalOpen(true);
    try {
      setLoadingManageSites(true);
      const sites = await siteAllocationService.getOfficerAllocatedSites(officer.employee_oid);
      setManageSitesList(sites || []);
      setExpandedOfficerSites((prev) => ({ ...prev, [officer.employee_oid]: sites || [] }));
    } catch (err: any) {
      console.error("Failed to load sites for modal:", err);
      toast.error("Failed to load allocated sites for officer.");
      setManageSitesList([]);
    } finally {
      setLoadingManageSites(false);
    }
  };

  // Open Allocate Modal
  const handleOpenAllocateModal = async (officer: OfficerAllocationSummary) => {
    setActiveOfficer(officer);
    setIsAllocateModalOpen(true);
    setSelectedSiteIds([]);
    setModalSearch("");
    setModalClientFilter("ALL");
    setAllocationNotes("");

    try {
      setLoadingAvailable(true);
      setLoadingModalAllocated(true);
      const [allocated, available] = await Promise.all([
        siteAllocationService.getOfficerAllocatedSites(officer.employee_oid),
        siteAllocationService.getOfficerAvailableSites(officer.employee_oid),
      ]);
      setAllocatedSitesForModal(allocated || []);
      setAvailableSites(available || []);
    } catch (err: any) {
      console.error("Failed to load available sites:", err);
      toast.error(err.response?.data?.detail || "Failed to load sites.");
      setAllocatedSitesForModal([]);
      setAvailableSites([]);
    } finally {
      setLoadingAvailable(false);
      setLoadingModalAllocated(false);
    }
  };

  // Batch selection helpers for Allocate Modal
  const handleSelectAllFiltered = () => {
    const currentFilteredIds = filteredAvailableSites.map((s) => s.site_oid);
    setSelectedSiteIds((prev) => Array.from(new Set([...prev, ...currentFilteredIds])));
  };

  const handleDeselectAll = () => {
    const currentFilteredIds = new Set(filteredAvailableSites.map((s) => s.site_oid));
    setSelectedSiteIds((prev) => prev.filter((id) => !currentFilteredIds.has(id)));
  };

  const toggleSiteSelection = (siteOid: number) => {
    setSelectedSiteIds((prev) =>
      prev.includes(siteOid) ? prev.filter((id) => id !== siteOid) : [...prev, siteOid]
    );
  };

  // Submit Allocation to Officer
  const handleConfirmAllocation = async () => {
    if (!activeOfficer || selectedSiteIds.length === 0) {
      toast.warning("Please select at least one site to allocate.");
      return;
    }

    try {
      setIsSubmittingAllocation(true);
      const res = await siteAllocationService.allocateSites({
        employee_oid: activeOfficer.employee_oid,
        site_oids: selectedSiteIds,
        notes: allocationNotes.trim() || undefined,
      });

      toast.success(res.message || "Sites successfully allocated.");
      setIsAllocateModalOpen(false);

      // Refresh officers & sites lists
      await Promise.all([fetchOfficers(), fetchSites()]);

      // Refresh manage modal if open
      if (isManageModalOpen && activeOfficer) {
        const updatedSites = await siteAllocationService.getOfficerAllocatedSites(activeOfficer.employee_oid);
        setManageSitesList(updatedSites || []);
        setExpandedOfficerSites((prev) => ({ ...prev, [activeOfficer.employee_oid]: updatedSites || [] }));
      } else if (expandedOfficerOids[activeOfficer.employee_oid]) {
        const updatedSites = await siteAllocationService.getOfficerAllocatedSites(activeOfficer.employee_oid);
        setExpandedOfficerSites((prev) => ({ ...prev, [activeOfficer.employee_oid]: updatedSites || [] }));
      }

      // Refresh allocate modal if open
      if (isAllocateModalOpen && activeOfficer) {
        const [updatedAllocated, updatedAvailable] = await Promise.all([
          siteAllocationService.getOfficerAllocatedSites(activeOfficer.employee_oid),
          siteAllocationService.getOfficerAvailableSites(activeOfficer.employee_oid),
        ]);
        setAllocatedSitesForModal(updatedAllocated || []);
        setAvailableSites(updatedAvailable || []);
      }
    } catch (err: any) {
      console.error("Allocation failed:", err);
      toast.error(err.response?.data?.detail || "Failed to allocate sites.");
    } finally {
      setIsSubmittingAllocation(false);
    }
  };

  // Open Assign Officer to Site Dialog (from "By Site" view)
  const handleOpenAssignOfficerToSite = (site: SiteAllocationRecord) => {
    setAssignOfficerSite(site);
    setSelectedOfficerOidToAssign(null);
    setAssignOfficerNotes("");
    setIsAssignOfficerModalOpen(true);
  };

  // Confirm Assign Officer to Site
  const handleConfirmAssignOfficerToSite = async () => {
    if (!assignOfficerSite || !selectedOfficerOidToAssign) {
      toast.warning("Please select a Field Officer to allocate.");
      return;
    }

    try {
      setIsSubmittingOfficerAssign(true);
      const res = await siteAllocationService.allocateSites({
        employee_oid: selectedOfficerOidToAssign,
        site_oids: [assignOfficerSite.site_oid],
        notes: assignOfficerNotes.trim() || undefined,
      });

      toast.success(res.message || "Officer allocated to site.");
      setIsAssignOfficerModalOpen(false);
      setAssignOfficerSite(null);
      setSelectedOfficerOidToAssign(null);
      setAssignOfficerNotes("");

      await Promise.all([fetchOfficers(), fetchSites()]);
    } catch (err: any) {
      console.error("Failed to allocate officer to site:", err);
      toast.error(err.response?.data?.detail || "Failed to allocate officer.");
    } finally {
      setIsSubmittingOfficerAssign(false);
    }
  };

  // Trigger Deallocation Confirmation from Officer View
  const handleRequestDeallocation = (site: AllocatedSiteDetail, officer: OfficerAllocationSummary) => {
    setDeallocatingRecord({
      allocation_oid: site.allocation_oid,
      site_name: site.site_name,
      officer_name: `${officer.name} (${officer.emp_code})`,
      officer_oid: officer.employee_oid,
    });
    setDeallocateNotes("");
  };

  // Trigger Deallocation Confirmation from Site View
  const handleRequestDeallocationFromSiteView = (site: SiteAllocationRecord, officer: AssignedOfficerBadge) => {
    if (!officer.allocation_oid) return;
    setDeallocatingRecord({
      allocation_oid: officer.allocation_oid,
      site_name: site.site_name,
      officer_name: `${officer.name} (${officer.emp_code || ""})`,
      officer_oid: officer.employee_oid,
    });
    setDeallocateNotes("");
  };

  // Confirm Deallocation
  const handleConfirmDeallocation = async () => {
    if (!deallocatingRecord) return;

    const { allocation_oid, officer_oid } = deallocatingRecord;

    try {
      setIsDeallocating(true);
      const res = await siteAllocationService.deallocateSite({
        allocation_oid,
        notes: deallocateNotes.trim() || undefined,
      });

      toast.success(res.message || "Site allocation deactivated.");
      setDeallocatingRecord(null);
      setDeallocateNotes("");

      // Refresh officers list & sites directory
      await Promise.all([fetchOfficers(), fetchSites()]);

      // Refresh modal list if open
      if (isManageModalOpen && activeOfficer) {
        const updatedSites = await siteAllocationService.getOfficerAllocatedSites(activeOfficer.employee_oid);
        setManageSitesList(updatedSites || []);
        setExpandedOfficerSites((prev) => ({ ...prev, [activeOfficer.employee_oid]: updatedSites || [] }));
      } else if (officer_oid && expandedOfficerOids[officer_oid]) {
        const updatedSites = await siteAllocationService.getOfficerAllocatedSites(officer_oid);
        setExpandedOfficerSites((prev) => ({ ...prev, [officer_oid]: updatedSites || [] }));
      }

      // Refresh allocate modal if open
      if (isAllocateModalOpen && activeOfficer) {
        const [updatedAllocated, updatedAvailable] = await Promise.all([
          siteAllocationService.getOfficerAllocatedSites(activeOfficer.employee_oid),
          siteAllocationService.getOfficerAvailableSites(activeOfficer.employee_oid),
        ]);
        setAllocatedSitesForModal(updatedAllocated || []);
        setAvailableSites(updatedAvailable || []);
      }
    } catch (err: any) {
      console.error("Deallocation failed:", err);
      toast.error(err.response?.data?.detail || "Failed to deallocate site.");
    } finally {
      setIsDeallocating(false);
    }
  };

  // Filtered Officers List
  const filteredOfficers = useMemo(() => {
    return officers.filter((o) => {
      const matchQuery =
        !searchQuery.trim() ||
        o.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (o.emp_code && o.emp_code.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (o.branch_name && o.branch_name.toLowerCase().includes(searchQuery.toLowerCase()));

      if (!matchQuery) return false;
      if (allocationFilter === "ALLOCATED") return o.active_sites_count > 0;
      if (allocationFilter === "UNALLOCATED") return o.active_sites_count === 0;
      return true;
    });
  }, [officers, searchQuery, allocationFilter]);

  // Unique Clients for Sites Directory Filter
  const siteClients = useMemo(() => {
    const clients = new Set<string>();
    sitesList.forEach((s) => {
      if (s.client_name) clients.add(s.client_name);
    });
    return Array.from(clients).sort();
  }, [sitesList]);

  // Filtered Sites Directory List
  const filteredSites = useMemo(() => {
    return sitesList.filter((site) => {
      // 1. Text Search
      if (siteSearchQuery.trim()) {
        const q = siteSearchQuery.toLowerCase().trim();
        const matchName = site.site_name.toLowerCase().includes(q);
        const matchUnit = site.unit_code ? site.unit_code.toLowerCase().includes(q) : false;
        const matchClient = site.client_name ? site.client_name.toLowerCase().includes(q) : false;
        const matchOfficer = site.assigned_officers.some(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            (o.emp_code && o.emp_code.toLowerCase().includes(q))
        );
        if (!matchName && !matchUnit && !matchClient && !matchOfficer) {
          return false;
        }
      }

      // 2. Client Filter
      if (siteClientFilter !== "ALL" && site.client_name !== siteClientFilter) {
        return false;
      }

      // 3. Status Filter
      if (siteFilter === "MULTI" && site.total_officers <= 1) return false;
      if (siteFilter === "SINGLE" && site.total_officers !== 1) return false;
      if (siteFilter === "UNALLOCATED" && site.total_officers !== 0) return false;

      return true;
    });
  }, [sitesList, siteSearchQuery, siteClientFilter, siteFilter]);

  // Pagination Computations (Officers)
  const totalItems = filteredOfficers.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedOfficers = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredOfficers.slice(start, start + pageSize);
  }, [filteredOfficers, safeCurrentPage, pageSize]);

  // Pagination Computations (Sites)
  const totalSiteItems = filteredSites.length;
  const totalSitePages = Math.max(1, Math.ceil(totalSiteItems / sitePageSize));
  const safeSiteCurrentPage = Math.min(Math.max(1, siteCurrentPage), totalSitePages);

  const paginatedSites = useMemo(() => {
    const start = (safeSiteCurrentPage - 1) * sitePageSize;
    return filteredSites.slice(start, start + sitePageSize);
  }, [filteredSites, safeSiteCurrentPage, sitePageSize]);

  // Eligible officers available to assign to assignOfficerSite
  const eligibleOfficersForSelectedSite = useMemo(() => {
    if (!assignOfficerSite) return [];
    const assignedIds = new Set(assignOfficerSite.assigned_officers.map((o) => o.employee_oid));
    return officers.filter(
      (off) => off.branch_oid === assignOfficerSite.branch_oid && !assignedIds.has(off.employee_oid)
    );
  }, [assignOfficerSite, officers]);

  // Available Sites Filtering inside the Allocate Modal
  const modalClients = useMemo(() => {
    const clients = new Set<string>();
    availableSites.forEach((s) => {
      if (s.client_name) clients.add(s.client_name);
    });
    return Array.from(clients).sort();
  }, [availableSites]);

  const filteredAvailableSites = useMemo(() => {
    const list = availableSites.filter((s) => {
      if (modalClientFilter !== "ALL" && s.client_name !== modalClientFilter) {
        return false;
      }
      if (modalSearch.trim()) {
        const q = modalSearch.toLowerCase().trim();
        const matchName = s.site_name.toLowerCase().includes(q);
        const matchUnit = s.unit_code ? s.unit_code.toLowerCase().includes(q) : false;
        const matchClient = s.client_name ? s.client_name.toLowerCase().includes(q) : false;
        const matchOfficer = s.assigned_officers
          ? s.assigned_officers.some(
              (o) =>
                o.name.toLowerCase().includes(q) ||
                (o.emp_code && o.emp_code.toLowerCase().includes(q))
            )
          : false;
        return matchName || matchUnit || matchClient || matchOfficer;
      }
      return true;
    });

    // Sort: sites already allocated to other officers appear first, then alphabetically
    return list.sort((a, b) => {
      const aHas = (a.assigned_officers?.length || 0) > 0 ? 1 : 0;
      const bHas = (b.assigned_officers?.length || 0) > 0 ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      return a.site_name.localeCompare(b.site_name);
    });
  }, [availableSites, modalSearch, modalClientFilter]);

  // KPI Metrics Calculations
  const officersWithSitesCount = useMemo(() => {
    return officers.filter((o) => o.active_sites_count > 0).length;
  }, [officers]);

  const unassignedOfficersCount = useMemo(() => {
    return officers.filter((o) => o.active_sites_count === 0).length;
  }, [officers]);

  const totalActiveAllocationsCount = useMemo(() => {
    return officers.reduce((sum, o) => sum + o.active_sites_count, 0);
  }, [officers]);

  // Sites Directory KPI Metrics
  const multiOfficerSitesCount = useMemo(() => {
    return sitesList.filter((s) => s.total_officers > 1).length;
  }, [sitesList]);

  const singleOfficerSitesCount = useMemo(() => {
    return sitesList.filter((s) => s.total_officers === 1).length;
  }, [sitesList]);

  const unallocatedSitesCount = useMemo(() => {
    return sitesList.filter((s) => s.total_officers === 0).length;
  }, [sitesList]);

  // Format Helper for Timestamps
  const formatTimestamp = (isoString?: string | null) => {
    if (!isoString) return "—";
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  const getPaginationNumbers = (curr: number, max: number) => {
    const delta = 1;
    const range: (number | string)[] = [];
    for (let i = Math.max(2, curr - delta); i <= Math.min(max - 1, curr + delta); i++) {
      range.push(i);
    }
    if (curr - delta > 2) range.unshift("...");
    if (curr + delta < max - 1) range.push("...");
    range.unshift(1);
    if (max > 1) range.push(max);
    return Array.from(new Set(range));
  };

  return (
    <div className="space-y-6">
      {/* Top Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Site Allocation</h1>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage operational site assignments across Field Officers. Sites can be shared among multiple officers with full traceability.
          </p>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-xl border border-border/60 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("OFFICERS")}
            className={cn(
              "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-2",
              viewMode === "OFFICERS"
                ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Users className="h-3.5 w-3.5" />
            <span>By Field Officer</span>
            <span className="font-mono-data text-[10px] px-1.5 py-0.2 rounded-full bg-muted font-bold">
              {officers.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("SITES")}
            className={cn(
              "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-2",
              viewMode === "SITES"
                ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>By Site</span>
            <span className="font-mono-data text-[10px] px-1.5 py-0.2 rounded-full bg-muted font-bold">
              {sitesList.length}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      {viewMode === "OFFICERS" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          {/* Card 1: Total Field Officers */}
          <Card className="kpi-card kpi-card-blue border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-blue-500"
                      style={{ boxShadow: "0 0 6px rgba(59, 130, 246, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Field Officers
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-blue-600 dark:text-blue-400">
                    {loadingOfficers ? "—" : officers.length}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">Eligible personnel</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-blue">
                  <Users className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Allocated Officers */}
          <Card className="kpi-card kpi-card-green border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-emerald-500"
                      style={{ boxShadow: "0 0 6px rgba(16, 185, 129, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Active Coverage
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-emerald-600 dark:text-emerald-400">
                    {loadingOfficers ? "—" : officersWithSitesCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">With active sites</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-green">
                  <UserCheck className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Unassigned Officers */}
          <Card className="kpi-card kpi-card-amber border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-amber-500"
                      style={{ boxShadow: "0 0 6px rgba(245, 158, 11, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Unassigned
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-amber-600 dark:text-amber-400">
                    {loadingOfficers ? "—" : unassignedOfficersCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">No sites allocated</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-amber">
                  <AlertCircle className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 4: Allocated Sites */}
          <Card className="kpi-card kpi-card-purple border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-indigo-500"
                      style={{ boxShadow: "0 0 6px rgba(99, 102, 241, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Allocated Sites
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-indigo-600 dark:text-indigo-400">
                    {loadingOfficers ? "—" : totalActiveAllocationsCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">Total assignments</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-purple">
                  <Layers className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          {/* Card 1: Total Sites */}
          <Card className="kpi-card kpi-card-blue border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-blue-500"
                      style={{ boxShadow: "0 0 6px rgba(59, 130, 246, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Total Sites
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-blue-600 dark:text-blue-400">
                    {loadingSites ? "—" : sitesList.length}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">Operational branch sites</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-blue">
                  <Building2 className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Shared / Multi-Officer Sites */}
          <Card className="kpi-card kpi-card-purple border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-indigo-500"
                      style={{ boxShadow: "0 0 6px rgba(99, 102, 241, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Multi-Officer (Shared)
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-indigo-600 dark:text-indigo-400">
                    {loadingSites ? "—" : multiOfficerSitesCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">Assigned to 2+ officers</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-purple">
                  <Users className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Single Officer Sites */}
          <Card className="kpi-card kpi-card-green border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-emerald-500"
                      style={{ boxShadow: "0 0 6px rgba(16, 185, 129, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Single Officer
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-emerald-600 dark:text-emerald-400">
                    {loadingSites ? "—" : singleOfficerSitesCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">Exclusively covered</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-green">
                  <CheckCircle2 className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 4: Unallocated Sites */}
          <Card className="kpi-card kpi-card-amber border border-border/60 shadow-sm min-w-0 max-w-full overflow-hidden">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2 w-2 rounded-full bg-amber-500"
                      style={{ boxShadow: "0 0 6px rgba(245, 158, 11, 0.8)" }}
                    />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground leading-none">
                      Unallocated Sites
                    </p>
                  </div>
                  <p className="text-2xl font-extrabold font-mono-data tracking-tight pt-0.5 text-amber-600 dark:text-amber-400">
                    {loadingSites ? "—" : unallocatedSitesCount}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-medium">Pending assignment</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 kpi-icon-amber">
                  <AlertCircle className="h-4.5 w-4.5" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Governance Console Card */}
      <Card className="border border-border/60 overflow-hidden shadow-sm w-full max-w-full">
        {/* Console Header Bar */}
        <div className="px-4 py-3 bg-muted/40 border-b flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="font-bold text-foreground">
              {viewMode === "OFFICERS"
                ? "Field Officer Site Governance Console"
                : "Site Allocation Register & Officer Coverage"}
            </span>
            <span className="text-[11px] font-normal text-muted-foreground">
              {viewMode === "OFFICERS"
                ? `(${filteredOfficers.length} Officers Listed)`
                : `(${filteredSites.length} Sites Listed)`}
            </span>
          </div>

          {/* Top Controls: Branch Filter & Refresh */}
          <div className="flex items-center gap-2.5 ml-auto">
            {branches.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Branch:
                </span>
                <Select value={selectedBranch} onValueChange={setSelectedBranch}>
                  <SelectTrigger className="h-8 text-xs border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors px-3 rounded-md min-w-[170px]">
                    <SelectValue placeholder="Select Branch" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Authorized Branches</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.oid} value={String(b.oid)}>
                        {b.name} {b.short_name ? `(${b.short_name})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                fetchOfficers();
                fetchSites();
              }}
              disabled={loadingOfficers || loadingSites}
              className="btn-white-fill h-8 text-xs gap-1.5 shadow-sm px-3"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", (loadingOfficers || loadingSites) && "animate-spin")}
              />
              Refresh
            </Button>
          </div>
        </div>

        {/* VIEW 1: BY FIELD OFFICER */}
        {viewMode === "OFFICERS" && (
          <>
            {/* Filter Bar */}
            <div className="px-4 py-3 border-b border-border/40 bg-card/60">
              <div className="flex flex-wrap items-center gap-3">
                {/* Search Box */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search officer name, employee code, or branch..."
                    className="pl-8 h-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 shadow-sm min-w-[260px] max-w-[360px]"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Status Dropdown */}
                <select
                  value={allocationFilter}
                  onChange={(e) => setAllocationFilter(e.target.value as any)}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-foreground text-xs h-8 px-3 rounded-md focus:outline-none focus:ring-1 focus:ring-primary shadow-sm min-w-[190px]"
                >
                  <option value="ALL">All Officers ({officers.length})</option>
                  <option value="ALLOCATED">With Allocated Sites ({officersWithSitesCount})</option>
                  <option value="UNALLOCATED">No Sites Allocated ({unassignedOfficersCount})</option>
                </select>

                {/* Active Filters Reset */}
                {(searchQuery || allocationFilter !== "ALL" || selectedBranch !== "ALL") && (
                  <div className="flex items-center gap-3 text-xs ml-auto">
                    <span className="text-muted-foreground">
                      Showing <span className="font-bold text-primary font-mono-data">{filteredOfficers.length}</span> of {officers.length}
                    </span>
                    <Button
                      variant="link"
                      className="h-auto p-0 text-blue-600 dark:text-blue-400 font-bold hover:no-underline text-xs"
                      onClick={() => {
                        setSearchQuery("");
                        setAllocationFilter("ALL");
                        setSelectedBranch("ALL");
                      }}
                    >
                      Reset Filters
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead>
                  <tr className="border-b bg-muted/30">
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Field Officer
                    </th>
                    <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Employee ID
                    </th>
                    <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Branch Scope
                    </th>
                    <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Allocated Sites
                    </th>
                    <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Coverage Status
                    </th>
                    <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {loadingOfficers ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="px-4 py-3 text-left">
                          <div className="h-3.5 bg-muted rounded w-36 mb-1" />
                          <div className="h-2.5 bg-muted/60 rounded w-20" />
                        </td>
                        <td className="px-4 py-3 text-center"><div className="h-3.5 bg-muted rounded w-16 mx-auto" /></td>
                        <td className="px-4 py-3 text-center"><div className="h-3.5 bg-muted rounded w-24 mx-auto" /></td>
                        <td className="px-4 py-3 text-center"><div className="h-4 bg-muted rounded w-16 mx-auto" /></td>
                        <td className="px-4 py-3 text-center"><div className="h-4 bg-muted rounded w-20 mx-auto" /></td>
                        <td className="px-4 py-3 text-right"><div className="h-7 bg-muted rounded w-32 ml-auto" /></td>
                      </tr>
                    ))
                  ) : officers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground text-sm">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Users className="h-8 w-8 text-muted-foreground/40" />
                          <span className="font-semibold text-foreground">No Field Officers Available</span>
                          <span className="text-xs text-muted-foreground">
                            No authorized field officers found under your management scope.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredOfficers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground text-sm">
                        No Field Officers match the selected search and filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedOfficers.map((officer) => {
                      const hasSites = officer.active_sites_count > 0;

                      return (
                        <tr
                          key={officer.employee_oid}
                          className={cn(
                            "hover:bg-muted/20 transition-colors",
                            hasSites ? "bg-emerald-500/[0.015]" : ""
                          )}
                        >
                          {/* Officer Name */}
                          <td className="px-4 py-3 text-left">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground text-xs leading-tight">
                                {officer.name}
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground font-mono-data leading-none mt-1">
                              OID: {officer.employee_oid}
                            </div>
                          </td>

                          {/* Employee Code */}
                          <td className="px-4 py-3 text-center">
                            <span className="font-mono-data text-xs font-medium text-foreground">
                              {officer.emp_code}
                            </span>
                          </td>

                          {/* Branch */}
                          <td className="px-4 py-3 text-center text-xs text-muted-foreground">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-muted-foreground/60" />
                              <span className="font-medium text-foreground">{officer.branch_name}</span>
                            </div>
                          </td>

                          {/* Allocated Sites Count */}
                          <td className="px-4 py-3 text-center">
                            <span
                              className={cn(
                                "text-xs font-mono-data font-semibold",
                                hasSites
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-amber-600 dark:text-amber-400"
                              )}
                            >
                              {officer.active_sites_count} {officer.active_sites_count === 1 ? "Site" : "Sites"}
                            </span>
                          </td>

                          {/* Coverage Status */}
                          <td className="px-4 py-3 text-center">
                            <span
                              className={cn(
                                "text-xs font-semibold",
                                hasSites
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-amber-600 dark:text-amber-400"
                              )}
                            >
                              {hasSites ? "Allocated" : "Unallocated"}
                            </span>
                          </td>

                          {/* Inline Actions */}
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              {/* Allocate Button */}
                              <Button
                                size="sm"
                                onClick={() => handleOpenAllocateModal(officer)}
                                className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none px-2.5 rounded-md gap-1 inline-flex items-center"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Allocate
                              </Button>

                              {/* Allocated Button */}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenManageModal(officer)}
                                className="btn-white-fill h-7 text-xs px-2.5 rounded-md gap-1 inline-flex items-center font-medium"
                              >
                                <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                                Allocated
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile View: Clean Responsive Cards */}
            <div className="block md:hidden divide-y divide-border/40">
              {loadingOfficers ? (
                <div className="p-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>Loading Field Officers...</span>
                </div>
              ) : officers.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  <span className="font-semibold text-foreground">No Field Officers Available</span>
                </div>
              ) : filteredOfficers.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  No Field Officers match the selected filters.
                </div>
              ) : (
                paginatedOfficers.map((officer) => {
                  const hasSites = officer.active_sites_count > 0;

                  return (
                    <div key={officer.employee_oid} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground text-sm">{officer.name}</span>
                          </div>
                          <div className="text-xs text-muted-foreground font-mono-data mt-0.5">
                            Emp Code: {officer.emp_code} • Branch: {officer.branch_name}
                          </div>
                        </div>

                        <Badge
                          className={cn(
                            "text-[10px] font-mono-data font-bold",
                            hasSites
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                          )}
                        >
                          {officer.active_sites_count} {officer.active_sites_count === 1 ? "Site" : "Sites"}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2 pt-1 border-t border-border/30">
                        <Button
                          size="sm"
                          onClick={() => handleOpenAllocateModal(officer)}
                          className="flex-1 h-8 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none rounded-lg"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" />
                          Allocate Sites
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenManageModal(officer)}
                          className="flex-1 btn-white-fill h-8 text-xs rounded-lg"
                        >
                          <MapPin className="h-3.5 w-3.5 mr-1" />
                          Allocated
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination Controls for Officers */}
            {!loadingOfficers && totalItems > 0 && (
              <div className="px-4 py-3 bg-muted/20 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-3">
                  <span>
                    Showing <span className="font-bold text-foreground font-mono-data">{(safeCurrentPage - 1) * pageSize + 1}</span> to{" "}
                    <span className="font-bold text-foreground font-mono-data">{Math.min(safeCurrentPage * pageSize, totalItems)}</span> of{" "}
                    <span className="font-bold text-primary font-mono-data">{totalItems}</span> officers
                  </span>

                  <div className="flex items-center gap-1.5 ml-2">
                    <span className="text-[11px] text-muted-foreground">Per page:</span>
                    <Select
                      value={String(pageSize)}
                      onValueChange={(val) => {
                        setPageSize(Number(val));
                        setCurrentPage(1);
                      }}
                    >
                      <SelectTrigger className="h-7 w-16 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="5">5</SelectItem>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="20">20</SelectItem>
                        <SelectItem value="50">50</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(1)}
                    disabled={safeCurrentPage === 1}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronsLeft className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safeCurrentPage === 1}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>

                  <div className="flex items-center gap-1">
                    {getPaginationNumbers(safeCurrentPage, totalPages).map((p, idx) =>
                      p === "..." ? (
                        <span key={`dots-${idx}`} className="px-1 text-muted-foreground font-mono-data text-xs">
                          ...
                        </span>
                      ) : (
                        <Button
                          key={`page-${p}`}
                          variant={safeCurrentPage === p ? "default" : "outline"}
                          size="sm"
                          onClick={() => setCurrentPage(Number(p))}
                          className={`h-7 min-w-[28px] px-2 text-xs rounded-md font-mono-data ${
                            safeCurrentPage === p
                              ? "bg-primary text-primary-foreground font-bold shadow-xs hover:bg-primary/90"
                              : "btn-white-fill"
                          }`}
                        >
                          {p}
                        </Button>
                      )
                    )}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safeCurrentPage === totalPages}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={safeCurrentPage === totalPages}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronsRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {/* VIEW 2: BY SITE (ALLOCATION DIRECTORY & RECORD) */}
        {viewMode === "SITES" && (
          <>
            {/* Filter Bar for Sites */}
            <div className="px-4 py-3 border-b border-border/40 bg-card/60">
              <div className="flex flex-wrap items-center gap-3">
                {/* Search Box */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
                  <Input
                    value={siteSearchQuery}
                    onChange={(e) => setSiteSearchQuery(e.target.value)}
                    placeholder="Search site, client, unit code, or officer name/ID..."
                    className="pl-8 h-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 shadow-sm min-w-[280px] max-w-[380px]"
                  />
                  {siteSearchQuery && (
                    <button
                      onClick={() => setSiteSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Status Dropdown */}
                <select
                  value={siteFilter}
                  onChange={(e) => setSiteFilter(e.target.value as any)}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-foreground text-xs h-8 px-3 rounded-md focus:outline-none focus:ring-1 focus:ring-primary shadow-sm min-w-[200px]"
                >
                  <option value="ALL">All Sites ({sitesList.length})</option>
                  <option value="MULTI">Multi-Officer / Shared ({multiOfficerSitesCount})</option>
                  <option value="SINGLE">Single Officer ({singleOfficerSitesCount})</option>
                  <option value="UNALLOCATED">Unallocated ({unallocatedSitesCount})</option>
                </select>

                {/* Client Dropdown Filter */}
                {siteClients.length > 0 && (
                  <Select value={siteClientFilter} onValueChange={setSiteClientFilter}>
                    <SelectTrigger className="h-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 min-w-[180px]">
                      <SelectValue placeholder="Filter Client" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Clients ({siteClients.length})</SelectItem>
                      {siteClients.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {/* Active Filters Reset */}
                {(siteSearchQuery || siteFilter !== "ALL" || siteClientFilter !== "ALL" || selectedBranch !== "ALL") && (
                  <div className="flex items-center gap-3 text-xs ml-auto">
                    <span className="text-muted-foreground">
                      Showing <span className="font-bold text-primary font-mono-data">{filteredSites.length}</span> of {sitesList.length}
                    </span>
                    <Button
                      variant="link"
                      className="h-auto p-0 text-blue-600 dark:text-blue-400 font-bold hover:no-underline text-xs"
                      onClick={() => {
                        setSiteSearchQuery("");
                        setSiteFilter("ALL");
                        setSiteClientFilter("ALL");
                        setSelectedBranch("ALL");
                      }}
                    >
                      Reset Filters
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Table View for Sites */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[850px]">
                <thead>
                  <tr className="border-b bg-muted/30">
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Site Name & Unit
                    </th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Client
                    </th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Branch
                    </th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Allocated Field Officers (Record)
                    </th>
                    <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Coverage
                    </th>
                    <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {loadingSites ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="px-4 py-3 text-left">
                          <div className="h-3.5 bg-muted rounded w-40 mb-1" />
                          <div className="h-2.5 bg-muted/60 rounded w-20" />
                        </td>
                        <td className="px-4 py-3 text-left"><div className="h-3.5 bg-muted rounded w-28" /></td>
                        <td className="px-4 py-3 text-left"><div className="h-3.5 bg-muted rounded w-24" /></td>
                        <td className="px-4 py-3 text-left"><div className="h-5 bg-muted rounded w-48" /></td>
                        <td className="px-4 py-3 text-center"><div className="h-4 bg-muted rounded w-20 mx-auto" /></td>
                        <td className="px-4 py-3 text-center"><div className="h-7 bg-muted rounded w-28 mx-auto" /></td>
                      </tr>
                    ))
                  ) : sitesList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground text-sm">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Building2 className="h-8 w-8 text-muted-foreground/40" />
                          <span className="font-semibold text-foreground">No Sites Found</span>
                          <span className="text-xs text-muted-foreground">
                            No operational sites found in your authorized branch scope.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredSites.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground text-sm">
                        No sites match the selected search and filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedSites.map((site) => {
                      const isMulti = site.total_officers > 1;
                      const isSingle = site.total_officers === 1;

                      return (
                        <tr
                          key={site.site_oid}
                          className={cn(
                            "hover:bg-muted/20 transition-colors",
                            isMulti ? "bg-indigo-500/[0.015]" : isSingle ? "bg-emerald-500/[0.015]" : ""
                          )}
                        >
                          {/* Site Name & Unit */}
                          <td className="px-4 py-3 text-left">
                            <div className="font-semibold text-foreground text-xs leading-tight">
                              {site.site_name}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-mono-data mt-1">
                              <span>OID: #{site.site_oid}</span>
                              {site.unit_code && (
                                <>
                                  <span>•</span>
                                  <span>Unit: {site.unit_code}</span>
                                </>
                              )}
                            </div>
                          </td>

                          {/* Client */}
                          <td className="px-4 py-3 text-left">
                            <Badge variant="outline" className="text-[10px] font-medium border-border/80">
                              {site.client_name || "General"}
                            </Badge>
                          </td>

                          {/* Branch */}
                          <td className="px-4 py-3 text-left text-xs text-muted-foreground">
                            <div className="inline-flex items-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-muted-foreground/60" />
                              <span className="font-medium text-foreground">{site.branch_name}</span>
                            </div>
                          </td>

                          {/* Allocated Field Officers (Chips / Badges) */}
                          <td className="px-4 py-3 text-left">
                            {site.assigned_officers && site.assigned_officers.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {site.assigned_officers.map((officer) => (
                                  <span
                                    key={officer.employee_oid}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60"
                                  >
                                    <UserCheck className="h-3 w-3 text-blue-600 dark:text-blue-400 shrink-0" />
                                    <span>{officer.name}</span>
                                    <span className="font-mono-data text-[10px] text-muted-foreground/80">
                                      ({officer.emp_code})
                                    </span>
                                    {officer.allocation_oid && (
                                      <button
                                        type="button"
                                        onClick={() => handleRequestDeallocationFromSiteView(site, officer)}
                                        className="ml-1 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 p-0.5 rounded transition-colors"
                                        title={`Remove ${officer.name} from ${site.site_name}`}
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    )}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground/70 italic flex items-center gap-1">
                                <AlertCircle className="h-3 w-3 text-amber-500/80" />
                                Not allocated to any officer
                              </span>
                            )}
                          </td>

                          {/* Coverage Badge */}
                          <td className="px-4 py-3 text-center">
                            {isMulti ? (
                              <Badge className="text-[10px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                                <Users className="h-2.5 w-2.5 mr-1" />
                                {site.total_officers} Officers (Shared)
                              </Badge>
                            ) : isSingle ? (
                              <Badge className="text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                <CheckCircle2 className="h-2.5 w-2.5 mr-1" />
                                1 Officer
                              </Badge>
                            ) : (
                              <Badge className="text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                Unallocated
                              </Badge>
                            )}
                          </td>

                          {/* Action Button: Allocate Officer to Site */}
                          <td className="px-4 py-3 text-center">
                            <Button
                              size="sm"
                              onClick={() => handleOpenAssignOfficerToSite(site)}
                              className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none px-2.5 rounded-md gap-1 inline-flex items-center"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Allocate Officer
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls for Sites */}
            {!loadingSites && totalSiteItems > 0 && (
              <div className="px-4 py-3 bg-muted/20 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-3">
                  <span>
                    Showing <span className="font-bold text-foreground font-mono-data">{(safeSiteCurrentPage - 1) * sitePageSize + 1}</span> to{" "}
                    <span className="font-bold text-foreground font-mono-data">{Math.min(safeSiteCurrentPage * sitePageSize, totalSiteItems)}</span> of{" "}
                    <span className="font-bold text-primary font-mono-data">{totalSiteItems}</span> sites
                  </span>

                  <div className="flex items-center gap-1.5 ml-2">
                    <span className="text-[11px] text-muted-foreground">Per page:</span>
                    <Select
                      value={String(sitePageSize)}
                      onValueChange={(val) => {
                        setSitePageSize(Number(val));
                        setSiteCurrentPage(1);
                      }}
                    >
                      <SelectTrigger className="h-7 w-16 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="5">5</SelectItem>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="20">20</SelectItem>
                        <SelectItem value="50">50</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSiteCurrentPage(1)}
                    disabled={safeSiteCurrentPage === 1}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronsLeft className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSiteCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safeSiteCurrentPage === 1}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>

                  <div className="flex items-center gap-1">
                    {getPaginationNumbers(safeSiteCurrentPage, totalSitePages).map((p, idx) =>
                      p === "..." ? (
                        <span key={`dots-site-${idx}`} className="px-1 text-muted-foreground font-mono-data text-xs">
                          ...
                        </span>
                      ) : (
                        <Button
                          key={`page-site-${p}`}
                          variant={safeSiteCurrentPage === p ? "default" : "outline"}
                          size="sm"
                          onClick={() => setSiteCurrentPage(Number(p))}
                          className={`h-7 min-w-[28px] px-2 text-xs rounded-md font-mono-data ${
                            safeSiteCurrentPage === p
                              ? "bg-primary text-primary-foreground font-bold shadow-xs hover:bg-primary/90"
                              : "btn-white-fill"
                          }`}
                        >
                          {p}
                        </Button>
                      )
                    )}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSiteCurrentPage((p) => Math.min(totalSitePages, p + 1))}
                    disabled={safeSiteCurrentPage === totalSitePages}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSiteCurrentPage(totalSitePages)}
                    disabled={safeSiteCurrentPage === totalSitePages}
                    className="btn-white-fill h-7 w-7 p-0 rounded-md"
                  >
                    <ChevronsRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Quick Allocate Officer to Site Dialog (Triggered from By Site View) */}
      <Dialog open={isAssignOfficerModalOpen} onOpenChange={setIsAssignOfficerModalOpen}>
        <DialogContent className="max-w-lg w-[95vw] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl p-6">
          <DialogHeader className="pr-10">
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
              <UserPlus className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Allocate Field Officer to Site
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              Assigning <strong className="text-foreground">{assignOfficerSite?.site_name}</strong> ({assignOfficerSite?.branch_name}) to an eligible Field Officer.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            {/* Site Overview */}
            <div className="p-3 bg-muted/30 border border-border/70 rounded-xl space-y-1.5">
              <div className="text-xs font-semibold text-foreground">{assignOfficerSite?.site_name}</div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <Badge variant="outline" className="text-[10px]">
                  {assignOfficerSite?.client_name || "General Client"}
                </Badge>
                {assignOfficerSite?.unit_code && (
                  <span className="font-mono-data text-[10px]">Unit: {assignOfficerSite.unit_code}</span>
                )}
                <span>•</span>
                <span>Branch: {assignOfficerSite?.branch_name}</span>
              </div>

              {/* Already Assigned Officers */}
              {assignOfficerSite?.assigned_officers && assignOfficerSite.assigned_officers.length > 0 && (
                <div className="pt-2 border-t border-border/50 text-[11px]">
                  <span className="text-muted-foreground">Currently allocated to: </span>
                  <span className="font-medium text-foreground">
                    {assignOfficerSite.assigned_officers.map((o) => `${o.name} (${o.emp_code})`).join(", ")}
                  </span>
                </div>
              )}
            </div>

            {/* Officer Selection */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Select Field Officer to Add:
              </Label>
              {eligibleOfficersForSelectedSite.length === 0 ? (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-700 dark:text-amber-400">
                  All active Field Officers in this branch already have this site allocated!
                </div>
              ) : (
                <Select
                  value={selectedOfficerOidToAssign ? String(selectedOfficerOidToAssign) : ""}
                  onValueChange={(val) => setSelectedOfficerOidToAssign(Number(val))}
                >
                  <SelectTrigger className="h-9 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700">
                    <SelectValue placeholder="Choose Field Officer..." />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleOfficersForSelectedSite.map((off) => (
                      <SelectItem key={off.employee_oid} value={String(off.employee_oid)}>
                        {off.name} ({off.emp_code}) — {off.active_sites_count} sites currently
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Remarks / Notes */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Remarks / Allocation Note (Optional):
              </Label>
              <Input
                placeholder="e.g. Co-allocated for night shift coverage, per roster..."
                value={assignOfficerNotes}
                onChange={(e) => setAssignOfficerNotes(e.target.value)}
                className="h-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                maxLength={255}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAssignOfficerModalOpen(false)}
              className="btn-white-fill h-8 text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmAssignOfficerToSite}
              disabled={isSubmittingOfficerAssign || !selectedOfficerOidToAssign}
              className="h-8 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none"
            >
              {isSubmittingOfficerAssign && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
              Confirm Allocation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manage Allocated Sites Dialog (User Screenshot Modal) */}
      <Dialog open={isManageModalOpen} onOpenChange={setIsManageModalOpen}>
        <DialogContent className="max-w-3xl w-[95vw] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl p-6">
          <DialogHeader className="pr-12">
            <div className="flex items-center justify-between gap-3">
              <div>
                <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                  <MapPin className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Manage Allocated Sites — {activeOfficer?.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Employee Code: <span className="font-mono-data font-semibold text-foreground">{activeOfficer?.emp_code}</span> • Branch Scope: <span className="font-semibold text-foreground">{activeOfficer?.branch_name}</span>
                </DialogDescription>
              </div>

              {activeOfficer && (
                <Button
                  size="sm"
                  onClick={() => {
                    handleOpenAllocateModal(activeOfficer);
                  }}
                  className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none px-3 rounded-md gap-1.5 inline-flex items-center shrink-0 mr-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Allocate More Sites
                </Button>
              )}
            </div>
          </DialogHeader>

          {/* Allocated Sites List */}
          <div className="flex-1 overflow-y-auto min-h-[280px] custom-scrollbar py-2">
            {loadingManageSites ? (
              <div className="p-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span>Loading allocated sites...</span>
              </div>
            ) : manageSitesList.length === 0 ? (
              <div className="p-10 border border-dashed border-border/80 rounded-xl text-center bg-muted/10 space-y-3 my-auto">
                <div className="h-10 w-10 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-foreground">No Sites Currently Allocated</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    This Field Officer has no operational sites assigned in {activeOfficer?.branch_name}.
                  </p>
                </div>
                {activeOfficer && (
                  <Button
                    size="sm"
                    onClick={() => handleOpenAllocateModal(activeOfficer)}
                    className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none px-3"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Assign Sites Now
                  </Button>
                )}
              </div>
            ) : (
              <div className="border border-border/80 rounded-xl overflow-hidden shadow-2xs bg-card">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 border-b border-border/80">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <th className="px-3.5 py-2.5 text-left">Site Name & Unit</th>
                      <th className="px-3.5 py-2.5 text-left">Client</th>
                      <th className="px-3.5 py-2.5 text-left">Co-assigned Officers</th>
                      <th className="px-3.5 py-2.5 text-left">Assigned Date</th>
                      <th className="px-3.5 py-2.5 text-center w-24">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {manageSitesList.map((site) => (
                      <tr key={site.allocation_oid} className="hover:bg-muted/20 transition-colors">
                        {/* Site Name & Unit */}
                        <td className="px-3.5 py-2.5 text-left">
                          <div className="font-semibold text-foreground">{site.site_name}</div>
                          {site.unit_code && (
                            <div className="text-[10px] text-muted-foreground font-mono-data">
                              Unit: {site.unit_code}
                            </div>
                          )}
                        </td>

                        {/* Client */}
                        <td className="px-3.5 py-2.5 text-left">
                          <Badge variant="outline" className="text-[10px] font-medium border-border/80">
                            {site.client_name || "General"}
                          </Badge>
                        </td>

                        {/* Co-assigned Officers */}
                        <td className="px-3.5 py-2.5 text-left">
                          {site.co_assigned_officers && site.co_assigned_officers.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {site.co_assigned_officers.map((co) => (
                                <Badge
                                  key={co.employee_oid}
                                  variant="outline"
                                  className="text-[10px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 gap-1"
                                >
                                  <Users className="h-2.5 w-2.5" />
                                  {co.name} ({co.emp_code})
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground font-mono-data bg-muted/40 px-1.5 py-0.5 rounded border border-border/50">
                              Sole Officer
                            </span>
                          )}
                        </td>

                        {/* Assigned Date */}
                        <td className="px-3.5 py-2.5 text-left text-muted-foreground">
                          <div className="font-mono-data text-[10px]">{formatTimestamp(site.assigned_at)}</div>
                          <div className="text-[9px] text-muted-foreground/70">By: {site.assigned_by || "System"}</div>
                        </td>

                        {/* Action Buttons */}
                        <td className="px-3.5 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenSiteTours(site)}
                              className="h-6 text-[11px] font-semibold text-cyan-600 hover:text-cyan-700 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 rounded px-1.5 gap-1 inline-flex items-center"
                              title="View Assigned Dynamic Tours"
                            >
                              <Compass className="h-3 w-3" />
                              Tours
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => activeOfficer && handleRequestDeallocation(site, activeOfficer)}
                              className="h-6 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded px-1.5 gap-1 inline-flex items-center"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t border-border/40 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsManageModalOpen(false)}
              className="btn-white-fill h-8 text-xs"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Allocate Sites Dialog — With Currently Allocated Sites On Top & Other Allocation Below */}
      <Dialog open={isAllocateModalOpen} onOpenChange={setIsAllocateModalOpen}>
        <DialogContent className="max-w-4xl w-[95vw] h-[90vh] max-h-[780px] !p-0 !gap-0 !flex !flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl overflow-hidden">
          {/* Header (Sticky at top) */}
          <div className="px-5 py-3.5 pr-14 border-b border-border/60 bg-card shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-blue-500/10 text-[#3B82F6] flex items-center justify-center shrink-0">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-primary dark:text-foreground">
                    Allocate Sites to Field Officer
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground pl-9">
                  Assigning operational sites to <strong className="text-foreground">{activeOfficer?.name}</strong>{" "}
                  <span className="font-mono-data text-[11px]">({activeOfficer?.emp_code})</span> in{" "}
                  <strong className="text-foreground">{activeOfficer?.branch_name} Branch</strong>.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center shrink-0 pl-9 sm:pl-0 sm:mr-2">
                <Badge
                  variant="outline"
                  className="font-mono-data text-xs px-2.5 py-1 bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20 font-bold"
                >
                  <Building2 className="h-3 w-3 mr-1 inline" />
                  {activeOfficer?.branch_name}
                </Badge>
              </div>
            </div>
          </div>

          {/* Main Scrollable Body containing BOTH Sections */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 custom-scrollbar bg-slate-50/50 dark:bg-slate-950/20 space-y-5">
            {/* ------------------------------------------------------------- */}
            {/* SECTION 1 (ON TOP): Currently Allocated Sites                 */}
            {/* ------------------------------------------------------------- */}
            <div className="space-y-2.5 bg-white dark:bg-slate-900 p-4 rounded-xl border border-emerald-500/30 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-border/60">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-foreground">
                      Currently Allocated Sites ({allocatedSitesForModal.length})
                    </h4>
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800 font-semibold px-1.5 py-0"
                    >
                      Active on Roster
                    </Badge>
                  </div>
                </div>

                <span className="text-[11px] text-muted-foreground">
                  Already allocated to <strong className="text-foreground">{activeOfficer?.name}</strong>
                </span>
              </div>

              {loadingModalAllocated ? (
                <div className="py-4 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#3B82F6]" />
                  <span>Loading allocated sites...</span>
                </div>
              ) : allocatedSitesForModal.length === 0 ? (
                <div className="p-3.5 rounded-lg border border-dashed border-border/80 bg-muted/20 text-center">
                  <p className="text-xs text-muted-foreground">
                    No operational sites are currently allocated to {activeOfficer?.name}. Select sites from below to assign.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {allocatedSitesForModal.map((site) => (
                    <div
                      key={site.allocation_oid}
                      className="flex items-start justify-between gap-3 p-3 rounded-xl border border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="font-bold text-xs text-foreground line-clamp-1">
                            {site.site_name}
                          </span>
                        </div>

                        <div className="flex items-center flex-wrap gap-1.5 mt-1 text-[11px] text-muted-foreground">
                          {site.client_name ? (
                            <span className="font-medium truncate max-w-[170px] text-foreground/85">
                              {site.client_name}
                            </span>
                          ) : (
                            <span>General Client</span>
                          )}
                          {site.unit_code && (
                            <span className="font-mono-data text-[10px] bg-emerald-100/70 dark:bg-emerald-900/50 px-1 py-0.2 rounded text-emerald-800 dark:text-emerald-300 font-medium">
                              Unit: {site.unit_code}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-emerald-500/20">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] font-semibold px-1.5 py-0 rounded flex items-center gap-1 shadow-none">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                              Allocated
                            </Badge>
                            {site.co_assigned_officers && site.co_assigned_officers.length > 0 ? (
                              <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                                <Users className="h-2.5 w-2.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <span>
                                  Also: {site.co_assigned_officers.map((o) => `${o.name} (${o.emp_code})`).join(", ")}
                                </span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-muted-foreground font-mono-data bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded border border-border/50">
                                Sole Officer
                              </span>
                            )}
                          </div>

                          {activeOfficer && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRequestDeallocation(site, activeOfficer)}
                              className="h-6 text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-100/60 dark:hover:bg-rose-950/40 px-2 rounded gap-1 ml-auto"
                              title="Remove site allocation"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ------------------------------------------------------------- */}
            {/* SECTION 2 (BELOW): Other Allocation / Available Sites         */}
            {/* ------------------------------------------------------------- */}
            <div className="space-y-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-border/60">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-md bg-blue-500/10 text-[#3B82F6] flex items-center justify-center">
                    <Plus className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-foreground">
                      Other Allocation ({filteredAvailableSites.length} Available)
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      Select additional operational sites in {activeOfficer?.branch_name} to allocate to {activeOfficer?.name}.
                    </p>
                  </div>
                </div>

                <Badge
                  className={cn(
                    "text-[11px] font-mono-data font-bold px-2 py-0.5 shadow-none rounded self-start sm:self-auto",
                    selectedSiteIds.length > 0
                      ? "bg-[#3B82F6] text-white"
                      : "bg-muted text-muted-foreground border border-border/80"
                  )}
                >
                  {selectedSiteIds.length} Selected
                </Badge>
              </div>

              {/* Search, Filter & Quick-Action Bar for Available Sites */}
              <div className="p-2.5 rounded-lg border border-border/60 bg-muted/20 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="relative sm:col-span-7">
                    <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/70" />
                    <Input
                      placeholder="Search sites by name, unit code, or assigned officer..."
                      value={modalSearch}
                      onChange={(e) => setModalSearch(e.target.value)}
                      className="h-8 pl-9 text-xs bg-white dark:bg-muted/40 border-input shadow-xs font-medium rounded-lg"
                    />
                    {modalSearch && (
                      <button
                        onClick={() => setModalSearch("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="sm:col-span-5">
                    <Select value={modalClientFilter} onValueChange={setModalClientFilter}>
                      <SelectTrigger className="h-8 text-xs bg-white dark:bg-muted/40 border-input shadow-xs font-medium px-3 rounded-lg">
                        <SelectValue placeholder="Filter Client" />
                      </SelectTrigger>
                      <SelectContent className="bg-white dark:bg-popover">
                        <SelectItem value="ALL">All Clients ({modalClients.length})</SelectItem>
                        {modalClients.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Batch Selection Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-border/40">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSelectAllFiltered}
                      disabled={filteredAvailableSites.length === 0}
                      className="btn-white-fill h-7 text-[11px] px-2.5 font-semibold rounded-md gap-1"
                    >
                      <Check className="h-3 w-3 text-[#3B82F6]" />
                      Select All Filtered ({filteredAvailableSites.length})
                    </Button>

                    {selectedSiteIds.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleDeselectAll}
                        className="h-7 text-[11px] px-2 text-muted-foreground hover:text-foreground rounded-md font-medium"
                      >
                        Deselect All
                      </Button>
                    )}
                  </div>

                  <span className="text-[11px] text-muted-foreground">
                    Showing <strong className="text-foreground font-mono-data">{filteredAvailableSites.length}</strong> of{" "}
                    <strong className="text-foreground font-mono-data">{availableSites.length}</strong> available sites
                  </span>
                </div>
              </div>

              {/* Sites Multi-select Cards Grid */}
              {loadingAvailable ? (
                <div className="py-16 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
                  <Loader2 className="h-6 w-6 animate-spin text-[#3B82F6]" />
                  <span className="font-medium">Loading available branch sites...</span>
                </div>
              ) : filteredAvailableSites.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center">
                  <div className="h-9 w-9 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center mb-2">
                    <MapPin className="h-4.5 w-4.5" />
                  </div>
                  <p className="font-bold text-foreground text-sm">No Available Sites Found</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 max-w-sm">
                    {modalSearch || modalClientFilter !== "ALL"
                      ? "No sites match the current search or client filter. Try resetting your filters."
                      : `All active sites in ${activeOfficer?.branch_name} are already allocated to this officer.`}
                  </p>
                  {(modalSearch || modalClientFilter !== "ALL") && (
                    <Button
                      variant="link"
                      onClick={() => {
                        setModalSearch("");
                        setModalClientFilter("ALL");
                      }}
                      className="h-auto p-0 mt-2 text-[#3B82F6] text-xs font-semibold"
                    >
                      Clear Search & Filters
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredAvailableSites.map((site) => {
                    const isChecked = selectedSiteIds.includes(site.site_oid);
                    const hasOtherOfficers = site.assigned_officers && site.assigned_officers.length > 0;

                    return (
                      <div
                        key={site.site_oid}
                        onClick={() => toggleSiteSelection(site.site_oid)}
                        className={cn(
                          "group flex items-start gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-all duration-150 select-none shadow-2xs",
                          isChecked
                            ? "border-[#3B82F6] bg-[#3B82F6]/5 ring-1 ring-[#3B82F6]/30 dark:bg-blue-950/40"
                            : "border-border/80 bg-card hover:border-[#3B82F6]/40 hover:bg-muted/30"
                        )}
                      >
                        {/* Checkbox */}
                        <div
                          className={cn(
                            "h-4 w-4 rounded border flex items-center justify-center transition-colors shrink-0 mt-0.5",
                            isChecked
                              ? "bg-[#3B82F6] border-[#3B82F6] text-white"
                              : "border-slate-300 dark:border-slate-600 bg-background group-hover:border-slate-400"
                          )}
                        >
                          {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                        </div>

                        {/* Site Details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1.5">
                            <span
                              className={cn(
                                "font-bold text-xs leading-snug line-clamp-1 transition-colors",
                                isChecked
                                  ? "text-[#3B82F6] dark:text-blue-300"
                                  : "text-foreground group-hover:text-[#3B82F6]"
                              )}
                            >
                              {site.site_name}
                            </span>
                          </div>

                          <div className="flex items-center flex-wrap gap-1.5 mt-1 text-[11px] text-muted-foreground">
                            {site.client_name ? (
                              <span className="text-[11px] text-muted-foreground font-medium truncate max-w-[170px]">
                                {site.client_name}
                              </span>
                            ) : (
                              <span className="text-[10px] text-muted-foreground/70">General Client</span>
                            )}
                            {site.unit_code && (
                              <span className="font-mono-data text-[10px] bg-muted/60 dark:bg-muted/40 px-1 py-0.2 rounded text-foreground/80 font-medium">
                                Unit: {site.unit_code}
                              </span>
                            )}
                          </div>

                          {/* Co-Assigned Officers Indicator / Badges */}
                          {hasOtherOfficers ? (
                            <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                              <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 rounded flex items-center gap-1">
                                <Users className="h-2.5 w-2.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <span>
                                  Also allocated to:{" "}
                                  <strong className="font-semibold">
                                    {site.assigned_officers!.map((o) => `${o.name} (${o.emp_code})`).join(", ")}
                                  </strong>
                                </span>
                              </span>
                            </div>
                          ) : (
                            <div className="mt-1.5 flex items-center gap-1">
                              <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 rounded flex items-center gap-1">
                                <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span>Unassigned</span>
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Notes & Footer */}
          <div className="border-t border-border/60 bg-card p-4 space-y-3 shrink-0 shadow-lg">
            {/* Notes Row */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <Label className="text-[11px] font-bold text-muted-foreground uppercase shrink-0">
                Remarks:
              </Label>
              <Input
                placeholder="e.g. Primary morning tour route, co-assigned per Q4 roster (optional)"
                value={allocationNotes}
                onChange={(e) => setAllocationNotes(e.target.value)}
                className="h-8 text-xs bg-white dark:bg-muted/40 border-input shadow-xs font-medium rounded-lg flex-1"
                maxLength={255}
              />
            </div>

            {/* Actions Row */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-muted-foreground">
                Sites selected here will be actively assigned to <strong>{activeOfficer?.name}</strong>. Existing assignments to other officers are maintained in parallel.
              </p>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsAllocateModalOpen(false)}
                  disabled={isSubmittingAllocation}
                  className="btn-white-fill h-8 text-xs"
                >
                  Cancel
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleConfirmAllocation}
                  disabled={isSubmittingAllocation || selectedSiteIds.length === 0}
                  className="h-8 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none px-4 rounded-lg"
                >
                  {isSubmittingAllocation ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                      Saving...
                    </>
                  ) : (
                    <Plus className="h-3.5 w-3.5 mr-1" />
                  )}
                  Allocate {selectedSiteIds.length > 0 ? `(${selectedSiteIds.length}) Sites` : "Sites"}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Deallocation Confirmation Alert Dialog */}
      <AlertDialog
        open={Boolean(deallocatingRecord)}
        onOpenChange={(open) => !open && setDeallocatingRecord(null)}
      >
        <AlertDialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl p-6">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-4 w-4" />
              Confirm Site Deallocation
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground space-y-2">
              <p>
                Are you sure you want to deactivate the site allocation for{" "}
                <strong className="text-foreground">{deallocatingRecord?.site_name}</strong> from officer{" "}
                <strong className="text-foreground">{deallocatingRecord?.officer_name}</strong>?
              </p>
              <p className="text-[11px] text-muted-foreground/80 italic">
                Note: This record will be marked inactive with full timestamp and operator audit history preserved.
                It will not be permanently deleted.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="py-2">
            <Input
              placeholder="Reason for deallocation (optional)..."
              value={deallocateNotes}
              onChange={(e) => setDeallocateNotes(e.target.value)}
              className="h-8 text-xs border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm rounded-md"
              maxLength={255}
            />
          </div>

          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={isDeallocating}
              className="btn-white-fill h-8 text-xs"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeallocation}
              disabled={isDeallocating}
              className="h-8 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-none"
            >
              {isDeallocating && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
              Confirm Deallocation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Site Tours Dialog */}
      <Dialog open={siteToursModalOpen} onOpenChange={setSiteToursModalOpen}>
        <DialogContent className="w-[95vw] max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-accent" />
              Assigned Site Tours
            </DialogTitle>
            <DialogDescription>
              Tours configured for {selectedSiteForTours?.site_name}
            </DialogDescription>
          </DialogHeader>

          {loadingSiteTours ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-accent" />
              <p className="text-xs">Loading site tours...</p>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div className="space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Mandated Planned Tours ({siteToursData?.assigned_tours?.length || 0})
                </span>
                {!siteToursData?.assigned_tours || siteToursData.assigned_tours.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic p-3 rounded-lg border border-dashed border-border/80">
                    No tours currently assigned to this site.
                  </p>
                ) : (
                  siteToursData.assigned_tours.map((t: any) => (
                    <div key={t.oid} className="p-2.5 rounded-lg border border-border/80 bg-muted/20 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-foreground">{t.tour_name}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">{t.tour_code}</div>
                      </div>
                      <Badge variant="outline" className="text-[10px]">Mandatory</Badge>
                    </div>
                  ))
                )}
              </div>

              <Button
                onClick={() => {
                  setSiteToursModalOpen(false);
                  navigate("/checklists");
                }}
                className="w-full text-xs font-semibold gap-1.5 bg-accent hover:bg-accent/90 text-white mt-2"
              >
                <Compass className="h-3.5 w-3.5" />
                Configure Tour Assignments
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
