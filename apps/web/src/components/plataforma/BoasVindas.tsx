"use client";

import { useState } from "react";
import { RailGrupos, ModalCriarGrupo } from "./RailGrupos";
import { classeBotaoPrincipal, classeBotaoSecundario } from "./comum";

/** Primeira vez na plataforma: ainda sem grupo. */
export function BoasVindas({ nome }: { nome: string }) {
  const [modal, setModal] = useState<"criar" | "entrar" | null>(null);
  return (
    <div className="flex h-screen bg-fundo">
      <RailGrupos grupos={[]} />
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md text-center">
          <h1 className="font-display text-3xl font-bold">
            Oi, {nome}<span className="text-destaque">.</span>
          </h1>
          <p className="mt-3 text-suave">
            Você ainda não está em nenhum grupo. Crie um para a galera ou entre num que já existe
            com o código do convite.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button onClick={() => setModal("criar")} className={classeBotaoPrincipal}>
              Criar meu grupo
            </button>
            <button onClick={() => setModal("entrar")} className={classeBotaoSecundario}>
              Entrar com convite
            </button>
          </div>
        </div>
      </main>
      {modal && <ModalCriarGrupo abaInicial={modal} aoFechar={() => setModal(null)} />}
    </div>
  );
}
