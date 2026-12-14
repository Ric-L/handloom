import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCcw,
  Copy,
  Check,
  User,
  Phone,
  Mail,
  ExternalLink,
  CheckCircle2,
  Clock,
  XCircle,
  HelpCircle,
  Eye,
  Download,
} from "lucide-react";
import client from "../../api/client";
import { downloadAdminCandidatesCSV } from "../../api";
import CandidateDetailModal from "../../components/admin/CandidateDetailModal";
import { MANIPUR_DISTRICTS } from "../../lib/constants";
import { formatDate } from "../../lib/utils";
import {
  Alert,
  PageHeader,
  Badge,
  Button,
  SearchInput,
  SkeletonTableRows,
  EmptyState,
  ErrorState,
} from "../../components/ui";

interface Candidate {
  id: string;
  mobile_number: string;
  email?: string | null;
  district?: string | null;
  full_name?: string | null;
  application_count?: number;
  applications_count?: number;
  latest_status?: string | null;
  social_category?: string | null;
  created_at: string;
}

interface PaginatedCandidates {
  data: Candidate[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export default function AdminCandidatesPage() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [filterName, setFilterName] = useState("");
  const [filterMobile, setFilterMobile] = useState("");
  const [filterEmail, setFilterEmail] = useState("");
  const [filterDistrict, setFilterDistrict] = useState("ALL");
  const [filterSubDivision, setFilterSubDivision] = useState("");
  const [filterVillage, setFilterVillage] = useState("");
  const [filterMinApps, setFilterMinApps] = useState("");
  const [filterMaxApps, setFilterMaxApps] = useState("");
  const [filterHasApps, setFilterHasApps] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");

  const [showHeaderFilters, setShowHeaderFilters] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [exportMode, setExportMode] = useState<"filtered" | "all" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [debouncedParams, setDebouncedParams] = useState({
    search: "",
    name: "",
    mobile: "",
    email: "",
    district: "ALL",
    sub_division: "",
    village: "",
    min_applications: "",
    max_applications: "",
    has_applications: "ALL",
    status: "ALL",
    social_category: "ALL",
    date_from: "",
    date_to: "",
  });

  const getCurrentFilterState = () => ({
    search: search.trim(),
    name: filterName.trim(),
    mobile: filterMobile.trim(),
    email: filterEmail.trim(),
    district: filterDistrict,
    sub_division: filterSubDivision.trim(),
    village: filterVillage.trim(),
    min_applications: filterMinApps.trim(),
    max_applications: filterMaxApps.trim(),
    has_applications: filterHasApps,
    status: filterStatus,
    social_category: filterCategory,
    date_from: filterDateFrom,
    date_to: filterDateTo,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedParams(getCurrentFilterState());
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [
    search,
    filterName,
    filterMobile,
    filterEmail,
    filterDistrict,
    filterSubDivision,
    filterVillage,
    filterMinApps,
    filterMaxApps,
    filterHasApps,
    filterStatus,
    filterCategory,
    filterDateFrom,
    filterDateTo,
  ]);

  const buildFilterParams = (params: typeof debouncedParams = debouncedParams) => {
    const queryParams: Record<string, any> = {};

    if (params.search) queryParams.search = params.search;
    if (params.name) queryParams.name = params.name;
    if (params.mobile) queryParams.mobile = params.mobile;
    if (params.email) queryParams.email = params.email;
    if (params.district && params.district !== "ALL") queryParams.district = params.district;
    if (params.sub_division) queryParams.sub_division = params.sub_division;
    if (params.village) queryParams.village = params.village;
    if (params.min_applications !== "") queryParams.min_applications = params.min_applications;
    if (params.max_applications !== "") queryParams.max_applications = params.max_applications;
    if (params.has_applications === "YES") queryParams.has_applications = "true";
    if (params.has_applications === "NO") queryParams.has_applications = "false";
    if (params.status !== "ALL") queryParams.status = params.status;
    if (params.social_category !== "ALL") queryParams.social_category = params.social_category;
    if (params.date_from) queryParams.date_from = params.date_from;
    if (params.date_to) queryParams.date_to = params.date_to;

    return queryParams;
  };

  const extractExportError = async (err: any): Promise<string> => {
    const data = err?.response?.data;
    if (data instanceof Blob) {
      try {
        const text = await data.text();
        const parsed = JSON.parse(text);
        if (parsed?.error) return parsed.error;
      } catch {
        // ignore parse failure
      }
    } else if (data?.error) {
      return data.error;
    }
    if (err?.response?.status === 403) {
      return "Your administrator account does not have permission to export candidates.";
    }
    return "Failed to export candidates CSV. Please verify your permissions and try again.";
  };

  const handleExportFilteredCSV = async () => {
    setExportError(null);
    setExportMode("filtered");
    try {
      await downloadAdminCandidatesCSV(buildFilterParams(getCurrentFilterState()));
    } catch (err: any) {
      setExportError(await extractExportError(err));
    } finally {
      setExportMode(null);
    }
  };

  const handleExportAllCSV = async () => {
    setExportError(null);
    setExportMode("all");
    try {
      await downloadAdminCandidatesCSV({});
    } catch (err: any) {
      setExportError(await extractExportError(err));
    } finally {
      setExportMode(null);
    }
  };

  const {
    data,
    isLoading,
    error: queryError,
    refetch,
  } = useQuery<PaginatedCandidates>({
    queryKey: ["adminCandidates", page, pageSize, debouncedParams],
    queryFn: async () => {
      const queryParams: Record<string, any> = {
        page,
        page_size: pageSize,
        ...buildFilterParams(),
      };

      const r = await client.get("/admin/candidates", { params: queryParams });
      return r.data;
    },
    placeholderData: keepPreviousData,
  });

  const error = queryError
    ? (queryError as any)?.response?.data?.error || "Failed to load candidates."
    : null;

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetFilters = () => {
    setSearch("");
    setFilterName("");
    setFilterMobile("");
    setFilterEmail("");
    setFilterDistrict("ALL");
    setFilterSubDivision("");
    setFilterVillage("");
    setFilterMinApps("");
    setFilterMaxApps("");
    setFilterHasApps("ALL");
    setFilterStatus("ALL");
    setFilterCategory("ALL");
    setFilterDateFrom("");
    setFilterDateTo("");
  };

  const hasActiveFilters = Boolean(
    search ||
      filterName ||
      filterMobile ||
      filterEmail ||
      filterDistrict !== "ALL" ||
      filterSubDivision ||
      filterVillage ||
      filterMinApps ||
      filterMaxApps ||
      filterHasApps !== "ALL" ||
      filterStatus !== "ALL" ||
      filterCategory !== "ALL" ||
      filterDateFrom ||
      filterDateTo
  );

  const getInitials = (name?: string | null) => {
    if (!name || !name.trim()) return "?";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const getStatusBadge = (status?: string | null) => {
    switch (status) {
      case "APPROVED":
        return (
          <Badge variant="success">
            <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Approved
          </Badge>
        );
      case "PENDING":
        return (
          <Badge variant="warning">
            <Clock className="w-3 h-3" aria-hidden="true" /> Pending
          </Badge>
        );
      case "REJECTED":
        return (
          <Badge variant="danger">
            <XCircle className="w-3 h-3" aria-hidden="true" /> Rejected
          </Badge>
        );
      default:
        return (
          <Badge variant="neutral">
            <HelpCircle className="w-3 h-3" aria-hidden="true" /> Unapplied
          </Badge>
        );
    }
  };

  const totalPages = data?.total_pages ?? 1;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Applicant Registry"
        title="Registered Candidates"
        subtitle="Comprehensive directory of artisan candidates, verification status, and submission records."
        actions={
          <>
            <Button
              variant={showHeaderFilters ? "ghost" : "outline"}
              size="sm"
              aria-expanded={showHeaderFilters}
              onClick={() => setShowHeaderFilters((v) => !v)}
              title="Toggle column filters panel"
            >
              <Filter className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
              <span>{showHeaderFilters ? "Hide Column Filters" : "Column Filters"}</span>
            </Button>
            <Button
              variant="accent"
              size="sm"
              loading={exportMode === "filtered"}
              disabled={exportMode !== null}
              onClick={handleExportFilteredCSV}
              title="Export filtered candidates to CSV with all signup details"
            >
              {exportMode !== "filtered" && <Download className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{exportMode === "filtered" ? "Exporting..." : "Download Filtered CSV"}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={exportMode === "all"}
              disabled={exportMode !== null}
              onClick={handleExportAllCSV}
              title="Export all registered candidates to CSV"
            >
              {exportMode !== "all" && <Download className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />}
              <span>{exportMode === "all" ? "Exporting..." : "Download All Candidates (CSV)"}</span>
            </Button>
            {hasActiveFilters && (
              <Button variant="danger-outline" size="sm" onClick={handleResetFilters}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </Button>
            )}
          </>
        }
      />

      {exportError && (
        <Alert variant="error" onDismiss={() => setExportError(null)}>
          {exportError}
        </Alert>
      )}

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-[#D9C5A3] shadow-sm overflow-hidden min-w-0">
        {/* Card Search Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#E9DEC8] bg-[#FAF6EE]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            label="Search candidates by name, phone number, or father's name"
            placeholder="Search name, phone, father's name..."
            className="w-full sm:max-w-md min-w-0"
            inputClassName="bg-white text-xs py-2"
          />
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E5D50] font-medium">
            {data && (
              <span>
                <strong className="text-[#3B3028]">{data.total}</strong> candidate{data.total === 1 ? "" : "s"} matched
              </span>
            )}
            {hasActiveFilters && (
              <span className="text-[#8B5E3C] font-semibold">(Filters active)</span>
            )}
          </div>
        </div>

        {/* Collapsible Column Filters Panel (All Viewports) */}
        {showHeaderFilters && (
          <div className="p-4 sm:p-5 border-b border-[#D9C5A3] bg-[#FAF6EE] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6E5D50] flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                <span>Column Filters</span>
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[11px] font-bold text-[#A9442A] hover:text-[#7A3526] transition cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
              <div className="relative min-w-0">
                <User className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Filter by candidate name"
                  value={filterName}
                  onChange={(e) => setFilterName(e.target.value)}
                  placeholder="Filter name..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                />
              </div>

              <div className="relative min-w-0">
                <Phone className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Filter by mobile number"
                  value={filterMobile}
                  onChange={(e) => setFilterMobile(e.target.value)}
                  placeholder="Filter mobile..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] font-mono focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                />
              </div>

              <div className="relative min-w-0">
                <Mail className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Filter by email"
                  value={filterEmail}
                  onChange={(e) => setFilterEmail(e.target.value)}
                  placeholder="Filter email..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                />
              </div>

              <div className="min-w-0">
                <select
                  value={filterDistrict}
                  onChange={(e) => setFilterDistrict(e.target.value)}
                  aria-label="Filter by district"
                  className="w-full min-w-0 max-w-full px-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] font-medium focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                >
                  <option value="ALL">District: All</option>
                  {MANIPUR_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <input
                  type="text"
                  aria-label="Filter by sub-division"
                  value={filterSubDivision}
                  onChange={(e) => setFilterSubDivision(e.target.value)}
                  placeholder="Filter sub-division..."
                  className="w-full px-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                />
              </div>

              <div className="min-w-0">
                <input
                  type="text"
                  aria-label="Filter by village"
                  value={filterVillage}
                  onChange={(e) => setFilterVillage(e.target.value)}
                  placeholder="Filter village..."
                  className="w-full px-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                />
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                <input
                  type="number"
                  min="0"
                  value={filterMinApps}
                  onChange={(e) => setFilterMinApps(e.target.value)}
                  placeholder="Min apps"
                  aria-label="Minimum applications"
                  className="w-full min-w-0 px-2 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-center font-mono focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                />
                <span className="text-[#8D7B6D] text-xs shrink-0">–</span>
                <input
                  type="number"
                  min="0"
                  value={filterMaxApps}
                  onChange={(e) => setFilterMaxApps(e.target.value)}
                  placeholder="Max apps"
                  aria-label="Maximum applications"
                  className="w-full min-w-0 px-2 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-center font-mono focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                />
              </div>

              <div className="min-w-0">
                <select
                  value={filterHasApps}
                  onChange={(e) => setFilterHasApps(e.target.value)}
                  aria-label="Filter has filed applications"
                  className="w-full min-w-0 max-w-full px-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] font-medium focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                >
                  <option value="ALL">Filed: All</option>
                  <option value="YES">Yes (1+)</option>
                  <option value="NO">No (0)</option>
                </select>
              </div>

              <div className="min-w-0">
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  aria-label="Filter status"
                  className="w-full min-w-0 max-w-full px-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] font-semibold focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                >
                  <option value="ALL">Status: All</option>
                  <option value="APPROVED">Approved</option>
                  <option value="PENDING">Pending</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="NONE">Unapplied</option>
                </select>
              </div>

              <div className="min-w-0">
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label="Filter social category"
                  className="w-full min-w-0 max-w-full px-2.5 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] font-medium focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                >
                  <option value="ALL">Category: All</option>
                  <option value="GENERAL">General</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                  <option value="OBC">OBC</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] text-[#6E5D50] font-medium w-9 shrink-0">From:</span>
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  aria-label="Registered date from"
                  className="min-w-0 max-w-full w-full px-2 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-mono"
                />
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] text-[#6E5D50] font-medium w-9 shrink-0">To:</span>
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  aria-label="Registered date to"
                  className="min-w-0 max-w-full w-full px-2 py-1.5 text-xs border border-[#D9C5A3] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* Mobile/Tablet Card View (< xl) */}
        <div className="2xl:hidden divide-y divide-[#E9DEC8]">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-36 rounded-xl bg-[#FAF6EE] border border-[#D9C5A3] animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-4">
              <ErrorState title="Could not load candidates" description={error} onRetry={() => refetch()} />
            </div>
          ) : !data || data.data.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No candidates found matching criteria"
                description={
                  hasActiveFilters
                    ? "Try clearing header filters or widening numeric/date ranges."
                    : "No applicants have registered on the platform yet."
                }
                actionLabel={hasActiveFilters ? "Reset Filters" : undefined}
                onAction={hasActiveFilters ? handleResetFilters : undefined}
              />
            </div>
          ) : (
            data.data.map((candidate) => {
              const fullName = candidate.full_name?.trim();
              const appCount = candidate.application_count ?? candidate.applications_count ?? 0;

              return (
                <div key={candidate.id} className="p-4 space-y-3 min-w-0">
                  <div className="flex items-start justify-between gap-3 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full bg-[#EFE6D5] text-[#734C30] border border-[#D9C5A3] flex items-center justify-center text-xs font-bold shrink-0"
                        aria-hidden="true"
                      >
                        {getInitials(fullName)}
                      </div>
                      <div className="min-w-0">
                        {fullName ? (
                          <span className="font-bold text-[#3B3028] block leading-tight text-sm break-words">
                            {fullName}
                          </span>
                        ) : (
                          <span className="text-[#8D7B6D] italic text-xs block leading-tight">
                            — (No application filed)
                          </span>
                        )}
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className="font-mono text-[11px] text-[#6E5D50]" title={candidate.id}>
                            ID: {candidate.id.slice(0, 8)}...
                          </span>
                          <button
                            type="button"
                            aria-label={`Copy candidate ID ${candidate.id}`}
                            onClick={() => handleCopyId(candidate.id)}
                            className="text-[#8D7B6D] hover:text-[#3B3028] transition p-0.5 rounded hover:bg-[#EDE3D2] cursor-pointer"
                            title="Copy Candidate ID"
                          >
                            {copiedId === candidate.id ? (
                              <Check className="w-3 h-3 text-[#5C6B45]" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3 h-3" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {getStatusBadge(candidate.latest_status)}
                      {candidate.social_category && candidate.social_category !== "NONE" && (
                        <span className="text-[10px] font-bold text-[#6E5D50] bg-[#FAF6EE] px-1.5 py-0.5 rounded border border-[#D9C5A3]">
                          {candidate.social_category}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#FAF6EE] border border-[#E9DEC8] rounded-xl p-3">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">Mobile</span>
                      <span className="font-mono font-bold text-[#3B3028] break-words">{candidate.mobile_number}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">District</span>
                      <span className="text-[#3B3028] font-medium break-words">
                        {candidate.district || <span className="text-[#8D7B6D] italic">—</span>}
                      </span>
                    </div>
                    <div className="min-w-0 col-span-2">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">Email</span>
                      <span className="text-[#6E5D50] break-all block">
                        {candidate.email || <span className="text-[#8D7B6D] italic">—</span>}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">Applications Filed</span>
                      <span className="font-mono font-bold text-[#734C30]">{appCount}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">Registered On</span>
                      <span className="text-[#6E5D50]">{formatDate(candidate.created_at)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedCandidateId(candidate.id)}
                      title={`View complete details for ${candidate.full_name || candidate.mobile_number}`}
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View Details</span>
                    </Button>
                    {appCount > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/admin/applications?search_query=${encodeURIComponent(candidate.mobile_number)}`)}
                        title={`View applications filed by ${candidate.mobile_number}`}
                      >
                        <span>Dossier</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View (>= xl) */}
        <div className="hidden 2xl:block min-w-0 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#FAF6EE] text-[#6E5D50] text-[11px] font-bold uppercase tracking-wider border-b border-[#D9C5A3]">
              <tr>
                <th className="px-2.5 xl:px-3 py-3 whitespace-normal">Candidate Name / Identity</th>
                <th className="px-2.5 xl:px-3 py-3 whitespace-normal">Mobile Number</th>
                <th className="px-2.5 xl:px-3 py-3 whitespace-normal">Email</th>
                <th className="px-2.5 xl:px-3 py-3 whitespace-normal">District</th>
                <th className="px-2.5 xl:px-3 py-3 text-center whitespace-normal">Applications Filed</th>
                <th className="px-2.5 xl:px-3 py-3 text-center whitespace-normal">Latest Status / Category</th>
                <th className="px-2.5 xl:px-3 py-3 whitespace-normal">Registered On</th>
                <th className="px-2.5 xl:px-3 py-3 text-right whitespace-normal">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E9DEC8]">
              {isLoading ? (
                <SkeletonTableRows rows={6} cols={8} />
              ) : error ? (
                <tr>
                  <td colSpan={8} className="p-6">
                    <ErrorState title="Could not load candidates" description={error} onRetry={() => refetch()} />
                  </td>
                </tr>
              ) : !data || data.data.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6">
                    <EmptyState
                      title="No candidates found matching criteria"
                      description={
                        hasActiveFilters
                          ? "Try clearing column filters or widening numeric/date ranges."
                          : "No applicants have registered on the platform yet."
                      }
                      actionLabel={hasActiveFilters ? "Reset Filters" : undefined}
                      onAction={hasActiveFilters ? handleResetFilters : undefined}
                    />
                  </td>
                </tr>
              ) : (
                data.data.map((candidate) => {
                  const fullName = candidate.full_name?.trim();
                  const appCount = candidate.application_count ?? candidate.applications_count ?? 0;

                  return (
                    <tr key={candidate.id} className="hover:bg-[#FAF6EE] transition-colors">
                      <td className="px-2.5 xl:px-3 py-3.5 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className="w-7 h-7 rounded-full bg-[#EFE6D5] text-[#734C30] border border-[#D9C5A3] flex items-center justify-center text-[11px] font-bold shrink-0"
                            aria-hidden="true"
                          >
                            {getInitials(fullName)}
                          </div>
                          <div className="min-w-0">
                            {fullName ? (
                              <span
                                className="font-bold text-[#3B3028] block leading-tight text-xs truncate max-w-[115px] 2xl:max-w-[160px]"
                                title={fullName}
                              >
                                {fullName}
                              </span>
                            ) : (
                              <span className="text-[#8D7B6D] italic text-[11px] block leading-tight">
                                — (No app)
                              </span>
                            )}
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className="font-mono text-[10px] text-[#6E5D50]" title={candidate.id}>
                                {candidate.id.slice(0, 8)}...
                              </span>
                              <button
                                type="button"
                                aria-label={`Copy candidate ID ${candidate.id}`}
                                onClick={() => handleCopyId(candidate.id)}
                                className="text-[#8D7B6D] hover:text-[#3B3028] transition p-0.5 rounded hover:bg-[#EDE3D2] cursor-pointer"
                                title="Copy Candidate ID"
                              >
                                {copiedId === candidate.id ? (
                                  <Check className="w-3 h-3 text-[#5C6B45]" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3 h-3" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-2.5 xl:px-3 py-3.5 font-mono font-bold text-[#3B3028] whitespace-nowrap text-xs">
                        {candidate.mobile_number}
                      </td>

                      <td
                        className="px-2.5 xl:px-3 py-3.5 text-[#6E5D50] text-xs max-w-[125px] 2xl:max-w-[150px] truncate"
                        title={candidate.email || undefined}
                      >
                        {candidate.email || <span className="text-[#8D7B6D] italic">—</span>}
                      </td>

                      <td
                        className="px-2.5 xl:px-3 py-3.5 text-[#3B3028] text-xs max-w-[95px] truncate"
                        title={candidate.district || undefined}
                      >
                        {candidate.district || <span className="text-[#8D7B6D] italic">—</span>}
                      </td>

                      <td className="px-2.5 xl:px-3 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold border ${
                            appCount > 0
                              ? "bg-[#FAF6EE] text-[#734C30] border-[#D9C5A3]"
                              : "bg-[#FAF6EE] text-[#8D7B6D] border-[#D9C5A3]"
                          }`}
                        >
                          {appCount}
                        </span>
                      </td>

                      <td className="px-2.5 xl:px-3 py-3.5 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          {getStatusBadge(candidate.latest_status)}
                          {candidate.social_category && candidate.social_category !== "NONE" && (
                            <span className="text-[10px] font-bold text-[#6E5D50] bg-[#FAF6EE] px-1.5 py-0.5 rounded border border-[#D9C5A3]">
                              {candidate.social_category}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-2.5 xl:px-3 py-3.5 text-[#6E5D50] text-xs whitespace-nowrap tabular-nums">
                        {formatDate(candidate.created_at)}
                      </td>

                      <td className="px-2.5 xl:px-3 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col 2xl:flex-row items-end 2xl:items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedCandidateId(candidate.id)}
                            title={`View complete details for ${candidate.full_name || candidate.mobile_number}`}
                            className="px-2 py-1 min-h-[28px] text-[11px]"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>View Details</span>
                          </Button>
                          {appCount > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => navigate(`/admin/applications?search_query=${encodeURIComponent(candidate.mobile_number)}`)}
                              title={`View applications filed by ${candidate.mobile_number}`}
                              className="px-2 py-1 min-h-[28px] text-[11px]"
                            >
                              <span>Dossier</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Summary Bar */}
        {data && data.total > 0 && (
          <div className="px-4 sm:px-6 py-4 bg-[#FAF6EE] border-t border-[#D9C5A3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6E5D50] font-medium">
            <span>
              Showing <strong className="text-[#3B3028]">{Math.min(data.total, (page - 1) * pageSize + 1)}</strong> to{" "}
              <strong className="text-[#3B3028]">{Math.min(data.total, page * pageSize)}</strong> of{" "}
              <strong className="text-[#3B3028]">{data.total}</strong> registered candidates
              {hasActiveFilters && <span className="ml-2 text-[#8B5E3C] font-semibold">(Filters active)</span>}
            </span>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Prev</span>
              </Button>
              <span className="px-2 font-bold text-[#3B3028]">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => (p < totalPages ? p + 1 : p))}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <CandidateDetailModal
        candidateId={selectedCandidateId}
        onClose={() => setSelectedCandidateId(null)}
      />
    </div>
  );
}
