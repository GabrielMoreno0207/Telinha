import { NextResponse } from "next/server";
import { anexoSePodeVer } from "@telinha/db";
import { erro, usuarioOu401 } from "@/lib/api";
import { linkDeLeitura } from "@/lib/armazenamento";

/**
 * Abre um anexo: confere se a pessoa é membro do grupo e redireciona para
 * um link assinado de 5 minutos. Serve de src para imagens e vídeos do chat.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const { id } = await params;
  const anexo = await anexoSePodeVer(id, u.id);
  if (!anexo) return erro("Arquivo não encontrado.", 404);

  const url = await linkDeLeitura(anexo.chave, anexo.nome, anexo.tipo);
  return NextResponse.redirect(url, {
    status: 302,
    // O navegador pode reaproveitar por 4 min (o link vale 5).
    headers: { "Cache-Control": "private, max-age=240" },
  });
}
