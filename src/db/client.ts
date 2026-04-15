import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

declare global {
  var __copablePool: Pool | undefined;
}

const pool =
  global.__copablePool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
  });

if (process.env.NODE_ENV !== "production") {
  global.__copablePool = pool;
}

export const db = drizzle(pool, { schema });
