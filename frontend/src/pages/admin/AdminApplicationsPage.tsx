import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { getAdminApplications, downloadAdminCSV, getCategories, getAdminMetrics } from "../../api";
import { MANIPUR_DISTRICTS } from "../../lib/constants";
import { formatDate, statusBadgeColor } from "../../lib/utils";
import {
  Alert,
  PageHeader,
  Button,
  Badge,
  SearchInput,
  EmptyState,
  SkeletonTableRows,
} from "../../components/ui";
import {
  Download,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  SlidersHorizontal,
  Copy,
  Check,
  FileSpreadsheet,
  X,
} from "lucide-react";

export default function AdminApplicationsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState(
    searchParams.get("search_query") || searchParams.get("search") || ""
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(searchParams.get("category_id") || "");
  const [selectedStatus, setSelectedStatus] = useState<string>(searchParams.get("status") || "");
  const [selectedSocial, setSelectedSocial] = useState<string>(searchParams.get("social_category") || "");
  const [districtQuery, setDistrictQuery] = useState<string>(searchParams.get("district") || "");
  const [subDivisionQuery, setSubDivisionQuery] = useState<string>(searchParams.get("sub_division") || "");
  const [villageQuery, setVillageQuery] = useState<string>(searchParams.get("village") || "");
  const [onlyDuplicates, setOnlyDuplicates] = useState<boolean>(searchParams.get("potential_duplicate") === "true");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [exportMode, setExportMode] = useState<"filtered" | "all" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const prevUrlParamsRef = useRef({
    district: searchParams.get("district") || "",
    sub_division: searchParams.get("sub_division") || "",
    village: searchParams.get("village") || "",
    category_id: searchParams.get("category_id") || "",
    search_query: searchParams.get("search_query") || searchParams.get("search") || "",
  });

  useEffect(() => {
    const dist = searchParams.get("district") || "";
    const subDiv = searchParams.get("sub_division") || "";
    const vil = searchParams.get("village") || "";
    const cat = searchParams.get("category_id") || "";
    const sq = searchParams.get("search_query") || searchParams.get("search") || "";
    const prev = prevUrlParamsRef.current;

    if (dist !== prev.district) setDistrictQuery(dist);
    if (subDiv !== prev.sub_division) setSubDivisionQuery(subDiv);
    if (vil !== prev.village) setVillageQuery(vil);
    if (cat !== prev.category_id) setSelectedCategory(cat);
    if (sq !== prev.search_query && sq) setSearchQuery(sq);

    prevUrlParamsRef.current = {
      district: dist,
      sub_division: subDiv,
      village: vil,
      category_id: cat,
      search_query: sq,
    };
  }, [searchParams]);

  const { data: metrics } = useQuery({
    queryKey: ["adminMetrics"],
    queryFn: getAdminMetrics,
    refetchInterval: 15000,
  });

  const { data: categoryList } = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
  });

  const { data: appsData, isLoading: isAppsLoading } = useQuery({
    queryKey: [
      "adminApps",
      page,
      pageSize,
      selectedCategory,
      selectedStatus,
      selectedSocial,
      districtQuery,
      subDivisionQuery,
      villageQuery,
      onlyDuplicates,
      searchQuery,
    ],
    queryFn: () =>
      getAdminApplications({
        page,
        page_size: pageSize,
        category_id: selectedCategory || undefined,
        status: selectedStatus || undefined,
        social_category: selectedSocial || undefined,
        district: districtQuery || undefined,
        sub_division: subDivisionQuery.trim() || undefined,
        village: villageQuery.trim() || undefined,
        potential_duplicate: onlyDuplicates ? "true" : undefined,
        search_query: searchQuery || undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("");
    setSelectedStatus("");
    setSelectedSocial("");
    setDistrictQuery("");
    setSubDivisionQuery("");
    setVillageQuery("");
    setOnlyDuplicates(false);
    setSearchParams({});
    setPage(1);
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
      return "Your administrator account does not have permission to export trainee records.";
    }
    return "Failed to export CSV. Please verify your permissions and try again.";
  };

  const handleExportFiltered = async () => {
    setExportError(null);
    try {
      setExportMode("filtered");
      await downloadAdminCSV({
        category_id: selectedCategory || undefined,
        status: selectedStatus || "ALL",
        social_category: selectedSocial || undefined,
        district: districtQuery || undefined,
        sub_division: subDivisionQuery.trim() || undefined,
        village: villageQuery.trim() || undefined,
        potential_duplicate: onlyDuplicates ? "true" : undefined,
        search_query: searchQuery.trim() || undefined,
      });
    } catch (err: any) {
      setExportError(await extractExportError(err));
    } finally {
      setExportMode(null);
    }
  };

  const handleExportAll = async () => {
    setExportError(null);
    try {
      setExportMode("all");
      await downloadAdminCSV({ status: "ALL" });
    } catch (err: any) {
      setExportError(await extractExportError(err));
    } finally {
      setExportMode(null);
    }
  };

  const copyToClipboard = (text: string, id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const selectedCategoryObj = categoryList?.find((c) => String(c.id) === selectedCategory);
  const selectControlCls =
    "w-full min-w-0 py-2 px-3 text-xs border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] transition text-[#3B3028] font-medium cursor-pointer";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        eyebrow="Scrutiny Queue"
        title="Application Dossier Verification"
        subtitle="Review verified candidate documents, validate identity records, and approve or reject applications."
        actions={
          <>
            <Button
              variant="accent"
              size="sm"
              loading={exportMode === "filtered"}
              disabled={exportMode !== null}
              onClick={handleExportFiltered}
            >
              {exportMode !== "filtered" && <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{exportMode === "filtered" ? "Generating..." : "Download Filtered CSV"}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={exportMode === "all"}
              disabled={exportMode !== null}
              onClick={handleExportAll}
            >
              {exportMode !== "all" && <Download className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />}
              <span>{exportMode === "all" ? "Generating..." : "Download All Applicants (CSV)"}</span>
            </Button>
          </>
        }
      />

      {exportError && (
        <Alert variant="error" onDismiss={() => setExportError(null)}>
          {exportError}
        </Alert>
      )}

      {/* Filterable Applications Moderation Console */}
      <div className="bg-white rounded-2xl border border-[#D9C5A3] shadow-sm overflow-hidden min-w-0">
        <div className="p-4 sm:p-6 border-b border-[#E9DEC8] space-y-4">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-5 h-5 text-[#8B5E3C] shrink-0" aria-hidden="true" />
            <h2 className="font-serif text-xl text-[#3B3028] tracking-tight">
              Artisan Enrolment Queue
            </h2>
            {selectedCategoryObj && (
              <Badge variant="primary" className="max-w-full">
                <span className="truncate max-w-[200px] sm:max-w-xs">Trade: {selectedCategoryObj.title}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("");
                    setPage(1);
                    if (searchParams.has("category_id")) {
                      const next = new URLSearchParams(searchParams);
                      next.delete("category_id");
                      setSearchParams(next);
                    }
                  }}
                  aria-label="Clear trade filter"
                  className="ml-1 hover:text-[#3B3028] cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </Badge>
            )}
            {districtQuery && (
              <Badge variant="success">
                <span>District: {districtQuery}</span>
                <button
                  type="button"
                  onClick={() => {
                    setDistrictQuery("");
                    setPage(1);
                    if (searchParams.has("district")) {
                      const next = new URLSearchParams(searchParams);
                      next.delete("district");
                      setSearchParams(next);
                    }
                  }}
                  aria-label="Clear district filter"
                  className="ml-1 hover:text-[#3B3028] cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </Badge>
            )}
            {subDivisionQuery && (
              <Badge variant="neutral">
                <span>Sub-Division: {subDivisionQuery}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSubDivisionQuery("");
                    setPage(1);
                    if (searchParams.has("sub_division")) {
                      const next = new URLSearchParams(searchParams);
                      next.delete("sub_division");
                      setSearchParams(next);
                    }
                  }}
                  aria-label="Clear sub-division filter"
                  className="ml-1 hover:text-[#3B3028] cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </Badge>
            )}
            {villageQuery && (
              <Badge variant="neutral">
                <span>Village: {villageQuery}</span>
                <button
                  type="button"
                  onClick={() => {
                    setVillageQuery("");
                    setPage(1);
                    if (searchParams.has("village")) {
                      const next = new URLSearchParams(searchParams);
                      next.delete("village");
                      setSearchParams(next);
                    }
                  }}
                  aria-label="Clear village filter"
                  className="ml-1 hover:text-[#3B3028] cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </Badge>
            )}
          </div>

          {/* Quick Status Filter Tabs */}
          <div role="tablist" aria-label="Filter applications by review status" className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E9DEC8]">
            {[
              { id: "", label: "All Applications", count: metrics?.total_applied ?? 0 },
              { id: "PENDING", label: "Pending Verification", count: metrics?.pending ?? 0 },
              { id: "APPROVED", label: "Approved Candidates", count: metrics?.approved ?? 0 },
              { id: "REJECTED", label: "Rejected Applications", count: metrics?.rejected ?? 0 },
            ].map((tab) => {
              const active = selectedStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedStatus(tab.id);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${
                    active
                      ? "bg-[#3B3028] text-[#F5EFE3] shadow-sm"
                      : "bg-[#FAF6EE] text-[#6E5D50] hover:bg-[#EDE3D2] hover:text-[#3B3028] border border-[#D9C5A3]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                      active ? "bg-white/20 text-[#F5EFE3]" : "bg-white text-[#3B3028] border border-[#D9C5A3]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Detailed Search & Filters Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val);
                setPage(1);
              }}
              label="Search Registration Number or Candidate Name"
              placeholder="Search Reg No or Name..."
              className="min-w-0 sm:col-span-2 lg:col-span-1"
              inputClassName="text-xs py-2"
            />

            <select
              aria-label="Filter by training trade"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className={selectControlCls}
            >
              <option value="">All Trades ({categoryList?.length ?? 0})</option>
              {categoryList?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by social category"
              value={selectedSocial}
              onChange={(e) => {
                setSelectedSocial(e.target.value);
                setPage(1);
              }}
              className={selectControlCls}
            >
              <option value="">All Social Categories</option>
              <option value="ST">ST</option>
              <option value="SC">SC</option>
              <option value="OBC">OBC</option>
              <option value="OTHER">Minority / Other</option>
            </select>

            <select
              aria-label="Filter by Manipur district"
              value={districtQuery}
              onChange={(e) => {
                setDistrictQuery(e.target.value);
                setPage(1);
              }}
              className={selectControlCls}
            >
              <option value="">All Manipur Districts</option>
              {MANIPUR_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <input
              type="text"
              aria-label="Filter by Sub-Division"
              value={subDivisionQuery}
              onChange={(e) => {
                setSubDivisionQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Sub-Division..."
              className="w-full min-w-0 py-2 px-3 text-xs border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] transition text-[#3B3028] placeholder-[#8D7B6D] font-medium"
            />

            <input
              type="text"
              aria-label="Filter by Village"
              value={villageQuery}
              onChange={(e) => {
                setVillageQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Village..."
              className="w-full min-w-0 py-2 px-3 text-xs border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] transition text-[#3B3028] placeholder-[#8D7B6D] font-medium"
            />

            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#D9C5A3] bg-[#FAF6EE] text-xs font-semibold text-[#3B3028] cursor-pointer select-none hover:border-[#8B5E3C] transition">
              <input
                type="checkbox"
                checked={onlyDuplicates}
                onChange={(e) => {
                  setOnlyDuplicates(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 rounded border-[#C9AF89] text-[#8B5E3C] focus:ring-[#8B5E3C]"
              />
              <span>Potential Duplicates Only</span>
            </label>

            <Button variant="ghost" size="sm" onClick={handleResetFilters} className="w-full min-w-0">
              <RotateCcw className="w-3.5 h-3.5 text-[#8B5E3C] shrink-0" aria-hidden="true" />
              <span>Reset Filters</span>
            </Button>
          </div>
        </div>

        {/* Mobile & Tablet Card View (< xl) */}
        <div className="2xl:hidden divide-y divide-[#E9DEC8]">
          {isAppsLoading ? (
            <div className="p-6 text-center text-xs text-[#6E5D50]">Loading verification queue...</div>
          ) : !appsData?.data?.length ? (
            <div className="p-4">
              <EmptyState
                title="No matching applications"
                description="Try adjusting your status, district, or trade criteria."
                actionLabel="Clear All Filters"
                onAction={handleResetFilters}
              />
            </div>
          ) : (
            appsData.data.map((app) => (
              <div key={app.id} className="p-4 space-y-3 bg-white hover:bg-[#FAF6EE]/60 transition min-w-0">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#3B3028] break-words flex flex-wrap items-center gap-1.5">
                      <span>{app.full_name}</span>
                      {app.potential_duplicate && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          Potential Duplicate
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#6E5D50] break-words">c/o {app.guardian_name}</div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] shrink-0 ${statusBadgeColor(app.status)}`}>
                    {app.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E5D50] min-w-0">
                  <span className="font-mono font-bold text-[#3B3028] bg-[#FAF6EE] px-2 py-0.5 rounded border border-[#D9C5A3] max-w-full break-all">
                    {app.registration_no || "N/A"}
                  </span>
                  <span className="font-semibold text-[#8B5E3C] bg-[#FAF6EE] px-2 py-0.5 rounded border border-[#D9C5A3] min-w-0 max-w-full break-words">
                    {app.category_title}
                  </span>
                  <span className="whitespace-nowrap">{formatDate(app.submitted_at)}</span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 min-w-0">
                  <span className="text-[11px] text-[#6E5D50] min-w-0 break-words">{app.district_state_pin}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => navigate(`/admin/applications/${app.id}`)}
                  >
                    <Eye className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                    <span>Review</span>
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Applications Data Table */}
        <div className="hidden 2xl:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#FAF6EE] text-[#6E5D50] uppercase tracking-wider font-bold border-b border-[#D9C5A3] text-[11px]">
              <tr>
                <th className="px-2.5 xl:px-3.5 py-3.5">Registration No</th>
                <th className="px-2.5 xl:px-3.5 py-3.5">Candidate &amp; Guardian</th>
                <th className="px-2.5 xl:px-3.5 py-3.5">Artisan Trade</th>
                <th className="px-2.5 xl:px-3.5 py-3.5">District &amp; Social</th>
                <th className="px-2.5 xl:px-3.5 py-3.5">Submitted</th>
                <th className="px-2.5 xl:px-3.5 py-3.5 text-center">Status</th>
                <th className="px-2.5 xl:px-3.5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9DEC8]">
              {isAppsLoading ? (
                <SkeletonTableRows rows={6} cols={7} />
              ) : !appsData?.data?.length ? (
                <tr>
                  <td colSpan={7} className="p-6">
                    <EmptyState
                      title="No applications found in this filter"
                      description="Try adjusting your status, district, or trade criteria."
                      actionLabel="Clear all filters"
                      onAction={handleResetFilters}
                    />
                  </td>
                </tr>
              ) : (
                appsData.data.map((app) => {
                  const isCopied = copiedId === app.id;
                  const initials = app.full_name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();

                  return (
                    <tr
                      key={app.id}
                      tabIndex={0}
                      aria-label={`Review application dossier for ${app.full_name}`}
                      onClick={() => navigate(`/admin/applications/${app.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          navigate(`/admin/applications/${app.id}`);
                        }
                      }}
                      className="hover:bg-[#FAF6EE] focus-visible:bg-[#FAF6EE] transition-colors group cursor-pointer"
                    >
                      <td className="px-2.5 xl:px-3.5 py-3.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] xl:text-xs font-bold bg-[#FAF6EE] group-hover:bg-white text-[#3B3028] px-2 py-1 rounded-md border border-[#D9C5A3]">
                          <span>{app.registration_no || "N/A"}</span>
                          <button
                            type="button"
                            aria-label={`Copy registration number ${app.registration_no || ""}`}
                            title="Copy Registration Number"
                            onClick={(e) => copyToClipboard(app.registration_no || "", app.id, e)}
                            className="text-[#8D7B6D] hover:text-[#3B3028] p-0.5 rounded transition cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-2.5 xl:px-3.5 py-3.5 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-full bg-[#F3EAE2] text-[#8B5E3C] font-bold flex items-center justify-center text-xs shrink-0 border border-[#D9C5A3]"
                            aria-hidden="true"
                          >
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[#3B3028] text-sm leading-tight group-hover:text-[#8B5E3C] transition-colors break-words flex flex-wrap items-center gap-1.5">
                              <span>{app.full_name}</span>
                              {app.potential_duplicate && (
                                <span
                                  title={app.duplicate_flag_reason || "Flagged as potential duplicate"}
                                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300"
                                >
                                  Potential Duplicate
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#6E5D50] font-medium break-words">
                              c/o {app.guardian_name}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-2.5 xl:px-3.5 py-3.5 max-w-[180px]">
                        <span className="text-[#3B3028] font-semibold text-xs line-clamp-2 break-words">
                          {app.category_title}
                        </span>
                      </td>

                      <td className="px-2.5 xl:px-3.5 py-3.5">
                        <div className="text-[#3B3028] font-semibold break-words">{app.district_state_pin}</div>
                        {(app.sub_division || app.village) && (
                          <div className="text-[11px] text-[#6E5D50] break-words">
                            {[app.village, app.sub_division].filter(Boolean).join(", ")}
                          </div>
                        )}
                        <div className="text-[11px] text-[#6E5D50] font-mono">
                          Category: {app.social_category}
                        </div>
                      </td>

                      <td className="px-2.5 xl:px-3.5 py-3.5 text-[#6E5D50] font-medium whitespace-nowrap">
                        {formatDate(app.submitted_at)}
                      </td>

                      <td className="px-2.5 xl:px-3.5 py-3.5 text-center whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] xl:text-xs ${statusBadgeColor(app.status)}`}>
                          {app.status}
                        </span>
                      </td>

                      <td
                        className="px-2.5 xl:px-3.5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/admin/applications/${app.id}`)}
                        >
                          <Eye className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                          <span>Review</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {appsData && appsData.total > 0 && (
          <div className="px-4 sm:px-6 py-4 bg-[#FAF6EE] border-t border-[#D9C5A3] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6E5D50] font-medium">
            <div className="text-center sm:text-left">
              Showing <strong className="text-[#3B3028]">{Math.min(appsData.total, (page - 1) * pageSize + 1)}</strong> to{" "}
              <strong className="text-[#3B3028]">{Math.min(appsData.total, page * pageSize)}</strong> of{" "}
              <strong className="text-[#3B3028]">{appsData.total}</strong> candidates
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="flex items-center gap-1.5">
                <label htmlFor="admin-apps-page-size">Rows:</label>
                <select
                  id="admin-apps-page-size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="border border-[#D9C5A3] rounded-lg px-2 py-1 text-xs bg-white text-[#3B3028] font-medium cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous page"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-1.5 rounded-lg border border-[#D9C5A3] bg-white hover:bg-[#EDE3D2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="px-2.5 font-bold text-[#3B3028]">
                  {page} / {appsData.total_pages || 1}
                </span>
                <button
                  type="button"
                  aria-label="Next page"
                  onClick={() => setPage((p) => (appsData.total_pages && p < appsData.total_pages ? p + 1 : p))}
                  disabled={!appsData.total_pages || page >= appsData.total_pages}
                  className="p-1.5 rounded-lg border border-[#D9C5A3] bg-white hover:bg-[#EDE3D2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
