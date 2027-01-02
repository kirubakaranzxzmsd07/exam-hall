import fs from 'fs';
import mysql from 'mysql2/promise';

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL } = process.env;
const login = {
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  allowPublicKeyRetrieval: true, // MySQL 8 login needs this on the same computer or private network
};
// an online database (TiDB Cloud) needs a safe connection
if (DB_SSL === 'true') login.ssl = { minVersion: 'TLSv1.2', verifyIdentity: true };

const pool = mysql.createPool({
  ...login,
  database: DB_NAME,
  decimalNumbers: true,
  maxIdle: 9, // below the limit of 10, so unused connections are closed after a minute. TiDB Cloud drops old ones
});

export async function query(sql, values) {
  const [rows] = await pool.execute(sql, values);
  return rows;
}

// creates the database and tables on the first run
export async function setupDb() {
  const db = await mysql.createConnection({ ...login, multipleStatements: true });
  // on a cloud host the database is already there, and the user may not be allowed to create one
  await db.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4`).catch(() => {});
  await db.query(`USE \`${DB_NAME}\``);
  await db.query(fs.readFileSync('server/schema.sql', 'utf8'));

  // version 1 had the time limit in tests, version 2 has it in sections
  const [version1] = await db.query("SHOW COLUMNS FROM tests LIKE 'minutes'");
  if (version1.length) await db.query(fs.readFileSync('server/upgrade.sql', 'utf8'));

  // the first version 2 had no "Add 5 minutes"
  const [extra] = await db.query("SHOW COLUMNS FROM sections LIKE 'extra'");
  if (!extra.length) await db.query('ALTER TABLE sections ADD extra INT NOT NULL DEFAULT 0 AFTER minutes');

  // version 2.0 had no written questions
  const [written] = await db.query("SHOW COLUMNS FROM candidates LIKE 'written'");
  if (!written.length) {
    await db.query("ALTER TABLE questions MODIFY type ENUM('single', 'multiple', 'text', 'written') NOT NULL");
    await db.query(
      `ALTER TABLE candidates ADD answered INT NOT NULL DEFAULT 0, ADD unchecked INT NOT NULL DEFAULT 0, ADD written TEXT`,
    );
  }

  // version 2.1 had no Tamil
  const [tamil] = await db.query("SHOW COLUMNS FROM questions LIKE 'tamil'");
  if (!tamil.length) await db.query('ALTER TABLE questions ADD tamil TEXT');

  // version 2.5 had no Android app
  const [appOnly] = await db.query("SHOW COLUMNS FROM tests LIKE 'app_only'");
  if (!appOnly.length) await db.query('ALTER TABLE tests ADD app_only BOOLEAN NOT NULL DEFAULT TRUE');
  await db.end();
}
