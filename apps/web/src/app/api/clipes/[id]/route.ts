import { clipeDoDono, marcarClipeApagado } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";
import { apagarObjeto } from "@/lib/armazenamento";

/** Descarta o clipe: apaga o arquivo do armazenamento. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const { id } = await params;
  const clipe = await clipeDoDono(id, u.id);
  if (!clipe) return erro("Clipe não encontrado.", 404);
  await apagarObjeto(clipe.chave).catch(() => {});
  await marcarClipeApagado(clipe.id);
  return ok({ apagado: true });
}
