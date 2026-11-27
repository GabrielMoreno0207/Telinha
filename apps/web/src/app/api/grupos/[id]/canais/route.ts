import { z } from "zod";
import { criarCanal, grupoPorId } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";

const esquema = z.object({
  nome: z.string().trim().min(1).max(32),
  tipo: z.enum(["texto", "voz"]),
});

/** Cria um canal. Por enquanto só quem criou o grupo (cargos chegam na fase 4). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const { id } = await params;
  const grupo = await grupoPorId(id);
  if (!grupo) return erro("Grupo não encontrado.", 404);
  if (grupo.donoId !== u.id) return erro("Só quem criou o grupo pode criar canais.", 403);

  const dados = esquema.safeParse(await req.json().catch(() => null));
  if (!dados.success) return erro("Dê um nome de 1 a 32 caracteres ao canal.", 400);
  // Canal de texto no estilo do Discord: minúsculas e hífens.
  const nome =
    dados.data.tipo === "texto"
      ? dados.data.nome.toLowerCase().replace(/\s+/g, "-")
      : dados.data.nome;
  return ok(await criarCanal(id, nome, dados.data.tipo), 201);
}
