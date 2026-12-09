export interface EnvValidationReport {
  readyForDatabaseMode: boolean;
  aiEnabled: boolean;
  setupTokenConfigured: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validates server-side runtime environment variables safely without logging
 * or returning any credential values.
 */
export function validateRuntimeEnv(): EnvValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const dbUrl = process.env.DATABASE_URL?.trim();
  const authSecret = process.env.BETTER_AUTH_SECRET?.trim();
  const ownerEmail = process.env.OWNER_EMAIL?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const setupToken = process.env.SETUP_TOKEN?.trim();

  if (!dbUrl) {
    errors.push("DATABASE_URL is not set.");
  }
  if (!authSecret) {
    errors.push("BETTER_AUTH_SECRET is not set.");
  } else if (authSecret.length < 32 || authSecret.includes("replace-with")) {
    errors.push("BETTER_AUTH_SECRET must be at least 32 random characters.");
  }
  if (!ownerEmail || ownerEmail === "owner@example.com") {
    warnings.push("OWNER_EMAIL is missing or set to the example placeholder.");
  }
  if (!geminiKey) {
    warnings.push("GEMINI_API_KEY is unset; Ass AI runs in deterministic local-parser mode.");
  }
  if (setupToken && setupToken.length < 24) {
    warnings.push("SETUP_TOKEN should be at least 24 random characters for strong protection.");
  }

  return {
    readyForDatabaseMode: errors.length === 0 && Boolean(ownerEmail),
    aiEnabled: Boolean(geminiKey),
    setupTokenConfigured: Boolean(setupToken && setupToken.length >= 16),
    errors,
    warnings,
  };
}
