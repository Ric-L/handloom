import client from "./client";
import { API_BASE_URL } from "../lib/constants";
import { queryClient } from "../lib/queryClient";
import type {
  AuthResponse,
  User,
  Application,
  ApplicationDetail,
  ApprovedSlipData,
  TrackResponse,
  AdminMetrics,
  JobCategory,
  PaginatedApplicationsResponse,
} from "../types";

// Public Categories (Quota limits are stripped by backend for regular users)
export const getCategories = () => client.get<JobCategory[]>("/categories").then(r => r.data);

// Public Quick-Track (Allows tracking by Mobile Number or Reference ID + DOB)
export const trackApplication = (identifier: string, dob: string) =>
  client
    .get<TrackResponse>(`/applications/track?identifier=${encodeURIComponent(identifier)}&dob=${encodeURIComponent(dob)}`)
    .then(r => r.data);

// Candidate Authentication
export interface RegisterPayload {
  full_name: string;
  father_name: string;
  mother_name?: string;
  dob: string;
  mobile_number: string;
  email?: string;
  password: string;
  country: string;
  state: string;
  district: string;
  sub_division?: string;
  village?: string;
  address_line1: string;
  address_line2?: string;
  address_line3?: string;
}

export interface UpdateProfilePayload {
  full_name: string;
  father_name: string;
  mother_name?: string;
  dob: string;
  email?: string;
  country: string;
  state: string;
  district: string;
  sub_division?: string;
  village?: string;
  address_line1: string;
  address_line2?: string;
  address_line3?: string;
}

export const register = (data: RegisterPayload) =>
  client.post<AuthResponse>("/auth/register", data).then(r => r.data);

export const updateProfile = (data: UpdateProfilePayload) =>
  client.put<{ message: string; user: User }>("/auth/profile", data).then(r => r.data);

export const login = (data: { mobile_number: string; password: string }) =>
  client.post<AuthResponse>("/auth/login", data).then(r => r.data);

export const resetPasswordOnsite = (data: {
  mobile_number: string;
  dob: string;
  father_name: string;
  new_password: string;
}) => client.post<{ message: string }>("/auth/reset-password", data).then(r => r.data);

// Dedicated Admin Authentication
export const adminLogin = (data: { mobile_number: string; password: string }) =>
  client.post<AuthResponse>("/auth/admin-login", data).then(r => r.data);

// Session Management & Invalidation
export const logoutUser = () => {
  queryClient.clear();
  return client.post<{ message: string }>("/auth/logout").then(r => r.data).catch(() => ({ message: "Logged out" }));
};

export const refreshSession = () =>
  client.post<{ message: string; expires_in: number }>("/auth/refresh-session").then(r => r.data);

export const getSessionStatus = () =>
  client.get<{ active: boolean; remaining_seconds: number; idle_timeout: number }>("/auth/session-status").then(r => r.data);

export const getCSRFToken = () =>
  client.get<{ csrf_token: string }>("/auth/csrf-token").then(r => r.data);

export const getCurrentUser = () =>
  client.get<{ user: any; remaining_seconds: number }>("/auth/me").then(r => r.data);

// Applicant Submission (JSON or FormData, persists to PostgreSQL)
export interface DuplicateMatchItem {
  reason: string;
  same_account: boolean;
  status: string;
  registration_no?: string;
  id?: string;
  full_name?: string;
  submitted_at?: string;
}

export interface DuplicateCheckResponse {
  level: "none" | "soft_warning" | "hard_block";
  reason?: string;
  same_account: boolean;
  existing_status?: string;
  existing_id?: string;
  existing_registration_no?: string;
  matches?: DuplicateMatchItem[];
}

export const checkDuplicateApplication = (data: {
  category_id: number;
  full_name: string;
  guardian_name?: string;
  father_name?: string;
  dob: string;
  gov_id_last4: string;
  village?: string;
  district?: string;
}) => client.post<DuplicateCheckResponse>("/applications/check-duplicate", data).then(r => r.data);

export const submitApplication = (data: any) =>
  client
    .post<{ message: string; id: string; registration_no: string; status: string; submitted_at: string }>("/applications", data)
    .then(r => r.data);

export const getMyApplications = () => client.get<Application[]>("/applications/my").then(r => r.data);

export const getApprovedApplicationSlip = (id: string) =>
  client.get<ApprovedSlipData>(`/applications/${id}/approved-slip`).then(r => r.data);

export const getReceipt = (id: string) =>
  client.get(`/applications/my/${id}/receipt`, { responseType: "blob" }).then(r => r.data);

// Admin Moderation & Atomic Quota API
export const getAdminMetrics = () => client.get<AdminMetrics>("/admin/metrics").then(r => r.data);

export interface AdminApplicationsFilterParams {
  category_id?: number | string;
  status?: string;
  district?: string;
  sub_division?: string;
  village?: string;
  social_category?: string;
  preferred_training_district?: string;
  potential_duplicate?: boolean | string;
  search_query?: string;
}

export const getAdminApplications = (
  params: AdminApplicationsFilterParams & {
    page?: number;
    page_size?: number;
  }
) =>
  client
    .get<PaginatedApplicationsResponse>("/admin/applications", { params })
    .then(r => r.data);

export const getAdminApplication = (id: string) =>
  client.get<ApplicationDetail>(`/admin/applications/${id}`).then(r => r.data);

export const approveApplication = (id: string) =>
  client.patch<{ message: string; approved_count: number; approval_limit: number; is_approval_open: boolean }>(
    `/admin/applications/${id}/approve`
  ).then(r => r.data);

export const clearApplicationDuplicateFlag = (id: string) =>
  client.patch<{ message: string; id: string; potential_duplicate: boolean }>(
    `/admin/applications/${id}/clear-duplicate-flag`
  ).then(r => r.data);

export const rejectApplication = (id: string, reason: string) =>
  client.patch<{ message: string }>(`/admin/applications/${id}/reject`, { reason }).then(r => r.data);

// File Upload API with size, extension validation, and real-time progress callback
export const uploadDocument = async (file: File, onProgress?: (percent: number) => void) => {
  const formData = new FormData();
  formData.append("file", file);
  const res = await client.post<{ url: string; filename: string; size: number; message: string }>("/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (evt) => {
      if (evt.total && onProgress) {
        onProgress(Math.min(100, Math.round((evt.loaded * 100) / evt.total)));
      }
    },
  });
  return res.data;
};

// Authenticated retrieval of uploaded PII documents (sends Bearer token & cookies)
export const fetchAuthenticatedDocument = async (
  urlOrPath: string
): Promise<{ objectUrl: string; mimeType: string }> => {
  const match = urlOrPath.match(/\/uploads\/([a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|pdf))(?:\?.*)?$/i);
  if (!match) {
    throw new Error("Invalid document path");
  }
  const res = await client.get(`/uploads/${encodeURIComponent(match[1])}`, {
    responseType: "blob",
  });
  const blob: Blob = res.data;
  return {
    objectUrl: URL.createObjectURL(blob),
    mimeType: blob.type || "application/octet-stream",
  };
};

// Authenticated single-file attachment download
export const downloadAuthenticatedDocument = async (
  urlOrPath: string,
  suggestedFilename?: string
): Promise<void> => {
  const match = urlOrPath.match(/\/uploads\/([a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|pdf))(?:\?.*)?$/i);
  if (!match) {
    throw new Error("Invalid document path");
  }
  const filename = match[1];
  const res = await client.get(`/uploads/${encodeURIComponent(filename)}`, {
    params: { download: 1 },
    responseType: "blob",
  });
  const blob: Blob = res.data;
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.setAttribute("download", suggestedFilename || filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
};

// Authenticated ZIP bundle download of all uploaded documents for an application
export const downloadApplicationDocumentsZip = async (
  applicationId: string,
  registrationNo?: string
): Promise<void> => {
  const res = await client.get(`/admin/applications/${encodeURIComponent(applicationId)}/documents/zip`, {
    responseType: "blob",
  });
  const disposition = (res.headers?.["content-disposition"] || res.headers?.["Content-Disposition"] || "") as string;
  const nameMatch = disposition.match(/filename="?([^";]+)"?/i);
  const fallbackName = `documents_${registrationNo || applicationId}.zip`;
  const fileName = nameMatch?.[1]?.trim() || fallbackName;
  const contentTypeHeader = res.headers?.["content-type"] ?? res.headers?.["Content-Type"];
  const mimeType = typeof contentTypeHeader === "string" && contentTypeHeader ? contentTypeHeader : "application/zip";
  const blob = new Blob([res.data], { type: mimeType });
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
};

// Candidate Dossier Retrieval (Strictly View-Only once submitted)
export const getApplicationDossier = (id: string) =>
  client.get<ApplicationDetail>(`/applications/${id}/dossier`).then(r => r.data);

// Super Admin Category Quota Management
export const updateCategoryQuota = (categoryId: number | string, approvalLimit: number) =>
  client
    .patch<{
      message: string;
      category_id: number;
      code: string;
      title: string;
      approval_limit: number;
      approved_count: number;
      remaining_quota: number;
      is_approval_open: boolean;
    }>(`/admin/categories/${categoryId}/quota`, { approval_limit: approvalLimit })
    .then(r => r.data);

export const downloadAdminCSV = async (
  paramsOrCategoryId?: AdminApplicationsFilterParams | number | string,
  legacyStatus: string = "ALL"
) => {
  const rawParams: AdminApplicationsFilterParams =
    paramsOrCategoryId !== null && typeof paramsOrCategoryId === "object"
      ? paramsOrCategoryId
      : {
          category_id: paramsOrCategoryId || undefined,
          status: legacyStatus,
        };

  const cleanParams: Record<string, any> = {};
  if (rawParams.category_id) cleanParams.category_id = rawParams.category_id;
  const normalizedStatus =
    rawParams.status && rawParams.status.trim() ? rawParams.status.trim().toUpperCase() : "ALL";
  cleanParams.status = normalizedStatus;
  if (rawParams.district) cleanParams.district = rawParams.district;
  if (rawParams.sub_division) cleanParams.sub_division = rawParams.sub_division;
  if (rawParams.village) cleanParams.village = rawParams.village;
  if (rawParams.social_category && rawParams.social_category !== "ALL") {
    cleanParams.social_category = rawParams.social_category;
  }
  if (rawParams.preferred_training_district) {
    cleanParams.preferred_training_district = rawParams.preferred_training_district;
  }
  if (rawParams.search_query) cleanParams.search_query = rawParams.search_query;

  const res = await client.get("/admin/export/csv", {
    params: cleanParams,
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  const fileName = `handloom_trainees_${normalizedStatus.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export interface AdminCandidatesFilterParams {
  search?: string;
  name?: string;
  mobile?: string;
  email?: string;
  district?: string;
  sub_division?: string;
  village?: string;
  min_applications?: number | string;
  max_applications?: number | string;
  has_applications?: string;
  status?: string;
  social_category?: string;
  date_from?: string;
  date_to?: string;
}

export const downloadAdminCandidatesCSV = async (params: AdminCandidatesFilterParams) => {
  const res = await client.get("/admin/candidates/export/csv", {
    params,
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  const fileName = `handloom_candidates_${new Date().toISOString().slice(0, 10)}.csv`;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

// Admin - Candidates Management
export const getAdminCandidates = (
  params: AdminCandidatesFilterParams & {
    page?: number;
    page_size?: number;
  }
) =>
  client.get("/admin/candidates", { params }).then(r => r.data);

// Admin - Users & RBAC Management
export const getAdminUsers = (params: {
  page?: number;
  page_size?: number;
  search?: string;
  user_id?: string;
  mobile?: string;
  name?: string;
  email?: string;
  role?: string;
  include_applicants?: boolean;
}) =>
  client.get("/admin/users", { params }).then(r => r.data);

export const updateAdminUserRole = (id: string, role: string) =>
  client.put(`/admin/users/${id}/role`, { role }).then(r => r.data);

export const createAdminUser = (data: {
  full_name: string;
  mobile_number: string;
  email?: string;
  password: string;
  role?: string;
}) => client.post("/admin/users", data).then(r => r.data);

export const deleteAdminUser = (id: string) =>
  client.delete(`/admin/users/${id}`).then(r => r.data);

export const disableAdminUser = (id: string, reason?: string) =>
  client.post(`/admin/users/${id}/disable`, { reason }).then(r => r.data);

export const enableAdminUser = (id: string) =>
  client.post(`/admin/users/${id}/enable`).then(r => r.data);

export const resetAdminUserPassword = (id: string, new_password: string) =>
  client.post(`/admin/users/${id}/reset-password`, { new_password }).then(r => r.data);

export const forceLogoutAdminUser = (id: string) =>
  client.post(`/admin/users/${id}/force-logout`).then(r => r.data);

export const updateAdminUserPermissions = (id: string, permissions: Record<string, boolean>) =>
  client.put(`/admin/users/${id}/permissions`, { permissions }).then(r => r.data);

export const getAdminUserActivity = (id: string) =>
  client.get(`/admin/users/${id}/activity`).then(r => r.data);

// Admin - Trade Categories Dynamic CRUD
export const createAdminCategory = (data: { code: string; title: string; approval_limit: number }) =>
  client.post("/admin/categories", data).then(r => r.data);

export const updateAdminCategory = (id: number, data: { title?: string; approval_limit?: number }) =>
  client.put(`/admin/categories/${id}`, data).then(r => r.data);

export const toggleAdminCategory = (id: number) =>
  client.patch(`/admin/categories/${id}/toggle`).then(r => r.data);

export const deleteAdminCategory = (id: number) =>
  client.delete(`/admin/categories/${id}`).then(r => r.data);

// Admin - Tamper-Resistant Audit Logs & Daily Files (Super Admin only)
export const getAdminAuditLogs = (params: {
  page?: number;
  page_size?: number;
  action?: string;
  actor_role?: string;
  resource_type?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
}) =>
  client.get<import("../types").AuditLogResult>("/admin/audit-logs", { params }).then(r => r.data);

export const getAdminAuditFiles = () =>
  client.get<{ files: import("../types").AuditFileInfo[]; count: number }>("/admin/audit-logs/files").then(r => r.data);

