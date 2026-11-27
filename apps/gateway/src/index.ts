// Gateway de tempo real da Telinha: chat, presença e quem está em cada canal de voz.
//
// - Autenticação: o app web dá um token curto (/api/gateway/token, assinado
//   com GATEWAY_SECRET); o gateway confere e sabe quem é a pessoa.
// - Cada conexão entra na sala "grupo:<id>" de cada grupo da pessoa;
//   eventos do grupo vão para essa sala.
// - Presença e voz ficam no Redis, e o adaptador Redis do Socket.io deixa
//   rodar mais de um gateway lado a lado quando precisar.

import { createServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";
import { jwtVerify } from "jose";
import { z } from "zod";
import {
  canalSeMembro,
  alternarReacao,
  apagarMensagem,
  criarMensagem,
  editarMensagem,
  ehMembro,
  gruposDoUsuario,
  membrosDoGrupo,
  mensagemComGrupo,
  type MensagemCompleta,
} from "@telinha/db";
import {
  ANEXOS_ATIVOS,
  ANEXOS_POR_MENSAGEM,
  EMOJIS_REACAO,
  MENSAGEM_MAX,
  type EstadoVoz,
  type EventosCliente,
  type EventosServidor,
  type MensagemGateway,
} from "@telinha/shared";

const PORTA = Number(process.env.PORTA ?? 3001);
const ORIGENS = (process.env.ORIGENS ?? "http://localhost:3000").split(",").map((o) => o.trim());
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const segredo = process.env.GATEWAY_SECRET;
if (!segredo) {
  console.error("[gateway] GATEWAY_SECRET não definido em apps/gateway/.env");
  process.exit(1);
}
const chave = new TextEncoder().encode(segredo);

type Dados = {
  usuario: { id: string; nome: string };
  grupos: Set<string>;
  /** Grupo do canal de voz em que esta conexão está, se estiver. */
  vozGrupo: string | null;
  enviadas: number[];
};
type Conexao = Socket<EventosCliente, EventosServidor, Record<string, never>, Dados>;

// ── Redis ───────────────────────────────────────────────────────────────
const redis = createClient({ url: REDIS_URL });
const sub = redis.duplicate();
redis.on("error", (e) => console.error("[gateway] redis:", e.message));
sub.on("error", (e) => console.error("[gateway] redis (sub):", e.message));
await Promise.all([redis.connect(), sub.connect()]);

// Chaves: "online" (hash usuarioId → nº de conexões) e "voz:<grupoId>" (hash usuarioId → estado).
// Com um gateway só, começar limpo evita presença fantasma de uma execução anterior.
// Com vários, isto teria de virar expiração por conexão.
const antigas = await redis.keys("voz:*");
await redis.del(["online", ...antigas]);

// ── Servidor ────────────────────────────────────────────────────────────
const http = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/plain" }).end("telinha gateway ok");
});
const io = new Server<EventosCliente, EventosServidor, Record<string, never>, Dados>(http, {
  cors: { origin: ORIGENS },
  adapter: createAdapter(redis, sub),
});

const salaGrupo = (id: string) => `grupo:${id}`;

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string") throw new Error("sem token");
    const { payload } = await jwtVerify(token, chave, { algorithms: ["HS256"] });
    if (!payload.sub) throw new Error("token sem usuário");
    socket.data.usuario = { id: payload.sub, nome: String(payload.nome ?? "") };
    socket.data.grupos = new Set();
    socket.data.vozGrupo = null;
    socket.data.enviadas = [];
  } catch {
    return next(new Error("nao-autorizado"));
  }
  // Entra nas salas dos grupos ainda aqui, antes de aceitar a conexão: assim
  // nenhum evento que o navegador mande logo ao conectar chega antes dos handlers.
  try {
    await sincronizarGrupos(socket);
    next();
  } catch (e) {
    console.error("[gateway] erro ao carregar grupos:", (e as Error).message);
    next(new Error("erro-interno"));
  }
});

async function sincronizarGrupos(socket: Conexao) {
  const grupos = await gruposDoUsuario(socket.data.usuario.id);
  const ids = new Set(grupos.map((g) => g.id));
  for (const id of socket.data.grupos) if (!ids.has(id)) socket.leave(salaGrupo(id));
  for (const id of ids) socket.join(salaGrupo(id));
  socket.data.grupos = ids;
}

function avisarPresenca(socket: Conexao, online: boolean) {
  for (const grupoId of socket.data.grupos) {
    io.to(salaGrupo(grupoId)).emit("presenca", { grupoId, usuarioId: socket.data.usuario.id, online });
  }
}

async function sairDaVoz(socket: Conexao) {
  const grupoId = socket.data.vozGrupo;
  if (!grupoId) return;
  socket.data.vozGrupo = null;
  const uid = socket.data.usuario.id;
  // Só apaga se o estado guardado ainda for desta conexão (outra aba pode ter assumido).
  const atual = await redis.hGet(`voz:${grupoId}`, uid);
  if (atual && JSON.parse(atual).socketId === socket.id) {
    await redis.hDel(`voz:${grupoId}`, uid);
    io.to(salaGrupo(grupoId)).emit("voz", { grupoId, usuarioId: uid, estado: null });
  }
}

function paraGateway(m: MensagemCompleta): MensagemGateway {
  return {
    ...m,
    criadoEm: m.criadoEm.toISOString(),
    editadoEm: m.editadoEm ? m.editadoEm.toISOString() : null,
  };
}

const id = z.string().regex(/^[0-9A-Z]{26}$/);
const esquemaMensagem = z
  .object({
    canalId: id,
    conteudo: z.string().trim().max(MENSAGEM_MAX),
    respostaA: id.optional(),
    anexos: z.array(id).max(ANEXOS_POR_MENSAGEM).optional(),
  })
  // Texto vazio só vale se tiver anexo.
  .refine((m) => m.conteudo.length > 0 || (m.anexos?.length ?? 0) > 0);
const esquemaEdicao = z.object({ id, conteudo: z.string().trim().min(1).max(MENSAGEM_MAX) });
const esquemaReacao = z.object({ mensagemId: id, emoji: z.enum(EMOJIS_REACAO) });
const esquemaVoz = z
  .object({ canalId: id, transmitindo: z.boolean(), mudo: z.boolean() })
  .nullable();

// No máximo 5 mensagens a cada 3 s por conexão.
function podeEnviar(socket: Conexao) {
  const agora = Date.now();
  socket.data.enviadas = socket.data.enviadas.filter((t) => agora - t < 3000);
  if (socket.data.enviadas.length >= 5) return false;
  socket.data.enviadas.push(agora);
  return true;
}

// Os handlers são registrados de forma síncrona, sem await antes deles:
// um evento que chega cedo nunca fica sem dono.
io.on("connection", (socket: Conexao) => {
  const uid = socket.data.usuario.id;

  socket.on("grupos:sincronizar", () => {
    sincronizarGrupos(socket).catch(() => {});
  });

  socket.on("grupo:avisar", async (grupoId) => {
    if (typeof grupoId === "string" && (await ehMembro(uid, grupoId))) {
      io.to(salaGrupo(grupoId)).emit("grupo:atualizado", { grupoId });
    }
  });

  socket.on("grupo:estado", async (grupoId, responder) => {
    if (typeof responder !== "function") return;
    if (typeof grupoId !== "string" || !(await ehMembro(uid, grupoId))) {
      return responder({ ok: false, erro: "Você não é membro deste grupo." });
    }
    const membros = await membrosDoGrupo(grupoId);
    const contagens = membros.length ? await redis.hmGet("online", membros.map((m) => m.id)) : [];
    const online = membros.filter((_, i) => Number(contagens[i] ?? 0) > 0).map((m) => m.id);
    const brutos = await redis.hGetAll(`voz:${grupoId}`);
    const voz: Record<string, EstadoVoz> = {};
    for (const [id, json] of Object.entries(brutos)) {
      const { canalId, transmitindo, mudo } = JSON.parse(json);
      voz[id] = { canalId, transmitindo, mudo };
    }
    responder({ ok: true, estado: { online, voz } });
  });

  socket.on("mensagem:enviar", async (p, responder) => {
    if (typeof responder !== "function") return;
    const dados = esquemaMensagem.safeParse(p);
    if (!dados.success) return responder({ ok: false, erro: "Mensagem inválida." });
    if (!podeEnviar(socket)) return responder({ ok: false, erro: "Calma! Muitas mensagens seguidas." });
    if (!ANEXOS_ATIVOS && dados.data.anexos?.length) {
      return responder({ ok: false, erro: "Envio de arquivos está desativado." });
    }

    const canal = await canalSeMembro(uid, dados.data.canalId);
    if (!canal || canal.tipo !== "texto") return responder({ ok: false, erro: "Canal não encontrado." });

    const mensagem = paraGateway(
      await criarMensagem({
        canal,
        autorId: uid,
        conteudo: dados.data.conteudo,
        respostaA: dados.data.respostaA,
        anexoIds: dados.data.anexos,
      }),
    );
    io.to(salaGrupo(canal.grupoId)).emit("mensagem:nova", mensagem);
    responder({ ok: true, mensagem });
  });

  // Editar: só quem escreveu.
  socket.on("mensagem:editar", async (p, responder) => {
    if (typeof responder !== "function") return;
    const dados = esquemaEdicao.safeParse(p);
    if (!dados.success) return responder({ ok: false, erro: "Mensagem inválida." });
    const alvo = await mensagemComGrupo(dados.data.id);
    if (!alvo || alvo.autorId !== uid) return responder({ ok: false, erro: "Só quem escreveu pode editar." });
    const editada = await editarMensagem(alvo.id, uid, dados.data.conteudo);
    if (!editada?.editadoEm) return responder({ ok: false, erro: "Não deu para editar." });
    io.to(salaGrupo(alvo.grupoId)).emit("mensagem:editada", {
      id: alvo.id,
      canalId: alvo.canalId,
      conteudo: dados.data.conteudo,
      editadoEm: editada.editadoEm.toISOString(),
    });
    responder({ ok: true });
  });

  // Apagar: quem escreveu ou quem criou o grupo.
  socket.on("mensagem:apagar", async (mensagemId, responder) => {
    if (typeof responder !== "function") return;
    if (!id.safeParse(mensagemId).success) return responder({ ok: false, erro: "Mensagem inválida." });
    const alvo = await mensagemComGrupo(mensagemId);
    if (!alvo || (alvo.autorId !== uid && alvo.donoGrupo !== uid)) {
      return responder({ ok: false, erro: "Você não pode apagar esta mensagem." });
    }
    await apagarMensagem(alvo.id);
    io.to(salaGrupo(alvo.grupoId)).emit("mensagem:apagada", { id: alvo.id, canalId: alvo.canalId });
    responder({ ok: true });
  });

  socket.on("reacao:alternar", async (p, responder) => {
    if (typeof responder !== "function") return;
    const dados = esquemaReacao.safeParse(p);
    if (!dados.success) return responder({ ok: false, erro: "Reação inválida." });
    const alvo = await mensagemComGrupo(dados.data.mensagemId);
    if (!alvo || !(await ehMembro(uid, alvo.grupoId))) {
      return responder({ ok: false, erro: "Mensagem não encontrada." });
    }
    const ativa = await alternarReacao(alvo.id, uid, dados.data.emoji);
    io.to(salaGrupo(alvo.grupoId)).emit("reacao", {
      mensagemId: alvo.id,
      canalId: alvo.canalId,
      emoji: dados.data.emoji,
      usuarioId: uid,
      ativa,
    });
    responder({ ok: true });
  });

  // "Fulano está digitando…": repassa para o grupo, menos para quem digita.
  // O navegador manda no máximo um a cada 3 s; aqui só confere o canal.
  socket.on("digitando", async (canalId) => {
    if (!id.safeParse(canalId).success) return;
    const canal = await canalSeMembro(uid, canalId);
    if (canal?.tipo === "texto") {
      socket.to(salaGrupo(canal.grupoId)).emit("digitando", { canalId, usuarioId: uid });
    }
  });

  socket.on("voz:estado", async (bruto) => {
    const dados = esquemaVoz.safeParse(bruto);
    if (!dados.success) return;
    const estado = dados.data;
    if (!estado) return sairDaVoz(socket);

    const canal = await canalSeMembro(uid, estado.canalId);
    if (!canal || canal.tipo !== "voz") return;
    if (socket.data.vozGrupo && socket.data.vozGrupo !== canal.grupoId) await sairDaVoz(socket);

    socket.data.vozGrupo = canal.grupoId;
    await redis.hSet(`voz:${canal.grupoId}`, uid, JSON.stringify({ ...estado, socketId: socket.id }));
    io.to(salaGrupo(canal.grupoId)).emit("voz", { grupoId: canal.grupoId, usuarioId: uid, estado });
  });

  redis
    .hIncrBy("online", uid, 1)
    .then((n) => n === 1 && avisarPresenca(socket, true))
    .catch(() => {});

  socket.on("disconnect", async () => {
    await sairDaVoz(socket);
    const restantes = await redis.hIncrBy("online", uid, -1);
    if (restantes <= 0) {
      await redis.hDel("online", uid);
      avisarPresenca(socket, false);
    }
  });
});

http.listen(PORTA, () => {
  console.log(`[gateway] ouvindo em http://localhost:${PORTA} (origens: ${ORIGENS.join(", ")})`);
});
