"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { MensagemGateway } from "@telinha/shared";
import { usePlataforma } from "./Plataforma";
import { RailGrupos } from "./RailGrupos";
import { BarraCanais } from "./BarraCanais";
import { ChatCanal } from "./ChatCanal";
import { CanalVoz } from "./CanalVoz";
import { PainelMembros } from "./PainelMembros";
import type { CanalResumo, GrupoResumo, MembroResumo } from "./tipos";

/** A tela da plataforma: grupos | canais | conteúdo do canal | membros. */
export function TelaGrupo({
  grupos,
  grupo,
  canais,
  membros,
  canal,
  mensagens,
}: {
  grupos: GrupoResumo[];
  grupo: GrupoResumo;
  canais: CanalResumo[];
  membros: MembroResumo[];
  canal: CanalResumo;
  mensagens: MensagemGateway[];
}) {
  const { carregarGrupo, gatewayOnline, estados, usuario } = usePlataforma();
  const router = useRouter();

  // Presença e voz deste grupo (e de novo a cada reconexão do gateway).
  useEffect(() => {
    if (gatewayOnline) carregarGrupo(grupo.id);
  }, [grupo.id, gatewayOnline, carregarGrupo]);

  // Alguém online que não está na lista de membros acabou de entrar no
  // grupo (por convite): recarrega a lista uma vez por pessoa nova.
  const jaPedidos = useRef(new Set<string>());
  const online = estados[grupo.id]?.online;
  useEffect(() => {
    const conhecidos = new Set(membros.map((m) => m.id));
    const novos = (online ?? []).filter((id) => !conhecidos.has(id) && !jaPedidos.current.has(id));
    if (novos.length) {
      novos.forEach((id) => jaPedidos.current.add(id));
      router.refresh();
    }
  }, [online, membros, router]);

  return (
    <div className="flex h-screen overflow-hidden bg-fundo">
      <RailGrupos grupos={grupos} ativo={grupo.id} />
      <BarraCanais grupo={grupo} canais={canais} membros={membros} canalAtivo={canal.id} />
      {canal.tipo === "voz" ? (
        <CanalVoz canal={canal} membros={membros} />
      ) : (
        // key: trocar de canal recomeça o chat do zero.
        <ChatCanal
          key={canal.id}
          canal={canal}
          iniciais={mensagens}
          membros={membros}
          eDono={grupo.donoId === usuario.id}
        />
      )}
      <PainelMembros grupoId={grupo.id} membros={membros} canais={canais} />
    </div>
  );
}
