import { useState, useEffect, useId } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Shield,
  Filter,
  RotateCcw,
  UserCheck,
  Copy,
  Check,
  User,
  Phone,
  Mail,
  Fingerprint,
  UserPlus,
  Lock,
  Sliders,
  ShieldAlert,
} from "lucide-react";
import client from "../../api/client";
import { formatDate } from "../../lib/utils";
import type { UserRole } from "../../types";
import AdminUserManagementModal, { type ManagedUser } from "../../components/admin/AdminUserManagementModal";
import {
  PageHeader,
  Alert,
  Badge,
  Button,
  Modal,
  SearchInput,
  SkeletonTableRows,
  EmptyState,
  ErrorState,
} from "../../components/ui";

interface SystemUser {
  id: string;
  mobile_number: string;
  email?: string | null;
  role: UserRole;
  created_at: string;
  full_name?: string | null;
  is_disabled?: boolean;
  disabled_reason?: string | null;
  permissions?: {
    can_review?: boolean;
    can_approve?: boolean;
    can_reject?: boolean;
    can_export?: boolean;
    [key: string]: any;
  };
}

interface PaginatedUsers {
  data: SystemUser[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export default function AdminUsersPage() {
  const roleSelectId = useId();
  const addNameId = useId();
  const addMobileId = useId();
  const addEmailId = useId();
  const addPasswordId = useId();

  const [searchMobile, setSearchMobile] = useState("");
  const [searchUserId, setSearchUserId] = useState("");
  const [filterUserId, setFilterUserId] = useState("");
  const [filterName, setFilterName] = useState("");
  const [filterMobile, setFilterMobile] = useState("");
  const [filterEmail, setFilterEmail] = useState("");
  const [filterRole, setFilterRole] = useState("STAFF");
  const [showHeaderFilters, setShowHeaderFilters] = useState(true);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    full_name: "",
    mobile_number: "",
    email: "",
    password: "",
  });
  const [addFormError, setAddFormError] = useState<string | null>(null);

  const [selectedUserForManagement, setSelectedUserForManagement] = useState<ManagedUser | null>(null);
  const [promoteCandidate, setPromoteCandidate] = useState<SystemUser | null>(null);

  const [debouncedParams, setDebouncedParams] = useState({
    user_id: "",
    mobile: "",
    name: "",
    email: "",
    role: "STAFF",
  });

  const [page, setPage] = useState(1);
  const pageSize = 20;

  const qc = useQueryClient();
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedParams({
        user_id: (filterUserId || searchUserId).trim(),
        mobile: (filterMobile || searchMobile).trim(),
        name: filterName.trim(),
        email: filterEmail.trim(),
        role: filterRole,
      });
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchMobile, searchUserId, filterUserId, filterMobile, filterName, filterEmail, filterRole]);

  const {
    data,
    isLoading,
    error: queryError,
    refetch,
  } = useQuery<PaginatedUsers>({
    queryKey: ["adminUsers", page, pageSize, debouncedParams],
    queryFn: async () => {
      const queryParams: Record<string, any> = {
        page,
        page_size: pageSize,
      };

      if (debouncedParams.user_id) queryParams.user_id = debouncedParams.user_id;
      if (debouncedParams.mobile) queryParams.mobile = debouncedParams.mobile;
      if (debouncedParams.name) queryParams.name = debouncedParams.name;
      if (debouncedParams.email) queryParams.email = debouncedParams.email;
      if (debouncedParams.role) queryParams.role = debouncedParams.role;

      const r = await client.get("/admin/users", { params: queryParams });
      return r.data;
    },
    placeholderData: keepPreviousData,
  });

  const error = queryError
    ? (queryError as any)?.response?.data?.error || "Failed to load system users."
    : null;

  const promoteMutation = useMutation({
    mutationFn: (userId: string) =>
      client.put(`/admin/users/${userId}/role`, { role: "REVIEWER_ADMIN" }),
    onMutate: (userId) => {
      setActionInProgressId(userId);
      setStatusMsg(null);
    },
    onSuccess: () => {
      setStatusMsg({ type: "success", text: "User promoted to Reviewer Admin successfully." });
      setPromoteCandidate(null);
      qc.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: (err: any) => {
      setStatusMsg({
        type: "error",
        text: err.response?.data?.error || "Failed to update role.",
      });
    },
    onSettled: () => {
      setActionInProgressId(null);
    },
  });

  const confirmPromoteToAdmin = () => {
    if (!promoteCandidate) return;
    promoteMutation.mutate(promoteCandidate.id);
  };

  const createAdminMutation = useMutation({
    mutationFn: (payload: {
      full_name: string;
      mobile_number: string;
      email?: string;
      password: string;
      role: string;
    }) => client.post("/admin/users", payload),
    onSuccess: (_data, variables) => {
      setStatusMsg({
        type: "success",
        text: `Reviewer Admin "${variables.full_name}" created successfully.`,
      });
      setIsAddModalOpen(false);
      setAddForm({ full_name: "", mobile_number: "", email: "", password: "" });
      qc.invalidateQueries({ queryKey: ["adminUsers"] });
    },
    onError: (err: any) => {
      setAddFormError(err.response?.data?.error || "Failed to create administrator account.");
    },
  });
  const isSubmittingAdd = createAdminMutation.isPending;

  const handleCreateAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    setAddFormError(null);

    if (!addForm.full_name.trim()) {
      setAddFormError("Full Name is required.");
      return;
    }
    if (!/^\d{10}$/.test(addForm.mobile_number.trim())) {
      setAddFormError("Mobile Number must be exactly 10 digits.");
      return;
    }
    if (addForm.password.length < 8) {
      setAddFormError("Password must be at least 8 characters long.");
      return;
    }

    createAdminMutation.mutate({
      full_name: addForm.full_name.trim(),
      mobile_number: addForm.mobile_number.trim(),
      email: addForm.email.trim() || undefined,
      password: addForm.password,
      role: "REVIEWER_ADMIN",
    });
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetFilters = () => {
    setSearchMobile("");
    setSearchUserId("");
    setFilterUserId("");
    setFilterName("");
    setFilterMobile("");
    setFilterEmail("");
    setFilterRole("STAFF");
  };

  const hasActiveFilters = Boolean(
    searchMobile ||
      searchUserId ||
      filterUserId ||
      filterName ||
      filterMobile ||
      filterEmail ||
      filterRole !== "STAFF"
  );

  const getInitials = (name?: string | null) => {
    if (!name || !name.trim()) return "?";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const totalPages = data?.total_pages ?? 1;
  const modalInputCls =
    "w-full px-3.5 py-2 text-xs sm:text-sm border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white text-[#3B3028] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] transition";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access & Privilege Control"
        title="User & RBAC Management"
        subtitle="Manage administrative staff accounts, authority levels, and moderation privileges."
        actions={
          <>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setAddFormError(null);
                setIsAddModalOpen(true);
              }}
              title="Provision a new Reviewer Admin account"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Add Admin User</span>
            </Button>

            <SearchInput
              value={searchMobile}
              onChange={setSearchMobile}
              label="Search users by mobile number"
              placeholder="Search Mobile..."
              icon={<Phone className="w-3.5 h-3.5" />}
              className="w-full sm:w-44"
              inputClassName="bg-white text-xs py-2"
            />

            <SearchInput
              value={searchUserId}
              onChange={setSearchUserId}
              label="Search users by User ID"
              placeholder="Search User ID..."
              icon={<Fingerprint className="w-3.5 h-3.5" />}
              className="w-full sm:w-44"
              inputClassName="bg-white text-xs py-2 font-mono"
            />

            <Button
              variant={showHeaderFilters ? "ghost" : "outline"}
              size="sm"
              onClick={() => setShowHeaderFilters((v) => !v)}
            >
              <Filter className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
              <span>{showHeaderFilters ? "Hide Filters" : "Show Filters"}</span>
            </Button>

            {hasActiveFilters && (
              <Button variant="danger-outline" size="sm" onClick={handleResetFilters}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset</span>
              </Button>
            )}
          </>
        }
      />

      {/* Security Authority Banner */}
      <div className="p-4 bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-[#3B3028]">
        <div className="flex items-start sm:items-center gap-3">
          <Shield className="w-4 h-4 text-[#8B5E3C] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <span>
            <strong>Super Admin Authority:</strong> Only Super Administrators can provision administrative accounts. Applicants register independently through the public portal.
          </span>
        </div>
        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          <label htmlFor={roleSelectId} className="text-[11px] font-bold text-[#6E5D50] uppercase tracking-wider">
            Role View:
          </label>
          <select
            id={roleSelectId}
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-[#D9C5A3] bg-white text-[#3B3028] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/30 cursor-pointer"
          >
            <option value="STAFF">Administrative Staff (Default)</option>
            <option value="SUPER_ADMIN">Super Admins Only</option>
            <option value="REVIEWER_ADMIN">Reviewer Admins Only</option>
            <option value="ALL">All Accounts (Include Candidates)</option>
            <option value="APPLICANT">Candidates Only</option>
          </select>
        </div>
      </div>

      {statusMsg && (
        <Alert
          variant={statusMsg.type === "success" ? "success" : "error"}
          onDismiss={() => setStatusMsg(null)}
        >
          {statusMsg.text}
        </Alert>
      )}

      {/* Table Card */}
      <div className="bg-white rounded-2xl border border-[#D9C5A3] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF6EE] text-[#6E5D50] text-xs font-bold uppercase tracking-wider border-b border-[#D9C5A3]">
              <tr>
                <th className="px-5 py-3.5">User ID</th>
                <th className="px-5 py-3.5">Full Name / Identity</th>
                <th className="px-5 py-3.5">Mobile Number</th>
                <th className="px-5 py-3.5">Email Address</th>
                <th className="px-5 py-3.5">Current Role</th>
                <th className="px-5 py-3.5">Registered On</th>
                <th className="px-5 py-3.5 text-right">Administrative Actions</th>
              </tr>

              {showHeaderFilters && (
                <tr className="bg-[#FAF6EE] border-t border-[#D9C5A3] font-normal normal-case">
                  <th className="px-5 py-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                      <input
                        type="text"
                        aria-label="Filter by User ID"
                        value={filterUserId}
                        onChange={(e) => setFilterUserId(e.target.value)}
                        placeholder="Filter ID..."
                        className="w-full pl-7 pr-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-mono font-normal"
                      />
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <div className="relative">
                      <User className="absolute left-2.5 top-2 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                      <input
                        type="text"
                        aria-label="Filter by full name"
                        value={filterName}
                        onChange={(e) => setFilterName(e.target.value)}
                        placeholder="Filter Name..."
                        className="w-full pl-7 pr-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-normal"
                      />
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <div className="relative">
                      <Phone className="absolute left-2.5 top-2 w-3.5 h-3.5 text-[#8D7B6D]" aria-hidden="true" />
                      <input
                        type="text"
                        aria-label="Filter by mobile"
                        value={filterMobile}
                        onChange={(e) => setFilterMobile(e.target.value)}
                        placeholder="Filter Mobile..."
                        className="w-full pl-7 pr-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-mono font-normal"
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
                        placeholder="Filter Email..."
                        className="w-full pl-7 pr-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 font-normal"
                      />
                    </div>
                  </th>

                  <th className="px-5 py-2">
                    <select
                      value={filterRole}
                      onChange={(e) => setFilterRole(e.target.value)}
                      aria-label="Filter role column"
                      className="w-full px-2 py-1 text-xs border border-[#D9C5A3] rounded-md bg-white text-[#3B3028] font-semibold focus:outline-none focus:ring-1 focus:ring-[#8B5E3C]/30 cursor-pointer"
                    >
                      <option value="STAFF">Staff (Default)</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                      <option value="REVIEWER_ADMIN">REVIEWER_ADMIN</option>
                      <option value="ALL">All Roles</option>
                      <option value="APPLICANT">APPLICANT</option>
                    </select>
                  </th>

                  <th className="px-5 py-2">
                    <span className="text-[11px] text-[#8D7B6D] font-medium">All Dates</span>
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
                <SkeletonTableRows rows={6} cols={7} />
              ) : error ? (
                <tr>
                  <td colSpan={7} className="p-6">
                    <ErrorState title="Could not load system users" description={error} onRetry={() => refetch()} />
                  </td>
                </tr>
              ) : !data || data.data.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6">
                    <EmptyState
                      title="No users found matching criteria"
                      description="Try adjusting column filters or clicking Reset Filters."
                      actionLabel={hasActiveFilters ? "Reset Filters" : undefined}
                      onAction={hasActiveFilters ? handleResetFilters : undefined}
                    />
                  </td>
                </tr>
              ) : (
                data.data.map((user) => {
                  const isSuper = user.role === "SUPER_ADMIN";
                  const isReviewer = user.role === "REVIEWER_ADMIN";
                  const isApplicant = user.role === "APPLICANT";
                  const fullName = user.full_name?.trim();

                  return (
                    <tr key={user.id} className="hover:bg-[#FAF6EE] transition-colors">
                      <td className="px-5 py-4 font-mono text-xs whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#6E5D50] font-medium" title={user.id}>
                            {user.id.slice(0, 8)}...
                          </span>
                          <button
                            type="button"
                            aria-label={`Copy full User ID ${user.id}`}
                            onClick={() => handleCopyId(user.id)}
                            className="text-[#8D7B6D] hover:text-[#3B3028] transition p-1 rounded hover:bg-[#EDE3D2] cursor-pointer"
                            title="Copy full User ID"
                          >
                            {copiedId === user.id ? (
                              <Check className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 border ${
                              isSuper
                                ? "bg-[#EFE6D5] text-[#5E3D26] border-[#BFA67B]"
                                : isReviewer
                                ? "bg-[#F3EAE2] text-[#734C30] border-[#D9C5A3]"
                                : "bg-[#FAF6EE] text-[#6E5D50] border-[#D9C5A3]"
                            }`}
                            aria-hidden="true"
                          >
                            {getInitials(fullName)}
                          </div>
                          <div>
                            {fullName ? (
                              <span className="font-bold text-[#3B3028] block leading-tight">{fullName}</span>
                            ) : (
                              <span className="text-[#8D7B6D] italic text-xs block leading-tight">
                                — (No name recorded)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 font-mono font-bold text-[#3B3028] whitespace-nowrap">
                        {user.mobile_number}
                      </td>

                      <td className="px-5 py-4 text-[#6E5D50] text-xs">
                        {user.email || <span className="text-[#8D7B6D] italic">—</span>}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={isSuper ? "warning" : isReviewer ? "primary" : "neutral"}>
                            {isSuper ? (
                              <Shield className="w-3 h-3" aria-hidden="true" />
                            ) : isReviewer ? (
                              <UserCheck className="w-3 h-3" aria-hidden="true" />
                            ) : null}
                            <span>{user.role}</span>
                          </Badge>
                          {user.is_disabled && (
                            <Badge variant="danger">
                              <ShieldAlert className="w-2.5 h-2.5" aria-hidden="true" /> Disabled
                            </Badge>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-[#6E5D50] text-xs whitespace-nowrap">
                        {formatDate(user.created_at)}
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        {isSuper ? (
                          <Badge variant="warning">
                            <Lock className="w-3 h-3" aria-hidden="true" /> Fixed Root Authority
                          </Badge>
                        ) : isReviewer ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedUserForManagement(user)}
                            title="Open Super Admin User Management Console"
                          >
                            <Sliders className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                            <span>Manage Admin</span>
                          </Button>
                        ) : isApplicant ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={actionInProgressId === user.id}
                            onClick={() => setPromoteCandidate(user)}
                            title="Promote Candidate to Reviewer Admin"
                          >
                            <UserPlus className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                            <span>Promote to Admin</span>
                          </Button>
                        ) : null}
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
              <strong className="text-[#3B3028]">{data.total}</strong> records
              {filterRole === "STAFF" && (
                <span className="ml-2 text-[#8B5E3C] font-semibold">(Administrative staff only)</span>
              )}
            </span>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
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
                onClick={() => setPage((p) => p + 1)}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Add Administrator Account Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        size="md"
        eyebrow="Super Admin Authorization Console"
        title="Add Administrator Account"
        headerIcon={<UserPlus className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-6"
      >
        <form onSubmit={handleCreateAdmin} className="space-y-4">
          {addFormError && <Alert variant="error">{addFormError}</Alert>}

          <Alert variant="info">
            New accounts provisioned here are created with <strong>REVIEWER_ADMIN</strong> operational moderation privileges.
          </Alert>

          <div className="space-y-1">
            <label htmlFor={addNameId} className="text-xs font-bold text-[#3B3028] block">
              Full Name <span className="text-[#8B5E3C]">*</span>
            </label>
            <input
              id={addNameId}
              type="text"
              required
              value={addForm.full_name}
              onChange={(e) => setAddForm({ ...addForm, full_name: e.target.value })}
              placeholder="e.g. Anand Kumar"
              className={modalInputCls}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={addMobileId} className="text-xs font-bold text-[#3B3028] block">
              Mobile Number (10 Digits) <span className="text-[#8B5E3C]">*</span>
            </label>
            <input
              id={addMobileId}
              type="text"
              required
              maxLength={10}
              value={addForm.mobile_number}
              onChange={(e) => setAddForm({ ...addForm, mobile_number: e.target.value.replace(/\D/g, "") })}
              placeholder="e.g. 9876543210"
              className={`${modalInputCls} font-mono`}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={addEmailId} className="text-xs font-bold text-[#3B3028] block">
              Email Address (Optional)
            </label>
            <input
              id={addEmailId}
              type="email"
              value={addForm.email}
              onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
              placeholder="e.g. staff.name@example.com"
              className={modalInputCls}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={addPasswordId} className="text-xs font-bold text-[#3B3028] block">
              Initial Password <span className="text-[#8B5E3C]">*</span>
            </label>
            <input
              id={addPasswordId}
              type="password"
              required
              minLength={8}
              value={addForm.password}
              onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
              placeholder="Minimum 8 characters"
              className={modalInputCls}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#E9DEC8]">
            <Button variant="ghost" size="sm" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={isSubmittingAdd}>
              {isSubmittingAdd ? "Provisioning..." : "Create Administrator"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Promote Candidate Confirmation Modal (Replaces native confirm) */}
      <Modal
        isOpen={Boolean(promoteCandidate)}
        onClose={() => setPromoteCandidate(null)}
        size="sm"
        eyebrow="Role Escalation"
        title="Promote to Reviewer Admin"
        headerIcon={<Shield className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-6 space-y-4"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button variant="ghost" size="sm" onClick={() => setPromoteCandidate(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={Boolean(promoteCandidate && actionInProgressId === promoteCandidate.id)}
              onClick={confirmPromoteToAdmin}
            >
              Confirm Promotion
            </Button>
          </div>
        }
      >
        {promoteCandidate && (
          <p className="text-xs sm:text-sm text-[#6E5D50] leading-relaxed">
            Promote applicant{" "}
            <strong className="text-[#3B3028]">
              {promoteCandidate.full_name || promoteCandidate.mobile_number}
            </strong>{" "}
            to <strong>REVIEWER_ADMIN</strong>? They will receive administrative moderation privileges.
          </p>
        )}
      </Modal>

      {/* Comprehensive Super Admin User Management Modal */}
      <AdminUserManagementModal
        user={selectedUserForManagement}
        isOpen={Boolean(selectedUserForManagement)}
        onClose={() => setSelectedUserForManagement(null)}
        onUserUpdated={() => {
          qc.invalidateQueries({ queryKey: ["adminUsers"] });
          setSelectedUserForManagement(null);
        }}
      />
    </div>
  );
}
