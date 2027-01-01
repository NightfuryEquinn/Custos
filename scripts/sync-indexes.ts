/**
 * Sync Mongo indexes for the current schema, and fill in defaults old rows lack.
 *
 * Wired into the Vercel build command (see vercel.json) so index setup runs
 * once per deploy instead of inside connectDb() on every cold serverless
 * isolate — see the doc comment on ensureIndexes for why that mattered.
 *
 * Usage:
 *   bun scripts/sync-indexes.ts
 *
 * Requires MONGODB_URI (and optional MONGODB_DB) from the environment.
 */

import { backfillDefaults, ensureIndexes } from "../src/db/indexes";
import { fail, withDb } from "./lib/mongo";

withDb(async (db, dbName) => {
  await ensureIndexes(db);
  await backfillDefaults(db);
  console.log(`Indexes synced. database=${dbName}`);
}).catch(fail);
