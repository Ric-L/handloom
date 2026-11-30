import { useState, useEffect, useId } from "react";
import {
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  HardDrive,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Database,
  Lock,
  Filter,
} from "lucide-react";
import { getAdminAuditLogs, getAdminAuditFiles } from "../../api";
import type { AuditLogRowItem, AuditFileInfo } from "../../types";
import {
  Alert,
  Badge,
  Button,
  Modal,
  SearchInput,
  SkeletonTableRows,
  EmptyState,
} from "../../components/ui";

export default function AdminAuditLogsPage() {
  const actionSelectId = useId();
  const roleSelectId = useId();
  const startDateId = useId();

  const [logs, setLogs] = useState<AuditLogRowItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [files, setFiles] = useState<AuditFileInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate] = useState("");

  const [selectedEntry, setSelectedEntry] = useState<AuditLogRowItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchLogs = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getAdminAuditLogs({
        page,
        page_size: pageSize,
        search: debouncedSearch || undefined,
        action: actionFilter || undefined,
        actor_role: roleFilter || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setLogs(data.entries || []);
      setTotal(data.total || 0);
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to load audit trail records.");
    } finally {
      setIsLoading(false);
    }
  };

  const fetchFiles = async () => {
    setIsLoadingFiles(true);
    try {
      const data = await getAdminAuditFiles();
      setFiles(data.files || []);
    } catch {
      // Non-blocking file metadata
    } finally {
      setIsLoadingFiles(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [page, debouncedSearch, actionFilter, roleFilter, startDate, endDate]);

  useEffect(() => {
    fetchFiles();
  }, []);

  const totalPages = Math.ceil(total / pageSize) || 1;

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "SUPER_ADMIN":
        return <Badge variant="dark">SUPER ADMIN</Badge>;
      case "REVIEWER_ADMIN":
        return <Badge variant="primary">REVIEWER</Badge>;
      case "APPLICANT":
        return <Badge variant="success">APPLICANT</Badge>;
      default:
        return <Badge variant="neutral">{role || "ANONYMOUS"}</Badge>;
    }
  };

  const getActionBadge = (action: string) => {
    if (action.includes("APPROVE")) return <Badge variant="success">{action}</Badge>;
    if (action.includes("REJECT") || action.includes("DENIED") || action.includes("FAILED")) {
      return <Badge variant="danger">{action}</Badge>;
    }
    if (action.includes("QUOTA") || action.includes("ROLE") || action.includes("UPDATE") || action.includes("TOGGLE")) {
      return <Badge variant="warning">{action}</Badge>;
    }
    if (action.includes("EXPORT")) return <Badge variant="primary">{action}</Badge>;
    return <Badge variant="neutral">{action}</Badge>;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "SUCCESS":
        return (
          <span className="flex items-center gap-1 text-xs text-[#5C6B45] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" /> Success
          </span>
        );
      case "FAILED":
        return (
          <span className="flex items-center gap-1 text-xs text-[#A9442A] font-semibold">
            <XCircle className="w-3.5 h-3.5 text-[#A9442A]" aria-hidden="true" /> Failed
          </span>
        );
      case "DENIED":
        return (
          <span className="flex items-center gap-1 text-xs text-[#8B5E3C] font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" /> Denied
          </span>
        );
      default:
        return <span className="text-xs text-[#6E5D50]">{status}</span>;
    }
  };

  const formatTimestamp = (ts: string) => {
    try {
      return new Date(ts).toLocaleString("en-IN", {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return ts;
    }
  };

  const controlCls =
    "w-full px-3 py-2 bg-[#FAF6EE] border border-[#D9C5A3] rounded-lg text-xs text-[#3B3028] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] cursor-pointer";

  return (
    <div className="space-y-6">
      {/* Top Banner & Security Summary */}
      <div className="bg-gradient-to-r from-[#2A211B] via-[#3B3028] to-[#4A5737] text-[#F5EFE3] p-6 rounded-2xl shadow-md border border-[#3B3028]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 text-xs font-semibold bg-[#5C6B45]/35 text-[#EEF2E7] border border-[#D9C5A3]/30 rounded-full flex items-center gap-1">
                <Lock className="w-3 h-3" aria-hidden="true" /> Tamper-Resistant Ledger
              </span>
              <span className="px-2.5 py-0.5 text-xs font-semibold bg-[#8B5E3C]/35 text-[#F5EFE3] border border-[#D9C5A3]/30 rounded-full flex items-center gap-1">
                <HardDrive className="w-3 h-3" aria-hidden="true" /> Persistent Date Files
              </span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl tracking-tight text-[#F5EFE3] flex items-center gap-2.5">
              <ShieldAlert className="w-6 h-6 text-[#D9C5A3] shrink-0" aria-hidden="true" />
              <span>Administrative Audit Ledger &amp; Security Trail</span>
            </h1>
            <p className="text-[#D9C5A3]/90 text-xs sm:text-sm max-w-3xl leading-relaxed">
              Every administrative operation across Reviewer and Super Administrator roles is immutably recorded in date-partitioned server disk logs (<code className="text-[#F5EFE3] font-mono text-xs">audit-YYYY-MM-DD.log</code>) and append-only PostgreSQL audit tables.
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            loading={isLoading}
            onClick={() => {
              fetchLogs();
              fetchFiles();
            }}
            className="shrink-0 self-start md:self-auto"
          >
            {!isLoading && <RefreshCw className="w-4 h-4" aria-hidden="true" />}
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Daily Persistent Files Inventory */}
      <div className="bg-white rounded-2xl shadow-sm border border-[#D9C5A3] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[#8B5E3C]" aria-hidden="true" />
            <h2 className="font-serif text-lg text-[#3B3028]">Persistent Daily Server Log Files</h2>
          </div>
          <span className="text-xs text-[#6E5D50]">
            {files.length} active daily partition{files.length === 1 ? "" : "s"} on disk
          </span>
        </div>

        {isLoadingFiles ? (
          <div className="text-center py-4 text-xs text-[#6E5D50]">Loading daily file inventory...</div>
        ) : files.length === 0 ? (
          <Alert variant="info">
            No daily audit files created on disk yet. Activity automatically initializes date-partitioned files.
          </Alert>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {files.map((file) => (
              <div
                key={file.filename}
                className="bg-[#FAF6EE] border border-[#D9C5A3] rounded-lg p-3 text-xs flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#3B3028] truncate">{file.filename}</span>
                  <Badge variant="success">{(file.size_bytes / 1024).toFixed(1)} KB</Badge>
                </div>
                <div className="flex items-center justify-between text-[#6E5D50] text-[11px]">
                  <span>Date: {file.date}</span>
                  <span>
                    Mod: {new Date(file.last_modified).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filters and Controls */}
      <div className="bg-white rounded-2xl shadow-sm border border-[#D9C5A3] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[#E9DEC8] pb-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#8B5E3C]" aria-hidden="true" />
            <span className="font-bold text-[#3B3028] text-sm">Filter Audit Records</span>
          </div>
          <span className="text-xs text-[#6E5D50] font-medium">
            Total Audit Records: <strong className="text-[#3B3028]">{total}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            label="Search audit action, resource, target ID, or IP address"
            placeholder="Search action, target ID, IP..."
            className="col-span-1 sm:col-span-2"
            inputClassName="text-xs py-2"
          />

          <select
            id={actionSelectId}
            aria-label="Filter by audit action"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className={controlCls}
          >
            <option value="">All Actions</option>
            <option value="APPLICATION_APPROVED">APPLICATION_APPROVED</option>
            <option value="APPLICATION_REJECTED">APPLICATION_REJECTED</option>
            <option value="APPLICATION_INSPECTED">APPLICATION_INSPECTED</option>
            <option value="APPLICATION_DOSSIER_UPDATED">APPLICATION_DOSSIER_UPDATED</option>
            <option value="APPLICATIONS_LIST_VIEWED">APPLICATIONS_LIST_VIEWED</option>
            <option value="CANDIDATES_LIST_VIEWED">CANDIDATES_LIST_VIEWED</option>
            <option value="CATEGORY_QUOTA_UPDATED">CATEGORY_QUOTA_UPDATED</option>
            <option value="CATEGORY_CREATED">CATEGORY_CREATED</option>
            <option value="CATEGORY_UPDATED">CATEGORY_UPDATED</option>
            <option value="CATEGORY_TOGGLED">CATEGORY_TOGGLED</option>
            <option value="CATEGORY_DELETED">CATEGORY_DELETED</option>
            <option value="USER_ROLE_UPDATED">USER_ROLE_UPDATED</option>
            <option value="USERS_LIST_VIEWED">USERS_LIST_VIEWED</option>
            <option value="DATA_EXPORTED">DATA_EXPORTED</option>
            <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="LOGOUT">LOGOUT</option>
            <option value="AUDIT_LOGS_VIEWED">AUDIT_LOGS_VIEWED</option>
          </select>

          <select
            id={roleSelectId}
            aria-label="Filter by actor role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className={controlCls}
          >
            <option value="">All Roles</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            <option value="REVIEWER_ADMIN">REVIEWER_ADMIN</option>
            <option value="APPLICANT">APPLICANT</option>
            <option value="ANONYMOUS">ANONYMOUS</option>
          </select>

          <input
            id={startDateId}
            aria-label="Filter from start date"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className={controlCls}
            title="Start Date"
          />
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-[#D9C5A3] overflow-hidden">
        {error && (
          <div className="p-4 border-b border-[#E9DEC8]">
            <Alert variant="error">{error}</Alert>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF6EE] border-b border-[#D9C5A3] text-[#6E5D50] font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Timestamp (IST)</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Resource / Target</th>
                <th className="py-3 px-4">Client IP</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9DEC8]">
              {isLoading ? (
                <SkeletonTableRows rows={6} cols={7} />
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6">
                    <EmptyState
                      title="No audit records found"
                      description="No audit entries match the selected filter criteria."
                    />
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAF6EE] transition">
                    <td className="py-3 px-4 font-mono text-[#6E5D50] whitespace-nowrap">
                      {formatTimestamp(entry.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-0.5">
                        <div>{getRoleBadge(entry.actor_role)}</div>
                        {entry.actor_id && (
                          <span className="font-mono text-[10px] text-[#8D7B6D] truncate max-w-[120px]" title={entry.actor_id}>
                            {entry.actor_id.slice(0, 8)}...
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{getActionBadge(entry.action)}</td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-[#3B3028] capitalize">
                          {entry.resource_type || "—"}
                        </span>
                        {entry.target_id && (
                          <span className="font-mono text-[10px] text-[#6E5D50] truncate max-w-[140px]" title={entry.target_id}>
                            ID: {entry.target_id}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#6E5D50] whitespace-nowrap">
                      {entry.ip_address || "—"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{getStatusBadge(entry.status)}</td>
                    <td className="py-3 px-4 text-right">
                      <Button variant="ghost" size="sm" onClick={() => setSelectedEntry(entry)}>
                        <Eye className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                        <span>Inspect</span>
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="p-4 bg-[#FAF6EE] border-t border-[#D9C5A3] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6E5D50]">
          <div>
            Showing <strong className="text-[#3B3028]">{logs.length > 0 ? (page - 1) * pageSize + 1 : 0}</strong> to{" "}
            <strong className="text-[#3B3028]">{Math.min(page * pageSize, total)}</strong> of{" "}
            <strong className="text-[#3B3028]">{total}</strong> records
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Previous</span>
            </Button>
            <span className="font-semibold text-[#3B3028] px-2">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {/* Redaction Guarantee Notice */}
      <Alert variant="warning" title="Automated Redaction Guarantee">
        Sensitive attributes including passwords, cryptographic tokens, bank account numbers, and session secrets are scrubbed at ingestion to{" "}
        <code className="font-mono font-bold bg-[#FAF6EE] px-1 py-0.5 rounded border border-[#D9C5A3]">[REDACTED]</code> before persistent storage.
      </Alert>

      {/* Entry Inspection Modal */}
      <Modal
        isOpen={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        size="3xl"
        eyebrow="Immutable Security Trail"
        title={selectedEntry ? `Audit Entry #${selectedEntry.id}` : "Audit Entry"}
        subtitle={
          selectedEntry
            ? `${selectedEntry.action} • ${formatTimestamp(selectedEntry.created_at)}`
            : undefined
        }
        headerIcon={<Database className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-6 space-y-4 text-xs text-[#3B3028]"
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => setSelectedEntry(null)}>
              Close Inspector
            </Button>
          </div>
        }
      >
        {selectedEntry && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAF6EE] p-4 rounded-xl border border-[#D9C5A3]">
              <div>
                <span className="text-[#6E5D50] text-[10px] uppercase font-bold block">Role</span>
                <div className="mt-0.5">{getRoleBadge(selectedEntry.actor_role)}</div>
              </div>
              <div>
                <span className="text-[#6E5D50] text-[10px] uppercase font-bold block">Status</span>
                <div className="mt-0.5">{getStatusBadge(selectedEntry.status)}</div>
              </div>
              <div>
                <span className="text-[#6E5D50] text-[10px] uppercase font-bold block">Resource Type</span>
                <span className="font-semibold text-[#3B3028] capitalize block mt-0.5">
                  {selectedEntry.resource_type || "—"}
                </span>
              </div>
              <div>
                <span className="text-[#6E5D50] text-[10px] uppercase font-bold block">Target ID</span>
                <span className="font-mono text-[#3B3028] truncate block mt-0.5" title={selectedEntry.target_id}>
                  {selectedEntry.target_id || "—"}
                </span>
              </div>
              <div>
                <span className="text-[#6E5D50] text-[10px] uppercase font-bold block">Actor ID</span>
                <span className="font-mono text-[#3B3028] truncate block mt-0.5" title={selectedEntry.actor_id}>
                  {selectedEntry.actor_id || "—"}
                </span>
              </div>
              <div>
                <span className="text-[#6E5D50] text-[10px] uppercase font-bold block">Client IP</span>
                <span className="font-mono text-[#3B3028] block mt-0.5">
                  {selectedEntry.ip_address || "—"}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-[#6E5D50] text-[10px] uppercase font-bold block">User Agent</span>
                <span className="font-mono text-[#6E5D50] text-[10px] truncate block mt-0.5" title={selectedEntry.user_agent}>
                  {selectedEntry.user_agent || "—"}
                </span>
              </div>
            </div>

            {(selectedEntry.before_state || selectedEntry.after_state) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-[#D9C5A3] rounded-xl overflow-hidden">
                  <div className="bg-[#FAF6EE] px-3 py-1.5 font-bold text-[#3B3028] text-[11px] border-b border-[#D9C5A3]">
                    Before State
                  </div>
                  <pre className="p-3 bg-[#2A211B] text-[#D9C5A3] font-mono text-[11px] overflow-x-auto max-h-48">
                    {selectedEntry.before_state ? JSON.stringify(selectedEntry.before_state, null, 2) : "null"}
                  </pre>
                </div>
                <div className="border border-[#D9C5A3] rounded-xl overflow-hidden">
                  <div className="bg-[#FAF6EE] px-3 py-1.5 font-bold text-[#3B3028] text-[11px] border-b border-[#D9C5A3]">
                    After State
                  </div>
                  <pre className="p-3 bg-[#2A211B] text-[#EEF2E7] font-mono text-[11px] overflow-x-auto max-h-48">
                    {selectedEntry.after_state ? JSON.stringify(selectedEntry.after_state, null, 2) : "null"}
                  </pre>
                </div>
              </div>
            )}

            {selectedEntry.details && (
              <div className="border border-[#D9C5A3] rounded-xl overflow-hidden">
                <div className="bg-[#FAF6EE] px-3 py-1.5 font-bold text-[#3B3028] text-[11px] border-b border-[#D9C5A3]">
                  Operation Details &amp; Parameters
                </div>
                <pre className="p-3 bg-[#2A211B] text-[#F5EFE3] font-mono text-[11px] overflow-x-auto max-h-48">
                  {JSON.stringify(selectedEntry.details, null, 2)}
                </pre>
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
