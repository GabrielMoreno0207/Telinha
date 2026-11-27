"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AceitarConvite({
  codigo,
  grupoId,
  jaMembro,
  nome,
}: {
  codigo: string;
  grupoId: string;
  jaMembro: boolean;
  nome: string;
}) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function aceitar() {
    if (jaMembro) return router.push(`/g/${grupoId}`);
    setEnviando(true);
    const r = await fetch(`/api/convites/${encodeURIComponent(codigo)}`, { method: "POST" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setEnviando(false);
      return setErro(d.erro ?? "Não deu para aceitar o convite.");
    }
    router.push(`/g/${d.grupoId}`);
  }

  return (
    <>
      <button
        onClick={aceitar}
        disabled={enviando}
        className="mt-6 h-12 w-full rounded-lg bg-destaque font-semibold text-[#0E1014] hover:bg-destaque-claro disabled:opacity-60"
      >
        {jaMembro ? "Abrir o grupo" : enviando ? "Entrando…" : `Entrar como ${nome}`}
      </button>
      {erro && <p className="mt-3 text-sm text-aovivo">{erro}</p>}
    </>
  );
}
