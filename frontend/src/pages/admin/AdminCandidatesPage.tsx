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
  const [filterMinApps, setFilterMinApps] = useState("");
  const [filterMaxApps, setFilterMaxApps] = useState("");
  const [filterHasApps, setFilterHasApps] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");

  const [showHeaderFilters, setShowHeaderFilters] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [debouncedParams, setDebouncedParams] = useState({
    search: "",
    name: "",
    mobile: "",
    email: "",
    district: "ALL",
    min_applications: "",
    max_applications: "",
    has_applications: "ALL",
    status: "ALL",
    social_category: "ALL",
    date_from: "",
    date_to: "",
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedParams({
        search: search.trim(),
        name: filterName.trim(),
        mobile: filterMobile.trim(),
        email: filterEmail.trim(),
        district: filterDistrict,
        min_applications: filterMinApps.trim(),
        max_applications: filterMaxApps.trim(),
        has_applications: filterHasApps,
        status: filterStatus,
        social_category: filterCategory,
        date_from: filterDateFrom,
        date_to: filterDateTo,
      });
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [
    search,
    filterName,
    filterMobile,
    filterEmail,
    filterDistrict,
    filterMinApps,
    filterMaxApps,
    filterHasApps,
    filterStatus,
    filterCategory,
    filterDateFrom,
    filterDateTo,
  ]);

  const buildFilterParams = () => {
    const queryParams: Record<string, any> = {};

    if (debouncedParams.search) queryParams.search = debouncedParams.search;
    if (debouncedParams.name) queryParams.name = debouncedParams.name;
    if (debouncedParams.mobile) queryParams.mobile = debouncedParams.mobile;
    if (debouncedParams.email) queryParams.email = debouncedParams.email;
    if (debouncedParams.district && debouncedParams.district !== "ALL") queryParams.district = debouncedParams.district;
    if (debouncedParams.min_applications !== "") queryParams.min_applications = debouncedParams.min_applications;
    if (debouncedParams.max_applications !== "") queryParams.max_applications = debouncedParams.max_applications;
    if (debouncedParams.has_applications === "YES") queryParams.has_applications = "true";
    if (debouncedParams.has_applications === "NO") queryParams.has_applications = "false";
    if (debouncedParams.status !== "ALL") queryParams.status = debouncedParams.status;
    if (debouncedParams.social_category !== "ALL") queryParams.social_category = debouncedParams.social_category;
    if (debouncedParams.date_from) queryParams.date_from = debouncedParams.date_from;
    if (debouncedParams.date_to) queryParams.date_to = debouncedParams.date_to;

    return queryParams;
  };

  const handleExportCSV = async () => {
    setIsExporting(true);
    try {
      await downloadAdminCandidatesCSV(buildFilterParams());
    } finally {
      setIsExporting(false);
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
            <SearchInput
              value={search}
              onChange={setSearch}
              label="Search candidates by name, phone number, father's name, or mother's name"
              placeholder="Search name, phone, father/mother name..."
              className="w-full sm:w-80"
              inputClassName="bg-white text-xs py-2"
            />
            <Button
              variant={showHeaderFilters ? "ghost" : "outline"}
              size="sm"
              onClick={() => setShowHeaderFilters((v) => !v)}
              title="Toggle column header filters row"
            >
              <Filter className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
              <span>{showHeaderFilters ? "Hide Column Filters" : "Show Column Filters"}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={isExporting}
              onClick={handleExportCSV}
              title="Export filtered candidates to CSV with all signup details"
            >
              <Download className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
              <span>{isExporting ? "Exporting..." : "Export CSV"}</span>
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

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-[#D9C5A3] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF6EE] text-[#6E5D50] text-xs font-bold uppercase tracking-wider border-b border-[#D9C5A3]">
              <tr>
                <th className="px-5 py-3.5">Candidate Name / Identity</th>
                <th className="px-5 py-3.5">Mobile Number</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">District</th>
                <th className="px-5 py-3.5 text-center">Applications Filed</th>
                <th className="px-5 py-3.5 text-center">Latest Status / Category</th>
                <th className="px-5 py-3.5">Registered On</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>

              {showHeaderFilters && (
                <tr className="bg-[#FAF6EE] border-t border-[#D9C5A3] font-normal normal-case">
                  <th className="px-5 py-2">
                    <div className="relative">
                      <User className="absolute left-2.5 top-2 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                      <input
                        type="text"
                        aria-label="Filter by candidate name"
                        value={filterName}
                        onChange={(e) => setFilterName(e.target.value)}
                        placeholder="Search name..."
                        className="w-full pl-7 pr-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white text-[#3B3028] focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-normal"
                      />
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <div className="relative">
                      <Phone className="absolute left-2.5 top-2 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                      <input
                        type="text"
                        aria-label="Filter by mobile number"
                        value={filterMobile}
                        onChange={(e) => setFilterMobile(e.target.value)}
                        placeholder="Search mobile..."
                        className="w-full pl-7 pr-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white text-[#3B3028] focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-mono font-normal"
                      />
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <div className="relative">
                      <Mail className="absolute left-2.5 top-2 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                      <input
                        type="text"
                        aria-label="Filter by email"
                        value={filterEmail}
                        onChange={(e) => setFilterEmail(e.target.value)}
                        placeholder="Search email..."
                        className="w-full pl-7 pr-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white text-[#3B3028] focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-normal"
                      />
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <select
                      value={filterDistrict}
                      onChange={(e) => setFilterDistrict(e.target.value)}
                      aria-label="Filter by district"
                      className="w-full px-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white text-[#3B3028] font-medium focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                    >
                      <option value="ALL">District: All</option>
                      {MANIPUR_DISTRICTS.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </th>

                  <th className="px-5 py-2">
                    <div className="flex flex-col gap-1 items-center max-w-[160px] mx-auto">
                      <div className="flex items-center gap-1 w-full">
                        <input
                          type="number"
                          min="0"
                          value={filterMinApps}
                          onChange={(e) => setFilterMinApps(e.target.value)}
                          placeholder="Min"
                          aria-label="Minimum applications"
                          className="w-full px-1.5 py-0.5 text-[11px] border border-[#D9C5A3] rounded bg-white text-center font-mono focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                        />
                        <span className="text-[#8D7B6D] text-[10px]">–</span>
                        <input
                          type="number"
                          min="0"
                          value={filterMaxApps}
                          onChange={(e) => setFilterMaxApps(e.target.value)}
                          placeholder="Max"
                          aria-label="Maximum applications"
                          className="w-full px-1.5 py-0.5 text-[11px] border border-[#D9C5A3] rounded bg-white text-center font-mono focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30"
                        />
                      </div>
                      <select
                        value={filterHasApps}
                        onChange={(e) => setFilterHasApps(e.target.value)}
                        aria-label="Filter has filed applications"
                        className="w-full px-1.5 py-0.5 text-[10px] border border-[#D9C5A3] rounded bg-white text-[#3B3028] font-medium focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                      >
                        <option value="ALL">Filed: All</option>
                        <option value="YES">Yes (1+)</option>
                        <option value="NO">No (0)</option>
                      </select>
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <div className="flex flex-col gap-1 items-center max-w-[150px] mx-auto">
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        aria-label="Filter status"
                        className="w-full px-1.5 py-0.5 text-[10px] border border-[#D9C5A3] rounded bg-white text-[#3B3028] font-semibold focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                      >
                        <option value="ALL">Status: All</option>
                        <option value="APPROVED">Approved</option>
                        <option value="PENDING">Pending</option>
                        <option value="REJECTED">Rejected</option>
                        <option value="NONE">Unapplied</option>
                      </select>
                      <select
                        value={filterCategory}
                        onChange={(e) => setFilterCategory(e.target.value)}
                        aria-label="Filter social category"
                        className="w-full px-1.5 py-0.5 text-[10px] border border-[#D9C5A3] rounded bg-white text-[#3B3028] font-medium focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                      >
                        <option value="ALL">Category: All</option>
                        <option value="GENERAL">General</option>
                        <option value="SC">SC</option>
                        <option value="ST">ST</option>
                        <option value="OBC">OBC</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <div className="flex flex-col gap-1 max-w-[160px]">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[#6E5D50] w-7 shrink-0">From:</span>
                        <input
                          type="date"
                          value={filterDateFrom}
                          onChange={(e) => setFilterDateFrom(e.target.value)}
                          aria-label="Registered date from"
                          className="w-full px-1 py-0.5 text-[10px] border border-[#D9C5A3] rounded bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-mono"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[#6E5D50] w-7 shrink-0">To:</span>
                        <input
                          type="date"
                          value={filterDateTo}
                          onChange={(e) => setFilterDateTo(e.target.value)}
                          aria-label="Registered date to"
                          className="w-full px-1 py-0.5 text-[10px] border border-[#D9C5A3] rounded bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-mono"
                        />
                      </div>
                    </div>
                  </th>

                  <th className="px-5 py-2 text-right">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-[11px] font-bold text-[#A9442A] hover:text-[#7A3526] transition cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    )}
                  </th>
                </tr>
              )}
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
                          ? "Try clearing header filters or widening numeric/date ranges."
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
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-8 h-8 rounded-full bg-[#EFE6D5] text-[#734C30] border border-[#D9C5A3] flex items-center justify-center text-xs font-bold shrink-0"
                            aria-hidden="true"
                          >
                            {getInitials(fullName)}
                          </div>
                          <div>
                            {fullName ? (
                              <span className="font-bold text-[#3B3028] block leading-tight text-sm">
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
                      </td>

                      <td className="px-5 py-4 font-mono font-bold text-[#3B3028] whitespace-nowrap text-sm">
                        {candidate.mobile_number}
                      </td>

                      <td className="px-5 py-4 text-[#6E5D50] text-xs">
                        {candidate.email || <span className="text-[#8D7B6D] italic">—</span>}
                      </td>

                      <td className="px-5 py-4 text-[#3B3028] text-xs whitespace-nowrap">
                        {candidate.district || <span className="text-[#8D7B6D] italic">—</span>}
                      </td>

                      <td className="px-5 py-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold border ${
                            appCount > 0
                              ? "bg-[#FAF6EE] text-[#734C30] border-[#D9C5A3]"
                              : "bg-[#FAF6EE] text-[#8D7B6D] border-[#D9C5A3]"
                          }`}
                        >
                          {appCount}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          {getStatusBadge(candidate.latest_status)}
                          {candidate.social_category && candidate.social_category !== "NONE" && (
                            <span className="text-[10px] font-bold text-[#6E5D50] bg-[#FAF6EE] px-1.5 py-0.5 rounded border border-[#D9C5A3]">
                              {candidate.social_category}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-[#6E5D50] text-xs whitespace-nowrap">
                        {formatDate(candidate.created_at)}
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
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
          <div className="px-6 py-4 bg-[#FAF6EE] border-t border-[#D9C5A3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6E5D50] font-medium">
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
