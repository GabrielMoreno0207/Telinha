import { redirect } from "next/navigation";
import { gruposDoUsuario } from "@telinha/db";
import { exigirUsuario } from "@/lib/auth";
import { BoasVindas } from "@/components/plataforma/BoasVindas";

export const metadata = { title: "Seus grupos · Telinha" };

/** Abre o primeiro grupo da pessoa; sem grupo, mostra as boas-vindas. */
export default async function PaginaGrupos() {
  const u = await exigirUsuario("/g");
  const grupos = await gruposDoUsuario(u.id);
  if (grupos.length) redirect(`/g/${grupos[0].id}`);
  return <BoasVindas nome={u.nome} />;
}
