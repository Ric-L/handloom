import React, { useState, useEffect, useId } from "react";
import {
  X,
  Shield,
  Key,
  LogOut,
  UserX,
  UserCheck,
  ShieldAlert,
  Sliders,
  History,
  AlertTriangle,
  Lock,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import {
  disableAdminUser,
  enableAdminUser,
  resetAdminUserPassword,
  forceLogoutAdminUser,
  updateAdminUserPermissions,
  getAdminUserActivity,
  deleteAdminUser,
} from "../../api";
import { formatDate } from "../../lib/utils";
import type { UserRole } from "../../types";
import { Alert, Badge, Button, EmptyState, LoadingState } from "../ui";

export interface ManagedUser {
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

interface AdminUserManagementModalProps {
  user: ManagedUser | null;
  isOpen: boolean;
  onClose: () => void;
  onUserUpdated: () => void;
}

type TabType = "controls" | "password" | "permissions" | "activity";

export default function AdminUserManagementModal({
  user,
  isOpen,
  onClose,
  onUserUpdated,
}: AdminUserManagementModalProps) {
  const modalTitleId = useId();
  const disableReasonId = useId();
  const newPasswordId = useId();
  const confirmPasswordId = useId();

  const [activeTab, setActiveTab] = useState<TabType>("controls");
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [confirmAction, setConfirmAction] = useState<
    "force_logout" | "disable" | "enable" | "revoke" | null
  >(null);
  const [disableReason, setDisableReason] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [copiedGenerated, setCopiedGenerated] = useState(false);

  const [permissions, setPermissions] = useState({
    can_review: user?.permissions?.can_review ?? true,
    can_approve: user?.permissions?.can_approve ?? true,
    can_reject: user?.permissions?.can_reject ?? true,
    can_export: user?.permissions?.can_export ?? true,
  });

  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);

  useEffect(() => {
    setSuccessMsg(null);
    setErrorMsg(null);
    setConfirmAction(null);
    setNewPassword("");
    setConfirmPassword("");
    if (user?.permissions) {
      setPermissions({
        can_review: user.permissions.can_review ?? true,
        can_approve: user.permissions.can_approve ?? true,
        can_reject: user.permissions.can_reject ?? true,
        can_export: user.permissions.can_export ?? true,
      });
    }
  }, [activeTab, user]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const loadActivity = () => {
    if (!user) return;
    setIsLoadingActivity(true);
    getAdminUserActivity(user.id)
      .then((res) => {
        setActivityLogs(res.data || []);
      })
      .catch((err) => {
        setErrorMsg(err.response?.data?.error || "Failed to load activity logs.");
      })
      .finally(() => setIsLoadingActivity(false));
  };

  useEffect(() => {
    if (isOpen && activeTab === "activity" && user) {
      loadActivity();
    }
  }, [isOpen, activeTab, user]);

  if (!isOpen || !user) return null;

  const generateRandomPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
    let pwd = "";
    for (let i = 0; i < 12; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(pwd);
    setConfirmPassword(pwd);
    navigator.clipboard.writeText(pwd);
    setCopiedGenerated(true);
    setTimeout(() => setCopiedGenerated(false), 3000);
  };

  const handleForceLogout = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      await forceLogoutAdminUser(user.id);
      setSuccessMsg("All active sessions across devices have been terminated.");
      setConfirmAction(null);
      onUserUpdated();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || "Failed to terminate sessions.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDisableAccount = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      await disableAdminUser(user.id, disableReason.trim() || undefined);
      setSuccessMsg("Administrator account disabled and active sessions revoked.");
      setConfirmAction(null);
      setDisableReason("");
      onUserUpdated();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || "Failed to disable account.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEnableAccount = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      await enableAdminUser(user.id);
      setSuccessMsg("Administrator account reactivated successfully.");
      setConfirmAction(null);
      onUserUpdated();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || "Failed to reactivate account.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRevokeAccess = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      await deleteAdminUser(user.id);
      onUserUpdated();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || "Failed to revoke admin privileges.");
      setIsProcessing(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setErrorMsg("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    try {
      await resetAdminUserPassword(user.id, newPassword);
      setSuccessMsg("Password reset successfully. Active sessions were terminated for security.");
      setNewPassword("");
      setConfirmPassword("");
      onUserUpdated();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || "Failed to reset password.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSavePermissions = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      await updateAdminUserPermissions(user.id, permissions);
      setSuccessMsg("Administrative permissions updated successfully.");
      onUserUpdated();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || "Failed to update permissions.");
    } finally {
      setIsProcessing(false);
    }
  };

  const isSuperAdmin = user.role === "SUPER_ADMIN";

  const permissionItems: {
    key: "can_review" | "can_approve" | "can_reject" | "can_export";
    title: string;
    description: string;
  }[] = [
    {
      key: "can_review",
      title: "Can Review Applications",
      description: "Inspect candidate dossiers, identity documents, bank proofs, and qualifications.",
    },
    {
      key: "can_approve",
      title: "Can Approve Applications",
      description: "Authorize candidate admissions subject to ACID quota limits and seat thresholds.",
    },
    {
      key: "can_reject",
      title: "Can Reject Applications",
      description: "Issue formal administrative rejections with mandatory documented reasons.",
    },
    {
      key: "can_export",
      title: "Can Export Moderation Data",
      description: "Download candidate reports and audit-compliant CSV verification registers.",
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={modalTitleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#2A211B]/75 backdrop-blur-sm overflow-y-auto"
    >
      <div className="bg-white rounded-2xl border border-[#D9C5A3] shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh] my-auto animate-modal-in">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#2A211B] text-[#F5EFE3] flex items-start justify-between gap-4 border-b border-[#3B3028] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-xl bg-[#8B5E3C] flex items-center justify-center font-bold text-sm text-[#F5EFE3] shadow-sm shrink-0"
              aria-hidden="true"
            >
              {user.full_name?.slice(0, 2).toUpperCase() || user.mobile_number.slice(-2)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={modalTitleId} className="font-serif text-lg font-bold text-[#F5EFE3] leading-tight break-words">
                  {user.full_name || "Unnamed Administrator"}
                </h2>
                <Badge variant={isSuperAdmin ? "warning" : "primary"}>{user.role}</Badge>
                <Badge variant={user.is_disabled ? "danger" : "success"}>
                  {user.is_disabled ? "Disabled" : "Active"}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#D9C5A3]/85 font-mono">
                <span>{user.mobile_number}</span>
                {user.email && <span className="break-all">• {user.email}</span>}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close user management dialog"
            className="text-[#D9C5A3] hover:text-[#F5EFE3] transition p-1.5 rounded-lg hover:bg-[#3B3028] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Disabled Account Notice Banner */}
        {user.is_disabled && (
          <div className="px-4 sm:px-6 py-2.5 bg-[#FDF2EE] border-b border-[#C97B65]/50 flex items-center gap-2 text-xs text-[#7A3526] font-semibold shrink-0">
            <ShieldAlert className="w-4 h-4 text-[#A9442A] shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              This account is currently <strong>disabled</strong>. Login is blocked and active sessions are revoked.
              {user.disabled_reason ? ` Reason: "${user.disabled_reason}"` : ""}
            </span>
          </div>
        )}

        {/* Modal Navigation Tabs */}
        <div role="tablist" aria-label="Administrator management tabs" className="flex border-b border-[#D9C5A3] bg-[#FAF6EE] px-4 sm:px-6 overflow-x-auto shrink-0">
          {[
            { id: "controls", label: "Overview & Actions", icon: Shield },
            { id: "password", label: "Change Password", icon: Key },
            { id: "permissions", label: "Permissions", icon: Sliders },
            { id: "activity", label: "Activity Logs", icon: History },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id as TabType)}
              className={`py-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === id
                  ? "border-[#8B5E3C] text-[#8B5E3C] bg-white"
                  : "border-transparent text-[#6E5D50] hover:text-[#3B3028]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {successMsg && <Alert variant="success">{successMsg}</Alert>}
          {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

          {/* TAB 1: OVERVIEW & ACCOUNT ACTIONS */}
          {activeTab === "controls" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl text-xs">
                <div className="min-w-0">
                  <span className="text-[#6E5D50] font-semibold block text-[11px]">User ID</span>
                  <span className="font-mono text-[#3B3028] font-bold block truncate" title={user.id}>
                    {user.id}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[#6E5D50] font-semibold block text-[11px]">Registered On</span>
                  <span className="text-[#3B3028] font-bold block break-words">{formatDate(user.created_at)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[#6E5D50] font-semibold block text-[11px]">Assigned Role</span>
                  <span className="font-bold text-[#3B3028] block break-words">{user.role}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[#6E5D50] font-semibold block text-[11px]">Account Status</span>
                  <span className={`font-bold block break-words ${user.is_disabled ? "text-[#A9442A]" : "text-[#5C6B45]"}`}>
                    {user.is_disabled ? "Disabled" : "Operational / Active"}
                  </span>
                </div>
              </div>

              {confirmAction && (
                <div className="p-4 bg-[#EFE6D5] border-2 border-[#BFA67B] rounded-xl space-y-3">
                  <div className="flex items-center gap-2 text-[#5E3D26] font-bold text-xs">
                    <AlertTriangle className="w-4 h-4 text-[#8B5E3C] shrink-0" aria-hidden="true" />
                    <span>
                      {confirmAction === "force_logout" && "Confirm Force Session Termination"}
                      {confirmAction === "disable" && "Confirm Disabling Administrator Account"}
                      {confirmAction === "enable" && "Confirm Account Reactivation"}
                      {confirmAction === "revoke" && "Confirm Permanent Access Revocation"}
                    </span>
                  </div>

                  <p className="text-xs text-[#3B3028]">
                    {confirmAction === "force_logout" &&
                      "This immediately invalidates all active authentication sessions for this administrator across all web browsers and devices."}
                    {confirmAction === "disable" &&
                      "This immediately invalidates active sessions and blocks this administrator from signing in until re-enabled by a Super Admin."}
                    {confirmAction === "enable" &&
                      "This restores sign-in privileges for this administrator."}
                    {confirmAction === "revoke" &&
                      "This permanently revokes administrator privileges, deletes the administrator record, and invalidates all sessions."}
                  </p>

                  {confirmAction === "disable" && (
                    <div>
                      <label htmlFor={disableReasonId} className="text-[11px] font-bold text-[#5E3D26] block mb-1">
                        Reason for Disabling (Optional)
                      </label>
                      <input
                        id={disableReasonId}
                        type="text"
                        value={disableReason}
                        onChange={(e) => setDisableReason(e.target.value)}
                        placeholder="e.g. Personnel audit, pending security review"
                        className="w-full px-3 py-2 text-xs border border-[#D9C5A3] rounded-lg bg-white text-[#3B3028] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] font-medium"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={() => setConfirmAction(null)}>
                      Cancel
                    </Button>

                    {confirmAction === "force_logout" && (
                      <Button variant="primary" size="sm" loading={isProcessing} onClick={handleForceLogout}>
                        {isProcessing ? "Terminating..." : "Yes, Force Logout"}
                      </Button>
                    )}

                    {confirmAction === "disable" && (
                      <Button variant="danger" size="sm" loading={isProcessing} onClick={handleDisableAccount}>
                        {isProcessing ? "Disabling..." : "Yes, Disable Account"}
                      </Button>
                    )}

                    {confirmAction === "enable" && (
                      <Button variant="accent" size="sm" loading={isProcessing} onClick={handleEnableAccount}>
                        {isProcessing ? "Reactivating..." : "Yes, Reactivate"}
                      </Button>
                    )}

                    {confirmAction === "revoke" && (
                      <Button variant="danger" size="sm" loading={isProcessing} onClick={handleRevokeAccess}>
                        {isProcessing ? "Revoking..." : "Permanently Revoke Access"}
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#6E5D50] uppercase tracking-wider">
                  Administrative Account Actions
                </h4>

                <div className="p-4 border border-[#D9C5A3] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#EFE6D5] text-[#8B5E3C] flex items-center justify-center border border-[#D9C5A3] shrink-0">
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-bold text-xs text-[#3B3028]">Force Logout Across Devices</h5>
                      <p className="text-[11px] text-[#6E5D50] break-words">
                        Terminate all active user sessions immediately without altering credentials.
                      </p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmAction("force_logout")} className="shrink-0 self-start sm:self-auto">
                    Force Logout
                  </Button>
                </div>

                <div className="p-4 border border-[#D9C5A3] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 ${
                        user.is_disabled
                          ? "bg-[#EEF2E7] text-[#5C6B45] border-[#5C6B45]/40"
                          : "bg-[#FDF2EE] text-[#A9442A] border-[#C97B65]/50"
                      }`}
                    >
                      {user.is_disabled ? <UserCheck className="w-4 h-4" aria-hidden="true" /> : <UserX className="w-4 h-4" aria-hidden="true" />}
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-bold text-xs text-[#3B3028]">
                        {user.is_disabled ? "Reactivate Account" : "Disable Account"}
                      </h5>
                      <p className="text-[11px] text-[#6E5D50] break-words">
                        {user.is_disabled
                          ? "Restore administrative sign-in privileges for this account."
                          : "Suspend sign-in privileges and immediately revoke existing sessions."}
                      </p>
                    </div>
                  </div>

                  {user.is_disabled ? (
                    <Button variant="accent" size="sm" onClick={() => setConfirmAction("enable")} className="shrink-0 self-start sm:self-auto">
                      Reactivate Account
                    </Button>
                  ) : (
                    <Button variant="danger-outline" size="sm" onClick={() => setConfirmAction("disable")} className="shrink-0 self-start sm:self-auto">
                      Disable Account
                    </Button>
                  )}
                </div>

                {!isSuperAdmin && (
                  <div className="p-4 border border-[#C97B65]/50 bg-[#FDF2EE]/60 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#F7E5DF] text-[#7A3526] flex items-center justify-center border border-[#C97B65]/50 shrink-0">
                        <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h5 className="font-bold text-xs text-[#632919]">Revoke Administrator Privileges</h5>
                        <p className="text-[11px] text-[#7A3526] break-words">
                          Permanently remove this administrator account and all associated moderation authority.
                        </p>
                      </div>
                    </div>
                    <Button variant="danger" size="sm" onClick={() => setConfirmAction("revoke")} className="shrink-0 self-start sm:self-auto">
                      Revoke Access
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: CHANGE PASSWORD */}
          {activeTab === "password" && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <Alert variant="info" title="Secure Credential Provisioning">
                Setting a new password forces immediate session termination across all active devices.
              </Alert>

              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <label htmlFor={newPasswordId} className="text-xs font-bold text-[#3B3028]">
                  New Administrator Password <span className="text-[#8B5E3C]">*</span>
                </label>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="text-xs font-bold text-[#8B5E3C] hover:text-[#3B3028] flex items-center gap-1 cursor-pointer"
                >
                  {copiedGenerated ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" />
                      <span className="text-[#5C6B45]">Copied to Clipboard</span>
                    </>
                  ) : (
                    <>
                      <Key className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Generate Strong Password</span>
                    </>
                  )}
                </button>
              </div>

              <input
                id={newPasswordId}
                type="text"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new secure password (min 8 characters)"
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 font-mono"
              />

              <div className="space-y-1.5">
                <label htmlFor={confirmPasswordId} className="text-xs font-bold text-[#3B3028] block">
                  Confirm New Password <span className="text-[#8B5E3C]">*</span>
                </label>
                <input
                  id={confirmPasswordId}
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-type new password to confirm"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-end">
                <Button type="submit" variant="primary" size="md" loading={isProcessing}>
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isProcessing ? "Resetting Password..." : "Reset Password & Terminate Sessions"}</span>
                </Button>
              </div>
            </form>
          )}

          {/* TAB 3: PERMISSIONS MANAGEMENT */}
          {activeTab === "permissions" && (
            <div className="space-y-4">
              <div className="p-3.5 bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl text-xs text-[#3B3028] break-words">
                Configure operational permissions for <strong>{user.full_name || user.mobile_number}</strong>.
              </div>

              <div className="space-y-2.5">
                {permissionItems.map((perm) => {
                  const checkboxId = `perm-${user.id}-${perm.key}`;
                  return (
                    <label
                      key={perm.key}
                      htmlFor={checkboxId}
                      className="flex items-start gap-3 p-3.5 border border-[#D9C5A3] rounded-xl hover:bg-[#FAF6EE] transition cursor-pointer"
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={permissions[perm.key]}
                        onChange={(e) => setPermissions({ ...permissions, [perm.key]: e.target.checked })}
                        className="mt-0.5 w-4 h-4 accent-[#8B5E3C] rounded border-[#D9C5A3] cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-[#3B3028] block">{perm.title}</span>
                        <span className="text-[11px] text-[#6E5D50] block break-words">{perm.description}</span>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="pt-2 flex items-center justify-end">
                <Button variant="primary" size="md" loading={isProcessing} onClick={handleSavePermissions}>
                  {isProcessing ? "Saving Permissions..." : "Save Permissions"}
                </Button>
              </div>
            </div>
          )}

          {/* TAB 4: ACTIVITY LOGS */}
          {activeTab === "activity" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#3B3028]">
                  Audit Trail History ({activityLogs.length} events recorded)
                </span>
                <Button variant="ghost" size="sm" disabled={isLoadingActivity} onClick={loadActivity}>
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingActivity ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>Refresh</span>
                </Button>
              </div>

              {isLoadingActivity ? (
                <LoadingState message="Querying immutable audit logs..." />
              ) : activityLogs.length === 0 ? (
                <EmptyState
                  title="No Activity Logs Recorded"
                  description="No administrative audit events have been logged for this account yet."
                />
              ) : (
                <div className="min-w-0 border border-[#D9C5A3] rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF6EE] text-[#6E5D50] font-bold uppercase tracking-wider text-[10px] border-b border-[#D9C5A3]">
                      <tr>
                        <th className="px-2.5 sm:px-3 py-2">Action</th>
                        <th className="px-2.5 sm:px-3 py-2">Status</th>
                        <th className="px-2.5 sm:px-3 py-2">IP Address</th>
                        <th className="px-2.5 sm:px-3 py-2">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9DEC8]">
                      {activityLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#FAF6EE] font-mono text-[11px]">
                          <td className="px-2.5 sm:px-3 py-2 font-bold text-[#3B3028] break-words">{log.action}</td>
                          <td className="px-2.5 sm:px-3 py-2">
                            <Badge variant={log.status === "SUCCESS" ? "success" : "danger"}>
                              {log.status}
                            </Badge>
                          </td>
                          <td className="px-2.5 sm:px-3 py-2 text-[#6E5D50]">{log.ip_address || "—"}</td>
                          <td className="px-2.5 sm:px-3 py-2 text-[#6E5D50] whitespace-nowrap">
                            {formatDate(log.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#FAF6EE] border-t border-[#D9C5A3] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5D50] shrink-0">
          <span className="font-mono text-[11px]">Super Admin RBAC Authority Protocol</span>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
