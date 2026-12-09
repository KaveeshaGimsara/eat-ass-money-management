#!/usr/bin/env tsx
/**
 * Builds a clean, allowlist-based public release workspace in ../eat-ass-money-management-public
 * (or custom path passed via `--out <path>`).
 *
 * Guarantees:
 * - Never copies `.git`, `.env*` (except `.env.example`), `node_modules`, `.next`, `.neon`,
 *   build caches, financial exports, or owner-specific wallet scripts.
 * - Preserves private repo untouched.
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function resolveOutDir(): string {
  const outFlag = process.argv.indexOf("--out");
  if (outFlag !== -1 && process.argv[outFlag + 1]) {
    return path.resolve(ROOT, process.argv[outFlag + 1]);
  }
  return path.resolve(ROOT, "..", "eat-ass-money-management-public");
}

const APPROVED_ROOT_FILES = new Set([
  ".env.example",
  ".gitignore",
  ".nvmrc",
  "AGENTS.md",
  "CHANGELOG.md",
  "CODE_OF_CONDUCT.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "README.md",
  "SECURITY.md",
  "SUPPORT.md",
  "drizzle.config.ts",
  "neon.ts",
  "next-env.d.ts",
  "next.config.ts",
  "package-lock.json",
  "package.json",
  "postcss.config.mjs",
  "tailwind.config.ts",
  "tsconfig.json",
]);

const APPROVED_ROOT_DIRS = new Set([
  ".github",
  "docs",
  "drizzle",
  "public",
  "scripts",
  "src",
  "tests",
]);

const EXCLUDED_REL_PATHS = new Set([
  "scripts/reset-and-import-personal-wallet.ts",
  "scripts/verify-wallet-import.mjs",
  "docs/PRIVATE_RELEASE_AUDIT.md",
  ".release-private-patterns.json",
  "tsconfig.tsbuildinfo",
]);

function copyRecursive(srcDir: string, dstDir: string, rootSrc: string): number {
  let count = 0;
  fs.mkdirSync(dstDir, { recursive: true });

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const relPath = path.relative(rootSrc, srcPath).replace(/\\/g, "/");

    if (EXCLUDED_REL_PATHS.has(relPath)) continue;
    if (/^\.env(?!\.example$)/i.test(entry.name)) continue;
    if (/\.(?:dump|sqlite|sqlite3|bak|map|tsbuildinfo)$/i.test(entry.name)) continue;

    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      count += copyRecursive(srcPath, dstPath, rootSrc);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      count += 1;
    }
  }
  return count;
}

function cleanTargetExceptGit(outDir: string) {
  if (!fs.existsSync(outDir)) return;
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    fs.rmSync(path.join(outDir, entry.name), { recursive: true, force: true });
  }
}

function main() {
  const outDir = resolveOutDir();
  if (path.resolve(outDir) === path.resolve(ROOT)) {
    throw new Error("Target public export directory must be distinct from the private source workspace.");
  }

  fs.mkdirSync(outDir, { recursive: true });
  cleanTargetExceptGit(outDir);

  let copiedFiles = 0;

  for (const file of APPROVED_ROOT_FILES) {
    const src = path.join(ROOT, file);
    if (!fs.existsSync(src)) {
      console.warn(`[export-public-tree] Optional root file missing, skipped: ${file}`);
      continue;
    }
    fs.copyFileSync(src, path.join(outDir, file));
    copiedFiles += 1;
  }

  for (const dir of APPROVED_ROOT_DIRS) {
    const src = path.join(ROOT, dir);
    if (!fs.existsSync(src)) continue;
    copiedFiles += copyRecursive(src, path.join(outDir, dir), ROOT);
  }

  console.log(`[export-public-tree] Copied ${copiedFiles} approved files into ${outDir}`);
}

main();
