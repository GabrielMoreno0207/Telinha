"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LiveKitRoom } from "@livekit/components-react";
import { OPCOES_SALA } from "@/lib/sala-opcoes";
import { CHAVE_NOME, NOME_MAX, limparNome } from "@/lib/sala";
import { SalaAoVivo } from "./SalaAoVivo";
import { ControlesVozProvider } from "./ControlesVoz";

// mic: o navegador só libera o microfone em HTTPS ou localhost. Pelo IP
// da rede (celular em dev) dá para ver e ouvir, mas não para falar.
type Conexao = { token: string; url: string; mic?: boolean };



export function Sala({ id }: { id: string }) {
  const [nome, setNome] = useState("");
  const [conexao, setConexao] = useState<Conexao | null>(null);
  const [entrando, setEntrando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const [semHttps, setSemHttps] = useState(false);

  useEffect(() => {
    setNome(localStorage.getItem(CHAVE_NOME) ?? "");
    setSemHttps(!window.isSecureContext);
  }, []);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const limpo = limparNome(nome);
    if (!limpo) {
      setAviso("Digite um nome para entrar.");
      return;
    }
    setEntrando(true);
    setAviso(null);
    try {
      const qs = new URLSearchParams({ sala: id, nome: limpo });
      const res = await fetch(`/api/token?${qs}`);
      const dados = await res.json();
      if (!res.ok) throw new Error(dados.erro ?? "Não foi possível entrar.");
      localStorage.setItem(CHAVE_NOME, limpo);
      setConexao({ ...(dados as Conexao), mic: window.isSecureContext });
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setEntrando(false);
    }
  }

  if (conexao) {
    return (
      <LiveKitRoom
        serverUrl={conexao.url}
        token={conexao.token}
        connect
        audio={conexao.mic}
        video={false}
        options={OPCOES_SALA}
        onDisconnected={() => {
          setConexao(null);
          setAviso("Você saiu da sala.");
        }}
        onError={(err) => setAviso(err.message)}
        className="min-h-full"
      >
        <ControlesVozProvider>
          <SalaAoVivo titulo={`Sala ${id}`} />
        </ControlesVozProvider>
      </LiveKitRoom>
    );
  }

  // Antes de entrar: o clique no botão também libera o áudio no navegador.
  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <form
        onSubmit={entrar}
        className="w-full max-w-md rounded-2xl border border-superficie bg-painel p-8"
      >
        <Link href="/" className="text-sm text-suave hover:text-texto">
          ← Telinha
        </Link>
        <h1 className="mt-4 font-display text-2xl font-bold">Entrar na sala</h1>
        <p className="mt-1 font-mono text-sm text-destaque">{id}</p>

        <label className="mt-6 block text-sm font-semibold text-suave" htmlFor="nome-sala">
          Seu nome
        </label>
        <input
          id="nome-sala"
          autoFocus
          value={nome}
          maxLength={NOME_MAX}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Como os amigos te chamam"
          className="mt-2 h-12 w-full rounded-lg bg-superficie px-4 outline-none placeholder:text-apagado"
        />
        <button
          disabled={entrando}
          className="mt-6 h-12 w-full rounded-lg bg-destaque font-semibold text-[#0E1014] hover:bg-destaque-claro disabled:opacity-60"
        >
          {entrando ? "Entrando…" : "Entrar com voz"}
        </button>
        {aviso && <p className="mt-3 text-sm text-anotacao">{aviso}</p>}
        <p className="mt-6 text-xs text-apagado">
          {semHttps
            ? "Sem HTTPS o navegador não libera o microfone: dá para ver e ouvir, mas não para falar."
            : "O navegador vai pedir o microfone. Você pode entrar mudo e ligar depois."}
        </p>
      </form>
    </main>
  );
}
