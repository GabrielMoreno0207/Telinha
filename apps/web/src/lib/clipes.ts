import { clipesVencidos, marcarClipeApagado } from "@telinha/db";
import { apagarObjeto } from "./armazenamento";

/** Quanto tempo o link temporário de um clipe vale (minutos). */
export const VALIDADE_CLIPE_MIN = Number(process.env.CLIPE_VALIDADE_MIN ?? 60);

/** Limite de arquivo do Discord: 10 MB em servidor sem impulso. */
export const LIMITE_DISCORD_BYTES = Number(process.env.DISCORD_LIMITE_MB ?? 10) * 1024 * 1024;

/** Só aceitamos URL de webhook do próprio Discord (evita mandar o clipe para outro lugar). */
function webhook(): string | null {
  const url = process.env.DISCORD_WEBHOOK_CLIPES ?? "";
  return /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(url) ? url : null;
}

export const discordConfigurado = () => webhook() !== null;

/**
 * Posta o clipe no canal do webhook. O Discord guarda o arquivo; depois
 * disso a Telinha apaga a cópia dela.
 */
export async function enviarParaDiscord(dados: {
  bytes: Uint8Array;
  nomeArquivo: string;
  tipo: string;
  texto: string;
  autor: { nome: string; avatarUrl: string | null };
}) {
  const url = webhook();
  if (!url) throw new Error("Webhook do Discord não configurado.");

  const form = new FormData();
  form.append(
    "payload_json",
    JSON.stringify({
      content: dados.texto,
      username: `${dados.autor.nome} · Telinha`.slice(0, 80),
      avatar_url: dados.autor.avatarUrl ?? undefined,
      allowed_mentions: { parse: [] }, // nada de @everyone vindo de um título
      attachments: [{ id: 0, filename: dados.nomeArquivo }],
    }),
  );
  form.append("files[0]", new Blob([dados.bytes as BlobPart], { type: dados.tipo }), dados.nomeArquivo);

  const r = await fetch(`${url}?wait=true`, { method: "POST", body: form });
  if (!r.ok) {
    const detalhe = await r.text().catch(() => "");
    if (r.status === 413 || detalhe.includes("40005")) {
      throw new Error("O Discord recusou: o arquivo passa do limite do servidor.");
    }
    throw new Error(`O Discord recusou o envio (${r.status}).`);
  }
}

/** Apaga do armazenamento os clipes cujo link já venceu. */
export async function limparClipesVencidos() {
  for (const c of await clipesVencidos()) {
    await apagarObjeto(c.chave).catch(() => {});
    await marcarClipeApagado(c.id);
  }
}
