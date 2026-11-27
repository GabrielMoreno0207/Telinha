import { defineConfig } from "drizzle-kit";
import { URL_PADRAO } from "./src/url";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migracoes",
  dbCredentials: { url: process.env.DATABASE_URL ?? URL_PADRAO },
});
