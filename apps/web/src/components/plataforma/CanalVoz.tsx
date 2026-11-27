"use client";

import { useConnectionState } from "@livekit/components-react";
import { ConnectionState } from "livekit-client";
import { SalaAoVivo } from "../sala/SalaAoVivo";
import { usePlataforma } from "./Plataforma";
import { Avatar, classeBotaoPrincipal } from "./comum";
import { IconeAltoFalante } from "./BarraCanais";
import type { CanalResumo, MembroResumo } from "./tipos";

/**
 * Canal de voz. Se a pessoa está nele, mostra a sala ao vivo (palco, telas,
 * reações). Se não, mostra quem está lá e o botão de entrar.
 */
export function CanalVoz({ canal, membros }: { canal: CanalResumo; membros: MembroResumo[] }) {
  const { voz, entrarVoz, estados, erroVoz } = usePlataforma();
  const estado = useConnectionState();
  const aqui = voz?.id === canal.id;

  if (aqui && estado !== ConnectionState.Disconnected) {
    return (
      <main className="min-w-0 flex-1 overflow-y-auto">
        <SalaAoVivo titulo={canal.nome} embutida />
      </main>
    );
  }

  const porId = new Map(membros.map((m) => [m.id, m]));
  const dentro = Object.entries(estados[canal.grupoId]?.voz ?? {}).filter(([, e]) => e.canalId === canal.id);
  const telas = dentro.filter(([, e]) => e.transmitindo).length;

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-14 flex-none items-center gap-3 border-b border-[#12151A] px-5">
        <IconeAltoFalante />
        <h1 className="font-display text-[17px] font-bold">{canal.nome}</h1>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center">
        {dentro.length > 0 ? (
          <>
            <div className="flex flex-wrap justify-center gap-4">
              {dentro.map(([id, e]) => {
                const m = porId.get(id);
                return (
                  <div key={id} className="flex w-20 flex-col items-center gap-1.5">
                    <Avatar id={id} nome={m?.nome ?? "?"} url={m?.avatarUrl} tamanho={56} />
                    <span className="w-full truncate text-sm">{m?.nome ?? "Alguém"}</span>
                    {e.transmitindo && (
                      <span className="rounded bg-aovivo px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#1A0A08]">AO VIVO</span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-suave">
              {dentro.length === 1 ? "1 pessoa" : `${dentro.length} pessoas`} na voz
              {telas > 0 && ` · ${telas} ${telas === 1 ? "tela" : "telas"} ao vivo`}
            </p>
          </>
        ) : (
          <p className="text-suave">Ninguém na voz ainda. Entre e chame a galera.</p>
        )}
        <button
          onClick={() => entrarVoz({ id: canal.id, grupoId: canal.grupoId, nome: canal.nome })}
          disabled={aqui}
          className={classeBotaoPrincipal}
        >
          {aqui ? "Conectando…" : telas > 0 ? "Entrar e assistir" : "Entrar no canal de voz"}
        </button>
        {erroVoz && <p className="text-sm text-anotacao">{erroVoz}</p>}
      </div>
    </main>
  );
}
