import React, { useState, useRef, useId } from "react";
import { uploadDocument, fetchAuthenticatedDocument } from "../api";
import { Upload, CheckCircle2, AlertCircle, FileText, X, Eye, Loader2, RotateCcw } from "lucide-react";

export type FileUploadStatus = "idle" | "uploading" | "uploaded" | "error";

interface FileUploadFieldProps {
  label: string;
  value?: string;
  onChange: (url: string) => void;
  onStatusChange?: (status: FileUploadStatus) => void;
  required?: boolean;
  compact?: boolean;
  readOnly?: boolean;
  buttonText?: string;
  accept?: string;
  helperText?: string;
  triggerId?: string;
}

export default function FileUploadField({
  label,
  value,
  onChange,
  onStatusChange,
  required = false,
  compact = false,
  readOnly = false,
  buttonText = "Choose File",
  accept = "image/jpeg,image/png,image/webp,application/pdf",
  helperText = "Photo (JPG, PNG, WEBP) or PDF, strictly below 5 MB",
  triggerId,
}: FileUploadFieldProps) {
  const inputId = useId();
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isOpening, setIsOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const performUpload = async (file: File) => {
    setError(null);
    setProgress(0);
    setIsUploading(true);
    setFileName(file.name);
    setLastFile(file);
    onStatusChange?.("uploading");

    try {
      const res = await uploadDocument(file, (pct) => setProgress(pct));
      setProgress(100);
      onChange(res.url);
      onStatusChange?.("uploaded");
    } catch (err: any) {
      setError(
        err.response?.data?.error || "Upload failed. Please check your internet connection and try again."
      );
      onChange("");
      onStatusChange?.("error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);

    const maxBytes = 5 * 1024 * 1024;
    if (file.size <= 0 || file.size >= maxBytes) {
      setError("File size must be strictly below 5 MB. Please choose a smaller photo or PDF.");
      setLastFile(null);
      onStatusChange?.("error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const validTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!validTypes.includes(file.type)) {
      setError("Unsupported file type. Please upload a JPG, PNG, WEBP image, or a PDF.");
      setLastFile(null);
      onStatusChange?.("error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    await performUpload(file);
  };

  const handleRetry = async () => {
    if (!lastFile || isUploading) return;
    await performUpload(lastFile);
  };

  const handleClear = () => {
    onChange("");
    setFileName(null);
    setLastFile(null);
    setProgress(0);
    setError(null);
    onStatusChange?.("idle");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePreview = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!value || isOpening) return;
    setError(null);
    try {
      setIsOpening(true);
      const { objectUrl } = await fetchAuthenticatedDocument(value);
      window.open(objectUrl, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      setError("Could not open uploaded document. Please re-sign in or re-upload.");
    } finally {
      setIsOpening(false);
    }
  };

  const progressBar = isUploading && (
    <div className="space-y-1">
      <div
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} upload progress`}
        className="w-full h-1.5 bg-[#E9DEC8] rounded-full overflow-hidden"
      >
        <div
          className="h-full bg-[#5C6B45] transition-all duration-150"
          style={{ width: `${Math.max(progress, 8)}%` }}
        />
      </div>
    </div>
  );

  if (compact) {
    return (
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="text-sm font-semibold text-[#3B3028] flex items-center justify-between gap-2">
          <span>
            {label} {required && <span className="text-[#8B5E3C]">*</span>}
          </span>
          {isUploading ? (
            <span className="text-xs font-semibold text-[#8B5E3C] shrink-0">
              {progress}%
            </span>
          ) : value ? (
            <span className="text-xs font-semibold text-[#5C6B45] flex items-center gap-1 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Uploaded
            </span>
          ) : null}
        </label>

        {!readOnly && (
          <input
            id={inputId}
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            accept={accept}
            aria-invalid={Boolean(error)}
            className="sr-only"
          />
        )}

        <div
          className={`w-full flex items-center justify-between py-2 px-3 border rounded-lg text-sm transition ${
            error
              ? "border-[#A9442A] bg-[#FDF2EE]"
              : value
              ? "border-[#5C6B45] bg-[#EEF2E7]/60 text-[#3B3028]"
              : "border-[#D9C5A3] bg-[#FAF6EE] hover:border-[#8B5E3C] text-[#6E5D50]"
          }`}
        >
          <button
            id={triggerId}
            type="button"
            disabled={readOnly || isUploading}
            onClick={() => !readOnly && !isUploading && fileInputRef.current?.click()}
            className={`flex-1 min-w-0 flex items-center gap-2.5 text-left pr-2 py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]/35 ${
              readOnly ? "cursor-default" : "cursor-pointer"
            }`}
          >
            <Upload
              className={`w-4 h-4 shrink-0 ${value ? "text-[#5C6B45]" : "text-[#8D7B6D]"}`}
              aria-hidden="true"
            />
            <span className="truncate font-medium">
              {isUploading
                ? `Uploading ${fileName || "file"}... ${progress}%`
                : value
                ? fileName || "File attached"
                : readOnly
                ? "Not provided"
                : "Tap to select file"}
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {isUploading ? (
              <Loader2 className="w-4 h-4 text-[#8B5E3C] animate-spin" aria-hidden="true" />
            ) : value ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePreview}
                  disabled={isOpening}
                  aria-label={`View uploaded ${label}`}
                  className="p-1.5 text-[#8B5E3C] hover:bg-[#EDE3D2] rounded-lg transition cursor-pointer"
                  title="View uploaded file"
                >
                  {isOpening ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label={`Remove uploaded ${label}`}
                    className="p-1.5 text-[#6E5D50] hover:text-[#A9442A] hover:bg-[#FDF2EE] rounded-lg transition cursor-pointer"
                    title="Remove file"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : readOnly ? null : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1 bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold text-xs rounded-md transition cursor-pointer"
              >
                {buttonText}
              </button>
            )}
          </div>
        </div>

        {progressBar}

        {error ? (
          <div role="alert" className="flex items-center justify-between gap-2 text-xs text-[#A9442A] font-medium">
            <span className="flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </span>
            {lastFile && !isUploading && (
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#A9442A]/40 text-[#A9442A] hover:bg-[#FDF2EE] font-semibold shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : !value && !readOnly && !isUploading ? (
          <p className="text-[11px] text-[#6E5D50]">{helperText}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="p-4 rounded-xl border border-[#D9C5A3] bg-[#FAF6EE] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold text-[#3B3028]">
          {label} {required && <span className="text-[#8B5E3C]">*</span>}
        </label>
        {isUploading ? (
          <span className="text-xs font-semibold text-[#8B5E3C]">Uploading {progress}%</span>
        ) : value ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3E492D] bg-[#EEF2E7] px-2.5 py-0.5 rounded-full border border-[#5C6B45]/40">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" /> Uploaded
          </span>
        ) : required ? (
          <span className="text-xs font-semibold text-[#8B5E3C] bg-[#F3EAE2] px-2.5 py-0.5 rounded-full border border-[#D9C5A3]">
            Required
          </span>
        ) : (
          <span className="text-xs text-[#6E5D50]">Optional</span>
        )}
      </div>

      {!readOnly && (
        <input
          id={inputId}
          type="file"
          ref={fileInputRef}
          onChange={handleFileSelect}
          accept={accept}
          aria-invalid={Boolean(error)}
          className="sr-only"
        />
      )}

      {value ? (
        <div className="flex items-center justify-between p-3 bg-white border border-[#D9C5A3] rounded-lg text-sm">
          <div className="flex items-center gap-2.5 truncate pr-2">
            <FileText className="w-4 h-4 text-[#5C6B45] shrink-0" aria-hidden="true" />
            <span className="truncate font-medium text-[#3B3028] text-xs sm:text-sm">
              {fileName || value.split("/").pop()}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePreview}
              disabled={isOpening}
              aria-label={`View uploaded ${label}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#8B5E3C] bg-[#FAF6EE] border border-[#D9C5A3] rounded-md hover:bg-[#EDE3D2] transition cursor-pointer"
            >
              {isOpening ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>View</span>
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={handleClear}
                aria-label={`Remove uploaded ${label}`}
                className="p-1.5 text-[#6E5D50] hover:text-[#A9442A] hover:bg-[#FDF2EE] rounded-md transition cursor-pointer"
                title="Remove file"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      ) : readOnly ? (
        <div className="p-3 bg-white/75 border border-[#D9C5A3] rounded-lg text-xs text-[#6E5D50]">
          Not uploaded
        </div>
      ) : (
        <button
          id={triggerId}
          type="button"
          onClick={() => !isUploading && fileInputRef.current?.click()}
          disabled={isUploading}
          className="w-full border-2 border-dashed border-[#D9C5A3] hover:border-[#8B5E3C] rounded-lg p-4 text-center cursor-pointer transition bg-white hover:bg-[#F5EFE3]/70 disabled:cursor-wait"
        >
          {isUploading ? (
            <div className="space-y-2">
              <div className="flex items-center justify-center gap-2 text-sm text-[#8B5E3C] font-semibold">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Uploading {fileName || "file"}... {progress}%</span>
              </div>
              {progressBar}
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-2 text-sm text-[#8B5E3C] font-semibold">
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Tap here to upload file</span>
              </div>
              <p className="text-xs text-[#6E5D50]">{helperText}</p>
            </div>
          )}
        </button>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-2 text-xs text-[#A9442A] font-medium">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-[#A9442A] shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </span>
          {lastFile && !isUploading && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-[#A9442A]/40 text-[#A9442A] hover:bg-[#FDF2EE] font-semibold shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
