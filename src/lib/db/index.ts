import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
// Pooled-safe connection settings for Neon serverless environments (prepared statements disabled for PgBouncer).
// Higher pool max avoids queueing parallel Drizzle queries in GET /api/finance behind 2 slots.
const client = connectionString
  ? postgres(connectionString, {
      max: process.env.NODE_ENV === "production" ? 12 : 8,
      prepare: false,
      idle_timeout: 30,
      connect_timeout: 15,
    })
  : null;

export const db = client ? drizzle(client, { schema }) : null;
export const databaseConfigured = Boolean(connectionString);
