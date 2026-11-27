import { usuarioAtual } from "@/lib/auth";
import { Inicio } from "@/components/Inicio";

export default async function PaginaInicial() {
  const u = await usuarioAtual();
  return <Inicio logado={u?.nome ?? null} />;
}
