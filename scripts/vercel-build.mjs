import { execSync } from "node:child_process";

const dbUrl = process.env.DATABASE_URL ?? "";
const isPostgres =
  dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

execSync("npx prisma generate", { stdio: "inherit" });

if (process.env.VERCEL === "1" && isPostgres) {
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
}

execSync("npx next build", { stdio: "inherit" });
