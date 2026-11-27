import { sql } from "drizzle-orm";
import {
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// IDs em ULID (texto): únicos e em ordem de criação, então ordenar
// mensagens por id é o mesmo que ordenar por hora.

export const usuarios = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    nome: text("nome").notNull(),
    avatarUrl: text("avatar_url"),
    discordId: text("discord_id"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_discord_id_idx").on(t.discordId)],
);

/** Grupo = o equivalente a um servidor do Discord. */
export const grupos = pgTable("groups", {
  id: text("id").primaryKey(),
  nome: text("nome").notNull(),
  iconeUrl: text("icone_url"),
  donoId: text("dono_id")
    .notNull()
    .references(() => usuarios.id),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const membros = pgTable(
  "members",
  {
    grupoId: text("group_id")
      .notNull()
      .references(() => grupos.id, { onDelete: "cascade" }),
    usuarioId: text("user_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    apelido: text("apelido"),
    entrouEm: timestamp("entrou_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.grupoId, t.usuarioId] }), index("members_user_idx").on(t.usuarioId)],
);

export const tipoCanal = pgEnum("tipo_canal", ["texto", "voz", "dm"]);

export const canais = pgTable(
  "channels",
  {
    id: text("id").primaryKey(),
    grupoId: text("group_id")
      .notNull()
      .references(() => grupos.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    tipo: tipoCanal("tipo").notNull(),
    posicao: integer("posicao").notNull().default(0),
    categoria: text("categoria"),
    topico: text("topico"),
  },
  (t) => [index("channels_group_idx").on(t.grupoId)],
);

export const mensagens = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    canalId: text("channel_id")
      .notNull()
      .references(() => canais.id, { onDelete: "cascade" }),
    autorId: text("autor_id")
      .notNull()
      .references(() => usuarios.id),
    conteudo: text("conteudo").notNull(),
    respostaA: text("resposta_a"),
    editadoEm: timestamp("editado_em", { withTimezone: true }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_channel_id_idx").on(t.canalId, t.id)],
);

export const convites = pgTable("invites", {
  codigo: text("codigo").primaryKey(),
  grupoId: text("group_id")
    .notNull()
    .references(() => grupos.id, { onDelete: "cascade" }),
  criadoPor: text("criado_por")
    .notNull()
    .references(() => usuarios.id),
  expiraEm: timestamp("expira_em", { withTimezone: true }),
  usosMax: integer("usos_max"),
  usos: integer("usos").notNull().default(0),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

/** Reação com emoji numa mensagem: uma por pessoa e emoji. */
export const reacoes = pgTable(
  "reactions",
  {
    mensagemId: text("message_id")
      .notNull()
      .references(() => mensagens.id, { onDelete: "cascade" }),
    usuarioId: text("user_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.mensagemId, t.usuarioId, t.emoji] })],
);

/**
 * Arquivo anexado. Nasce sem mensagem (mensagem_id nulo) quando o upload
 * começa, e é ligado à mensagem quando ela é enviada. O arquivo em si fica
 * no armazenamento S3/MinIO, na chave `chave`.
 */
export const anexos = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    mensagemId: text("message_id").references(() => mensagens.id, { onDelete: "cascade" }),
    donoId: text("dono_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    grupoId: text("group_id")
      .notNull()
      .references(() => grupos.id, { onDelete: "cascade" }),
    chave: text("chave").notNull(),
    nome: text("nome").notNull(),
    tipo: text("tipo").notNull(),
    tamanho: integer("tamanho").notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attachments_message_idx").on(t.mensagemId)],
);

/**
 * Clipe gravado de uma tela. O arquivo fica no armazenamento só de passagem:
 * vale até expira_em (link temporário) ou até ser enviado para o Discord,
 * quando é apagado daqui e fica só lá.
 */
export const clipes = pgTable(
  "clips",
  {
    id: text("id").primaryKey(),
    donoId: text("dono_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    chave: text("chave").notNull(),
    tipo: text("tipo").notNull(),
    tamanho: integer("tamanho").notNull(),
    duracaoS: integer("duracao_s").notNull(),
    titulo: text("titulo"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    enviadoDiscordEm: timestamp("enviado_discord_em", { withTimezone: true }),
    apagadoEm: timestamp("apagado_em", { withTimezone: true }),
  },
  (t) => [index("clips_expira_idx").on(t.expiraEm)],
);

/**
 * Sala aberta pelo /tela no Discord. Guarda onde está o cartão do bot e
 * quem passou pela sala, para no fim mostrar a duração e quantas pessoas.
 */
export const sessoesDiscord = pgTable("discord_sessions", {
  sala: text("sala").primaryKey(),
  canalDiscordId: text("canal_discord_id").notNull(),
  mensagemDiscordId: text("mensagem_discord_id").notNull(),
  /** "cartao" (Components V2) ou "texto" (quando o Discord recusou o cartão). */
  formato: text("formato").notNull(),
  abertaPor: text("aberta_por").notNull(),
  assunto: text("assunto"),
  criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
  iniciadaEm: timestamp("iniciada_em", { withTimezone: true }),
  ultimaSaidaEm: timestamp("ultima_saida_em", { withTimezone: true }),
  encerradaEm: timestamp("encerrada_em", { withTimezone: true }),
  participantes: text("participantes").array().notNull().default(sql`'{}'::text[]`),
});

export type Usuario = typeof usuarios.$inferSelect;
export type Grupo = typeof grupos.$inferSelect;
export type Canal = typeof canais.$inferSelect;
export type Mensagem = typeof mensagens.$inferSelect;
export type Convite = typeof convites.$inferSelect;
export type Clipe = typeof clipes.$inferSelect;
export type SessaoDiscord = typeof sessoesDiscord.$inferSelect;
