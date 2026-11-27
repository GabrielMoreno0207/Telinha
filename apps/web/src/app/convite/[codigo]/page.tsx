import Link from "next/link";
import { conviteComGrupo, ehMembro } from "@telinha/db";
import { usuarioAtual } from "@/lib/auth";
import { AceitarConvite } from "@/components/AceitarConvite";

export const metadata = { title: "Convite · Telinha" };

export default async function PaginaConvite({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const [achado, u] = await Promise.all([conviteComGrupo(codigo), usuarioAtual()]);

  const expirado =
    !!achado &&
    ((achado.convite.expiraEm !== null && achado.convite.expiraEm < new Date()) ||
      (achado.convite.usosMax !== null && achado.convite.usos >= achado.convite.usosMax));
  const jaMembro = !!(achado && u && (await ehMembro(u.id, achado.grupo.id)));

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-superficie bg-painel p-8 text-center">
        {!achado || (expirado && !jaMembro) ? (
          <>
            <h1 className="font-display text-2xl font-bold">Convite inválido</h1>
            <p className="mt-2 text-suave">
              {achado ? "Este convite expirou." : "Não achamos este convite."} Peça um link novo a
              quem te chamou.
            </p>
            <Link href="/" className="mt-6 inline-block text-destaque">Ir para a Telinha</Link>
          </>
        ) : (
          <>
            <p className="text-sm text-suave">Você foi chamado para</p>
            <h1 className="mt-1 font-display text-3xl font-bold">{achado.grupo.nome}</h1>
            {u ? (
              <AceitarConvite codigo={codigo} grupoId={achado.grupo.id} jaMembro={jaMembro} nome={u.nome} />
            ) : (
              <Link
                href={`/entrar?volta=${encodeURIComponent(`/convite/${codigo}`)}`}
                className="mt-6 flex h-12 items-center justify-center rounded-lg bg-destaque font-semibold text-[#0E1014] hover:bg-destaque-claro"
              >
                Entrar para aceitar
              </Link>
            )}
          </>
        )}
      </div>
    </main>
  );
}
