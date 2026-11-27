import { exigirUsuario } from "@/lib/auth";
import { Plataforma } from "@/components/plataforma/Plataforma";

// Tudo em /g é a plataforma: precisa de login, e a conexão com o gateway
// e a voz ficam vivas enquanto a pessoa navega por aqui.
export default async function LayoutPlataforma({ children }: { children: React.ReactNode }) {
  const u = await exigirUsuario("/g");
  return (
    <Plataforma usuario={{ id: u.id, nome: u.nome, avatarUrl: u.avatarUrl }}>{children}</Plataforma>
  );
}
