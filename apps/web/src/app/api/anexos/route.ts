import { z } from "zod";
import { canalSeMembro, criarAnexoPendente, novoId } from "@telinha/db";
import { ANEXOS_ATIVOS, ANEXO_MAX_BYTES } from "@telinha/shared";
import { erro, ok, usuarioOu401 } from "@/lib/api";
import { linkDeEnvio, nomeParaChave } from "@/lib/armazenamento";

const esquema = z.object({
  canalId: z.string().regex(/^[0-9A-Z]{26}$/),
  nome: z.string().trim().min(1).max(200),
  tipo: z.string().max(100).optional(),
  tamanho: z.number().int().positive(),
});

/**
 * Começa um upload: registra o anexo (ainda sem mensagem) e devolve o link
 * assinado para o navegador enviar o arquivo direto ao armazenamento.
 */
export async function POST(req: Request) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  if (!ANEXOS_ATIVOS) return erro("Envio de arquivos está desativado.", 403);
  const dados = esquema.safeParse(await req.json().catch(() => null));
  if (!dados.success) return erro("Arquivo inválido.", 400);
  if (dados.data.tamanho > ANEXO_MAX_BYTES) return erro("O limite é 25 MB por arquivo.", 413);

  const canal = await canalSeMembro(u.id, dados.data.canalId);
  if (!canal || canal.tipo !== "texto") return erro("Canal não encontrado.", 404);

  const tipo = /^[\w.+-]+\/[\w.+-]+$/.test(dados.data.tipo ?? "")
    ? dados.data.tipo!
    : "application/octet-stream";
  const chave = `anexos/${canal.grupoId}/${novoId()}/${nomeParaChave(dados.data.nome)}`;

  const anexo = await criarAnexoPendente({
    donoId: u.id,
    grupoId: canal.grupoId,
    chave,
    nome: dados.data.nome,
    tipo,
    tamanho: dados.data.tamanho,
  });
  const urlEnvio = await linkDeEnvio(chave, tipo, dados.data.tamanho);
  return ok({ id: anexo.id, urlEnvio, tipo }, 201);
}
