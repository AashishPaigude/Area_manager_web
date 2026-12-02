import api from './api';

export type ResponseType =
  | 'YES_NO'
  | 'SATISFACTORY_UNSATISFACTORY'
  | 'RATING'
  | 'TEXT'
  | 'MULTIPLE_CHOICE';

export type VerificationMode = 'GPS_ONLY' | 'QR_ONLY' | 'GPS_AND_QR';


export interface PatrolQuestionItem {
  oid: number;
  text: string;
  response_type: ResponseType;
  industry?: string | null;
  category?: string | null;
  options?: any;
  usage_count?: number;
}

export interface CreatePatrolQuestionPayload {
  text: string;
  response_type: ResponseType;
  industry?: string;
  category?: string;
  options?: any;
}

export interface UpdatePatrolQuestionPayload {
  text?: string;
  response_type?: ResponseType;
  industry?: string;
  category?: string;
  options?: any;
}

export interface Question {
  oid?: number;
  question_oid?: number;
  checkpoint_oid?: number;
  question_text: string;
  sequence_order: number;
  response_type: ResponseType;
  options_json?: string[] | null;
  is_mandatory: boolean;
  is_critical: boolean;
  failure_values_json?: string[] | null;
  photo_required: boolean;
  min_photos: number;
  max_photos: number;
  comment_required_on_failure: boolean;
  is_active?: boolean;
}

export interface Checkpoint {
  oid?: number;
  checkpoint_oid?: number;
  tour_oid?: number;
  checkpoint_name: string;
  description?: string | null;
  sequence_order: number;
  is_mandatory: boolean;
  verification_mode: VerificationMode;
  target_latitude?: number | null;
  target_longitude?: number | null;
  geofence_radius_meters?: number | null;
  qr_code_value?: string | null;
  qr_rotation_interval_seconds?: number | null;
  is_active?: boolean;
  created_at?: string | null;
  questions?: Question[];
}

export interface Tour {
  oid: number;
  branch_oid: number;
  tour_code: string;
  tour_name: string;
  description?: string | null;
  estimated_duration_minutes: number;
  is_mandatory: boolean;
  allow_ad_hoc_execution: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  checkpoints?: Checkpoint[];
}

export interface TourBlueprint {
  tour_oid: number;
  tour_name: string;
  tour_code: string;
  branch_oid: number;
  estimated_duration_minutes?: number;
  checkpoints: Checkpoint[];
}

export interface TourAssignment {
  oid: number;
  site_oid: number;
  site_name?: string;
  client_name?: string;
  tour_oid: number;
  tour_name?: string;
  branch_oid: number;
  tour_sequence: number;
  assignment_frequency: string;
  status: string;
  created_at?: string;
}

export interface AvailableSiteTourSummary {
  oid: number;
  branch_oid: number;
  tour_code: string;
  tour_name: string;
  description?: string | null;
  estimated_duration_minutes: number;
  is_mandatory: boolean;
  allow_ad_hoc_execution: boolean;
  is_active: boolean;
}

export interface SiteToursResponse {
  site_oid: number;
  branch_oid: number;
  assigned_tours: AvailableSiteTourSummary[];
  ad_hoc_tours: AvailableSiteTourSummary[];
}

export interface ExecutionReportSummary {
  oid: number;
  visit_uid: string;
  tour_oid: number;
  tour_name?: string;
  tour_code?: string | null;
  branch_oid: number;
  site_oid?: number | null;
  site_name?: string | null;
  custom_visit_oid?: number | null;
  officer_oid: number;
  officer_name?: string | null;
  officer_emp_code?: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
  started_at: string | null;
  completed_at: string | null;
  total_checkpoints_count: number;
  verified_checkpoints_count: number;
  summary_notes?: string | null;
}

export interface ExecutionCheckpointVisit {
  oid: number;
  checkpoint_oid: number;
  checkpoint_name?: string;
  sequence_order: number;
  verification_status: 'PENDING' | 'VERIFIED' | 'FAILED_MISSING_EVIDENCE' | 'FAILED_OUT_OF_BOUNDS';
  verified_at: string | null;
  attempt_count: number;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_meters?: number | null;
  qr_code_scanned?: string | null;
  failure_reason?: string | null;
  attempts_history?: Array<{
    attempted_at: string;
    status: string;
    latitude?: number;
    longitude?: number;
    qr_scanned?: string;
    failure_reason?: string;
    calculated_distance_meters?: number;
  }>;
}

export interface ExecutionResponseItem {
  oid: number;
  checkpoint_oid: number;
  question_oid: number;
  question_text?: string;
  response_text?: string | null;
  rating_value?: number | null;
  selected_options?: string[] | null;
  photos?: string[] | null;
  photo_count?: number;
  notes?: string | null;
  is_failed: boolean;
  failure_flag_override?: boolean;
  server_revision: number;
  submitted_at: string | null;
}

export interface ExecutionReportDetails {
  visit: {
    oid: number;
    visit_uid: string;
    tour_oid: number;
    tour_name?: string | null;
    tour_code?: string | null;
    branch_oid: number;
    site_oid?: number | null;
    site_name?: string | null;
    custom_visit_oid?: number | null;
    officer_oid: number;
    officer_name?: string | null;
    officer_emp_code?: string | null;
    session_oid?: number | null;
    status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
    started_at: string | null;
    completed_at: string | null;
    total_checkpoints_count: number;
    verified_checkpoints_count: number;
    failed_responses_count: number;
    critical_failures_count: number;
    start_latitude?: number | null;
    start_longitude?: number | null;
    completion_latitude?: number | null;
    completion_longitude?: number | null;
    summary_notes?: string | null;
  };
  blueprint_snapshot: {
    tour_oid: number;
    tour_name: string;
    tour_code: string;
    branch_oid: number;
    checkpoints: Array<{
      oid?: number;
      checkpoint_oid?: number;
      checkpoint_name: string;
      verification_mode: string;
      target_latitude?: number;
      target_longitude?: number;
      geofence_radius_meters?: number;
      questions: Array<{
        oid?: number;
        question_oid?: number;
        question_text: string;
        response_type: string;
        is_mandatory: boolean;
        is_critical: boolean;
        failure_values_json?: string[];
      }>;
    }>;
  };
  checkpoint_visits: ExecutionCheckpointVisit[];
  responses: ExecutionResponseItem[];
}

export interface TourNotificationInboxItem {
  oid: number;
  event_type: 'TOUR_COMPLETED' | 'CRITICAL_DEFECT_DETECTED' | string;
  payload: {
    tour_visit_oid: number;
    visit_uid: string;
    tour_oid?: number;
    tour_name?: string;
    site_oid?: number;
    site_name?: string;
    branch_oid?: number;
    officer_oid?: number;
    officer_name?: string;
    failed_responses_count?: number;
    critical_failures_count?: number;
    critical_questions_failed?: Array<{
      checkpoint_oid: number;
      question_oid: number;
      question_text?: string;
      notes?: string;
    }>;
    failure_details?: Array<{
      checkpoint_oid: number;
      question_oid: number;
      question_text?: string;
      response_text?: string;
      rating_value?: number;
    }>;
    message?: string;
    completed_at?: string;
  };
  is_read: boolean;
  created_at: string | null;
  read_at: string | null;
}

// Request Payloads
export interface CreateTourPayload {
  branch_oid: number;
  tour_code?: string;
  tour_name: string;
  description?: string | null;
  estimated_duration_minutes?: number;
  is_mandatory?: boolean;
  allow_ad_hoc_execution?: boolean;
  site_oid?: number | null;
}

export interface UpdateTourPayload {
  tour_name?: string;
  description?: string | null;
  estimated_duration_minutes?: number;
  is_mandatory?: boolean;
  allow_ad_hoc_execution?: boolean;
  is_active?: boolean;
  site_oid?: number | null;
}

export interface CreateCheckpointPayload {
  checkpoint_name: string;
  description?: string | null;
  sequence_order: number;
  is_mandatory?: boolean;
  verification_mode?: VerificationMode;
  target_latitude?: number | null;
  target_longitude?: number | null;
  geofence_radius_meters?: number | null;
  qr_code_value?: string | null;
  qr_rotation_interval_seconds?: number | null;
}

export interface UpdateCheckpointPayload {
  checkpoint_name?: string;
  description?: string | null;
  sequence_order?: number;
  is_mandatory?: boolean;
  verification_mode?: VerificationMode;
  target_latitude?: number | null;
  target_longitude?: number | null;
  geofence_radius_meters?: number | null;
  qr_code_value?: string | null;
  qr_rotation_interval_seconds?: number | null;
  is_active?: boolean;
}

export interface CreateQuestionPayload {
  question_text: string;
  sequence_order: number;
  response_type?: ResponseType;
  options_json?: string[] | null;
  is_mandatory?: boolean;
  is_critical?: boolean;
  failure_values_json?: string[] | null;
  photo_required?: boolean;
  min_photos?: number;
  max_photos?: number;
  comment_required_on_failure?: boolean;
}

export interface UpdateQuestionPayload {
  question_text?: string;
  sequence_order?: number;
  response_type?: ResponseType;
  options_json?: string[] | null;
  is_mandatory?: boolean;
  is_critical?: boolean;
  failure_values_json?: string[] | null;
  photo_required?: boolean;
  min_photos?: number;
  max_photos?: number;
  comment_required_on_failure?: boolean;
  is_active?: boolean;
}

export interface CreateTourAssignmentPayload {
  site_oid: number;
  tour_oid: number;
  branch_oid: number;
  tour_sequence?: number;
  assignment_frequency?: string;
}

export interface UpdateTourAssignmentPayload {
  site_oid?: number;
  tour_oid?: number;
  tour_sequence?: number;
  assignment_frequency?: string;
  status?: string;
}

export interface AssignTourToSitesPayload {
  tour_oid: number;
  site_oids: number[];
  branch_oid: number;
  tour_sequence?: number;
  assignment_frequency?: string;
}

export interface ReorderItem {
  oid: number;
  sequence_order: number;
}

export const tourService = {
  // Tour CRUD
  async getTours(branchOid?: number): Promise<Tour[]> {
    const params: Record<string, any> = {};
    if (branchOid) params.branch_oid = branchOid;
    const res = await api.get('/api/v1/tours', { params });
    return res.data;
  },

  async createTour(payload: CreateTourPayload): Promise<Tour> {
    const res = await api.post('/api/v1/tours', payload);
    return res.data;
  },

  async getTour(tourOid: number): Promise<Tour> {
    const res = await api.get(`/api/v1/tours/${tourOid}`);
    return res.data;
  },

  async updateTour(tourOid: number, payload: UpdateTourPayload): Promise<Tour> {
    const res = await api.put(`/api/v1/tours/${tourOid}`, payload);
    return res.data;
  },

  async deleteTour(tourOid: number): Promise<{ status: string; deleted_tour_oid: number }> {
    const res = await api.delete(`/api/v1/tours/${tourOid}`);
    return res.data;
  },

  async activateTour(tourOid: number): Promise<{ oid: number; is_active: boolean }> {
    const res = await api.post(`/api/v1/tours/${tourOid}/activate`);
    return res.data;
  },

  async deactivateTour(tourOid: number): Promise<{ oid: number; is_active: boolean }> {
    const res = await api.post(`/api/v1/tours/${tourOid}/deactivate`);
    return res.data;
  },

  async getTourBlueprint(tourOid: number): Promise<TourBlueprint> {
    const res = await api.get(`/api/v1/tours/${tourOid}/blueprint`);
    return res.data;
  },

  // Checkpoint CRUD
  async createCheckpoint(tourOid: number, payload: CreateCheckpointPayload): Promise<Checkpoint> {
    const res = await api.post(`/api/v1/tours/${tourOid}/checkpoints`, payload);
    return res.data;
  },

  async updateCheckpoint(checkpointOid: number, payload: UpdateCheckpointPayload): Promise<Checkpoint> {
    const res = await api.put(`/api/v1/tours/checkpoints/${checkpointOid}`, payload);
    return res.data;
  },

  async deleteCheckpoint(checkpointOid: number): Promise<{ success: boolean; message: string }> {
    const res = await api.delete(`/api/v1/tours/checkpoints/${checkpointOid}`);
    return res.data;
  },

  async reorderCheckpoints(tourOid: number, items: ReorderItem[]): Promise<{ status: string }> {
    const res = await api.post(`/api/v1/tours/${tourOid}/checkpoints/reorder`, { items });
    return res.data;
  },

  // Question CRUD
  async createQuestion(checkpointOid: number, payload: CreateQuestionPayload): Promise<Question> {
    const res = await api.post(`/api/v1/tours/checkpoints/${checkpointOid}/questions`, payload);
    return res.data;
  },

  async updateQuestion(questionOid: number, payload: UpdateQuestionPayload): Promise<Question> {
    const res = await api.put(`/api/v1/tours/questions/${questionOid}`, payload);
    return res.data;
  },

  async deleteQuestion(questionOid: number): Promise<{ success: boolean; message: string }> {
    const res = await api.delete(`/api/v1/tours/questions/${questionOid}`);
    return res.data;
  },

  async reorderQuestions(checkpointOid: number, items: ReorderItem[]): Promise<{ status: string }> {
    const res = await api.post(`/api/v1/tours/checkpoints/${checkpointOid}/questions/reorder`, { items });
    return res.data;
  },

  // Assignment Management
  async getAssignments(params?: {
    branch_oid?: number;
    site_oid?: number;
    tour_oid?: number;
  }): Promise<TourAssignment[]> {
    const res = await api.get('/api/v1/tours/assignments', { params });
    return res.data;
  },

  async createAssignment(payload: CreateTourAssignmentPayload): Promise<TourAssignment> {
    const res = await api.post('/api/v1/tours/assignments', payload);
    return res.data;
  },

  async updateAssignment(assignmentOid: number, payload: UpdateTourAssignmentPayload): Promise<TourAssignment> {
    const res = await api.put(`/api/v1/tours/assignments/${assignmentOid}`, payload);
    return res.data;
  },

  async deleteAssignment(assignmentOid: number): Promise<{ success: boolean; message: string }> {
    const res = await api.delete(`/api/v1/tours/assignments/${assignmentOid}`);
    return res.data;
  },

  async assignTourToSites(payload: AssignTourToSitesPayload): Promise<TourAssignment[]> {
    const res = await api.post('/api/v1/tours/assignments/assign-to-sites', payload);
    return res.data;
  },

  async getAvailableToursForSite(siteOid: number): Promise<SiteToursResponse> {
    const res = await api.get('/api/v1/tours/assigned-to-site', {
      params: { site_oid: siteOid }
    });
    return res.data;
  },

  // Execution Reports
  async listExecutionReports(params?: {
    branch_oid?: number;
    site_oid?: number;
    officer_oid?: number;
    status?: string;
    from_date?: string;
    to_date?: string;
    limit?: number;
    offset?: number;
  }): Promise<ExecutionReportSummary[]> {
    const res = await api.get('/api/v1/tours/reports/executions', { params });
    return res.data;
  },

  async getExecutionReportDetails(tourVisitOid: number): Promise<ExecutionReportDetails> {
    const res = await api.get(`/api/v1/tours/reports/executions/${tourVisitOid}`);
    return res.data;
  },

  // Notifications Inbox
  async getUserInbox(limit: number = 30, unreadOnly: boolean = false): Promise<TourNotificationInboxItem[]> {
    const res = await api.get('/api/v1/tours/notifications/inbox', {
      params: { limit, unread_only: unreadOnly }
    });
    return res.data;
  },

  async markNotificationAsRead(outboxOid: number): Promise<{ status: string; outbox_oid: number; is_read: boolean }> {
    const res = await api.put(`/api/v1/tours/notifications/inbox/${outboxOid}/read`);
    return res.data;
  },

  // Master Question Bank (Patrol Questions)
  async getQuestionBank(): Promise<PatrolQuestionItem[]> {
    const res = await api.get('/api/v1/tours/questions/library');
    return res.data;
  },

  async createQuestionBankItem(payload: CreatePatrolQuestionPayload): Promise<PatrolQuestionItem> {
    const res = await api.post('/api/v1/tours/questions/library', payload);
    return res.data;
  },

  async updateQuestionBankItem(oid: number, payload: UpdatePatrolQuestionPayload): Promise<PatrolQuestionItem> {
    const res = await api.put(`/api/v1/tours/questions/library/${oid}`, payload);
    return res.data;
  },

  async deleteQuestionBankItem(oid: number): Promise<{ status: string; deleted_oid?: number }> {
    const res = await api.delete(`/api/v1/tours/questions/library/${oid}`);
    return res.data;
  },

  // Master Checkpoints Library
  async getCheckpointsLibrary(branchOid?: number): Promise<any[]> {
    const params: Record<string, any> = {};
    if (branchOid) params.branch_oid = branchOid;
    const res = await api.get('/api/v1/tours/checkpoints/library', { params });
    return res.data;
  },


};
