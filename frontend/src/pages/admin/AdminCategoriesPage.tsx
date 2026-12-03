import { useState, useId } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Tag,
  Plus,
  Pencil,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Layers,
} from "lucide-react";
import {
  getCategories,
  createAdminCategory,
  updateAdminCategory,
  toggleAdminCategory,
  deleteAdminCategory,
} from "../../api";
import type { JobCategory } from "../../types";
import {
  PageHeader,
  Alert,
  Badge,
  Button,
  Modal,
  SkeletonTableRows,
  EmptyState,
  ErrorState,
} from "../../components/ui";

export default function AdminCategoriesPage() {
  const queryClient = useQueryClient();

  const addCodeId = useId();
  const addTitleId = useId();
  const addLimitId = useId();
  const editCodeId = useId();
  const editTitleId = useId();
  const editLimitId = useId();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<JobCategory | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<JobCategory | null>(null);

  const [formCode, setFormCode] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formLimit, setFormLimit] = useState<number>(100);
  const [modalError, setModalError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const { data: categories = [], isLoading, error, refetch } = useQuery<JobCategory[]>({
    queryKey: ["categories"],
    queryFn: getCategories,
  });

  const createMutation = useMutation({
    mutationFn: createAdminCategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["adminMetrics"] });
      setIsAddModalOpen(false);
      resetForm();
      setActionMsg({ type: "success", text: "New trade category registered successfully." });
    },
    onError: (err: any) => {
      setModalError(err.response?.data?.error || "Failed to create category.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { title?: string; approval_limit?: number } }) =>
      updateAdminCategory(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["adminMetrics"] });
      setEditingCategory(null);
      resetForm();
      setActionMsg({ type: "success", text: "Category updated successfully." });
    },
    onError: (err: any) => {
      setModalError(err.response?.data?.error || "Failed to update category.");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleAdminCategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["adminMetrics"] });
      setActionMsg({ type: "success", text: "Category intake status toggled." });
    },
    onError: (err: any) => {
      setActionMsg({ type: "error", text: err.response?.data?.error || "Failed to toggle status." });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAdminCategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["adminMetrics"] });
      setDeletingCategory(null);
      setActionMsg({ type: "success", text: "Category deleted successfully." });
    },
    onError: (err: any) => {
      setDeletingCategory(null);
      setActionMsg({ type: "error", text: err.response?.data?.error || "Failed to delete category." });
    },
  });

  const resetForm = () => {
    setFormCode("");
    setFormTitle("");
    setFormLimit(100);
    setModalError(null);
  };

  const openAddModal = () => {
    resetForm();
    setIsAddModalOpen(true);
  };

  const openEditModal = (cat: JobCategory) => {
    setEditingCategory(cat);
    setFormCode(cat.code);
    setFormTitle(cat.title);
    setFormLimit(cat.approval_limit ?? 100);
    setModalError(null);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!formCode.trim() || !formTitle.trim()) {
      setModalError("Please provide both category code and title.");
      return;
    }
    if (formLimit <= 0) {
      setModalError("Quota limit must be a positive number.");
      return;
    }
    createMutation.mutate({
      code: formCode.trim().toUpperCase(),
      title: formTitle.trim(),
      approval_limit: Number(formLimit),
    });
  };

  const handleUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setModalError(null);
    if (!formTitle.trim()) {
      setModalError("Category title is required.");
      return;
    }
    if (formLimit <= 0) {
      setModalError("Quota limit must be greater than zero.");
      return;
    }
    updateMutation.mutate({
      id: editingCategory.id,
      data: {
        title: formTitle.trim(),
        approval_limit: Number(formLimit),
      },
    });
  };

  const inputCls =
    "w-full px-3.5 py-2.5 text-sm border border-[#D9C5A3] rounded-lg bg-[#FAF6EE] focus:bg-white text-[#3B3028] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] transition";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Trade Administration"
        title="Trade Category Management"
        subtitle="Manage allocated skill training trades, sanctioned seat capacities, and real-time admission intake status."
        actions={
          <Button variant="primary" size="md" onClick={openAddModal}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add New Category</span>
          </Button>
        }
      />

      {actionMsg && (
        <Alert
          variant={actionMsg.type === "success" ? "success" : "error"}
          onDismiss={() => setActionMsg(null)}
        >
          {actionMsg.text}
        </Alert>
      )}

      {/* Categories Table Card */}
      <div className="bg-white rounded-2xl border border-[#D9C5A3] shadow-sm overflow-hidden min-w-0">
        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-[#E9DEC8]">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 rounded-xl bg-[#FAF6EE] border border-[#D9C5A3] animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="p-4">
              <ErrorState
                title="Failed to load categories"
                description="Unable to retrieve training trades from the server."
                onRetry={() => refetch()}
              />
            </div>
          ) : categories.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<Layers className="w-5 h-5" />}
                title="No categories found"
                description="Add a new training trade category to get started."
                actionLabel="Add New Category"
                onAction={openAddModal}
              />
            </div>
          ) : (
            categories.map((cat) => {
              const limit = cat.approval_limit ?? 0;
              const approved = cat.approved_count ?? 0;
              const remaining = Math.max(0, limit - approved);

              return (
                <div key={cat.id} className="p-4 space-y-3 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 space-y-1">
                      {cat.code && (
                        <span className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#FAF6EE] text-[#8B5E3C] border border-[#D9C5A3]">
                          {cat.code}
                        </span>
                      )}
                      <h3 className="font-semibold text-[#3B3028] text-sm leading-snug break-words">
                        {cat.title}
                      </h3>
                    </div>
                    <div className="shrink-0">
                      <Badge variant={cat.is_approval_open ? "success" : "danger"} dot>
                        {cat.is_approval_open ? "Intake Open" : "Closed"}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs bg-[#FAF6EE] border border-[#E9DEC8] rounded-xl p-2.5">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">Quota</span>
                      <span className="font-mono font-bold text-[#3B3028]">{limit}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">Approved</span>
                      <span className="font-mono font-bold text-[#5C6B45]">{approved}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold text-[#6E5D50] block">Remaining</span>
                      <span className={`font-mono font-bold ${remaining > 0 ? "text-[#8B5E3C]" : "text-[#A9442A]"}`}>
                        {remaining}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      aria-label={`${cat.is_approval_open ? "Close intake" : "Open intake"} for ${cat.title}`}
                      onClick={() => toggleMutation.mutate(cat.id)}
                      disabled={toggleMutation.isPending}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[#3B3028] bg-[#FAF6EE] hover:bg-[#EDE3D2] border border-[#D9C5A3] rounded-lg transition cursor-pointer disabled:opacity-50"
                    >
                      {cat.is_approval_open ? (
                        <ToggleRight className="w-4 h-4 text-[#5C6B45]" aria-hidden="true" />
                      ) : (
                        <ToggleLeft className="w-4 h-4 text-[#8D7B6D]" aria-hidden="true" />
                      )}
                      <span>{cat.is_approval_open ? "Close" : "Open"}</span>
                    </button>

                    <button
                      type="button"
                      aria-label={`Edit category ${cat.title}`}
                      onClick={() => openEditModal(cat)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[#3B3028] bg-[#FAF6EE] hover:bg-[#EDE3D2] border border-[#D9C5A3] rounded-lg transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete category ${cat.title}`}
                      onClick={() => setDeletingCategory(cat)}
                      disabled={deleteMutation.isPending}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[#A9442A] bg-[#FDF2EE] hover:bg-[#F7E5DF] border border-[#C97B65]/50 rounded-lg transition cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block min-w-0 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF6EE] text-[#6E5D50] text-xs font-bold uppercase tracking-wider border-b border-[#D9C5A3]">
              <tr>
                <th className="px-4 lg:px-6 py-4">Title</th>
                <th className="px-4 lg:px-6 py-4 text-center">Sanctioned Quota</th>
                <th className="px-4 lg:px-6 py-4 text-center">Approved</th>
                <th className="px-4 lg:px-6 py-4 text-center">Remaining</th>
                <th className="px-4 lg:px-6 py-4 text-center">Intake Status</th>
                <th className="px-4 lg:px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9DEC8]">
              {isLoading ? (
                <SkeletonTableRows rows={5} cols={6} />
              ) : error ? (
                <tr>
                  <td colSpan={6} className="p-6">
                    <ErrorState
                      title="Failed to load categories"
                      description="Unable to retrieve training trades from the server."
                      onRetry={() => refetch()}
                    />
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6">
                    <EmptyState
                      icon={<Layers className="w-5 h-5" />}
                      title="No categories found"
                      description="Add a new training trade category to get started."
                      actionLabel="Add New Category"
                      onAction={openAddModal}
                    />
                  </td>
                </tr>
              ) : (
                categories.map((cat) => {
                  const limit = cat.approval_limit ?? 0;
                  const approved = cat.approved_count ?? 0;
                  const remaining = Math.max(0, limit - approved);

                  return (
                    <tr key={cat.id} className="hover:bg-[#FAF6EE] transition-colors">
                      <td className="px-4 lg:px-6 py-4 font-semibold text-[#3B3028] break-words">{cat.title}</td>
                      <td className="px-4 lg:px-6 py-4 text-center font-mono font-bold text-[#3B3028]">{limit}</td>
                      <td className="px-4 lg:px-6 py-4 text-center font-mono font-bold text-[#5C6B45]">{approved}</td>
                      <td className="px-4 lg:px-6 py-4 text-center font-mono font-bold">
                        <span className={remaining > 0 ? "text-[#8B5E3C]" : "text-[#A9442A]"}>
                          {remaining}
                        </span>
                      </td>
                      <td className="px-4 lg:px-6 py-4 text-center whitespace-nowrap">
                        <Badge variant={cat.is_approval_open ? "success" : "danger"} dot>
                          {cat.is_approval_open ? "Intake Open" : "Closed"}
                        </Badge>
                      </td>
                      <td className="px-4 lg:px-6 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            aria-label={`${cat.is_approval_open ? "Close intake" : "Open intake"} for ${cat.title}`}
                            title={cat.is_approval_open ? "Close Intake" : "Open Intake"}
                            onClick={() => toggleMutation.mutate(cat.id)}
                            disabled={toggleMutation.isPending}
                            className="p-1.5 text-[#6E5D50] hover:text-[#8B5E3C] hover:bg-[#EDE3D2] rounded-lg transition cursor-pointer disabled:opacity-50"
                          >
                            {cat.is_approval_open ? (
                              <ToggleRight className="w-5 h-5 text-[#5C6B45]" aria-hidden="true" />
                            ) : (
                              <ToggleLeft className="w-5 h-5 text-[#8D7B6D]" aria-hidden="true" />
                            )}
                          </button>

                          <button
                            type="button"
                            aria-label={`Edit category ${cat.title}`}
                            title="Edit Category Details & Limit"
                            onClick={() => openEditModal(cat)}
                            className="p-1.5 text-[#6E5D50] hover:text-[#8B5E3C] hover:bg-[#EDE3D2] rounded-lg transition cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            aria-label={`Delete category ${cat.title}`}
                            title="Delete Category"
                            onClick={() => setDeletingCategory(cat)}
                            disabled={deleteMutation.isPending}
                            className="p-1.5 text-[#6E5D50] hover:text-[#A9442A] hover:bg-[#FDF2EE] rounded-lg transition cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Category Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        size="md"
        eyebrow="New Training Trade"
        title="Add New Trade Category"
        headerIcon={<Tag className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-4 sm:p-6"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {modalError && <Alert variant="error">{modalError}</Alert>}

          <div>
            <label htmlFor={addCodeId} className="block text-xs font-bold text-[#3B3028] uppercase tracking-wider mb-1.5">
              Category Code <span className="text-[#8B5E3C]">*</span>
            </label>
            <input
              id={addCodeId}
              type="text"
              required
              placeholder="e.g. MER-01, JQW-03"
              value={formCode}
              onChange={(e) => setFormCode(e.target.value.toUpperCase())}
              className={`${inputCls} font-mono uppercase`}
            />
            <span className="text-[11px] text-[#6E5D50] mt-1 block">Unique official trade designation code</span>
          </div>

          <div>
            <label htmlFor={addTitleId} className="block text-xs font-bold text-[#3B3028] uppercase tracking-wider mb-1.5">
              Category Title <span className="text-[#8B5E3C]">*</span>
            </label>
            <input
              id={addTitleId}
              type="text"
              required
              placeholder="e.g. Jacquard Weaver"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={addLimitId} className="block text-xs font-bold text-[#3B3028] uppercase tracking-wider mb-1.5">
              Sanctioned Quota Limit <span className="text-[#8B5E3C]">*</span>
            </label>
            <input
              id={addLimitId}
              type="number"
              required
              min={1}
              value={formLimit}
              onChange={(e) => setFormLimit(Number(e.target.value))}
              className={`${inputCls} font-mono`}
            />
            <span className="text-[11px] text-[#6E5D50] mt-1 block">
              Maximum trainees permitted for admission under this trade
            </span>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#E9DEC8]">
            <Button variant="ghost" size="sm" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" loading={createMutation.isPending}>
              {createMutation.isPending ? "Registering..." : "Create Category"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Category Modal */}
      <Modal
        isOpen={Boolean(editingCategory)}
        onClose={() => setEditingCategory(null)}
        size="md"
        eyebrow="Edit Training Trade"
        title={editingCategory ? `Edit Category: ${editingCategory.title}` : "Edit Category"}
        headerIcon={<Pencil className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
        bodyClassName="p-4 sm:p-6"
      >
        {editingCategory && (
          <form onSubmit={handleUpdateSubmit} className="space-y-4">
            {modalError && <Alert variant="error">{modalError}</Alert>}

            <div>
              <label htmlFor={editCodeId} className="block text-xs font-bold text-[#3B3028] uppercase tracking-wider mb-1.5">
                Category Code
              </label>
              <input
                id={editCodeId}
                type="text"
                disabled
                value={formCode}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D9C5A3] rounded-lg bg-[#EDE3D2]/60 text-[#6E5D50] cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor={editTitleId} className="block text-xs font-bold text-[#3B3028] uppercase tracking-wider mb-1.5">
                Category Title <span className="text-[#8B5E3C]">*</span>
              </label>
              <input
                id={editTitleId}
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor={editLimitId} className="block text-xs font-bold text-[#3B3028] uppercase tracking-wider mb-1.5">
                Sanctioned Quota Limit <span className="text-[#8B5E3C]">*</span>
              </label>
              <input
                id={editLimitId}
                type="number"
                required
                min={editingCategory.approved_count ?? 1}
                value={formLimit}
                onChange={(e) => setFormLimit(Number(e.target.value))}
                className={`${inputCls} font-mono`}
              />
              <span className="text-[11px] text-[#6E5D50] mt-1 block">
                Cannot be lower than current approved count ({editingCategory.approved_count ?? 0})
              </span>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#E9DEC8]">
              <Button variant="ghost" size="sm" onClick={() => setEditingCategory(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" loading={updateMutation.isPending}>
                {updateMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Accessible Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        size="sm"
        eyebrow="Destructive Action"
        title="Delete Trade Category"
        headerIcon={<Trash2 className="w-5 h-5 text-[#C97B65]" aria-hidden="true" />}
        bodyClassName="p-4 sm:p-6 space-y-4"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button variant="ghost" size="sm" onClick={() => setDeletingCategory(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={deleteMutation.isPending}
              onClick={() => deletingCategory && deleteMutation.mutate(deletingCategory.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
            </Button>
          </div>
        }
      >
        {deletingCategory && (
          <p className="text-xs sm:text-sm text-[#6E5D50] leading-relaxed">
            Are you sure you want to permanently delete category{" "}
            <strong className="text-[#3B3028]">
              {deletingCategory.title}
            </strong>
            ? This action cannot be undone.
          </p>
        )}
      </Modal>
    </div>
  );
}
