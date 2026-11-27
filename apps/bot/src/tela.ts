import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
  escapeMarkdown,
} from "discord.js";
import { novaSala } from "@telinha/shared";

/** Destaque da Telinha (#5EE6B0): a barra lateral do cartão. */
const COR_DESTAQUE = 0x5ee6b0;

export const comandoTela = new SlashCommandBuilder()
  .setName("tela")
  .setDescription("Abre uma sala de tela na Telinha e posta o link aqui")
  .addStringOption((o) =>
    o
      .setName("assunto")
      .setDescription("Ex.: filme, ranked, mapa (vira o começo do link)")
      .setMaxLength(24),
  );

type Quem = { nome: string; avatarUrl?: string };

/**
 * Monta a mensagem do /tela. Separado do Discord para dar para testar.
 *
 * - cartao: layout novo do Discord (Components V2), com barra na cor da
 *   Telinha, avatar de quem abriu, assunto em destaque e botão de entrar.
 * - simples: só texto com o link, para quando o Discord recusar o cartão
 *   (ex.: endereço que ele não aceita em botão).
 */
export function respostaTela(quem: Quem, assunto: string | null, baseUrl: string) {
  const sala = novaSala(assunto ?? undefined);
  const url = `${baseUrl.replace(/\/$/, "")}/sala/${sala}`;
  const nome = escapeMarkdown(quem.nome);
  const tema = assunto?.trim() ? escapeMarkdown(assunto.trim()) : null;
  // Momento da abertura, mostrado no fuso de quem lê ("há 2 minutos").
  const quando = `<t:${Math.floor(Date.now() / 1000)}:R>`;

  const cabecalho = new TextDisplayBuilder().setContent(
    [
      "## 🖥️ Sala de tela aberta",
      `**${nome}** chamou a galera${tema ? ` para **${tema}**` : ""}.`,
    ].join("\n"),
  );

  const topo = quem.avatarUrl
    ? new SectionBuilder()
        .addTextDisplayComponents(cabecalho)
        .setThumbnailAccessory(
          new ThumbnailBuilder().setURL(quem.avatarUrl).setDescription(`Avatar de ${quem.nome}`),
        )
    : null;

  const cartao = new ContainerBuilder().setAccentColor(COR_DESTAQUE);
  if (topo) cartao.addSectionComponents(topo);
  else cartao.addTextDisplayComponents(cabecalho);

  cartao
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "🎙️ Voz  ·  🖥️ Várias telas  ·  ✨ Reações\nAbre direto no navegador, sem instalar nada.",
      ),
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
    )
    .addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel("Entrar na sala")
          .setEmoji("📺")
          .setURL(url),
      ),
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# Sala \`${sala}\` · aberta ${quando}`),
    );

  return {
    sala,
    url,
    cartao: {
      components: [cartao],
      flags: MessageFlags.IsComponentsV2 as const,
    },
    simples: {
      content: `🖥️ **${nome}** abriu uma sala de tela${tema ? ` · ${tema}` : ""}\n${url}`,
    },
  };
}

/** "45 s", "12 min", "1 h 05 min". */
export function duracaoLegivel(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

const pessoas = (n: number) => (n === 1 ? "1 pessoa" : `${n} pessoas`);

/**
 * O cartão do /tela depois que a sala fecha: sem botão de entrar, com a
 * duração e quantas pessoas passaram por lá.
 */
export function cartaoEncerrado(dados: {
  sala: string;
  abertaPor: string;
  assunto: string | null;
  duracaoMs: number;
  participantes: string[];
}) {
  const tema = dados.assunto ? ` · ${escapeMarkdown(dados.assunto)}` : "";
  const nomes = dados.participantes.slice(0, 10).map((n) => escapeMarkdown(n)).join(", ");
  const mais = dados.participantes.length > 10 ? ` e mais ${dados.participantes.length - 10}` : "";
  const quando = `<t:${Math.floor(Date.now() / 1000)}:R>`;

  return new ContainerBuilder()
    .setAccentColor(0x3a414e) // cinza: a sala já fechou
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        [
          `## ⏹️ Sala de tela encerrada${tema}`,
          `Aberta por **${escapeMarkdown(dados.abertaPor)}** · durou **${duracaoLegivel(dados.duracaoMs)}** · **${pessoas(dados.participantes.length)}**`,
        ].join("\n"),
      ),
    )
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`👥 ${nomes}${mais}`))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Sala \`${dados.sala}\` · encerrada ${quando}`));
}

/** Uma linha para avisar no canal (e para quando o cartão não puder ser editado). */
export function resumoEncerramento(duracaoMs: number, participantes: number) {
  return `⏹️ Sala de tela encerrada · durou **${duracaoLegivel(duracaoMs)}** · **${pessoas(participantes)}**`;
}
