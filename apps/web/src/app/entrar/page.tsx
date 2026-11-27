import { redirect } from "next/navigation";
import { loginDevAtivo, loginDiscordAtivo, usuarioAtual } from "@/lib/auth";
import { FormEntrar } from "@/components/FormEntrar";

export const metadata = { title: "Entrar · Telinha" };

/** Só caminhos internos: evita mandar a pessoa para outro site depois do login. */
function voltaSegura(v: string | string[] | undefined) {
  return typeof v === "string" && v.startsWith("/") && !v.startsWith("//") ? v : "/g";
}

export default async function PaginaEntrar({
  searchParams,
}: {
  searchParams: Promise<{ volta?: string | string[]; error?: string }>;
}) {
  const { volta, error } = await searchParams;
  const destino = voltaSegura(volta);
  if (await usuarioAtual()) redirect(destino);

  return (
    <FormEntrar
      volta={destino}
      discord={loginDiscordAtivo}
      dev={loginDevAtivo}
      erro={error ? "Não deu para entrar. Tente de novo." : null}
    />
  );
}
