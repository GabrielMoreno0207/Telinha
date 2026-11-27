// Protocolo do gateway (Socket.io) entre o app web e apps/gateway.
// Os dois lados usam estes tipos, então um evento com nome ou formato
// errado vira erro de compilação.

export const MENSAGEM_MAX = 2000;
/**
 * Envio de anexos no chat. Desligado: a Telinha é para compartilhar tela, e
 * clipes vão para o Discord. Os anexos já enviados continuam aparecendo.
 * Para religar, troque para true (web e gateway leem daqui).
 */
export const ANEXOS_ATIVOS = false;
export const ANEXOS_POR_MENSAGEM = 10;
export const ANEXO_MAX_BYTES = 25 * 1024 * 1024; // 25 MB

/** Emojis que dá para usar como reação a uma mensagem. */
export const EMOJIS_REACAO = ["👍", "❤️", "😂", "😮", "😢", "🔥", "👀", "✅"] as const;

/** Menção a uma pessoa dentro do texto: <@usuarioId>. */
export const MENCAO_RE = /<@([0-9A-Z]{26})>/g;

/** Onde a pessoa está na voz. Uma pessoa fica em no máximo um canal de voz. */
export type EstadoVoz = {
  canalId: string;
  transmitindo: boolean;
  mudo: boolean;
};

export type AutorMensagem = { id: string; nome: string; avatarUrl: string | null };

export type AnexoGateway = {
  id: string;
  nome: string;
  tipo: string; // MIME
  tamanho: number;
};

export type ReacaoGateway = { emoji: string; usuarios: string[] };

/** A mensagem respondida, resumida (ou null se foi apagada). */
export type RespostaGateway = {
  id: string;
  autor: AutorMensagem | null;
  trecho: string | null;
};

export type MensagemGateway = {
  id: string;
  canalId: string;
  conteudo: string;
  criadoEm: string; // ISO
  editadoEm: string | null;
  autor: AutorMensagem;
  resposta: RespostaGateway | null;
  reacoes: ReacaoGateway[];
  anexos: AnexoGateway[];
};

export type EstadoGrupo = {
  /** IDs de quem está online agora. */
  online: string[];
  /** Quem está em algum canal de voz do grupo: usuarioId → estado. */
  voz: Record<string, EstadoVoz>;
};

type Resposta<T = object> = (r: ({ ok: true } & T) | { ok: false; erro: string }) => void;

/** Eventos que o servidor manda para o navegador. */
export interface EventosServidor {
  "mensagem:nova": (m: MensagemGateway) => void;
  "mensagem:editada": (p: { id: string; canalId: string; conteudo: string; editadoEm: string }) => void;
  "mensagem:apagada": (p: { id: string; canalId: string }) => void;
  reacao: (p: { mensagemId: string; canalId: string; emoji: string; usuarioId: string; ativa: boolean }) => void;
  digitando: (p: { canalId: string; usuarioId: string }) => void;
  presenca: (p: { grupoId: string; usuarioId: string; online: boolean }) => void;
  voz: (p: { grupoId: string; usuarioId: string; estado: EstadoVoz | null }) => void;
  /** Canais ou membros do grupo mudaram: hora de recarregar a lista. */
  "grupo:atualizado": (p: { grupoId: string }) => void;
}

/** Eventos que o navegador manda para o servidor. */
export interface EventosCliente {
  "grupo:estado": (grupoId: string, responder: Resposta<{ estado: EstadoGrupo }>) => void;
  "mensagem:enviar": (
    p: { canalId: string; conteudo: string; respostaA?: string; anexos?: string[] },
    responder: Resposta<{ mensagem: MensagemGateway }>,
  ) => void;
  "mensagem:editar": (p: { id: string; conteudo: string }, responder: Resposta) => void;
  "mensagem:apagar": (id: string, responder: Resposta) => void;
  "reacao:alternar": (p: { mensagemId: string; emoji: string }, responder: Resposta) => void;
  digitando: (canalId: string) => void;
  /** Entrou, saiu ou mudou algo na voz (null = saiu). */
  "voz:estado": (estado: EstadoVoz | null) => void;
  /** Depois de criar um grupo ou aceitar convite: o servidor revê os grupos da pessoa. */
  "grupos:sincronizar": () => void;
  /** Avisa o grupo que canais ou membros mudaram. */
  "grupo:avisar": (grupoId: string) => void;
}
