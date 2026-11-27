import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { URL_PADRAO } from "./url";

function urlDoBanco(): string {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  // No `next build` o módulo é importado sem banco (nenhuma consulta roda):
  // aí o padrão serve. Rodando de verdade em produção, é obrigatório.
  const construindo = process.env.NEXT_PHASE === "phase-production-build";
  if (process.env.NODE_ENV === "production" && !construindo) {
    throw new Error("DATABASE_URL não definida");
  }
  return URL_PADRAO;
}

// Uma conexão só por processo; no dev, sobrevive ao recarregamento do Next.
const global_ = globalThis as unknown as { __telinhaSql?: postgres.Sql };
const sql = global_.__telinhaSql ?? postgres(urlDoBanco(), { max: 10 });
if (process.env.NODE_ENV !== "production") global_.__telinhaSql = sql;

export const db = drizzle(sql, { schema });
