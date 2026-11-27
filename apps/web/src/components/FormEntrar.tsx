"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { NOME_MAX } from "@/lib/sala";

export function FormEntrar({
  volta,
  discord,
  dev,
  erro,
}: {
  volta: string;
  discord: boolean;
  dev: boolean;
  erro: string | null;
}) {
  const [nome, setNome] = useState("");
  const [entrando, setEntrando] = useState(false);

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-superficie bg-painel p-8">
        <Link href="/" className="text-sm text-suave hover:text-texto">
          ← Telinha
        </Link>
        <h1 className="mt-4 font-display text-2xl font-bold">Entrar na Telinha</h1>
        <p className="mt-1 text-suave">Grupos, canais de voz e telas com a galera.</p>

        {discord ? (
          <button
            onClick={() => {
              setEntrando(true);
              signIn("discord", { callbackUrl: volta });
            }}
            disabled={entrando}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-[#5865F2] font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9 0 13.6.3 18.1a19.9 19.9 0 0 0 6 3l1.3-2a13 13 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12 0l.5.4c-.7.4-1.3.7-2 1l1.3 2a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.8-3.6-13.7ZM8.7 15.3c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm6.6 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z" />
            </svg>
            Entrar com Discord
          </button>
        ) : (
          <p className="mt-6 rounded-lg bg-superficie p-3 text-sm text-suave">
            Login com Discord ainda não configurado: falta o <code>DISCORD_CLIENT_SECRET</code> em{" "}
            <code>apps/web/.env.local</code> (veja o README).
          </p>
        )}

        {dev && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setEntrando(true);
              signIn("dev", { nome, callbackUrl: volta });
            }}
            className="mt-6 border-t border-superficie pt-5"
          >
            <div className="text-xs font-semibold tracking-[.06em] text-anotacao">SÓ EM DESENVOLVIMENTO</div>
            <p className="mt-1 text-sm text-suave">
              Entre como qualquer nome, sem senha. Bom para testar duas pessoas em duas janelas
              anônimas. Não existe em produção.
            </p>
            <div className="mt-3 flex gap-2">
              <label htmlFor="nome-dev" className="sr-only">Nome</label>
              <input
                id="nome-dev"
                value={nome}
                maxLength={NOME_MAX}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Nome de teste"
                className="h-11 min-w-0 flex-1 rounded-lg bg-superficie px-3 outline-none placeholder:text-apagado"
              />
              <button
                disabled={!nome.trim() || entrando}
                className="h-11 rounded-lg bg-superficie px-4 font-semibold hover:bg-superficie-2 disabled:opacity-50"
              >
                Entrar
              </button>
            </div>
          </form>
        )}

        {erro && <p className="mt-4 text-sm text-aovivo">{erro}</p>}
      </div>
    </main>
  );
}
