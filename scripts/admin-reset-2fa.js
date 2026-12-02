#!/usr/bin/env node
"use strict";

// Lockout recovery: clears TOTP + recovery codes for one admin and bumps session_version.
// Usage: node scripts/admin-reset-2fa.js <email-or-username>
// DB config comes from DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME (env or ./.env).

const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

function loadDotEnv() {
  const file = path.join(process.cwd(), ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || line.trim().startsWith("#")) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

async function main() {
  const identifier = (process.argv[2] || "").trim().toLowerCase();
  if (!identifier) {
    console.error("Usage: node scripts/admin-reset-2fa.js <email-or-username>");
    process.exit(1);
  }

  loadDotEnv();
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "ktdevelop_db",
  });

  try {
    const [rows] = await conn.query(
      "SELECT id, username, email FROM admin_users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1",
      [identifier, identifier]
    );
    if (!rows.length) {
      console.error("Admin user not found.");
      process.exitCode = 1;
      return;
    }
    const user = rows[0];

    await conn.beginTransaction();
    await conn.query(
      `UPDATE admin_users
       SET totp_secret_enc = NULL, totp_enabled = 0, totp_last_step = NULL, session_version = session_version + 1
       WHERE id = ?`,
      [user.id]
    );
    await conn.query("DELETE FROM admin_recovery_codes WHERE admin_user_id = ?", [user.id]);
    await conn.commit();
    console.log(`2FA cleared for ${user.username} <${user.email}>. All sessions were revoked.`);
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // ignore
    }
    console.error("Failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
}

main();
