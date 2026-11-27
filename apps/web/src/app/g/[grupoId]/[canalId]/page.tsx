import { notFound } from "next/navigation";
import {
  canaisDoGrupo,
  ehMembro,
  grupoPorId,
  gruposDoUsuario,
  membrosDoGrupo,
  mensagensDoCanal,
} from "@telinha/db";
import { exigirUsuario, usuarioAtual } from "@/lib/auth";
import { paraGateway } from "@/lib/mensagens";
import { TelaGrupo } from "@/components/plataforma/TelaGrupo";

type Params = { params: Promise<{ grupoId: string; canalId: string }> };

export default async function PaginaCanal({ params }: Params) {
  const { grupoId, canalId } = await params;
  const u = await exigirUsuario(`/g/${grupoId}/${canalId}`);
  if (!(await ehMembro(u.id, grupoId))) notFound();

  const [grupos, grupo, canais, membros] = await Promise.all([
    gruposDoUsuario(u.id),
    grupoPorId(grupoId),
    canaisDoGrupo(grupoId),
    membrosDoGrupo(grupoId),
  ]);
  const canal = canais.find((c) => c.id === canalId);
  if (!grupo || !canal) notFound();

  const mensagens = canal.tipo === "texto" ? (await mensagensDoCanal(canal.id)).map(paraGateway) : [];

  return (
    <TelaGrupo
      grupos={grupos.map((g) => ({ id: g.id, nome: g.nome, donoId: g.donoId }))}
      grupo={{ id: grupo.id, nome: grupo.nome, donoId: grupo.donoId }}
      canais={canais.map((c) => ({ id: c.id, grupoId: c.grupoId, nome: c.nome, tipo: c.tipo, topico: c.topico }))}
      membros={membros.map((m) => ({ id: m.id, nome: m.apelido ?? m.nome, avatarUrl: m.avatarUrl }))}
      canal={{ id: canal.id, grupoId: canal.grupoId, nome: canal.nome, tipo: canal.tipo, topico: canal.topico }}
      mensagens={mensagens}
    />
  );
}

export async function generateMetadata({ params }: Params) {
  const { grupoId, canalId } = await params;
  // Só mostra nomes para quem é membro do grupo.
  const u = await usuarioAtual();
  if (!u || !(await ehMembro(u.id, grupoId))) return { title: "Telinha" };
  const [grupo, canais] = await Promise.all([grupoPorId(grupoId), canaisDoGrupo(grupoId)]);
  const canal = canais.find((c) => c.id === canalId);
  return {
    title: canal && grupo ? `${canal.tipo === "texto" ? "#" : ""}${canal.nome} · ${grupo.nome}` : "Telinha",
  };
}
