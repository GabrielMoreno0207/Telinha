"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import {
  LiveKitRoom,
  useConnectionState,
  useLocalParticipant,
} from "@livekit/components-react";
import { ConnectionState, DisconnectReason } from "livekit-client";
import type {
  EstadoGrupo,
  EstadoVoz,
  EventosCliente,
  EventosServidor,
  MensagemGateway,
} from "@telinha/shared";
import { OPCOES_SALA } from "@/lib/sala-opcoes";
import { ControlesVozProvider } from "../sala/ControlesVoz";

// O "cérebro" da plataforma, montado uma vez em /g e vivo enquanto a
// pessoa navega entre grupos e canais:
// - conexão com o gateway (chat, presença, quem está na voz);
// - a conexão de voz (LiveKit), que continua ao trocar de canal de texto.

export type UsuarioLogado = { id: string; nome: string; avatarUrl: string | null };
type Gateway = Socket<EventosServidor, EventosCliente>;

/** Tudo o que acontece num canal de texto, vindo do gateway. */
export type EventoChat =
  | { tipo: "nova"; mensagem: MensagemGateway }
  | Parameters<EventosServidor["mensagem:editada"]>[0] & { tipo: "editada" }
  | Parameters<EventosServidor["mensagem:apagada"]>[0] & { tipo: "apagada" }
  | Parameters<EventosServidor["reacao"]>[0] & { tipo: "reacao" }
  | Parameters<EventosServidor["digitando"]>[0] & { tipo: "digitando" };
type CanalDeVoz = { id: string; grupoId: string; nome: string };

type Contexto = {
  usuario: UsuarioLogado;
  gateway: Gateway | null;
  gatewayOnline: boolean;
  /** Presença e voz por grupo (preenchido por carregarGrupo). */
  estados: Record<string, EstadoGrupo>;
  carregarGrupo: (grupoId: string) => void;
  /** Assina os eventos de chat; devolve a função que cancela. */
  aoEventoChat: (fn: (e: EventoChat) => void) => () => void;
  /** Canal de voz em que a pessoa está (ou entrando). */
  voz: CanalDeVoz | null;
  erroVoz: string | null;
  entrarVoz: (canal: CanalDeVoz) => Promise<void>;
  sairVoz: () => void;
};

const Ctx = createContext<Contexto | null>(null);

export function usePlataforma() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePlataforma fora da <Plataforma>");
  return c;
}

const vazio: EstadoGrupo = { online: [], voz: {} };

export function Plataforma({
  usuario,
  children,
}: {
  usuario: UsuarioLogado;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [gateway, setGateway] = useState<Gateway | null>(null);
  const [gatewayOnline, setGatewayOnline] = useState(false);
  const [estados, setEstados] = useState<Record<string, EstadoGrupo>>({});
  const ouvintes = useRef(new Set<(e: EventoChat) => void>());

  // ── Gateway ────────────────────────────────────────────────────────────
  useEffect(() => {
    let socket: Gateway | null = null;
    let cancelado = false;

    (async () => {
      const r = await fetch("/api/gateway/token").then((x) => x.json()).catch(() => null);
      if (cancelado || !r?.url) return;
      socket = io(r.url, {
        transports: ["websocket"],
        // Pede um token novo a cada (re)conexão: o token dura só 2 minutos.
        auth: (cb) => {
          fetch("/api/gateway/token")
            .then((x) => x.json())
            .then((d) => cb({ token: d.token }))
            .catch(() => cb({}));
        },
      });

      socket.on("connect", () => setGatewayOnline(true));
      socket.on("disconnect", () => setGatewayOnline(false));
      const repassar = (e: EventoChat) => ouvintes.current.forEach((fn) => fn(e));
      socket.on("mensagem:nova", (mensagem) => repassar({ tipo: "nova", mensagem }));
      socket.on("mensagem:editada", (p) => repassar({ tipo: "editada", ...p }));
      socket.on("mensagem:apagada", (p) => repassar({ tipo: "apagada", ...p }));
      socket.on("reacao", (p) => repassar({ tipo: "reacao", ...p }));
      socket.on("digitando", (p) => repassar({ tipo: "digitando", ...p }));
      socket.on("presenca", ({ grupoId, usuarioId, online }) =>
        setEstados((e) => {
          const atual = e[grupoId];
          if (!atual) return e;
          const lista = new Set(atual.online);
          if (online) lista.add(usuarioId);
          else lista.delete(usuarioId);
          return { ...e, [grupoId]: { ...atual, online: [...lista] } };
        }),
      );
      socket.on("voz", ({ grupoId, usuarioId, estado }) =>
        setEstados((e) => {
          const atual = e[grupoId] ?? vazio;
          const voz = { ...atual.voz };
          if (estado) voz[usuarioId] = estado;
          else delete voz[usuarioId];
          return { ...e, [grupoId]: { ...atual, voz } };
        }),
      );
      // Canais ou membros mudaram: recarrega os dados da página.
      socket.on("grupo:atualizado", () => router.refresh());
      setGateway(socket);
    })();

    return () => {
      cancelado = true;
      socket?.disconnect();
      setGateway(null);
    };
  }, [router]);

  const gruposVistos = useRef(new Set<string>());
  const carregarGrupo = useCallback(
    (grupoId: string) => {
      gruposVistos.current.add(grupoId);
      gateway?.emit("grupo:estado", grupoId, (r) => {
        if (r.ok) setEstados((e) => ({ ...e, [grupoId]: r.estado }));
      });
    },
    [gateway],
  );

  // Ao reconectar, o estado pode ter mudado: recarrega os grupos já vistos.
  useEffect(() => {
    if (!gatewayOnline) return;
    for (const id of gruposVistos.current) carregarGrupo(id);
  }, [gatewayOnline, carregarGrupo]);

  const aoEventoChat = useCallback((fn: (e: EventoChat) => void) => {
    ouvintes.current.add(fn);
    return () => {
      ouvintes.current.delete(fn);
    };
  }, []);

  // ── Voz ────────────────────────────────────────────────────────────────
  const [voz, setVoz] = useState<CanalDeVoz | null>(null);
  const [conexao, setConexao] = useState<{ token: string; url: string } | null>(null);
  const [erroVoz, setErroVoz] = useState<string | null>(null);
  const conectouVoz = useRef(false);

  const sairVoz = useCallback(() => {
    setConexao(null);
    setVoz(null);
  }, []);

  const entrarVoz = useCallback(
    async (canal: CanalDeVoz) => {
      if (voz?.id === canal.id) return;
      setErroVoz(null);
      // Trocar de canal: desconecta do anterior antes de entrar no novo.
      if (conexao) {
        setConexao(null);
        await new Promise((r) => setTimeout(r, 50));
      }
      setVoz(canal);
      const r = await fetch(`/api/token?canal=${encodeURIComponent(canal.id)}`);
      const dados = await r.json().catch(() => ({}));
      if (!r.ok) {
        setVoz(null);
        setErroVoz(dados.erro ?? "Não deu para entrar no canal de voz.");
        return;
      }
      setConexao({ token: dados.token, url: dados.url });
    },
    [conexao, voz],
  );

  const valor = useMemo<Contexto>(
    () => ({
      usuario,
      gateway,
      gatewayOnline,
      estados,
      carregarGrupo,
      aoEventoChat,
      voz,
      erroVoz,
      entrarVoz,
      sairVoz,
    }),
    [usuario, gateway, gatewayOnline, estados, carregarGrupo, aoEventoChat, voz, erroVoz, entrarVoz, sairVoz],
  );

  const podeMic = typeof window !== "undefined" && window.isSecureContext;

  return (
    <Ctx.Provider value={valor}>
      <LiveKitRoom
        token={conexao?.token}
        serverUrl={conexao?.url}
        connect={!!conexao}
        audio={podeMic}
        video={false}
        options={OPCOES_SALA}
        onConnected={() => {
          conectouVoz.current = true;
        }}
        onDisconnected={(motivo) => {
          // Caiu sem a pessoa ter pedido: avisa, em vez de sumir calado.
          if (motivo !== DisconnectReason.CLIENT_INITIATED) {
            setErroVoz(
              conectouVoz.current
                ? "A conexão de voz caiu. Entre de novo no canal."
                : "Não deu para conectar na voz. O servidor de mídia (LiveKit) está no ar e alcançável?",
            );
          }
          conectouVoz.current = false;
          setConexao(null);
          setVoz(null);
        }}
        onError={(e) => setErroVoz(e.message)}
        className="h-full"
      >
        <ControlesVozProvider>
          {children}
          <SincronizarVoz />
        </ControlesVozProvider>
      </LiveKitRoom>
    </Ctx.Provider>
  );
}

/** Conta ao gateway onde a pessoa está na voz, se está mudo e se transmite. */
function SincronizarVoz() {
  const { gateway, gatewayOnline, voz } = usePlataforma();
  const estado = useConnectionState();
  const { isMicrophoneEnabled, isScreenShareEnabled } = useLocalParticipant();
  const conectado = estado === ConnectionState.Connected;

  useEffect(() => {
    if (!gateway || !gatewayOnline) return;
    const atual: EstadoVoz | null =
      voz && conectado
        ? { canalId: voz.id, transmitindo: isScreenShareEnabled, mudo: !isMicrophoneEnabled }
        : null;
    gateway.emit("voz:estado", atual);
  }, [gateway, gatewayOnline, voz, conectado, isMicrophoneEnabled, isScreenShareEnabled]);

  return null;
}
