import { notFound, redirect } from "next/navigation";
import { canaisDoGrupo, ehMembro } from "@telinha/db";
import { exigirUsuario } from "@/lib/auth";

/** Entrar num grupo abre o primeiro canal de texto dele. */
export default async function PaginaGrupo({ params }: { params: Promise<{ grupoId: string }> }) {
  const { grupoId } = await params;
  const u = await exigirUsuario(`/g/${grupoId}`);
  if (!(await ehMembro(u.id, grupoId))) notFound();
  const canais = await canaisDoGrupo(grupoId);
  const primeiro = canais.find((c) => c.tipo === "texto") ?? canais[0];
  if (!primeiro) notFound();
  redirect(`/g/${grupoId}/${primeiro.id}`);
}
