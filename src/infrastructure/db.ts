import mysql from "mysql2/promise";
import type { Pool, PoolOptions } from "mysql2/promise";

function buildPoolConfig(): PoolOptions {
  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "ktdevelop_db",
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
    queueLimit: 0,
  };
}

let inner: Pool = mysql.createPool(buildPoolConfig());

export const dbPool: Pool = new Proxy({} as Pool, {
  get(_target, prop, receiver) {
    const value = Reflect.get(inner, prop, receiver) as unknown;
    if (typeof value === "function") {
      return value.bind(inner);
    }
    return value;
  },
});

export async function reconfigureDbPoolFromEnv(): Promise<void> {
  const previous = inner;
  inner = mysql.createPool(buildPoolConfig());
  try {
    await previous.end();
  } catch {
    // The previous pool may already be idle or closed.
  }
}

export async function pingDatabase(): Promise<boolean> {
  try {
    await dbPool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
