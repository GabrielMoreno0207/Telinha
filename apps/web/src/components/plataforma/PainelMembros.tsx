"use client";

import { usePlataforma } from "./Plataforma";
import { Avatar } from "./comum";
import type { CanalResumo, MembroResumo } from "./tipos";

/** Coluna da direita: quem está online (e fazendo o quê) e quem está offline. */
export function PainelMembros({
  grupoId,
  membros,
  canais,
}: {
  grupoId: string;
  membros: MembroResumo[];
  canais: CanalResumo[];
}) {
  const { estados } = usePlataforma();
  const estado = estados[grupoId];
  const online = new Set(estado?.online ?? []);
  const nomeCanal = new Map(canais.map((c) => [c.id, c.nome]));

  const on = membros.filter((m) => online.has(m.id));
  const off = membros.filter((m) => !online.has(m.id));

  return (
    <aside aria-label="Membros" className="hidden w-[240px] flex-none flex-col gap-1 overflow-y-auto bg-painel px-3 py-5 xl:flex">
      <Titulo>ONLINE — {on.length}</Titulo>
      {on.map((m) => {
        const v = estado?.voz[m.id];
        const status = v?.transmitindo
          ? { texto: "Transmitindo a tela", cor: "text-[#FF7A6B]" }
          : v
            ? { texto: `Na ${nomeCanal.get(v.canalId) ?? "voz"}`, cor: "text-suave" }
            : null;
        return <Linha key={m.id} m={m} status={status} />;
      })}
      {off.length > 0 && (
        <>
          <Titulo espaco>OFFLINE — {off.length}</Titulo>
          {off.map((m) => (
            <Linha key={m.id} m={m} apagado />
          ))}
        </>
      )}
    </aside>
  );
}

function Titulo({ children, espaco }: { children: React.ReactNode; espaco?: boolean }) {
  return (
    <div className={`px-2 pb-1.5 text-xs font-semibold tracking-[.06em] text-apagado ${espaco ? "pt-4" : ""}`}>
      {children}
    </div>
  );
}

function Linha({
  m,
  status,
  apagado,
}: {
  m: MembroResumo;
  status?: { texto: string; cor: string } | null;
  apagado?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 ${apagado ? "opacity-45" : ""}`}>
      <Avatar id={m.id} nome={m.nome} url={m.avatarUrl} tamanho={34} />
      <div className="min-w-0 leading-tight">
        <div className="truncate font-semibold">{m.nome}</div>
        {status && <div className={`truncate text-xs ${status.cor}`}>{status.texto}</div>}
      </div>
    </div>
  );
}
