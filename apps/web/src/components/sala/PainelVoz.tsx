"use client";

import { useIsMuted, useIsSpeaking } from "@livekit/components-react";
import { Track, type Participant } from "livekit-client";
import { corDe } from "@/lib/sala";

export function PainelVoz({
  participantes,
  transmitindo,
}: {
  participantes: Participant[];
  transmitindo: Set<string>;
}) {
  return (
    <aside aria-label="Sala" className="flex max-w-full flex-[1_0_320px] flex-col bg-painel">
      <div className="border-b border-fundo px-5 pb-4 pt-5">
        <div className="mb-3 text-xs font-semibold tracking-[.06em] text-apagado">
          NA VOZ · {participantes.length}
        </div>
        <ul className="grid grid-cols-4 gap-2 text-center text-xs">
          {participantes.map((p) => (
            <Pessoa key={p.identity} p={p} transmitindo={transmitindo.has(p.identity)} />
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3 px-5 py-5 text-sm leading-relaxed text-suave">
        <h2 className="text-xs font-semibold tracking-[.06em] text-apagado">ÁUDIO DA TELA</h2>
        <p>
          No Chrome ou Edge, deixe marcada a opção <b className="text-texto">Compartilhar áudio</b>{" "}
          no seletor.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b className="text-texto">Aba:</b> leva o áudio da aba (ótimo para vídeo e filme).
          </li>
          <li>
            <b className="text-texto">Tela inteira no Windows:</b> leva o áudio do sistema todo.
          </li>
          <li>
            <b className="text-texto">Janela avulsa</b> e Mac/Linux: em geral sem áudio. O app
            desktop resolve isso depois.
          </li>
        </ul>
        <p className="text-apagado">Reações: botão de carinha ou teclas 1 a 7. Chat da sala e desenho na tela chegam nas próximas fases.</p>
      </div>
    </aside>
  );
}

function Pessoa({ p, transmitindo }: { p: Participant; transmitindo: boolean }) {
  const falando = useIsSpeaking(p);
  const mudo = useIsMuted({ participant: p, source: Track.Source.Microphone });
  const nome = p.name || p.identity;
  const cor = corDe(p.identity);

  return (
    <li className="min-w-0">
      <span
        className="inline-flex h-11 w-11 items-center justify-center rounded-full font-bold text-[#0E1014] transition-shadow"
        style={{
          background: cor,
          boxShadow: falando ? `0 0 0 3px var(--color-painel), 0 0 0 5px ${cor}` : undefined,
        }}
        title={falando ? `${nome} está falando` : nome}
      >
        {nome.charAt(0).toUpperCase()}
      </span>
      <div className={`mt-1.5 truncate ${mudo ? "text-suave" : ""}`}>
        {p.isLocal ? `${nome} (você)` : nome}
      </div>
      {(mudo || transmitindo) && (
        <div className={`truncate text-[11px] ${transmitindo ? "text-aovivo" : "text-apagado"}`}>
          {transmitindo ? "na tela" : "mudo"}
        </div>
      )}
    </li>
  );
}
