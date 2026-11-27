import { aceitarConvite } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";

/** Aceita o convite e entra no grupo (se já for membro, só devolve o grupo). */
export async function POST(_req: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const { codigo } = await params;
  const r = await aceitarConvite(codigo, u.id);
  return r.ok ? ok({ grupoId: r.grupoId }) : erro(r.erro, 410);
}
