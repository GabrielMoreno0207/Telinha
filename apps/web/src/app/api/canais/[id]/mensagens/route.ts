import type { NextRequest } from "next/server";
import { canalSeMembro, mensagensDoCanal } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";

/** Histórico do canal: as 50 mensagens antes de ?antes=<id> (ou as últimas). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const { id } = await params;
  const canal = await canalSeMembro(u.id, id);
  if (!canal || canal.tipo !== "texto") return erro("Canal não encontrado.", 404);

  const antes = req.nextUrl.searchParams.get("antes") ?? undefined;
  return ok({ mensagens: await mensagensDoCanal(id, antes) });
}
