import { and, asc, desc, eq, inArray, isNull, lt, lte, max, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { db } from "./cliente";
import {
  anexos,
  canais,
  clipes,
  sessoesDiscord,
  convites,
  grupos,
  membros,
  mensagens,
  reacoes,
  usuarios,
  type Canal,
} from "./schema";

export const novoId = () => ulid();

// ── Usuários ────────────────────────────────────────────────────────────

export async function salvarUsuarioDiscord(dados: {
  discordId: string;
  nome: string;
  avatarUrl: string | null;
}) {
  const [u] = await db
    .insert(usuarios)
    .values({ id: novoId(), ...dados })
    .onConflictDoUpdate({
      target: usuarios.discordId,
      set: { nome: dados.nome, avatarUrl: dados.avatarUrl },
    })
    .returning();
  return u;
}

/** Só para o login de desenvolvimento: acha ou cria um usuário sem Discord. */
export async function usuarioDev(nome: string) {
  const achado = await db.query.usuarios.findFirst({
    where: and(eq(usuarios.nome, nome), isNull(usuarios.discordId)),
  });
  if (achado) return achado;
  const [u] = await db.insert(usuarios).values({ id: novoId(), nome }).returning();
  return u;
}

export function usuarioPorId(id: string) {
  return db.query.usuarios.findFirst({ where: eq(usuarios.id, id) });
}

// ── Grupos e membros ────────────────────────────────────────────────────

export function gruposDoUsuario(usuarioId: string) {
  return db
    .select({ id: grupos.id, nome: grupos.nome, iconeUrl: grupos.iconeUrl, donoId: grupos.donoId })
    .from(membros)
    .innerJoin(grupos, eq(grupos.id, membros.grupoId))
    .where(eq(membros.usuarioId, usuarioId))
    .orderBy(asc(membros.entrouEm));
}

export async function ehMembro(usuarioId: string, grupoId: string) {
  const m = await db.query.membros.findFirst({
    where: and(eq(membros.usuarioId, usuarioId), eq(membros.grupoId, grupoId)),
    columns: { grupoId: true },
  });
  return !!m;
}

export function grupoPorId(id: string) {
  return db.query.grupos.findFirst({ where: eq(grupos.id, id) });
}

export function membrosDoGrupo(grupoId: string) {
  return db
    .select({
      id: usuarios.id,
      nome: usuarios.nome,
      avatarUrl: usuarios.avatarUrl,
      apelido: membros.apelido,
    })
    .from(membros)
    .innerJoin(usuarios, eq(usuarios.id, membros.usuarioId))
    .where(eq(membros.grupoId, grupoId))
    .orderBy(asc(usuarios.nome));
}

/** Cria o grupo com #geral e o canal de voz Lobby, e põe o dono como membro. */
export async function criarGrupo(donoId: string, nome: string) {
  return db.transaction(async (tx) => {
    const grupoId = novoId();
    await tx.insert(grupos).values({ id: grupoId, nome, donoId });
    await tx.insert(membros).values({ grupoId, usuarioId: donoId });
    const geralId = novoId();
    await tx.insert(canais).values([
      { id: geralId, grupoId, nome: "geral", tipo: "texto", posicao: 0 },
      { id: novoId(), grupoId, nome: "Lobby", tipo: "voz", posicao: 1 },
    ]);
    return { grupoId, canalId: geralId };
  });
}

// ── Canais ──────────────────────────────────────────────────────────────

export function canaisDoGrupo(grupoId: string) {
  return db
    .select()
    .from(canais)
    .where(eq(canais.grupoId, grupoId))
    .orderBy(asc(canais.posicao), asc(canais.nome));
}

/** O canal, se a pessoa for membro do grupo dele; senão null. */
export async function canalSeMembro(usuarioId: string, canalId: string): Promise<Canal | null> {
  const [linha] = await db
    .select({ canal: canais })
    .from(canais)
    .innerJoin(membros, and(eq(membros.grupoId, canais.grupoId), eq(membros.usuarioId, usuarioId)))
    .where(eq(canais.id, canalId))
    .limit(1);
  return linha?.canal ?? null;
}

export async function criarCanal(grupoId: string, nome: string, tipo: "texto" | "voz") {
  const [{ ultima }] = await db
    .select({ ultima: max(canais.posicao) })
    .from(canais)
    .where(eq(canais.grupoId, grupoId));
  const [c] = await db
    .insert(canais)
    .values({ id: novoId(), grupoId, nome, tipo, posicao: (ultima ?? -1) + 1 })
    .returning();
  return c;
}

// ── Mensagens ───────────────────────────────────────────────────────────

export type AutorResumo = { id: string; nome: string; avatarUrl: string | null };

export type MensagemCompleta = {
  id: string;
  canalId: string;
  conteudo: string;
  criadoEm: Date;
  editadoEm: Date | null;
  autor: AutorResumo;
  resposta: { id: string; autor: AutorResumo | null; trecho: string | null } | null;
  reacoes: { emoji: string; usuarios: string[] }[];
  anexos: { id: string; nome: string; tipo: string; tamanho: number }[];
};

const colunasMensagem = {
  id: mensagens.id,
  canalId: mensagens.canalId,
  conteudo: mensagens.conteudo,
  criadoEm: mensagens.criadoEm,
  editadoEm: mensagens.editadoEm,
  respostaA: mensagens.respostaA,
  autor: { id: usuarios.id, nome: usuarios.nome, avatarUrl: usuarios.avatarUrl },
};

type LinhaMensagem = {
  id: string;
  canalId: string;
  conteudo: string;
  criadoEm: Date;
  editadoEm: Date | null;
  respostaA: string | null;
  autor: AutorResumo;
};

/** Junta reações, anexos e o trecho da mensagem respondida (3 consultas para o lote todo). */
async function completar(linhas: LinhaMensagem[]): Promise<MensagemCompleta[]> {
  if (!linhas.length) return [];
  const ids = linhas.map((l) => l.id);
  const idsResposta = [
    ...new Set(linhas.map((l) => l.respostaA).filter((x): x is string => !!x)),
  ];

  const [listaReacoes, listaAnexos, respondidas] = await Promise.all([
    db
      .select({ mensagemId: reacoes.mensagemId, usuarioId: reacoes.usuarioId, emoji: reacoes.emoji })
      .from(reacoes)
      .where(inArray(reacoes.mensagemId, ids))
      .orderBy(asc(reacoes.criadoEm)),
    db
      .select({
        id: anexos.id,
        mensagemId: anexos.mensagemId,
        nome: anexos.nome,
        tipo: anexos.tipo,
        tamanho: anexos.tamanho,
      })
      .from(anexos)
      .where(inArray(anexos.mensagemId, ids))
      .orderBy(asc(anexos.id)),
    idsResposta.length
      ? db
          .select({
            id: mensagens.id,
            conteudo: mensagens.conteudo,
            autor: { id: usuarios.id, nome: usuarios.nome, avatarUrl: usuarios.avatarUrl },
          })
          .from(mensagens)
          .innerJoin(usuarios, eq(usuarios.id, mensagens.autorId))
          .where(inArray(mensagens.id, idsResposta))
      : Promise.resolve([]),
  ]);

  const porResposta = new Map(respondidas.map((r) => [r.id, r]));
  return linhas.map(({ respostaA, ...l }) => {
    const reacoesDaMsg = new Map<string, string[]>();
    for (const r of listaReacoes) {
      if (r.mensagemId !== l.id) continue;
      reacoesDaMsg.set(r.emoji, [...(reacoesDaMsg.get(r.emoji) ?? []), r.usuarioId]);
    }
    const alvo = respostaA ? porResposta.get(respostaA) : undefined;
    return {
      ...l,
      resposta: respostaA
        ? {
            id: respostaA,
            autor: alvo?.autor ?? null,
            trecho: alvo ? alvo.conteudo.slice(0, 140) : null,
          }
        : null,
      reacoes: [...reacoesDaMsg].map(([emoji, usuarios]) => ({ emoji, usuarios })),
      anexos: listaAnexos
        .filter((a) => a.mensagemId === l.id)
        .map(({ id, nome, tipo, tamanho }) => ({ id, nome, tipo, tamanho })),
    };
  });
}

/** As últimas mensagens do canal (antes de um id, para paginar), da mais antiga à mais nova. */
export async function mensagensDoCanal(
  canalId: string,
  antes?: string,
  limite = 50,
): Promise<MensagemCompleta[]> {
  const filtro = antes
    ? and(eq(mensagens.canalId, canalId), lt(mensagens.id, antes))
    : eq(mensagens.canalId, canalId);
  const linhas = await db
    .select(colunasMensagem)
    .from(mensagens)
    .innerJoin(usuarios, eq(usuarios.id, mensagens.autorId))
    .where(filtro)
    .orderBy(desc(mensagens.id))
    .limit(limite);
  return completar(linhas.reverse());
}

async function mensagemPorId(id: string): Promise<MensagemCompleta | null> {
  const linhas = await db
    .select(colunasMensagem)
    .from(mensagens)
    .innerJoin(usuarios, eq(usuarios.id, mensagens.autorId))
    .where(eq(mensagens.id, id));
  return (await completar(linhas))[0] ?? null;
}

/**
 * Grava a mensagem. A resposta só vale se for do mesmo canal; os anexos só
 * se forem uploads da própria pessoa, neste grupo, ainda sem mensagem.
 */
export async function criarMensagem(dados: {
  canal: Canal;
  autorId: string;
  conteudo: string;
  respostaA?: string;
  anexoIds?: string[];
}): Promise<MensagemCompleta> {
  const { canal, autorId, conteudo } = dados;
  const id = novoId();
  await db.transaction(async (tx) => {
    let respostaA: string | null = null;
    if (dados.respostaA) {
      const alvo = await tx.query.mensagens.findFirst({
        where: and(eq(mensagens.id, dados.respostaA), eq(mensagens.canalId, canal.id)),
        columns: { id: true },
      });
      respostaA = alvo?.id ?? null;
    }
    await tx.insert(mensagens).values({ id, canalId: canal.id, autorId, conteudo, respostaA });
    if (dados.anexoIds?.length) {
      await tx
        .update(anexos)
        .set({ mensagemId: id })
        .where(
          and(
            inArray(anexos.id, dados.anexoIds),
            eq(anexos.donoId, autorId),
            eq(anexos.grupoId, canal.grupoId),
            isNull(anexos.mensagemId),
          ),
        );
    }
  });
  return (await mensagemPorId(id))!;
}

/** A mensagem com o grupo do canal dela (para conferir permissões). */
export async function mensagemComGrupo(id: string) {
  const [linha] = await db
    .select({
      id: mensagens.id,
      canalId: mensagens.canalId,
      autorId: mensagens.autorId,
      grupoId: canais.grupoId,
      donoGrupo: grupos.donoId,
    })
    .from(mensagens)
    .innerJoin(canais, eq(canais.id, mensagens.canalId))
    .innerJoin(grupos, eq(grupos.id, canais.grupoId))
    .where(eq(mensagens.id, id))
    .limit(1);
  return linha ?? null;
}

/** Edita o texto. Só o autor; devolve null se não for dele. */
export async function editarMensagem(id: string, autorId: string, conteudo: string) {
  const [m] = await db
    .update(mensagens)
    .set({ conteudo, editadoEm: new Date() })
    .where(and(eq(mensagens.id, id), eq(mensagens.autorId, autorId)))
    .returning({ id: mensagens.id, canalId: mensagens.canalId, editadoEm: mensagens.editadoEm });
  return m ?? null;
}

/** Apaga a mensagem (reações e anexos vão junto). Quem pode apagar é conferido antes. */
export async function apagarMensagem(id: string) {
  await db.delete(mensagens).where(eq(mensagens.id, id));
}

/** Liga ou desliga a reação da pessoa. Devolve se ficou ligada. */
export async function alternarReacao(mensagemId: string, usuarioId: string, emoji: string) {
  const removidas = await db
    .delete(reacoes)
    .where(
      and(
        eq(reacoes.mensagemId, mensagemId),
        eq(reacoes.usuarioId, usuarioId),
        eq(reacoes.emoji, emoji),
      ),
    )
    .returning({ emoji: reacoes.emoji });
  if (removidas.length) return false;
  await db.insert(reacoes).values({ mensagemId, usuarioId, emoji }).onConflictDoNothing();
  return true;
}

// ── Anexos ──────────────────────────────────────────────────────────────

export async function criarAnexoPendente(dados: {
  donoId: string;
  grupoId: string;
  chave: string;
  nome: string;
  tipo: string;
  tamanho: number;
}) {
  const [a] = await db
    .insert(anexos)
    .values({ id: novoId(), ...dados })
    .returning();
  return a;
}

/** O anexo, se a pessoa pode vê-lo: membro do grupo (e, antes de enviado, só o dono). */
export async function anexoSePodeVer(anexoId: string, usuarioId: string) {
  const a = await db.query.anexos.findFirst({ where: eq(anexos.id, anexoId) });
  if (!a) return null;
  if (!a.mensagemId) return a.donoId === usuarioId ? a : null;
  return (await ehMembro(usuarioId, a.grupoId)) ? a : null;
}

// ── Convites ────────────────────────────────────────────────────────────

// Sem 0/O, 1/l/I: fácil de ler e digitar.
const ALFABETO = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function codigoConvite() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
}

export async function criarConvite(grupoId: string, criadoPor: string, dias = 7) {
  const [c] = await db
    .insert(convites)
    .values({
      codigo: codigoConvite(),
      grupoId,
      criadoPor,
      expiraEm: new Date(Date.now() + dias * 86_400_000),
    })
    .returning();
  return c;
}

export async function conviteComGrupo(codigo: string) {
  const [linha] = await db
    .select({ convite: convites, grupo: { id: grupos.id, nome: grupos.nome } })
    .from(convites)
    .innerJoin(grupos, eq(grupos.id, convites.grupoId))
    .where(eq(convites.codigo, codigo))
    .limit(1);
  return linha ?? null;
}

type ResultadoConvite = { ok: true; grupoId: string } | { ok: false; erro: string };

export async function aceitarConvite(codigo: string, usuarioId: string): Promise<ResultadoConvite> {
  return db.transaction(async (tx) => {
    const [c] = await tx.select().from(convites).where(eq(convites.codigo, codigo)).for("update");
    if (!c) return { ok: false, erro: "Convite não encontrado." };

    const jaMembro = await tx.query.membros.findFirst({
      where: and(eq(membros.grupoId, c.grupoId), eq(membros.usuarioId, usuarioId)),
    });
    if (jaMembro) return { ok: true, grupoId: c.grupoId };

    if (c.expiraEm && c.expiraEm < new Date()) return { ok: false, erro: "Este convite expirou." };
    if (c.usosMax !== null && c.usos >= c.usosMax) {
      return { ok: false, erro: "Este convite já foi usado o máximo de vezes." };
    }

    await tx.insert(membros).values({ grupoId: c.grupoId, usuarioId });
    await tx
      .update(convites)
      .set({ usos: sql`${convites.usos} + 1` })
      .where(eq(convites.codigo, codigo));
    return { ok: true, grupoId: c.grupoId };
  });
}

// ── Clipes ──────────────────────────────────────────────────────────────

export async function criarClipe(dados: {
  donoId: string;
  chave: string;
  tipo: string;
  tamanho: number;
  duracaoS: number;
  titulo: string | null;
  validadeMin: number;
}) {
  const { validadeMin, ...resto } = dados;
  const [c] = await db
    .insert(clipes)
    .values({ id: novoId(), ...resto, expiraEm: new Date(Date.now() + validadeMin * 60_000) })
    .returning();
  return c;
}

/** O clipe, se for da pessoa e ainda existir no armazenamento. */
export function clipeDoDono(id: string, donoId: string) {
  return db.query.clipes.findFirst({
    where: and(eq(clipes.id, id), eq(clipes.donoId, donoId), isNull(clipes.apagadoEm)),
  });
}

export async function marcarClipeApagado(id: string, enviadoDiscord = false) {
  const agora = new Date();
  await db
    .update(clipes)
    .set({ apagadoEm: agora, ...(enviadoDiscord ? { enviadoDiscordEm: agora } : {}) })
    .where(eq(clipes.id, id));
}

/** Clipes cujo link venceu e que ainda estão no armazenamento. */
export function clipesVencidos() {
  return db
    .select({ id: clipes.id, chave: clipes.chave })
    .from(clipes)
    .where(and(isNull(clipes.apagadoEm), lte(clipes.expiraEm, new Date())))
    .limit(100);
}

// ── Sessões abertas pelo /tela ──────────────────────────────────────────

export async function registrarSessaoDiscord(dados: {
  sala: string;
  canalDiscordId: string;
  mensagemDiscordId: string;
  formato: "cartao" | "texto";
  abertaPor: string;
  assunto: string | null;
}) {
  await db.insert(sessoesDiscord).values(dados).onConflictDoNothing();
}

/** Alguém entrou: marca o início (na primeira vez) e guarda o nome, sem repetir. */
export async function entrouNaSessao(sala: string, nome: string) {
  await db
    .update(sessoesDiscord)
    .set({
      iniciadaEm: sql`coalesce(${sessoesDiscord.iniciadaEm}, now())`,
      participantes: sql`case when ${nome} = any(${sessoesDiscord.participantes}) then ${sessoesDiscord.participantes} else array_append(${sessoesDiscord.participantes}, ${nome}) end`,
    })
    .where(and(eq(sessoesDiscord.sala, sala), isNull(sessoesDiscord.encerradaEm)));
}

export async function saiuDaSessao(sala: string) {
  await db
    .update(sessoesDiscord)
    .set({ ultimaSaidaEm: new Date() })
    .where(and(eq(sessoesDiscord.sala, sala), isNull(sessoesDiscord.encerradaEm)));
}

/** Fecha a sessão (uma vez só) e devolve os dados para o aviso; null se não há o que avisar. */
export async function encerrarSessao(sala: string) {
  const [s] = await db
    .update(sessoesDiscord)
    .set({ encerradaEm: new Date() })
    .where(and(eq(sessoesDiscord.sala, sala), isNull(sessoesDiscord.encerradaEm)))
    .returning();
  return s ?? null;
}
