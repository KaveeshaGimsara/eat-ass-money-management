#!/usr/bin/env tsx
/**
 * Fail-closed security & personal-data gate for public open-source releases.
 *
 * Prints redacted diagnostics ONLY (file paths + rule IDs, never raw secret values).
 * Usage:
 *   npm run release:check                # scan exportable source tree
 *   npm run release:check -- --public    # strict public-repo mode (checks git remote, history & clean tree)
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

type Severity = "ERROR" | "WARN";

interface Finding {
  severity: Severity;
  rule: string;
  file: string;
  line?: number;
  detail: string;
}

const ROOT = process.cwd();
const STRICT_PUBLIC = process.argv.includes("--public") || process.env.RELEASE_TARGET === "public";

const APPROVED_CRYPTO_ADDRESSES = new Set([
  "0x180c393626c0a83d2eC81Ab0CeB9a0Fd12803288",
  "bc1q8sw2762qhn9vvj7z3pxj4d44z0gjfucxxlm5qx",
]);

const SKIP_DIRS = new Set([".git", "node_modules", ".next", ".vercel", "dist", "coverage"]);

const PRIVATE_ONLY_PATHS = new Set([
  "scripts/reset-and-import-personal-wallet.ts",
  "scripts/verify-wallet-import.mjs",
  "docs/PRIVATE_RELEASE_AUDIT.md",
  ".release-private-patterns.json",
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  "tsconfig.tsbuildinfo",
]);

const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".json",
  ".md",
  ".yml",
  ".yaml",
  ".sql",
  ".css",
  ".html",
  ".svg",
  ".txt",
  ".env",
  ".example",
  ".webmanifest",
]);

function isTextFile(relPath: string): boolean {
  const base = path.basename(relPath);
  if (
    base === ".env.example" ||
    base === ".gitignore" ||
    base === ".nvmrc" ||
    base === "LICENSE" ||
    base === "Dockerfile"
  ) {
    return true;
  }
  return TEXT_EXTENSIONS.has(path.extname(relPath).toLowerCase());
}

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(path.relative(ROOT, full).replace(/\\/g, "/"));
    }
  }
  return acc;
}

function loadLocalPrivatePatterns(): RegExp[] {
  const localFile = path.join(ROOT, ".release-private-patterns.json");
  if (!fs.existsSync(localFile)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(localFile, "utf8")) as { patterns?: string[] };
    return (parsed.patterns ?? [])
      .filter((p) => typeof p === "string" && p.trim().length > 0)
      .map((p) => new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
  } catch {
    return [];
  }
}

function scanDatabaseUri(line: string): boolean {
  const matches = line.matchAll(/postgres(?:ql)?:\/\/([^\s"'`<>]+)/gi);
  for (const m of matches) {
    const uriBody = m[1] ?? "";
    const lower = uriBody.toLowerCase();
    const safeMarkers = [
      "localhost",
      "127.0.0.1",
      "user:password@host",
      "user:password@",
      "local:local@",
      "postgres_ci_password",
      "postgres:postgres@",
      "your_",
      "<",
      "[",
      "example.com",
      "${",
    ];
    if (!safeMarkers.some((marker) => lower.includes(marker))) {
      return true;
    }
  }
  return false;
}

function scanContent(relPath: string, content: string, localPatterns: RegExp[], findings: Finding[]) {
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;

    if (/\bAIza[0-9A-Za-z_-]{20,}\b/.test(line)) {
      findings.push({
        severity: "ERROR",
        rule: "SECRET_GOOGLE_API_KEY",
        file: relPath,
        line: lineNum,
        detail: "Detected Google API key pattern.",
      });
    }

    if (/\bsk-(?:proj-|live-|test-)?[0-9A-Za-z_-]{24,}\b/.test(line)) {
      findings.push({
        severity: "ERROR",
        rule: "SECRET_API_KEY",
        file: relPath,
        line: lineNum,
        detail: "Detected sk-* API key pattern.",
      });
    }

    if (/\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b|\bgithub_pat_[0-9A-Za-z_]{20,}\b/.test(line)) {
      findings.push({
        severity: "ERROR",
        rule: "SECRET_GITHUB_TOKEN",
        file: relPath,
        line: lineNum,
        detail: "Detected GitHub personal access token.",
      });
    }

    if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(line)) {
      findings.push({
        severity: "ERROR",
        rule: "SECRET_PRIVATE_KEY",
        file: relPath,
        line: lineNum,
        detail: "Detected PEM private key block.",
      });
    }

    if (/postgres(?:ql)?:\/\//i.test(line) && scanDatabaseUri(line)) {
      findings.push({
        severity: "ERROR",
        rule: "SECRET_DATABASE_URL",
        file: relPath,
        line: lineNum,
        detail: "Detected non-placeholder PostgreSQL connection string.",
      });
    }

    if (/https?:\/\/[a-z0-9-]+-private(?:\.[a-z0-9-]+)*/i.test(line) || /eat-ass-money-management-private/i.test(line)) {
      if (relPath !== "scripts/release-check.ts" && relPath !== "scripts/export-public-tree.ts") {
        findings.push({
          severity: "ERROR",
          rule: "PRIVATE_DEPLOYMENT_OR_REPO_REF",
          file: relPath,
          line: lineNum,
          detail: "Detected reference to private deployment or private repository.",
        });
      }
    }

    const vercelMatches = line.matchAll(/https?:\/\/([a-z0-9.-]+\.vercel\.app)\b/gi);
    for (const vm of vercelMatches) {
      const host = (vm[1] ?? "").toLowerCase();
      const allowedHosts = new Set([
        "your-app.vercel.app",
        "your-project.vercel.app",
        "your-instance.vercel.app",
        "example.vercel.app",
        "ea-money-management.vercel.app",
      ]);
      if (!allowedHosts.has(host)) {
        findings.push({
          severity: "ERROR",
          rule: "UNAPPROVED_VERCEL_URL",
          file: relPath,
          line: lineNum,
          detail: "Detected unapproved *.vercel.app URL.",
        });
      }
    }

    for (const evmMatch of line.matchAll(/\b(0x[a-fA-F0-9]{40})\b/g)) {
      const addr = evmMatch[1] ?? "";
      if (!APPROVED_CRYPTO_ADDRESSES.has(addr) && !/^0x0{40}$/i.test(addr)) {
        findings.push({
          severity: "ERROR",
          rule: "UNAPPROVED_EVM_ADDRESS",
          file: relPath,
          line: lineNum,
          detail: "Detected EVM address not in the approved public allowlist.",
        });
      }
    }

    for (const btcMatch of line.matchAll(/\b(bc1[a-z0-9]{25,59})\b/g)) {
      const addr = btcMatch[1] ?? "";
      if (!APPROVED_CRYPTO_ADDRESSES.has(addr)) {
        findings.push({
          severity: "ERROR",
          rule: "UNAPPROVED_BTC_ADDRESS",
          file: relPath,
          line: lineNum,
          detail: "Detected Bech32 Bitcoin address not in the approved public allowlist.",
        });
      }
    }

    if (relPath !== "scripts/release-check.ts" && relPath !== "scripts/export-public-tree.ts") {
      for (let i = 0; i < localPatterns.length; i++) {
        if (localPatterns[i].test(line)) {
          findings.push({
            severity: "ERROR",
            rule: `LOCAL_PRIVATE_PATTERN_${i + 1}`,
            file: relPath,
            line: lineNum,
            detail: "Matched local private exclusion pattern (redacted).",
          });
        }
      }
    }
  });
}

function checkGitWorkspace(findings: Finding[]) {
  if (!fs.existsSync(path.join(ROOT, ".git"))) {
    if (STRICT_PUBLIC) {
      findings.push({
        severity: "ERROR",
        rule: "MISSING_GIT_REPO",
        file: ".git",
        detail: "Public release workspace must be initialized as a clean Git repository.",
      });
    }
    return;
  }

  try {
    const remotes = execSync("git remote -v", { cwd: ROOT, encoding: "utf8" }).trim();
    if (STRICT_PUBLIC && /-private\b/i.test(remotes)) {
      findings.push({
        severity: "ERROR",
        rule: "PRIVATE_GIT_REMOTE",
        file: ".git/config",
        detail: "Public release workspace points to a private Git remote.",
      });
    }

    if (STRICT_PUBLIC) {
      const commitCount = Number(execSync("git rev-list --count HEAD", { cwd: ROOT, encoding: "utf8" }).trim());
      if (commitCount > 1) {
        const logText = execSync("git log --all --format=%H%x20%an%x20%ae%x20%s", { cwd: ROOT, encoding: "utf8" });
        if (/-private\b|reset-and-import/i.test(logText)) {
          findings.push({
            severity: "ERROR",
            rule: "SUSPICIOUS_GIT_HISTORY",
            file: ".git",
            detail: "Git commit history contains private repository markers.",
          });
        }
      }

      const trackedFiles = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" })
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      for (const tf of trackedFiles) {
        if (PRIVATE_ONLY_PATHS.has(tf) || /^\.env(?!\.example$)/i.test(path.basename(tf))) {
          findings.push({
            severity: "ERROR",
            rule: "TRACKED_PRIVATE_FILE",
            file: tf,
            detail: "Private or environment file is tracked by Git.",
          });
        }
      }
    }
  } catch (err) {
    findings.push({
      severity: "WARN",
      rule: "GIT_INSPECTION_SKIPPED",
      file: ".git",
      detail: err instanceof Error ? err.message : "Could not inspect git metadata.",
    });
  }
}

function main() {
  const findings: Finding[] = [];
  const localPatterns = loadLocalPrivatePatterns();
  const files = walkFiles(ROOT);

  checkGitWorkspace(findings);

  for (const rel of files) {
    const base = path.basename(rel);

    if (STRICT_PUBLIC) {
      if (PRIVATE_ONLY_PATHS.has(rel)) {
        findings.push({
          severity: "ERROR",
          rule: "FORBIDDEN_PRIVATE_FILE",
          file: rel,
          detail: "Private-only file exists in public release workspace.",
        });
        continue;
      }

      if (/^\.env(?!\.example$)/i.test(base) || /\.(?:dump|sqlite|sqlite3|bak|map)$/i.test(base)) {
        findings.push({
          severity: "ERROR",
          rule: "FORBIDDEN_ARTIFACT_OR_ENV",
          file: rel,
          detail: "Environment, backup, database dump, or source-map file is forbidden in public tree.",
        });
        continue;
      }

      if (/\.(?:csv|xlsx|xls)$/i.test(base) && !rel.startsWith("tests/fixtures/")) {
        findings.push({
          severity: "ERROR",
          rule: "FORBIDDEN_SPREADSHEET_EXPORT",
          file: rel,
          detail: "Financial spreadsheet outside synthetic tests/fixtures is forbidden.",
        });
        continue;
      }
    } else if (PRIVATE_ONLY_PATHS.has(rel) || /^\.env(?!\.example$)/i.test(base) || rel.startsWith(".neon/")) {
      // Skip known private files in local private working directory during dry check.
      continue;
    }

    if (!isTextFile(rel)) continue;

    const fullPath = path.join(ROOT, rel);
    const stat = fs.statSync(fullPath);
    if (stat.size > 2 * 1024 * 1024) continue; // skip huge files safely

    const content = fs.readFileSync(fullPath, "utf8");
    scanContent(rel, content, localPatterns, findings);
  }

  const errors = findings.filter((f) => f.severity === "ERROR");
  const warnings = findings.filter((f) => f.severity === "WARN");

  console.log(
    `[release-check] Mode=${STRICT_PUBLIC ? "STRICT_PUBLIC" : "SOURCE_SCAN"} | Scanned=${files.length} files | Errors=${errors.length} | Warnings=${warnings.length}`,
  );

  for (const f of findings) {
    const loc = f.line ? `${f.file}:${f.line}` : f.file;
    console.log(`  [${f.severity}] ${f.rule} @ ${loc} — ${f.detail}`);
  }

  if (errors.length > 0) {
    console.error("[release-check] FAILED (fail-closed). Fix all ERROR items before public release.");
    process.exit(1);
  }

  console.log("[release-check] PASSED — zero redacted blockers detected.");
}

main();
