import { z } from "zod";
import { criarGrupo } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";

const esquema = z.object({ nome: z.string().trim().min(1).max(40) });

/** Cria um grupo, já com #geral e o canal de voz Lobby. */
export async function POST(req: Request) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const dados = esquema.safeParse(await req.json().catch(() => null));
  if (!dados.success) return erro("Dê um nome de 1 a 40 caracteres ao grupo.", 400);
  return ok(await criarGrupo(u.id, dados.data.nome), 201);
}
