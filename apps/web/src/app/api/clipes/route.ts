import { z } from "zod";
import { criarClipe, novoId } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";
import { linkDeEnvio } from "@/lib/armazenamento";
import { VALIDADE_CLIPE_MIN, limparClipesVencidos } from "@/lib/clipes";

const MAX_BYTES = 60 * 1024 * 1024;

const esquema = z.object({
  tipo: z.string().regex(/^video\/(mp4|webm)(;[\w=.,"+ -]*)?$/),
  tamanho: z.number().int().positive().max(MAX_BYTES),
  duracaoS: z.number().int().min(1).max(600),
  titulo: z.string().trim().max(100).optional(),
});

/** Registra um clipe e devolve o link para o navegador enviar o arquivo. */
export async function POST(req: Request) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const dados = esquema.safeParse(await req.json().catch(() => null));
  if (!dados.success) return erro("Clipe inválido.", 400);

  // Aproveita para tirar do armazenamento o que já venceu.
  await limparClipesVencidos().catch(() => {});

  const tipoBase = dados.data.tipo.split(";")[0];
  const extensao = tipoBase === "video/mp4" ? "mp4" : "webm";
  const chave = `clipes/${u.id}/${novoId()}.${extensao}`;
  const clipe = await criarClipe({
    donoId: u.id,
    chave,
    tipo: tipoBase,
    tamanho: dados.data.tamanho,
    duracaoS: dados.data.duracaoS,
    titulo: dados.data.titulo || null,
    validadeMin: VALIDADE_CLIPE_MIN,
  });
  const urlEnvio = await linkDeEnvio(chave, tipoBase, dados.data.tamanho);
  return ok({ id: clipe.id, urlEnvio, tipo: tipoBase, expiraEm: clipe.expiraEm }, 201);
}
