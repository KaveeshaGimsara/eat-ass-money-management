import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function collectFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

test("13. No user/member/role/admin/invite/workspace/SaaS concepts remain in src/ or drizzle/", () => {
  const srcFiles = collectFiles(join(process.cwd(), "src"), [".ts", ".tsx"]);
  const migrationFiles = collectFiles(join(process.cwd(), "drizzle"), [".sql"]);

  const forbiddenPatterns = [
    /workspace_members/i,
    /workspaceMembers/,
    /member_role/i,
    /memberRole/,
    /workspace_invites/i,
    /shared_expenses/i,
    /signUp\.email/,
    /Create an account/i,
    /Super-?admin/i,
    /Admin panel/i,
    /SaaS billing/i,
  ];

  for (const file of [...srcFiles, ...migrationFiles]) {
    const content = readFileSync(file, "utf8");
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden multi-user/workspace pattern ${pattern} found in ${file}`,
      );
    }
  }
});
