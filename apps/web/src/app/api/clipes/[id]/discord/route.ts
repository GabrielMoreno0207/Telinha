import { clipeDoDono, marcarClipeApagado } from "@telinha/db";
import { erro, ok, usuarioOu401 } from "@/lib/api";
import { apagarObjeto, lerObjeto } from "@/lib/armazenamento";
import { LIMITE_DISCORD_BYTES, discordConfigurado, enviarParaDiscord } from "@/lib/clipes";

/**
 * Manda o clipe para o canal do Discord (webhook) e apaga a cópia da
 * Telinha: depois disso o clipe existe só no Discord.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  if (!discordConfigurado()) return erro("Envio para o Discord não configurado.", 503);
  const { id } = await params;
  const clipe = await clipeDoDono(id, u.id);
  if (!clipe) return erro("Clipe não encontrado (talvez já tenha sido enviado ou expirado).", 404);
  if (clipe.tamanho > LIMITE_DISCORD_BYTES) {
    return erro(`O clipe passa de ${Math.round(LIMITE_DISCORD_BYTES / 1048576)} MB, o limite do Discord.`, 413);
  }

  let bytes: Uint8Array;
  try {
    bytes = await lerObjeto(clipe.chave);
  } catch {
    return erro("O arquivo do clipe não está mais no armazenamento.", 410);
  }

  const extensao = clipe.tipo === "video/mp4" ? "mp4" : "webm";
  // Título digitado na hora do envio (ou o que veio na criação).
  const corpo = await req.json().catch(() => ({}));
  const tituloBruto = typeof corpo?.titulo === "string" ? corpo.titulo.trim().slice(0, 100) : clipe.titulo;
  const titulo = tituloBruto ? ` · ${tituloBruto}` : "";
  try {
    await enviarParaDiscord({
      bytes,
      nomeArquivo: `clipe-telinha-${clipe.id.slice(-6).toLowerCase()}.${extensao}`,
      tipo: clipe.tipo,
      texto: `🎬 Clipe de ${clipe.duracaoS} s${titulo}`,
      autor: { nome: u.nome, avatarUrl: u.avatarUrl },
    });
  } catch (e) {
    return erro((e as Error).message, 502);
  }

  await apagarObjeto(clipe.chave).catch(() => {});
  await marcarClipeApagado(clipe.id, true);
  return ok({ enviado: true });
}
