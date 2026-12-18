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
let connection: ReturnType<typeof connectDb> | undefined;
export function getDb() {
  connection ??= connectDb();
  return connection.db;
}
