"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowRight, Bot, Check, Pencil, Paperclip, Terminal, X } from "lucide-react";
import type {
  AiCommandResponse,
  AiContextSummary,
  AiConversationTurn,
  AiSuggestedTemplateMatch,
  ProposedAiAction,
} from "@/lib/ai/finance-assistant";
import { ModalShell, StatusPill } from "@/components/ui/primitives";

const RECENT_COMMANDS_KEY = "ea_ai_recent_commands";

const SUGGESTED_CHIPS = [
  { label: "Summarize finances", prompt: "Summarize my net worth, income, and top spending." },
  { label: "Biggest expenses", prompt: "Show my biggest expenses this month." },
  { label: "Account balances", prompt: "Show my current account balances." },
  { label: "Add an expense", prompt: "Add 2500 LKR for groceries today from my Cash account." },
  { label: "Record income", prompt: "Record 45000 LKR salary as income in Personal." },
  { label: "Create a transfer", prompt: "Transfer 10000 from PB to Cash." },
  { label: "Edit last transaction", prompt: "Edit the last transaction amount to 500 LKR" },
  { label: "Delete a record", prompt: "Delete the last transaction" },
  { label: "Add category / label", prompt: "Add a new category called Software Subscriptions." },
  { label: "Import CSV / Excel / OFX", prompt: "__IMPORT_CSV__" },
];

type AssistantHistoryEntry = {
  id: string;
  question: string;
  answer: string;
  provider: string;
  model?: string;
  navigateFilter?: AiCommandResponse["navigateFilter"];
};

function formatProviderLabel(provider: string, model?: string): string {
  if (provider === "gemini") return model ? `Gemini (${model})` : "Gemini Flash";
  if (provider === "openai") return "OpenAI";
  return "Local Parser";
}

export function AiCommandModal({
  initialPrompt = "",
  context,
  onClose,
  onConfirmProposal,
  onAttachImportFile,
  onApplyTemplateId,
  onNavigateModule,
  onNavigateWithFilter,
}: {
  initialPrompt?: string;
  context: AiContextSummary;
  onClose: () => void;
  onConfirmProposal: (proposal: ProposedAiAction) => Promise<string | void>;
  onAttachImportFile: (file: File) => void;
  onApplyTemplateId?: (templateId: string) => void;
  onNavigateModule: (navKey: string) => void;
  onNavigateWithFilter?: (navKey: string, query?: string, category?: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState(initialPrompt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<ProposedAiAction | null>(null);
  const [editingPreview, setEditingPreview] = useState(false);
  const [executedIds, setExecutedIds] = useState<string[]>([]);
  const [recentCommands, setRecentCommands] = useState<string[]>([]);
  const [provider, setProvider] = useState<string>("local-parser");
  const [modelName, setModelName] = useState<string | undefined>(undefined);
  const [answers, setAnswers] = useState<AssistantHistoryEntry[]>([]);
  const [history, setHistory] = useState<AiConversationTurn[]>([]);
  const [matchingTemplates, setMatchingTemplates] = useState<AiSuggestedTemplateMatch[]>([]);
  const [suggestedPattern, setSuggestedPattern] = useState<AiCommandResponse["suggestedTemplatePattern"] | null>(null);
  const [savedNotice, setSavedNotice] = useState<{ message: string; nav: string } | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(RECENT_COMMANDS_KEY);
      if (saved) setRecentCommands(JSON.parse(saved) as string[]);
    } catch {
      // ignore localStorage read issues
    }
  }, []);

  const recordRecentCommand = (cmd: string) => {
    setRecentCommands((prev) => {
      const next = [cmd, ...prev.filter((x) => x !== cmd)].slice(0, 5);
      try {
        window.localStorage.setItem(RECENT_COMMANDS_KEY, JSON.stringify(next));
      } catch {
        // ignore localStorage write issues
      }
      return next;
    });
  };

  const runCommand = async (text: string, resolvedAccountId?: string, resolvedTargetId?: string) => {
    const clean = text.trim();
    if (!clean) return;
    if (clean === "__IMPORT_CSV__") {
      onClose();
      onNavigateModule("import_export");
      return;
    }
    recordRecentCommand(clean);
    setBusy(true);
    setError(null);
    setSavedNotice(null);
    setEditingPreview(false);
    try {
      const res = await fetch("/api/ai/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: clean,
          resolvedAccountId,
          resolvedTargetId: resolvedTargetId ?? resolvedAccountId,
          consentAccepted: true,
          history: history.slice(-6),
          context,
        }),
      });
      const json = (await res.json()) as AiCommandResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not analyze instruction.");
      const usedProvider = json.provider || "local-parser";
      setProvider(usedProvider);
      setModelName(json.model);
      setMatchingTemplates(json.matchingTemplates ?? []);
      setSuggestedPattern(json.suggestedTemplatePattern ?? null);

      if (json.kind === "answer" && typeof json.answer === "string") {
        setProposal(null);
        setHistory((prev) =>
          [
            ...prev,
            { role: "user" as const, content: clean },
            { role: "assistant" as const, content: json.answer! },
          ].slice(-8),
        );
        setAnswers((prev) => [
          {
            id: `${Date.now()}`,
            question: clean,
            answer: json.answer!,
            provider: usedProvider,
            model: json.model,
            navigateFilter: json.navigateFilter,
          },
          ...prev.slice(0, 4),
        ]);
        setInput("");
      } else if (json.proposal) {
        setHistory((prev) =>
          [
            ...prev,
            { role: "user" as const, content: clean },
            { role: "assistant" as const, content: `Previewed ${json.proposal!.destination}: ${json.proposal!.summary}` },
          ].slice(-8),
        );
        setProposal(json.proposal);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI command failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runCommand(input);
  };

  const handleConfirm = async () => {
    if (!proposal || proposal.isDestructiveBlocked || proposal.needsClarification) return;
    if (proposal.actionId && executedIds.includes(proposal.actionId)) {
      setError("This confirmed action was already executed.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const msg = await onConfirmProposal(proposal);
      if (proposal.actionId) {
        setExecutedIds((prev) => [...prev, proposal.actionId!]);
      }
      setSavedNotice({
        message: typeof msg === "string" && msg ? msg : "Saved cleanly after your confirmation.",
        nav: proposal.targetModuleNav,
      });
      setProposal(null);
      setEditingPreview(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save record.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="AI Finance Command & Chat"
      subtitle="Ask questions or Add, Edit, and Delete transactions, accounts, categories, loans, budgets, warranties, and labels (Ctrl+K)."
      onClose={onClose}
      wide
    >
      <div className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <label htmlFor="ai-command-input" className="sr-only">Command or financial question</label>
              <Terminal size={15} className="absolute left-3 top-3 text-[var(--brand)]" />
              <input
                id="ai-command-input"
                aria-label="Command or financial question"
                autoFocus
                className="field !pl-9 !py-2.5 text-sm"
                placeholder="Describe a financial task..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="secondary-btn"
              title="Attach CSV / Excel / OFX statement"
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip size={15} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xls,.xlsx,.ofx,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  onAttachImportFile(f);
                  onClose();
                }
              }}
            />
            <button type="submit" className="primary-btn" disabled={busy || !input.trim()}>
              {busy ? "Thinking..." : "Ask / Preview"}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_CHIPS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => {
                  if (c.prompt === "__IMPORT_CSV__") {
                    onClose();
                    onNavigateModule("import_export");
                    return;
                  }
                  setInput(c.prompt);
                  void runCommand(c.prompt);
                }}
                className="rounded-lg bg-[var(--surface-elevated)] border border-[var(--line)] hover:border-[#08090B] hover:bg-[#E5EAF0] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition-colors"
              >
                {c.label}
              </button>
            ))}
          </div>

          {recentCommands.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
              <span>Recent:</span>
              {recentCommands.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => {
                    setInput(cmd);
                    void runCommand(cmd);
                  }}
                  className="rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] hover:border-[var(--brand)] px-2.5 py-0.5 text-[var(--ink)] truncate max-w-[220px]"
                >
                  {cmd}
                </button>
              ))}
            </div>
          )}
        </form>

        {error && (
          <div className="rounded-lg bg-[#FEE2E2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="rounded-xl bg-[#08090B] border border-[#272B32] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
            <span className="font-semibold">{savedNotice.message}</span>
            <button
              type="button"
              className="primary-btn !py-1 !px-3 !text-xs"
              onClick={() => {
                onNavigateModule(savedNotice.nav);
                onClose();
              }}
            >
              View in {savedNotice.nav.replace("_", " ")} <ArrowRight size={12} />
            </button>
          </div>
        )}

        {proposal && (
          <div className="card p-4 bg-[var(--surface-elevated)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill label={proposal.destination.replaceAll("_", " ")} tone="brand" />
                <StatusPill label={`Confidence: ${proposal.confidence}`} tone={proposal.confidence === "high" ? "brand" : "warn"} />
                <span className="text-[11px] text-[var(--ink-muted)]">Engine: {formatProviderLabel(provider, modelName)}</span>
              </div>
              <button type="button" onClick={() => setProposal(null)} className="icon-btn !w-6 !h-6">
                <X size={13} />
              </button>
            </div>

            <div className="font-semibold text-sm text-[var(--ink)]">{proposal.summary}</div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3">
              {proposal.fields.targetLabel && (
                <div><span className="text-[var(--ink-muted)]">Target:</span> <strong>{proposal.fields.targetLabel}</strong></div>
              )}
              {proposal.fields.newName && (
                <div><span className="text-[var(--ink-muted)]">New Name:</span> <strong>{proposal.fields.newName}</strong></div>
              )}
              {proposal.fields.amount != null && (
                <div><span className="text-[var(--ink-muted)]">Amount:</span> <strong>{proposal.fields.currency ?? "LKR"} {proposal.fields.amount}</strong></div>
              )}
              {proposal.fields.profileName && (
                <div><span className="text-[var(--ink-muted)]">Profile:</span> <strong>{proposal.fields.profileName}</strong></div>
              )}
              {proposal.fields.accountName && (
                <div><span className="text-[var(--ink-muted)]">Account:</span> <strong>{proposal.fields.accountName}</strong></div>
              )}
              {proposal.fields.destinationAccountName && (
                <div><span className="text-[var(--ink-muted)]">To Account:</span> <strong>{proposal.fields.destinationAccountName}</strong></div>
              )}
              {proposal.fields.categoryName && (
                <div><span className="text-[var(--ink-muted)]">Category:</span> <strong>{proposal.fields.categoryName}</strong></div>
              )}
              {proposal.fields.personName && (
                <div><span className="text-[var(--ink-muted)]">Person:</span> <strong>{proposal.fields.personName}</strong></div>
              )}
              {proposal.fields.productName && (
                <div><span className="text-[var(--ink-muted)]">Product:</span> <strong>{proposal.fields.productName}</strong></div>
              )}
              {proposal.fields.warrantyMonths != null && (
                <div><span className="text-[var(--ink-muted)]">Warranty:</span> <strong>{proposal.fields.warrantyMonths} months</strong></div>
              )}
              {proposal.fields.labelName && (
                <div><span className="text-[var(--ink-muted)]">Label:</span> <strong>{proposal.fields.labelName}</strong></div>
              )}
              {proposal.fields.annualInterestRate != null && (
                <div><span className="text-[var(--ink-muted)]">Rate:</span> <strong>{proposal.fields.annualInterestRate}% p.a.</strong></div>
              )}
              {proposal.fields.date && (
                <div><span className="text-[var(--ink-muted)]">Date:</span> <strong>{proposal.fields.date}</strong></div>
              )}
            </div>

            {editingPreview && !proposal.isDestructiveBlocked && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-[var(--surface-subtle)] border border-[var(--line)] rounded-xl p-3">
                <div>
                  <label htmlFor="ai-edit-amount" className="block text-[11px] text-[var(--ink-muted)] mb-1">Amount</label>
                  <input
                    id="ai-edit-amount"
                    type="number"
                    step="0.01"
                    className="field !py-1.5 !text-xs tabular-nums"
                    value={proposal.fields.amount ?? ""}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        fields: { ...proposal.fields, amount: e.target.value ? Number(e.target.value) : undefined },
                      })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="ai-edit-date" className="block text-[11px] text-[var(--ink-muted)] mb-1">Date</label>
                  <input
                    id="ai-edit-date"
                    type="date"
                    className="field !py-1.5 !text-xs"
                    value={proposal.fields.date ?? ""}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        fields: { ...proposal.fields, date: e.target.value },
                      })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="ai-edit-profile" className="block text-[11px] text-[var(--ink-muted)] mb-1">Financial Profile</label>
                  <select
                    id="ai-edit-profile"
                    className="field !py-1.5 !text-xs"
                    value={proposal.fields.profileId ?? ""}
                    onChange={(e) => {
                      const p = context.profiles.find((x) => x.id === e.target.value);
                      setProposal({
                        ...proposal,
                        fields: { ...proposal.fields, profileId: p?.id, profileName: p?.name },
                      });
                    }}
                  >
                    {context.profiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ai-edit-account" className="block text-[11px] text-[var(--ink-muted)] mb-1">Account</label>
                  <select
                    id="ai-edit-account"
                    className="field !py-1.5 !text-xs"
                    value={proposal.fields.accountId ?? ""}
                    onChange={(e) => {
                      const a = context.accounts.find((x) => x.id === e.target.value);
                      setProposal({
                        ...proposal,
                        fields: { ...proposal.fields, accountId: a?.id, accountName: a?.name, currency: a?.currency ?? proposal.fields.currency },
                      });
                    }}
                  >
                    {context.accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ai-edit-category" className="block text-[11px] text-[var(--ink-muted)] mb-1">Category</label>
                  <input
                    id="ai-edit-category"
                    className="field !py-1.5 !text-xs"
                    value={proposal.fields.categoryName ?? ""}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        fields: { ...proposal.fields, categoryName: e.target.value },
                      })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="ai-edit-desc" className="block text-[11px] text-[var(--ink-muted)] mb-1">Description</label>
                  <input
                    id="ai-edit-desc"
                    className="field !py-1.5 !text-xs"
                    value={proposal.fields.description ?? ""}
                    onChange={(e) =>
                      setProposal({
                        ...proposal,
                        fields: { ...proposal.fields, description: e.target.value },
                      })
                    }
                  />
                </div>
                {proposal.destination.endsWith("_update") && (
                  <div className="sm:col-span-2">
                    <label htmlFor="ai-edit-newname" className="block text-[11px] text-[var(--ink-muted)] mb-1">New Name / Renamed Value</label>
                    <input
                      id="ai-edit-newname"
                      className="field !py-1.5 !text-xs"
                      value={proposal.fields.newName ?? ""}
                      onChange={(e) =>
                        setProposal({
                          ...proposal,
                          fields: { ...proposal.fields, newName: e.target.value },
                        })
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {(matchingTemplates.length > 0 || suggestedPattern) && (
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] p-2.5 flex flex-wrap items-center gap-2 text-xs">
                {matchingTemplates.length > 0 && onApplyTemplateId && (
                  <>
                    <span className="text-[var(--ink-muted)] font-medium">Quick Templates:</span>
                    {matchingTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        className="secondary-btn !py-1 !px-2 !text-[11px]"
                        onClick={() => {
                          onApplyTemplateId(tpl.id);
                          onClose();
                        }}
                      >
                        Use {tpl.name} ({tpl.amount ?? "Custom"})
                      </button>
                    ))}
                  </>
                )}
                {suggestedPattern && (
                  <button
                    type="button"
                    className="secondary-btn !py-1 !px-2 !text-[11px]"
                    onClick={() =>
                      void runCommand(
                        `Create a quick template named "${suggestedPattern.name}" for ${suggestedPattern.amount} ${suggestedPattern.categoryName}`,
                      )
                    }
                  >
                    + Save "{suggestedPattern.name}" as Quick Template ({suggestedPattern.occurrences}x pattern)
                  </button>
                )}
              </div>
            )}

            {proposal.needsClarification && (
              <div className="rounded-lg bg-[#2C2214] border border-[#664D1E] p-3 space-y-2 text-xs">
                <div className="font-semibold text-[#FDE68A]">{proposal.clarificationQuestion}</div>
                {proposal.clarificationOptions && (
                  <div className="flex flex-wrap gap-1.5">
                    {proposal.clarificationOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="secondary-btn !py-1 !px-2.5 !text-xs"
                        onClick={() => void runCommand(input, opt.id, opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {proposal.missingFields.length > 0 && !proposal.isDestructiveBlocked && (
              <div className="text-xs text-[#FBBF24]">
                Missing / optional details to review: <strong>{proposal.missingFields.join(", ")}</strong>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              {!proposal.isDestructiveBlocked && (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setEditingPreview((v) => !v)}
                >
                  <Pencil size={13} /> {editingPreview ? "Hide Editor" : "Edit Details"}
                </button>
              )}
              <button type="button" className="secondary-btn" onClick={() => setProposal(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary-btn"
                disabled={busy || proposal.needsClarification || Boolean(proposal.isDestructiveBlocked)}
                onClick={() => void handleConfirm()}
              >
                <Check size={14} />{" "}
                {proposal.destination.endsWith("_delete")
                  ? "Confirm & Delete"
                  : proposal.destination.endsWith("_update")
                    ? "Confirm & Update"
                    : "Confirm & Save"}
              </button>
            </div>
          </div>
        )}

        {answers.length > 0 && (
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-0.5">
            {answers.map((item) => (
              <div key={item.id} className="rounded-xl bg-[var(--surface-elevated)] border border-[var(--line)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                  <span className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
                    <Bot size={13} className="text-[var(--income)]" /> {item.question}
                  </span>
                  <span className="shrink-0">{formatProviderLabel(item.provider, item.model)}</span>
                </div>
                <div className="text-xs text-[var(--ink)] whitespace-pre-line leading-relaxed">
                  {item.answer}
                </div>
                {item.navigateFilter && (
                  <div className="pt-1">
                    <button
                      type="button"
                      className="secondary-btn !py-1 !px-2.5 !text-[11px]"
                      onClick={() => {
                        if (onNavigateWithFilter) {
                          onNavigateWithFilter(
                            item.navigateFilter!.nav,
                            item.navigateFilter!.query,
                            item.navigateFilter!.category,
                          );
                        } else {
                          onNavigateModule(item.navigateFilter!.nav);
                        }
                        onClose();
                      }}
                    >
                      {item.navigateFilter.label} <ArrowRight size={11} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
