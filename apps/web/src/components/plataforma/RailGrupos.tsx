"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { corDe } from "@/lib/sala";
import { usePlataforma } from "./Plataforma";
import { Modal, classeBotaoPrincipal, classeCampo, siglaDe } from "./comum";
import type { GrupoResumo } from "./tipos";

/** Coluna da esquerda: logo, grupos da pessoa e o botão de criar grupo. */
export function RailGrupos({ grupos, ativo }: { grupos: GrupoResumo[]; ativo?: string }) {
  const [criando, setCriando] = useState(false);

  return (
    <nav
      aria-label="Grupos"
      className="flex w-[72px] flex-none flex-col items-center gap-2.5 overflow-y-auto bg-[#0E1014] py-3.5"
    >
      <Link
        href="/"
        title="Telinha · salas rápidas por link"
        className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-destaque text-[#0E1014]"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
        </svg>
      </Link>
      <div className="my-0.5 h-0.5 w-8 rounded bg-borda" />

      {grupos.map((g) => {
        const eAtivo = g.id === ativo;
        return (
          <div key={g.id} className="relative flex w-[72px] justify-center">
            <span
              className={`absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r bg-texto transition-all ${
                eAtivo ? "h-9" : "h-0"
              }`}
            />
            <Link
              href={`/g/${g.id}`}
              title={g.nome}
              aria-label={g.nome}
              aria-current={eAtivo ? "page" : undefined}
              className={`flex h-12 w-12 items-center justify-center font-display text-[17px] font-bold transition-all ${
                eAtivo ? "rounded-2xl text-[#0E1014]" : "rounded-3xl bg-[#2A303B] hover:rounded-2xl"
              }`}
              style={eAtivo ? { background: corDe(g.id) } : undefined}
            >
              {siglaDe(g.nome)}
            </Link>
          </div>
        );
      })}

      <button
        onClick={() => setCriando(true)}
        aria-label="Criar ou entrar num grupo"
        title="Criar ou entrar num grupo"
        className="flex h-12 w-12 items-center justify-center rounded-3xl bg-fundo text-destaque transition-all hover:rounded-2xl hover:bg-destaque hover:text-[#0E1014]"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      {criando && <ModalCriarGrupo aoFechar={() => setCriando(false)} />}
    </nav>
  );
}

/** Pega o código de um convite colado: só o código, ou o link inteiro (.../convite/CODIGO). */
export function codigoDoConvite(texto: string): string | null {
  const limpo = texto.trim();
  const doLink = limpo.match(/\/convite\/([A-Za-z0-9]+)/);
  const codigo = doLink ? doLink[1] : limpo;
  return /^[A-Za-z0-9]{4,32}$/.test(codigo) ? codigo : null;
}

type Aba = "criar" | "entrar";

/** Botão "+": criar um grupo novo ou entrar num grupo que já existe, com o código do convite. */
export function ModalCriarGrupo({
  aoFechar,
  abaInicial = "criar",
}: {
  aoFechar: () => void;
  abaInicial?: Aba;
}) {
  const router = useRouter();
  const { gateway } = usePlataforma();
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [nome, setNome] = useState("");
  const [convite, setConvite] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function trocar(nova: Aba) {
    setAba(nova);
    setErro(null);
  }

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    const r = await fetch("/api/grupos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nome }),
    });
    const dados = await r.json().catch(() => ({}));
    setEnviando(false);
    if (!r.ok) return setErro(dados.erro ?? "Não deu para criar o grupo.");
    gateway?.emit("grupos:sincronizar");
    aoFechar();
    router.push(`/g/${dados.grupoId}/${dados.canalId}`);
    router.refresh();
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const codigo = codigoDoConvite(convite);
    if (!codigo) return setErro("Isso não parece um convite. Cole o código ou o link inteiro.");
    setEnviando(true);
    setErro(null);
    const r = await fetch(`/api/convites/${encodeURIComponent(codigo)}`, { method: "POST" });
    const dados = await r.json().catch(() => ({}));
    setEnviando(false);
    if (!r.ok) return setErro(dados.erro ?? "Não deu para entrar no grupo.");
    gateway?.emit("grupos:sincronizar");
    aoFechar();
    router.push(`/g/${dados.grupoId}`);
    router.refresh();
  }

  const classeAba = (a: Aba) =>
    `flex-1 rounded-md py-2 text-sm font-semibold ${
      aba === a ? "bg-superficie text-texto" : "text-suave hover:text-texto"
    }`;

  return (
    <Modal titulo={aba === "criar" ? "Criar grupo" : "Entrar num grupo"} aoFechar={aoFechar}>
      <div role="tablist" className="mb-4 flex gap-1 rounded-lg bg-fundo p-1">
        <button role="tab" aria-selected={aba === "criar"} onClick={() => trocar("criar")} className={classeAba("criar")}>
          Criar grupo
        </button>
        <button role="tab" aria-selected={aba === "entrar"} onClick={() => trocar("entrar")} className={classeAba("entrar")}>
          Entrar com convite
        </button>
      </div>

      {aba === "criar" ? (
        <form onSubmit={criar} className="flex flex-col gap-3">
          <p className="text-sm text-suave">
            O grupo é o lugar da galera: canais de texto, canais de voz e telas. Ele já começa com
            #geral e o canal de voz Lobby.
          </p>
          <label className="text-sm font-semibold text-suave" htmlFor="nome-grupo">
            Nome do grupo
          </label>
          <input
            id="nome-grupo"
            value={nome}
            maxLength={40}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Rolê de Sexta"
            className={classeCampo}
            autoFocus
          />
          {erro && <p className="text-sm text-aovivo">{erro}</p>}
          <button disabled={enviando || !nome.trim()} className={classeBotaoPrincipal}>
            {enviando ? "Criando…" : "Criar grupo"}
          </button>
        </form>
      ) : (
        <form onSubmit={entrar} className="flex flex-col gap-3">
          <p className="text-sm text-suave">
            Peça o código do convite a alguém do grupo (menu do grupo → Convidar pessoas).
          </p>
          <label className="text-sm font-semibold text-suave" htmlFor="codigo-convite">
            Código ou link do convite
          </label>
          <input
            id="codigo-convite"
            value={convite}
            onChange={(e) => {
              setConvite(e.target.value);
              setErro(null);
            }}
            placeholder="vbm3HC2XpX"
            autoComplete="off"
            className={`${classeCampo} font-mono`}
            autoFocus
          />
          {erro && <p className="text-sm text-aovivo">{erro}</p>}
          <button disabled={enviando || !convite.trim()} className={classeBotaoPrincipal}>
            {enviando ? "Entrando…" : "Entrar no grupo"}
          </button>
        </form>
      )}
    </Modal>
  );
}
