import { clipeDoDono } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";
import { linkTemporario } from "@/lib/armazenamento";

/**
 * Link temporário do clipe, para mandar a alguém. Vale até o clipe expirar
 * (ou até ele ir para o Discord, quando o arquivo some daqui).
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const { id } = await params;
  const clipe = await clipeDoDono(id, u.id);
  if (!clipe) return erro("Clipe não encontrado.", 404);

  const restante = Math.floor((clipe.expiraEm.getTime() - Date.now()) / 1000);
  if (restante < 60) return erro("Este clipe já expirou.", 410);
  const extensao = clipe.tipo === "video/mp4" ? "mp4" : "webm";
  const url = await linkTemporario(clipe.chave, `clipe-telinha.${extensao}`, clipe.tipo, restante);
  return ok({ url, expiraEm: clipe.expiraEm });
}
