"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import type { EstadoVoz } from "@telinha/shared";
import { useControlesVoz } from "../sala/ControlesVoz";
import { IconeFone, IconeFoneMudo, IconeMic, IconeMicMudo } from "../icones";
import { usePlataforma } from "./Plataforma";
import {
  Avatar,
  Modal,
  classeBotaoPrincipal,
  classeBotaoSecundario,
  classeCampo,
} from "./comum";
import type { CanalResumo, GrupoResumo, MembroResumo } from "./tipos";

type Props = {
  grupo: GrupoResumo;
  canais: CanalResumo[];
  membros: MembroResumo[];
  canalAtivo: string;
};

/** Coluna dos canais: cabeçalho do grupo, canais de texto, canais de voz e o painel do usuário. */
export function BarraCanais({ grupo, canais, membros, canalAtivo }: Props) {
  const { usuario, estados, voz, entrarVoz } = usePlataforma();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<"convite" | "canal" | null>(null);
  const estadoVoz = estados[grupo.id]?.voz ?? {};
  const porId = new Map(membros.map((m) => [m.id, m]));
  const eDono = grupo.donoId === usuario.id;

  const texto = canais.filter((c) => c.tipo === "texto");
  const vozes = canais.filter((c) => c.tipo === "voz");

  function abrirVoz(c: CanalResumo) {
    entrarVoz({ id: c.id, grupoId: c.grupoId, nome: c.nome });
    router.push(`/g/${grupo.id}/${c.id}`);
  }

  return (
    <aside aria-label="Canais" className="flex w-[248px] flex-none flex-col bg-painel">
      {/* Cabeçalho do grupo */}
      <div className="relative">
        <button
          onClick={() => setMenu((m) => !m)}
          aria-expanded={menu}
          className="flex h-14 w-full items-center justify-between border-b border-[#0E1014] px-4 text-left font-display text-base font-bold hover:bg-superficie/40"
        >
          <span className="truncate">{grupo.nome}</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className={menu ? "rotate-180" : ""}>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        {menu && (
          <MenuGrupo
            eDono={eDono}
            aoFechar={() => setMenu(false)}
            aoEscolher={(m) => {
              setMenu(false);
              setModal(m);
            }}
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-4">
        <Secao titulo="CANAIS DE TEXTO" />
        {texto.map((c) => (
          <Link
            key={c.id}
            href={`/g/${grupo.id}/${c.id}`}
            aria-current={c.id === canalAtivo ? "page" : undefined}
            className={`flex items-center gap-2 rounded-md px-2 py-[7px] ${
              c.id === canalAtivo
                ? "bg-[#2A303B] font-semibold text-texto"
                : "text-suave hover:bg-superficie/60 hover:text-texto"
            }`}
          >
            <span className="text-apagado">#</span>
            <span className="truncate">{c.nome}</span>
          </Link>
        ))}

        <Secao titulo="CANAIS DE VOZ" espaco />
        {vozes.map((c) => {
          const dentro = Object.entries(estadoVoz).filter(([, e]) => e.canalId === c.id);
          const transmitindo = dentro.filter(([, e]) => e.transmitindo).length;
          const euAqui = voz?.id === c.id;
          return (
            <div key={c.id}>
              <button
                onClick={() => abrirVoz(c)}
                aria-current={c.id === canalAtivo ? "page" : undefined}
                title={euAqui ? "Você está aqui" : "Entrar no canal de voz"}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-[7px] text-left ${
                  c.id === canalAtivo || euAqui
                    ? "bg-[#2A303B] font-semibold text-texto"
                    : "text-suave hover:bg-superficie/60 hover:text-texto"
                }`}
              >
                <IconeAltoFalante />
                <span className="truncate">{c.nome}</span>
              </button>
              {dentro.map(([id, e]) => (
                <PessoaNaVoz key={id} membro={porId.get(id)} id={id} estado={e} />
              ))}
              {transmitindo > 0 && (
                <button
                  onClick={() => abrirVoz(c)}
                  className="mb-1 ml-[34px] mr-2 mt-1.5 flex w-[calc(100%-42px)] items-center gap-2 rounded-lg bg-destaque px-2.5 py-2 text-sm font-semibold text-[#0E1014] hover:bg-destaque-claro"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                    <rect x="3" y="4" width="18" height="12" rx="2" />
                    <path d="M10 8l4 2-4 2z" fill="currentColor" />
                  </svg>
                  Assistir {transmitindo} {transmitindo === 1 ? "tela" : "telas"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <PainelUsuario />

      {modal === "convite" && <ModalConvite grupo={grupo} aoFechar={() => setModal(null)} />}
      {modal === "canal" && <ModalCriarCanal grupo={grupo} aoFechar={() => setModal(null)} />}
    </aside>
  );
}

function Secao({ titulo, espaco }: { titulo: string; espaco?: boolean }) {
  return (
    <div className={`px-2 pb-1.5 text-xs font-semibold tracking-[.06em] text-apagado ${espaco ? "pt-4" : ""}`}>
      {titulo}
    </div>
  );
}

function PessoaNaVoz({ id, membro, estado }: { id: string; membro?: MembroResumo; estado: EstadoVoz }) {
  const nome = membro?.nome ?? "Alguém";
  return (
    <div className="flex items-center gap-2 py-1 pl-[34px] pr-2 text-sm text-suave">
      <Avatar id={id} nome={nome} url={membro?.avatarUrl} tamanho={22} />
      <span className={`truncate ${estado.transmitindo ? "text-texto" : ""}`}>{nome}</span>
      <span className="ml-auto flex items-center gap-1">
        {estado.mudo && <IconeMicMudo className="h-3.5 w-3.5 text-apagado" />}
        {estado.transmitindo && (
          <span className="rounded bg-aovivo px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#1A0A08]">
            AO VIVO
          </span>
        )}
      </span>
    </div>
  );
}

function MenuGrupo({
  eDono,
  aoFechar,
  aoEscolher,
}: {
  eDono: boolean;
  aoFechar: () => void;
  aoEscolher: (m: "convite" | "canal") => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fora = (e: MouseEvent) => !ref.current?.parentElement?.contains(e.target as Node) && aoFechar();
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aoFechar]);

  const item = "flex w-full rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-superficie";
  return (
    <div ref={ref} role="menu" className="absolute left-2 right-2 top-[60px] z-20 rounded-lg border border-borda bg-[#111419] p-1.5 shadow-xl">
      <button role="menuitem" onClick={() => aoEscolher("convite")} className={`${item} text-destaque`}>
        Convidar pessoas
      </button>
      {eDono && (
        <button role="menuitem" onClick={() => aoEscolher("canal")} className={item}>
          Criar canal
        </button>
      )}
    </div>
  );
}

function ModalConvite({ grupo, aoFechar }: { grupo: GrupoResumo; aoFechar: () => void }) {
  const [convite, setConvite] = useState<{ codigo: string; url: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<"codigo" | "link" | null>(null);

  useEffect(() => {
    fetch(`/api/grupos/${grupo.id}/convites`, { method: "POST" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.erro);
        setConvite({ codigo: d.codigo, url: d.url });
      })
      .catch((e) => setErro(e.message || "Não deu para criar o convite."));
  }, [grupo.id]);

  async function copiar(oque: "codigo" | "link") {
    if (!convite) return;
    await navigator.clipboard.writeText(oque === "codigo" ? convite.codigo : convite.url);
    setCopiado(oque);
  }

  return (
    <Modal titulo={`Convidar para ${grupo.nome}`} aoFechar={aoFechar}>
      <p className="text-sm text-suave">
        Mande o código ou o link para quem você quer no grupo. Quem recebe o código entra pelo
        botão <b className="text-texto">+</b> → <b className="text-texto">Entrar com convite</b>.
        Vale por 7 dias.
      </p>

      <div className="mt-4 text-xs font-semibold tracking-[.06em] text-apagado">CÓDIGO</div>
      <div className="mt-1.5 flex gap-2">
        <div className="flex h-12 flex-1 items-center justify-center rounded-lg bg-fundo font-mono text-xl font-bold tracking-[.12em] text-destaque select-all">
          {convite?.codigo ?? "…"}
        </div>
        <button onClick={() => copiar("codigo")} disabled={!convite} className={classeBotaoPrincipal}>
          {copiado === "codigo" ? "Copiado" : "Copiar"}
        </button>
      </div>

      <div className="mt-4 text-xs font-semibold tracking-[.06em] text-apagado">OU O LINK</div>
      <div className="mt-1.5 flex gap-2">
        <input
          readOnly
          value={convite?.url ?? "Criando…"}
          className={`${classeCampo} font-mono text-sm`}
          onFocus={(e) => e.target.select()}
          aria-label="Link do convite"
        />
        <button onClick={() => copiar("link")} disabled={!convite} className={classeBotaoSecundario}>
          {copiado === "link" ? "Copiado" : "Copiar"}
        </button>
      </div>
      {erro && <p className="mt-2 text-sm text-aovivo">{erro}</p>}
    </Modal>
  );
}

function ModalCriarCanal({ grupo, aoFechar }: { grupo: GrupoResumo; aoFechar: () => void }) {
  const router = useRouter();
  const { gateway } = usePlataforma();
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<"texto" | "voz">("texto");
  const [erro, setErro] = useState<string | null>(null);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch(`/api/grupos/${grupo.id}/canais`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nome, tipo }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setErro(d.erro ?? "Não deu para criar o canal.");
    gateway?.emit("grupo:avisar", grupo.id);
    aoFechar();
    router.push(`/g/${grupo.id}/${d.id}`);
    router.refresh();
  }

  const opcao = (v: "texto" | "voz", rotulo: string, dica: string) => (
    <label className={`flex cursor-pointer items-center gap-3 rounded-lg border-2 p-3 ${tipo === v ? "border-destaque bg-destaque/5" : "border-superficie"}`}>
      <input type="radio" name="tipo" checked={tipo === v} onChange={() => setTipo(v)} className="accent-[#5EE6B0]" />
      <span>
        <span className="block font-semibold">{rotulo}</span>
        <span className="block text-xs text-suave">{dica}</span>
      </span>
    </label>
  );

  return (
    <Modal titulo="Criar canal" aoFechar={aoFechar}>
      <form onSubmit={criar} className="flex flex-col gap-3">
        {opcao("texto", "# Texto", "Mensagens, links e conversa")}
        {opcao("voz", "🔊 Voz", "Voz e telas, como uma sala da Telinha")}
        <input value={nome} maxLength={32} onChange={(e) => setNome(e.target.value)} placeholder={tipo === "texto" ? "memes" : "Jogatina"} className={classeCampo} aria-label="Nome do canal" />
        {erro && <p className="text-sm text-aovivo">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={aoFechar} className={classeBotaoSecundario}>Cancelar</button>
          <button disabled={!nome.trim()} className={classeBotaoPrincipal}>Criar</button>
        </div>
      </form>
    </Modal>
  );
}

/** Rodapé da barra: quem está logado, onde está na voz e os botões de mic, fone e sair. */
function PainelUsuario() {
  const { usuario, voz, sairVoz, gatewayOnline, erroVoz } = usePlataforma();
  const { micLigado, ensurdecido, alternarMic, alternarFone } = useControlesVoz();
  const naVoz = !!voz;
  const botao = "flex h-8 w-8 items-center justify-center rounded-md hover:bg-superficie disabled:opacity-40";

  return (
    <div className="bg-[#111419]">
      {naVoz && (
        <div className="flex items-center gap-2 border-b border-fundo px-3 py-2">
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-xs font-semibold text-destaque">Voz conectada</div>
            <div className="truncate text-xs text-suave">{voz.nome}</div>
          </div>
          <button onClick={sairVoz} title="Sair da voz" aria-label="Sair da voz" className={`${botao} text-aovivo`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M3 14c5-4 13-4 18 0l-2 3-4-1v-3a12 12 0 0 0-6 0v3l-4 1z" />
            </svg>
          </button>
        </div>
      )}
      {erroVoz && <p className="px-3 pt-2 text-xs text-anotacao">{erroVoz}</p>}
      <div className="flex items-center gap-2.5 p-2.5">
        <span className="relative">
          <Avatar id={usuario.id} nome={usuario.nome} url={usuario.avatarUrl} tamanho={36} />
          <span
            title={gatewayOnline ? "Online" : "Reconectando"}
            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-[3px] border-[#111419] ${gatewayOnline ? "bg-destaque" : "bg-apagado"}`}
          />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-sm font-semibold">{usuario.nome}</div>
          <div className="truncate text-xs text-suave">{naVoz ? `Na ${voz.nome}` : gatewayOnline ? "Online" : "Reconectando…"}</div>
        </div>
        <button onClick={alternarMic} disabled={!naVoz || ensurdecido} title={micLigado ? "Desligar microfone" : "Ligar microfone"} aria-label={micLigado ? "Desligar microfone" : "Ligar microfone"} className={`${botao} ${naVoz && !micLigado ? "text-aovivo" : ""}`}>
          {micLigado || !naVoz ? <IconeMic /> : <IconeMicMudo />}
        </button>
        <button onClick={alternarFone} disabled={!naVoz} title={ensurdecido ? "Voltar a ouvir" : "Ensurdecer"} aria-label={ensurdecido ? "Voltar a ouvir" : "Ensurdecer"} className={`${botao} ${ensurdecido ? "text-aovivo" : ""}`}>
          {ensurdecido ? <IconeFoneMudo /> : <IconeFone />}
        </button>
        <button onClick={() => signOut({ callbackUrl: "/" })} title="Sair da conta" aria-label="Sair da conta" className={botao}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function IconeAltoFalante({ className = "" }: { className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`flex-none text-apagado ${className}`}>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}
