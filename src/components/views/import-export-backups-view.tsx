"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, FileSpreadsheet, FileText, Scale, ShieldCheck, Terminal, Upload } from "lucide-react";
import * as XLSX from "xlsx";
import type { AiContextSummary, AnalyzedImportResult, AnalyzedImportRow } from "@/lib/ai/finance-assistant";
import { EmptyState, fmtDate, PageHeading, StatusPill } from "@/components/ui/primitives";
import type {
  Account,
  BackupSnapshotRecord,
  FinanceProfile,
  ImportBatchSummary,
  ReconciliationSessionSummary,
  Transaction,
} from "@/lib/finance/types";

export function ImportExportBackupsView({
  mode = "all",
  accounts,
  profiles,
  existingTransactions = [],
  aiContext,
  importBatches,
  backups,
  reconciliationSessions,
  embedded = false,
  pendingAiImportFile = null,
  onClearPendingAiImportFile,
  onOpenAiCommand,
  onOpenImport,
  onCommitAiImport,
  onRollbackBatch,
  onExportCsv,
  onExportExcel,
  onExportPdf,
  onExportJsonBackup,
  onRestoreJsonBackup,
  onStartReconcile,
}: {
  mode?: "all" | "import_export" | "backup_restore";
  accounts: Account[];
  profiles?: FinanceProfile[];
  existingTransactions?: Transaction[];
  aiContext?: AiContextSummary;
  importBatches: ImportBatchSummary[];
  backups: BackupSnapshotRecord[];
  reconciliationSessions: ReconciliationSessionSummary[];
  embedded?: boolean;
  pendingAiImportFile?: File | null;
  onClearPendingAiImportFile?: () => void;
  onOpenAiCommand?: () => void;
  onOpenImport: () => void;
  onCommitAiImport?: (fileName: string, rows: AnalyzedImportRow[]) => Promise<void>;
  onRollbackBatch: (batchId: string) => void;
  onExportCsv: () => void;
  onExportExcel: () => void;
  onExportPdf: () => void;
  onExportJsonBackup: () => void;
  onRestoreJsonBackup: (file: File) => void;
  onStartReconcile: () => void;
}) {
  const backupFileRef = useRef<HTMLInputElement>(null);
  const aiImportFileRef = useRef<HTMLInputElement>(null);

  const [consentAccepted, setConsentAccepted] = useState(true);
  const [aiFileName, setAiFileName] = useState("");
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<AnalyzedImportResult | null>(null);
  const [editableRows, setEditableRows] = useState<AnalyzedImportRow[]>([]);
  const [commitResult, setCommitResult] = useState<{ imported: number; skipped: number } | null>(null);

  const showImportExport = mode === "all" || mode === "import_export";
  const showBackups = mode === "all" || mode === "backup_restore";

  const handleAiFileSelected = async (file: File) => {
    setAiError(null);
    setCommitResult(null);
    setAiFileName(file.name);
    if (!consentAccepted) {
      setAiError("Please confirm file-processing consent before analyzing uploaded statements.");
      return;
    }

    setAiAnalyzing(true);
    try {
      let rawText = "";
      if (file.name.toLowerCase().endsWith(".xlsx") || file.name.toLowerCase().endsWith(".xls")) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf);
        rawText = XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
      } else {
        rawText = await file.text();
      }

      const fallbackCtx: AiContextSummary = aiContext ?? {
        profiles: (profiles ?? []).map((p) => ({ id: p.id, name: p.name, type: p.type, baseCurrency: p.baseCurrency })),
        accounts: accounts.map((a) => ({ id: a.id, profileId: a.profileId, name: a.name, type: String(a.type), currency: a.currency })),
        categories: [],
        people: [],
      };

      const res = await fetch("/api/ai/import-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consentAccepted,
          fileName: file.name,
          rawText,
          existingFingerprints: existingTransactions.slice(0, 1000).map((t) => ({
            amount: t.amount,
            date: t.occurredAt,
            description: t.description,
          })),
          context: fallbackCtx,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not analyze file.");
      setAiAnalysis(json.analysis);
      setEditableRows(json.analysis.rows ?? []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to inspect file.");
    } finally {
      setAiAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!pendingAiImportFile) return;
    void handleAiFileSelected(pendingAiImportFile);
    onClearPendingAiImportFile?.();
  }, [pendingAiImportFile]);

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeading
          title={mode === "backup_restore" ? "Backup & Restore" : mode === "import_export" ? "Import & Export" : "Import, Export & Backups"}
          subtitle={
            mode === "backup_restore"
              ? "Full-fidelity JSON archive export/restore, snapshot verification, and account statement reconciliation."
              : "AI-assisted CSV / Excel / Wallet import with categorization, duplicate detection, editable preview, batch rollback, and exports."
          }
        />
      )}

      {showImportExport && (
        <>
          {/* AI CSV / Excel Import Assistant Section */}
          <section className="card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <FileSpreadsheet size={16} className="text-[var(--income)]" />
                  <h2 className="font-semibold text-[var(--ink)]">Smart Statement Import</h2>
                  <StatusPill label="Preview Before Commit" tone="brand" />
                </div>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Upload CSV, XLS, XLSX, or Wallet by BudgetBakers exports. Inspects delimiters & columns, suggests categories, detects duplicates & transfers, and opens an editable review table.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {onOpenAiCommand && (
                  <button type="button" className="secondary-btn !text-xs" onClick={onOpenAiCommand}>
                    <Terminal size={13} /> AI Task (Ctrl+K)
                  </button>
                )}
                <button className="secondary-btn !text-xs" onClick={onOpenImport}>
                  <Upload size={13} /> Manual Column Mapper
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[var(--surface-elevated)] p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  {aiFileName ? `Selected file: ${aiFileName}` : "Drop or choose CSV, XLS, XLSX, or Wallet export"}
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                  />
                  I consent to local/server-side structure analysis of this statement (raw files are not permanently stored).
                </label>
              </div>
              <button
                type="button"
                className="primary-btn"
                disabled={aiAnalyzing}
                onClick={() => aiImportFileRef.current?.click()}
              >
                <Upload size={15} /> {aiAnalyzing ? "Inspecting..." : "Upload & Analyze File"}
              </button>
              <input
                ref={aiImportFileRef}
                type="file"
                accept=".csv,.xls,.xlsx,.ofx,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleAiFileSelected(f);
                  e.currentTarget.value = "";
                }}
              />
            </div>

            {aiError && (
              <div className="rounded-lg bg-rose-500/150/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{aiError}</div>
            )}

            {commitResult && (
              <div className="rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] px-4 py-3 text-xs text-[#166534]">
                Import committed: <strong>{commitResult.imported}</strong> record(s) imported cleanly · <strong>{commitResult.skipped}</strong> row(s) skipped/unselected. You can roll back this batch below anytime.
              </div>
            )}

            {aiAnalysis && editableRows.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#DCFCE7] border border-[#BBF7D0] rounded-lg px-3.5 py-2.5 text-[#166534]">
                  <div className="flex flex-wrap gap-4">
                    <span>Format: <strong>{aiAnalysis.fileType}</strong> (delimiter <code>{aiAnalysis.delimiter}</code>)</span>
                    <span>Ready: <strong>{editableRows.filter((r) => r.selected).length}</strong> / {editableRows.length}</span>
                    <span>Duplicates: <strong>{aiAnalysis.summary.duplicateCount}</strong></span>
                    <span>Transfer Candidates: <strong>{aiAnalysis.summary.transferCount}</strong></span>
                    <span>Low Confidence: <strong>{aiAnalysis.summary.lowConfidenceCount}</strong></span>
                  </div>
                  {onCommitAiImport && (
                    <button
                      type="button"
                      className="primary-btn !py-1.5 !px-3 !text-xs"
                      onClick={async () => {
                        const approved = editableRows.filter((r) => r.selected);
                        await onCommitAiImport(aiFileName || "statement.csv", approved);
                        setCommitResult({ imported: approved.length, skipped: editableRows.length - approved.length });
                        setAiAnalysis(null);
                        setEditableRows([]);
                      }}
                    >
                      <Check size={13} /> Confirm & Import {editableRows.filter((r) => r.selected).length} Row(s)
                    </button>
                  )}
                </div>

                <div className="max-h-96 overflow-auto border border-[var(--line)] rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--surface-elevated)] text-[var(--ink-muted)] sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Approve</th>
                        <th className="p-2 text-left">Description</th>
                        <th className="p-2 text-left">Type</th>
                        <th className="p-2 text-left">Category</th>
                        <th className="p-2 text-left">Account</th>
                        <th className="p-2 text-left">Date</th>
                        <th className="p-2 text-right">Amount</th>
                        <th className="p-2 text-left">Confidence & Warnings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E1E5EA] bg-[var(--surface)]">
                      {editableRows.map((row, idx) => (
                        <tr key={row.rowIndex} className={row.isDuplicate ? "bg-rose-500/15/40" : ""}>
                          <td className="p-2">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={() =>
                                setEditableRows((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, selected: !x.selected } : x)),
                                )
                              }
                            />
                          </td>
                          <td className="p-2 font-medium text-[var(--ink)] max-w-[200px] truncate" title={row.originalDescription}>
                            {row.originalDescription}
                          </td>
                          <td className="p-2">
                            <select
                              className="field !py-1 !px-1.5 !text-xs"
                              value={row.suggestedType}
                              onChange={(e) =>
                                setEditableRows((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, suggestedType: e.target.value as AnalyzedImportRow["suggestedType"] } : x,
                                  ),
                                )
                              }
                            >
                              <option value="expense">Expense</option>
                              <option value="income">Income</option>
                              <option value="transfer">Transfer</option>
                              <option value="refund">Refund</option>
                              <option value="debt_payment">Debt Payment</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              className="field !py-1 !px-2 !text-xs w-32"
                              value={row.suggestedCategory}
                              onChange={(e) =>
                                setEditableRows((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, suggestedCategory: e.target.value } : x)),
                                )
                              }
                            />
                          </td>
                          <td className="p-2 text-[var(--ink-muted)]">{row.accountName}</td>
                          <td className="p-2 text-[var(--ink-muted)] whitespace-nowrap">{row.date}</td>
                          <td className="p-2 text-right font-semibold tabular-nums whitespace-nowrap">
                            {row.currency} {row.amount}
                          </td>
                          <td className="p-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <StatusPill label={row.confidence} tone={row.confidence === "high" ? "brand" : row.confidence === "medium" ? "warn" : "danger"} />
                              {row.warnings.map((w, wi) => (
                                <span key={wi} className="text-[11px] text-[var(--ink-muted)]">{w}</span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* Exports & Import Batches */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="card p-5 space-y-4">
              <h2 className="font-semibold text-[var(--ink)]">Exports</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Download clean spreadsheets or formatted financial summaries across the active profile filter.
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="secondary-btn" onClick={onExportCsv}><Download size={14} /> Export CSV</button>
                <button className="secondary-btn" onClick={onExportExcel}><FileSpreadsheet size={14} /> Export Excel (.xlsx)</button>
                <button className="secondary-btn" onClick={onExportPdf}><FileText size={14} /> Export PDF Report</button>
              </div>
            </section>

            <section className="card p-5 space-y-3">
              <h2 className="font-semibold text-[var(--ink)]">Import Batch History & Rollback</h2>
              {importBatches.length > 0 ? (
                <div className="space-y-2">
                  {importBatches.slice(0, 6).map((b) => (
                    <div key={b.id} className="flex items-center justify-between text-xs bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-2.5">
                      <div>
                        <div className="font-semibold text-[var(--ink)]">{b.fileName}</div>
                        <div className="text-[var(--ink-muted)]">
                          {b.sourceFormat} · {b.importedRows} imported · {b.skippedRows} skipped · {fmtDate(b.createdAt)}
                        </div>
                      </div>
                      {b.rolledBackAt ? (
                        <StatusPill label="Rolled back" tone="neutral" />
                      ) : (
                        <button
                          className="secondary-btn !py-1 !px-2.5 !text-xs text-[#FDA4AF]"
                          onClick={() => onRollbackBatch(b.id)}
                        >
                          Rollback
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState text="No import batches recorded yet." />
              )}
            </section>
          </div>
        </>
      )}

      {showBackups && (
        <>
          <section className="card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-[var(--ink)]">Full-Fidelity JSON Backups & Restore</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Exports and validates complete owner archives containing financial profiles, accounts, categories, transactions, transfers, people, debts, loans, fixed deposits, templates, rules, and goals.
                </p>
              </div>
              <ShieldCheck size={18} className="text-[var(--income)] shrink-0" />
            </div>

            <div className="flex flex-wrap gap-2">
              <button className="primary-btn" onClick={onExportJsonBackup}>
                <Download size={14} /> Download Full JSON Backup
              </button>
              <button className="secondary-btn" onClick={() => backupFileRef.current?.click()}>
                <Upload size={14} /> Restore JSON Backup
              </button>
              <input
                ref={backupFileRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onRestoreJsonBackup(f);
                  e.currentTarget.value = "";
                }}
              />
            </div>

            {backups.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <div className="text-xs font-semibold text-[var(--ink-muted)]">Backup snapshot history</div>
                {backups.slice(0, 5).map((b) => (
                  <div key={b.id} className="flex justify-between text-xs text-[var(--ink)] bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg px-2.5 py-2">
                    <span>
                      {b.label} <span className="text-[var(--ink-muted)]">(v{b.version} · {b.recordCount} records)</span>
                    </span>
                    <span className="text-[var(--ink-muted)]">{fmtDate(b.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-[var(--ink)]">Account Statement Reconciliation</h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Verify computed ledger balances against bank statement closing balances.
                </p>
              </div>
              <button className="secondary-btn" onClick={onStartReconcile}>
                <Scale size={14} /> Reconcile account
              </button>
            </div>

            {reconciliationSessions.length ? (
              <div className="space-y-2">
                {reconciliationSessions.slice(0, 8).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[var(--surface-elevated)] border border-[var(--line)] rounded-lg p-3">
                    <div>
                      <span className="font-semibold text-[var(--ink)]">
                        {accounts.find((a) => a.id === r.accountId)?.name ?? "Account"}
                      </span>
                      <span className="text-[var(--ink-muted)] ml-2">{fmtDate(r.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span>Statement: {r.statementClosingBalance}</span>
                      <span>Ledger: {r.ledgerBalance}</span>
                      <StatusPill
                        label={r.status === "balanced" ? "Balanced" : `Diff ${r.difference}`}
                        tone={r.status === "balanced" ? "brand" : "warn"}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState text="No reconciliation checks recorded yet." />
            )}
          </section>
        </>
      )}
    </div>
  );
}
