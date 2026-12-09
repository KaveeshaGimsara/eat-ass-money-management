"use client";

import { useRef, useState } from "react";
import { CheckCircle2, FileText, Paperclip, RotateCcw, X } from "lucide-react";
import type { AttachmentRecord } from "@/lib/finance/types";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/csv",
]);

export function AttachmentUploader({
  profileId,
  value,
  onUploaded,
  onClear,
}: {
  profileId: string;
  value?: AttachmentRecord | null;
  onUploaded: (att: AttachmentRecord) => void;
  onClear?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number>(0);
  const [status, setStatus] = useState<"idle" | "uploading" | "done" | "error">(value ? "done" : "idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);

  const runUpload = async (file: File) => {
    setErrorMsg(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setStatus("error");
      setErrorMsg("Allowed types: JPG, PNG, WebP, PDF, CSV.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setStatus("error");
      setErrorMsg("File exceeds 10 MB size limit.");
      return;
    }

    setLastFile(file);
    setStatus("uploading");
    setProgress(12);

    try {
      const presignRes = await fetch("/api/attachments/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          entityType: "transaction",
        }),
      });

      if (!presignRes.ok) {
        const err = await presignRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to initialize signed upload.");
      }

      const { storageKey, uploadUrl } = await presignRes.json();

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", uploadUrl, true);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setProgress(Math.min(95, Math.max(15, Math.round((ev.loaded / ev.total) * 95))));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload returned status ${xhr.status}`));
        };
        xhr.onerror = () => reject(new Error("Network upload failed."));
        xhr.send(file);
      });

      const thumbnailUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      setProgress(100);
      setStatus("done");
      onUploaded({
        id: `att-${crypto.randomUUID()}`,
        profileId,
        entityType: "transaction",
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        storageKey,
        thumbnailUrl,
        uploadStatus: "uploaded",
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    }
  };

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-elevated)] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
          <Paperclip size={13} className="text-[var(--income)]" /> Receipt / Attachment (Direct Signed Upload)
        </span>
        <button
          type="button"
          className="secondary-btn !py-1 !px-2.5 !text-xs"
          onClick={() => inputRef.current?.click()}
        >
          {value ? "Replace file" : "Choose file"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void runUpload(f);
            e.currentTarget.value = "";
          }}
        />
      </div>

      {status === "uploading" && (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-[var(--ink-muted)]">
            <span>Uploading...</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden">
            <div className="h-full bg-[#08090B] transition-[width] duration-150" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {status === "error" && errorMsg && (
        <div className="flex items-center justify-between text-xs text-[#FDA4AF] bg-rose-500/150/15 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
          <span>{errorMsg}</span>
          {lastFile && (
            <button type="button" onClick={() => void runUpload(lastFile)} className="inline-flex items-center gap-1 font-semibold underline">
              <RotateCcw size={12} /> Retry
            </button>
          )}
        </div>
      )}

      {value && status !== "uploading" && (
        <div className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {value.thumbnailUrl ? (
              <img src={value.thumbnailUrl} alt={value.fileName} className="w-7 h-7 rounded object-cover border border-[var(--line)]" />
            ) : (
              <FileText size={15} className="text-[var(--income)] shrink-0" />
            )}
            <div className="truncate">
              <div className="font-medium text-[var(--ink)] truncate">{value.fileName}</div>
              <div className="text-[11px] text-[var(--ink-muted)] inline-flex items-center gap-1">
                <CheckCircle2 size={10} className="text-[var(--income)]" /> {(value.sizeBytes / 1024).toFixed(1)} KB
              </div>
            </div>
          </div>
          {onClear && (
            <button type="button" onClick={onClear} className="icon-btn !w-6 !h-6">
              <X size={12} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
