import { criarConvite, ehMembro } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";

/** Cria um link de convite que vale 7 dias. Qualquer membro pode convidar. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const { id } = await params;
  if (!(await ehMembro(u.id, id))) return erro("Você não é membro deste grupo.", 403);

  const c = await criarConvite(id, u.id);
  const origem = new URL(req.url).origin;
  return ok({ codigo: c.codigo, url: `${origem}/convite/${c.codigo}`, expiraEm: c.expiraEm }, 201);
}
