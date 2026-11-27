import { createServer } from "node:http";
import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { WebhookReceiver } from "livekit-server-sdk";
import {
  encerrarSessao,
  entrouNaSessao,
  registrarSessaoDiscord,
  saiuDaSessao,
  type SessaoDiscord,
} from "@telinha/db";
import { cartaoEncerrado, comandoTela, respostaTela, resumoEncerramento } from "./tela";

const token = process.env.DISCORD_TOKEN;
const servidor = process.env.DISCORD_GUILD_ID || undefined;
const baseUrl = process.env.TELINHA_URL || "http://localhost:3000";
const portaWebhook = Number(process.env.BOT_PORTA ?? 3002);

if (!token) {
  console.log(
    "[bot] DISCORD_TOKEN não definido em apps/bot/.env: bot desligado.\n" +
      "      Para ligar, siga a seção \"Bot do Discord\" do README.",
  );
  process.exit(0);
}

// Permissões pedidas no convite: Ver canal (1024) + Enviar mensagens (2048)
// + Ler histórico (65536). Servem para, no fim da sala, editar o cartão do
// /tela e responder com o resumo. Nada de administrar o servidor.
const PERMISSOES = 1024 + 2048 + 65536;

// Só precisa de Guilds: o /tela chega como interação, sem ler mensagens.
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  // Registra (ou atualiza) o /tela a cada início.
  const comandos = [comandoTela.toJSON()];
  const convite = `https://discord.com/oauth2/authorize?client_id=${c.application.id}&scope=bot+applications.commands&permissions=${PERMISSOES}`;
  let onde = "em todos os servidores";

  if (servidor) {
    try {
      await c.application.commands.set(comandos, servidor);
      // Apaga o registro global, senão o /tela aparece duas vezes no servidor.
      await c.application.commands.set([]);
      onde = `no servidor ${c.guilds.cache.get(servidor)?.name ?? servidor}`;
    } catch (err) {
      console.warn(
        `[bot] não consegui registrar o /tela no servidor ${servidor} (${(err as Error).message}).\n` +
          `      O bot está nesse servidor? Convide pelo link abaixo e confira o DISCORD_GUILD_ID.\n` +
          `      Por enquanto, registrando em todos os servidores.`,
      );
      await c.application.commands.set(comandos);
    }
  } else {
    await c.application.commands.set(comandos);
  }

  console.log(`[bot] online como ${c.user.tag}; /tela registrado ${onde}`);
  console.log(`[bot] servidores onde o bot está: ${c.guilds.cache.map((g) => g.name).join(", ") || "nenhum"}`);
  console.log(`[bot] convite: ${convite}`);
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.isChatInputCommand() || i.commandName !== "tela") return;

  // Nome e avatar do servidor, se a pessoa tiver; senão, os da conta.
  const membro = i.inCachedGuild() ? i.member : null;
  const quem = {
    nome: membro?.displayName ?? i.user.displayName,
    avatarUrl: (membro ?? i.user).displayAvatarURL({ size: 128, extension: "png" }),
  };
  const assunto = i.options.getString("assunto");
  const r = respostaTela(quem, assunto, baseUrl);
  // allowedMentions vazio: o nome ou o assunto nunca viram @menção.
  const semMencoes = { allowedMentions: { parse: [] } };

  let formato: "cartao" | "texto" = "cartao";
  try {
    await i.reply({ ...r.cartao, ...semMencoes });
  } catch (err) {
    // O Discord recusa botões com alguns endereços (ex.: localhost). Sem cartão, o link segue no texto.
    console.warn("[bot] cartão recusado, mandando só o texto:", (err as Error).message);
    formato = "texto";
    if (!i.replied) {
      await i
        .reply({ ...r.simples, ...semMencoes })
        .catch(() => i.reply({ content: "Não consegui abrir a sala agora.", flags: MessageFlags.Ephemeral }));
    }
  }
  console.log(`[bot] ${quem.nome} abriu ${r.sala}`);

  // Guarda onde está o cartão, para mostrar o resumo quando a sala fechar.
  try {
    const msg = await i.fetchReply();
    await registrarSessaoDiscord({
      sala: r.sala,
      canalDiscordId: msg.channelId,
      mensagemDiscordId: msg.id,
      formato,
      abertaPor: quem.nome,
      assunto: assunto?.trim() || null,
    });
  } catch (err) {
    console.warn("[bot] não consegui registrar a sessão:", (err as Error).message);
  }
});

// ── Fim da sala: o LiveKit avisa por webhook ────────────────────────────

/** Troca o cartão pelo de "encerrada" e avisa no canal com uma linha de resumo. */
async function avisarEncerramento(s: SessaoDiscord) {
  if (!s.iniciadaEm) return; // ninguém chegou a entrar
  const fim = s.ultimaSaidaEm ?? s.encerradaEm ?? new Date();
  const duracaoMs = fim.getTime() - s.iniciadaEm.getTime();
  const resumo = resumoEncerramento(duracaoMs, s.participantes.length);
  console.log(`[bot] ${s.sala} encerrada: ${Math.round(duracaoMs / 1000)} s, ${s.participantes.length} pessoa(s)`);

  try {
    const canal = await client.channels.fetch(s.canalDiscordId);
    if (!canal?.isTextBased() || !("send" in canal)) throw new Error("canal sem mensagens");

    try {
      await canal.messages.edit(
        s.mensagemDiscordId,
        s.formato === "cartao"
          ? {
              components: [
                cartaoEncerrado({
                  sala: s.sala,
                  abertaPor: s.abertaPor,
                  assunto: s.assunto,
                  duracaoMs,
                  participantes: s.participantes,
                }),
              ],
              allowedMentions: { parse: [] },
            }
          : { content: resumo, components: [], allowedMentions: { parse: [] } },
      );
    } catch (err) {
      console.warn("[bot] não consegui editar o cartão:", (err as Error).message);
    }

    // Resposta ao cartão: aparece no canal, para quem não viu a sala fechar.
    await canal.send({
      content: resumo,
      reply: { messageReference: s.mensagemDiscordId, failIfNotExists: false },
      allowedMentions: { parse: [], repliedUser: false },
    });
  } catch (err) {
    console.warn(
      `[bot] não consegui avisar o fim de ${s.sala} no Discord (${(err as Error).message}).` +
        " O bot pode ver e mandar mensagens nesse canal?",
    );
  }
}

const receptor = new WebhookReceiver(
  process.env.LIVEKIT_API_KEY ?? "devkey",
  process.env.LIVEKIT_API_SECRET ?? "secret",
);

createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/livekit") {
    res.writeHead(404).end();
    return;
  }
  const partes: Buffer[] = [];
  for await (const p of req) partes.push(p as Buffer);
  const corpo = Buffer.concat(partes).toString("utf8");

  try {
    // Confere a assinatura: só o nosso LiveKit consegue mandar estes avisos.
    const evento = await receptor.receive(corpo, req.headers.authorization);
    const sala = evento.room?.name;
    if (sala) {
      if (evento.event === "participant_joined" && evento.participant) {
        await entrouNaSessao(sala, evento.participant.name || evento.participant.identity);
      } else if (evento.event === "participant_left") {
        await saiuDaSessao(sala);
      } else if (evento.event === "room_finished") {
        const sessao = await encerrarSessao(sala);
        if (sessao) await avisarEncerramento(sessao);
      }
    }
    res.writeHead(200).end();
  } catch (err) {
    console.warn("[bot] webhook do LiveKit recusado:", (err as Error).message);
    res.writeHead(401).end();
  }
}).listen(portaWebhook, () => {
  console.log(`[bot] recebendo avisos do LiveKit em http://localhost:${portaWebhook}/livekit`);
});

client.login(token).catch((err) => {
  console.error("[bot] não consegui entrar no Discord:", err.message);
  process.exit(1);
});
