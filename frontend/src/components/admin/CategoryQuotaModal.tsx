import React, { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateCategoryQuota } from "../../api";
import { CategoryMetric } from "../../types";
import { Modal, Alert, Badge, Button } from "../ui";
import { Lock, Unlock, Save, Sliders } from "lucide-react";

interface CategoryQuotaModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: CategoryMetric[];
}

export default function CategoryQuotaModal({
  isOpen,
  onClose,
  categories,
}: CategoryQuotaModalProps) {
  const qc = useQueryClient();

  const [quotas, setQuotas] = useState<Record<number, number>>(() => {
    const initial: Record<number, number> = {};
    categories.forEach((c) => {
      initial[c.category_id] = c.approval_limit;
    });
    return initial;
  });

  const [savingId, setSavingId] = useState<number | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const updated: Record<number, number> = {};
    categories.forEach((c) => {
      updated[c.category_id] = c.approval_limit;
    });
    setQuotas(updated);
  }, [categories]);

  const quotaMutation = useMutation({
    mutationFn: ({ catId, limit }: { catId: number; limit: number }) =>
      updateCategoryQuota(catId, limit),
    onSuccess: (data) => {
      setSuccessMessage(`Updated quota for ${data.title} to ${data.approval_limit} seats.`);
      setErrorMessage(null);
      setSavingId(null);
      qc.invalidateQueries({ queryKey: ["adminMetrics"] });
      qc.invalidateQueries({ queryKey: ["categories"] });
      setTimeout(() => setSuccessMessage(null), 3500);
    },
    onError: (err: any) => {
      setErrorMessage(
        err.response?.data?.error || "Failed to update category quota. Please check constraints."
      );
      setSavingId(null);
    },
  });

  const handleLimitChange = (catId: number, val: string) => {
    const num = parseInt(val, 10);
    setQuotas((prev) => ({
      ...prev,
      [catId]: Number.isNaN(num) ? 0 : Math.max(0, num),
    }));
  };

  const handleSaveSingle = (cat: CategoryMetric) => {
    const targetLimit = quotas[cat.category_id] ?? cat.approval_limit;
    if (targetLimit <= 0) {
      setErrorMessage("Quota limit must be greater than zero.");
      return;
    }
    if (targetLimit < cat.approved_count) {
      setErrorMessage(
        `Cannot reduce quota to ${targetLimit}. Already approved: ${cat.approved_count} candidates.`
      );
      return;
    }
    setSavingId(cat.category_id);
    setErrorMessage(null);
    quotaMutation.mutate({ catId: cat.category_id, limit: targetLimit });
  };

  const totalSanctioned = Object.values(quotas).reduce((sum, n) => sum + (n || 0), 0);
  const totalApproved = categories.reduce((sum, c) => sum + c.approved_count, 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      eyebrow="Super Admin Exclusive"
      title="Category Quota Management"
      subtitle="Set and enforce sanctioned candidate capacity per trade with atomic row-level locks."
      headerIcon={<Sliders className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
      bodyClassName="p-4 sm:p-6 space-y-4"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-[#6E5D50] font-medium">
            Changes apply globally across candidate portals and review queues in real time.
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Done Managing Quotas
          </Button>
        </div>
      }
    >
      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

      {/* Mobile Card View (< sm) */}
      <div className="sm:hidden space-y-3">
        {categories.map((cat) => {
          const currentVal = quotas[cat.category_id] ?? cat.approval_limit;
          const isDirty = currentVal !== cat.approval_limit;
          const isSaving = savingId === cat.category_id;
          const isFull = cat.approved_count >= currentVal;

          return (
            <div
              key={cat.category_id}
              className="border border-[#D9C5A3] rounded-xl bg-white p-3.5 space-y-3 shadow-sm min-w-0"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 space-y-1">
                  <span
                    className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#FAF6EE] text-[#8B5E3C] border border-[#D9C5A3] truncate max-w-[140px]"
                    title={cat.code || cat.title}
                  >
                    {cat.code || cat.title}
                  </span>
                  <h4 className="font-bold text-[#3B3028] text-xs leading-snug break-words">
                    {cat.title}
                  </h4>
                  <span className="text-[11px] text-[#6E5D50] font-medium block">
                    Remaining Quota: {Math.max(0, currentVal - cat.approved_count)} seats
                  </span>
                </div>

                <div className="shrink-0">
                  {isFull ? (
                    <Badge variant="danger">
                      <Lock className="w-3 h-3" aria-hidden="true" /> Quota Full
                    </Badge>
                  ) : (
                    <Badge variant="success">
                      <Unlock className="w-3 h-3" aria-hidden="true" /> Open
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E9DEC8] items-end text-xs">
                <div className="bg-[#FAF6EE] rounded-lg px-3 py-2 border border-[#E9DEC8]">
                  <span className="text-[10px] font-bold uppercase text-[#6E5D50] block">Approved</span>
                  <span className="font-mono font-bold text-[#3B3028] text-sm">{cat.approved_count}</span>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase text-[#6E5D50] block mb-1">
                    Sanctioned Quota
                  </label>
                  <input
                    type="number"
                    aria-label={`Sanctioned quota for ${cat.title}`}
                    min={cat.approved_count}
                    value={currentVal}
                    onChange={(e) => handleLimitChange(cat.category_id, e.target.value)}
                    className={`w-full text-center font-mono font-bold text-xs py-1.5 px-2 border rounded-lg transition ${
                      isDirty
                        ? "border-[#8B5E3C] bg-[#F3EAE2]/60 text-[#3B3028] ring-2 ring-[#8B5E3C]/25"
                        : "border-[#D9C5A3] bg-white text-[#3B3028] focus:border-[#8B5E3C] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25"
                    }`}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  variant={isDirty ? "primary" : "ghost"}
                  size="sm"
                  loading={isSaving}
                  disabled={!isDirty}
                  onClick={() => handleSaveSingle(cat)}
                  className="w-full justify-center"
                >
                  {!isSaving && <Save className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{isSaving ? "Saving..." : "Save Quota"}</span>
                </Button>
              </div>
            </div>
          );
        })}

        <div className="bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between font-bold text-[#3B3028]">
            <span className="uppercase tracking-wider text-[11px]">Total Sanctioned</span>
            <span className="font-mono text-sm text-[#8B5E3C]">{totalSanctioned.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between text-[#6E5D50]">
            <span>Total Approved: <strong className="font-mono text-[#3B3028]">{totalApproved}</strong></span>
            <span>Available: <strong className="font-mono text-[#3B3028]">{(totalSanctioned - totalApproved).toLocaleString()}</strong></span>
          </div>
        </div>
      </div>

      {/* Desktop/Tablet Table View (>= sm) */}
      <div className="hidden sm:block min-w-0 border border-[#D9C5A3] rounded-xl overflow-x-auto shadow-sm">
        <table className="w-full text-xs text-left">
          <thead className="bg-[#FAF6EE] text-[#6E5D50] font-bold uppercase tracking-wider text-[11px] border-b border-[#D9C5A3]">
            <tr>
              <th className="px-4 py-3.5">Training Trade</th>
              <th className="px-3 py-3.5 text-center">Approved</th>
              <th className="px-3 py-3.5 text-center">Sanctioned Quota</th>
              <th className="px-3 py-3.5 text-center">Status</th>
              <th className="px-4 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9DEC8] bg-white">
            {categories.map((cat) => {
              const currentVal = quotas[cat.category_id] ?? cat.approval_limit;
              const isDirty = currentVal !== cat.approval_limit;
              const isSaving = savingId === cat.category_id;
              const isFull = cat.approved_count >= currentVal;

              return (
                <tr key={cat.category_id} className="hover:bg-[#FAF6EE] transition">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[#FAF6EE] text-[#8B5E3C] border border-[#D9C5A3] shrink-0 truncate max-w-[140px]"
                        title={cat.code || cat.title}
                      >
                        {cat.code || cat.title}
                      </span>
                      <div className="min-w-0">
                        <span className="font-bold text-[#3B3028] text-xs block leading-tight break-words">
                          {cat.title}
                        </span>
                        <span className="text-[11px] text-[#6E5D50] font-medium block">
                          Remaining Quota: {Math.max(0, currentVal - cat.approved_count)} seats
                        </span>
                      </div>
                    </div>
                  </td>

                  <td className="px-3 py-3.5 text-center font-mono font-bold text-[#3B3028]">
                    {cat.approved_count}
                  </td>

                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="number"
                      aria-label={`Sanctioned quota for ${cat.title}`}
                      min={cat.approved_count}
                      value={currentVal}
                      onChange={(e) => handleLimitChange(cat.category_id, e.target.value)}
                      className={`w-28 text-center font-mono font-bold text-xs py-1.5 px-2 border rounded-lg transition ${
                        isDirty
                          ? "border-[#8B5E3C] bg-[#F3EAE2]/60 text-[#3B3028] ring-2 ring-[#8B5E3C]/25"
                          : "border-[#D9C5A3] bg-white text-[#3B3028] focus:border-[#8B5E3C] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25"
                      }`}
                    />
                  </td>

                  <td className="px-3 py-3.5 text-center whitespace-nowrap">
                    {isFull ? (
                      <Badge variant="danger">
                        <Lock className="w-3 h-3" aria-hidden="true" /> Quota Full
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        <Unlock className="w-3 h-3" aria-hidden="true" /> Open
                      </Badge>
                    )}
                  </td>

                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <Button
                      variant={isDirty ? "primary" : "ghost"}
                      size="sm"
                      loading={isSaving}
                      disabled={!isDirty}
                      onClick={() => handleSaveSingle(cat)}
                    >
                      {!isSaving && <Save className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{isSaving ? "Saving..." : "Save"}</span>
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-[#FAF6EE] font-bold text-[#3B3028] border-t border-[#D9C5A3] text-xs">
            <tr>
              <td className="px-4 py-3.5 uppercase tracking-wider">TOTAL SANCTIONED SEATS</td>
              <td className="px-3 py-3.5 text-center font-mono font-bold text-[#3B3028]">
                {totalApproved}
              </td>
              <td className="px-3 py-3.5 text-center font-mono font-bold text-sm text-[#8B5E3C]">
                {totalSanctioned.toLocaleString()}
              </td>
              <td colSpan={2} className="px-4 py-3.5 text-right text-[#6E5D50] font-semibold text-[11px]">
                Available Capacity: {(totalSanctioned - totalApproved).toLocaleString()} seats
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Modal>
  );
}
