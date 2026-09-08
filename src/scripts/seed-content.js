const mysql = require("mysql2/promise");
const contentData = require("../infrastructure/db/defaultContent.json");

const poolConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "ktdevelop_db",
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
};

async function run() {
  const pool = mysql.createPool(poolConfig);
  const locales = ["en", "th"];
  const sections = ["govProposal", "hero", "services", "portfolio", "contact"];

  for (const locale of locales) {
    for (const section of sections) {
      const sectionData = contentData[locale][section];
      for (const [key, value] of Object.entries(sectionData)) {
        await pool.query(
          `INSERT INTO localized_content (locale, section, key_name, content)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE content = VALUES(content), updatedAt = CURRENT_TIMESTAMP`,
          [locale, section, key, value]
        );
      }
    }
  }

  await pool.end();
  console.log("Content seed completed.");
}

run().catch((error) => {
  console.error("Content seed failed:", error);
  process.exit(1);
});
