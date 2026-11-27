"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useDataChannel } from "@livekit/components-react";

// Reações vão pelo canal de dados da própria sala do LiveKit, sem passar
// pela API. Mensagem: {"r":"<id>"} no tópico "reacao".
const TOPICO = "reacao";

export const REACOES = [
  { id: "kkkk", rotulo: "kkkk", texto: true },
  { id: "risada", rotulo: "😂" },
  { id: "fogo", rotulo: "🔥" },
  { id: "coracao", rotulo: "❤️" },
  { id: "palmas", rotulo: "👏" },
  { id: "susto", rotulo: "😮" },
  { id: "caveira", rotulo: "💀" },
] as const;

type ReacaoId = (typeof REACOES)[number]["id"];
type Flutuante = { chave: number; id: ReacaoId; x: number; nome: string };

const IDS = new Set<string>(REACOES.map((r) => r.id));
const DURACAO_MS = 2600;
const MAX_NA_TELA = 40;
// Quem reage: no máximo 8 reações a cada 2 s, para não virar spam.
const LIMITE = { qtd: 8, janelaMs: 2000 };

const codificador = new TextEncoder();
const decodificador = new TextDecoder();

export function useReacoes() {
  const [flutuando, setFlutuando] = useState<Flutuante[]>([]);
  const proxima = useRef(0);
  const enviadas = useRef<number[]>([]);

  const mostrar = useCallback((id: ReacaoId, nome: string) => {
    const chave = proxima.current++;
    const x = 8 + Math.random() * 84;
    setFlutuando((lista) => [...lista.slice(-(MAX_NA_TELA - 1)), { chave, id, x, nome }]);
    setTimeout(() => setFlutuando((lista) => lista.filter((f) => f.chave !== chave)), DURACAO_MS);
  }, []);

  const { send } = useDataChannel(TOPICO, (msg) => {
    try {
      const { r } = JSON.parse(decodificador.decode(msg.payload));
      if (typeof r === "string" && IDS.has(r)) {
        mostrar(r as ReacaoId, msg.from?.name || msg.from?.identity || "");
      }
    } catch {
      // mensagem inválida: ignora
    }
  });

  const reagir = useCallback(
    (id: ReacaoId) => {
      const agora = Date.now();
      enviadas.current = enviadas.current.filter((t) => agora - t < LIMITE.janelaMs);
      if (enviadas.current.length >= LIMITE.qtd) return;
      enviadas.current.push(agora);
      mostrar(id, "Você");
      // Sem garantia de entrega: uma reação perdida não faz falta, e chega mais rápido.
      send(codificador.encode(JSON.stringify({ r: id })), { reliable: false, topic: TOPICO }).catch(
        () => {},
      );
    },
    [mostrar, send],
  );

  // Atalhos: teclas 1 a 7, fora de campos de texto.
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      const alvo = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || alvo.closest("input, textarea, [contenteditable]")) {
        return;
      }
      const r = REACOES[Number(e.key) - 1];
      if (r) reagir(r.id);
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [reagir]);

  return { flutuando, reagir };
}

/** Camada por cima do palco onde as reações sobem. */
export function CamadaReacoes({ flutuando }: { flutuando: Flutuante[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {flutuando.map((f) => {
        const r = REACOES.find((x) => x.id === f.id)!;
        return (
          <div
            key={f.chave}
            className="reacao-sobe absolute bottom-[4%] flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${f.x}%` }}
          >
            {"texto" in r ? (
              <span className="rounded-2xl bg-superficie/90 px-3 py-1.5 text-sm font-bold">
                {r.rotulo}
              </span>
            ) : (
              <span className="text-4xl drop-shadow-[0_2px_6px_rgba(0,0,0,.5)]">{r.rotulo}</span>
            )}
            <span className="mt-0.5 rounded bg-palco/70 px-1.5 text-[10px] font-semibold text-suave">
              {f.nome}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Botão da barra de controles que abre a paleta de reações. */
export function BotaoReacoes({ onReagir }: { onReagir: (id: ReacaoId) => void }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    function fora(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setAberto(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setAberto((a) => !a)}
        aria-label="Reagir"
        aria-expanded={aberto}
        title="Reagir (teclas 1 a 7)"
        className={`flex h-11 w-11 items-center justify-center rounded-xl ${
          aberto ? "bg-anotacao/15 text-anotacao" : "bg-superficie text-texto hover:bg-superficie-2"
        }`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
        </svg>
      </button>
      {aberto && (
        <div
          role="menu"
          aria-label="Reações"
          className="absolute bottom-full left-1/2 z-10 mb-2 flex -translate-x-1/2 gap-1 rounded-xl border border-borda bg-painel p-1.5 shadow-lg"
        >
          {REACOES.map((r, i) => (
            <button
              key={r.id}
              role="menuitem"
              onClick={() => onReagir(r.id)}
              title={`${r.rotulo} (tecla ${i + 1})`}
              className={`flex h-10 min-w-10 items-center justify-center rounded-lg px-1.5 hover:bg-superficie ${
                "texto" in r ? "text-sm font-bold" : "text-2xl"
              }`}
            >
              {r.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
