"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CHAVE_NOME, NOME_MAX, normalizarSala, novaSala, salaValida } from "@/lib/sala";

export function Inicio({ logado }: { logado: string | null }) {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setNome(localStorage.getItem(CHAVE_NOME) ?? "");
  }, []);

  function salvarNome() {
    if (nome.trim()) localStorage.setItem(CHAVE_NOME, nome.trim());
  }

  function criar() {
    salvarNome();
    router.push(`/sala/${novaSala()}`);
  }

  function entrar(e: React.FormEvent) {
    e.preventDefault();
    // Aceita o código ou o link inteiro colado.
    const id = normalizarSala(codigo.split("/sala/").pop() ?? "");
    if (!salaValida(id)) {
      setErro("Use de 3 a 40 letras, números ou hífen.");
      return;
    }
    salvarNome();
    router.push(`/sala/${id}`);
  }

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-superficie bg-painel p-8">
        <h1 className="font-display text-3xl font-bold">
          Telinha<span className="text-destaque">.</span>
        </h1>
        <p className="mt-2 text-suave">Sala de tela para os amigos, direto do navegador.</p>

        <Link
          href={logado ? "/g" : "/entrar"}
          className="mt-6 flex h-12 w-full items-center justify-center rounded-lg bg-destaque font-semibold text-[#0E1014] hover:bg-destaque-claro"
        >
          {logado ? `Abrir meus grupos (${logado})` : "Entrar nos grupos"}
        </Link>

        <div className="mt-8 text-xs font-semibold tracking-wider text-apagado">SALA RÁPIDA, SEM CONTA</div>

        <label className="mt-3 block text-sm font-semibold text-suave" htmlFor="nome">
          Seu nome
        </label>
        <input
          id="nome"
          value={nome}
          maxLength={NOME_MAX}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Como os amigos te chamam"
          className="mt-2 h-12 w-full rounded-lg bg-superficie px-4 outline-none placeholder:text-apagado"
        />

        <button
          onClick={criar}
          className="mt-4 h-12 w-full rounded-lg bg-superficie font-semibold hover:bg-superficie-2"
        >
          Criar sala nova
        </button>

        <div className="my-6 flex items-center gap-3 text-xs font-semibold tracking-wider text-apagado">
          <span className="h-px flex-1 bg-borda" />
          OU ENTRE NUMA SALA
          <span className="h-px flex-1 bg-borda" />
        </div>

        <form onSubmit={entrar} className="flex gap-2">
          <label htmlFor="codigo" className="sr-only">
            Código ou link da sala
          </label>
          <input
            id="codigo"
            value={codigo}
            onChange={(e) => {
              setCodigo(e.target.value);
              setErro(null);
            }}
            placeholder="Código ou link"
            className="h-12 min-w-0 flex-1 rounded-lg bg-superficie px-4 outline-none placeholder:text-apagado"
          />
          <button className="h-12 rounded-lg bg-superficie px-5 font-semibold hover:bg-superficie-2">
            Entrar
          </button>
        </form>
        {erro && <p className="mt-2 text-sm text-aovivo">{erro}</p>}
      </div>
    </main>
  );
}
