import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
export function connectDb() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_NOT_CONFIGURED");
  const sql = postgres(process.env.DATABASE_URL, {
    max: 5,
    connect_timeout: 5,
  });
  return { db: drizzle(sql), sql };
}
type DbConnection = ReturnType<typeof connectDb>;

const runtime = globalThis as typeof globalThis & {
  liveopsDbConnection?: DbConnection;
};

export function getDb() {
  runtime.liveopsDbConnection ??= connectDb();
  return runtime.liveopsDbConnection.db;
}
