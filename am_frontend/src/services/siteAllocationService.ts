import api from './api';

export interface AssignedOfficerBadge {
  employee_oid: number;
  name: string;
  emp_code?: string | null;
  allocation_oid?: number | null;
  assigned_at?: string | null;
  assigned_by?: string | null;
}

export interface OfficerAllocationSummary {
  employee_oid: number;
  emp_code?: string | null;
  name: string;
  branch_oid: number;
  branch_name?: string | null;
  area_manager_oid?: number | null;
  is_dedicated: boolean;
  active_sites_count: number;
}

export interface AllocatedSiteDetail {
  allocation_oid: number;
  site_oid: number;
  site_name: string;
  short_name?: string | null;
  unit_code?: string | null;
  branch_oid: number;
  branch_name?: string | null;
  client_oid?: number | null;
  client_name?: string | null;
  assigned_by: string;
  assigned_at: string;
  notes?: string | null;
  co_assigned_officers?: AssignedOfficerBadge[];
}

export interface AvailableSiteDetail {
  site_oid: number;
  site_name: string;
  short_name?: string | null;
  unit_code?: string | null;
  branch_oid: number;
  branch_name?: string | null;
  client_oid?: number | null;
  client_name?: string | null;
  assigned_officers?: AssignedOfficerBadge[];
}

export interface SiteAllocationRecord {
  site_oid: number;
  site_name: string;
  short_name?: string | null;
  unit_code?: string | null;
  branch_oid: number;
  branch_name?: string | null;
  client_oid?: number | null;
  client_name?: string | null;
  assigned_officers: AssignedOfficerBadge[];
  total_officers: number;
}

export interface AllocateSitesPayload {
  employee_oid: number;
  site_oids: number[];
  notes?: string | null;
}

export interface DeallocateSitePayload {
  allocation_oid: number;
  notes?: string | null;
}

export interface BatchDeallocatePayload {
  allocation_oids: number[];
  notes?: string | null;
}

export interface AllocationActionResponse {
  success: boolean;
  message: string;
  affected_count: number;
}

export const siteAllocationService = {
  /**
   * Fetch eligible active Field Officers with active allocated site counts.
   */
  async getOfficersSummary(branchOid?: number | null): Promise<OfficerAllocationSummary[]> {
    const params: Record<string, any> = {};
    if (branchOid !== undefined && branchOid !== null) {
      params.branch_oid = branchOid;
    }
    const response = await api.get<OfficerAllocationSummary[]>('/api/v1/site-allocations/officers', { params });
    return response.data;
  },

  /**
   * Fetch all operational sites with their active officer allocations.
   */
  async getSitesSummary(branchOid?: number | null): Promise<SiteAllocationRecord[]> {
    const params: Record<string, any> = {};
    if (branchOid !== undefined && branchOid !== null) {
      params.branch_oid = branchOid;
    }
    const response = await api.get<SiteAllocationRecord[]>('/api/v1/site-allocations/sites-summary', { params });
    return response.data;
  },

  /**
   * Fetch active allocated sites for a specific officer.
   */
  async getOfficerAllocatedSites(officerOid: number): Promise<AllocatedSiteDetail[]> {
    const response = await api.get<AllocatedSiteDetail[]>(`/api/v1/site-allocations/officers/${officerOid}/sites`);
    return response.data;
  },

  /**
   * Fetch available sites in officer's branch.
   */
  async getOfficerAvailableSites(officerOid: number): Promise<AvailableSiteDetail[]> {
    const response = await api.get<AvailableSiteDetail[]>(`/api/v1/site-allocations/officers/${officerOid}/available-sites`);
    return response.data;
  },

  /**
   * Allocate one or more sites to an existing Field Officer.
   */
  async allocateSites(payload: AllocateSitesPayload): Promise<AllocationActionResponse> {
    const response = await api.post<AllocationActionResponse>('/api/v1/site-allocations/allocate', payload);
    return response.data;
  },

  /**
   * Deallocate a site assignment while preserving audit history.
   */
  async deallocateSite(payload: DeallocateSitePayload): Promise<AllocationActionResponse> {
    const response = await api.post<AllocationActionResponse>('/api/v1/site-allocations/deallocate', payload);
    return response.data;
  },

  /**
   * Batch deallocate multiple site assignments.
   */
  async batchDeallocateSites(payload: BatchDeallocatePayload): Promise<AllocationActionResponse> {
    const response = await api.post<AllocationActionResponse>('/api/v1/site-allocations/batch-deallocate', payload);
    return response.data;
  },
};
