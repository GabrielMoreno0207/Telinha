"use client";

import { memo, useEffect, useRef, useState } from "react";
import { EMOJIS_REACAO, MENSAGEM_MAX, type AnexoGateway, type MensagemGateway } from "@telinha/shared";
import { Avatar, quando } from "./comum";
import type { MembroResumo } from "./tipos";

type Props = {
  m: MensagemGateway;
  /** Mesma pessoa, poucos minutos depois da anterior: sem avatar e nome. */
  continuacao: boolean;
  euId: string;
  /** Quem criou o grupo pode apagar mensagens dos outros. */
  eDono: boolean;
  membros: Map<string, MembroResumo>;
  editando: boolean;
  aoResponder: (m: MensagemGateway) => void;
  aoEditar: (id: string | null) => void;
  aoSalvarEdicao: (id: string, conteudo: string) => Promise<boolean>;
  aoApagar: (id: string) => void;
  aoReagir: (id: string, emoji: string) => void;
  aoIrPara: (id: string) => void;
};

/** Uma mensagem do chat, com resposta, anexos, reações e a barra de ações. */
export const Mensagem = memo(function Mensagem(p: Props) {
  const { m, continuacao, euId } = p;
  const minha = m.autor.id === euId;
  const podeApagar = minha || p.eDono;
  const meMenciona = m.conteudo.includes(`<@${euId}>`);
  const [confirmando, setConfirmando] = useState(false);
  const [paleta, setPaleta] = useState(false);

  return (
    <div
      id={`msg-${m.id}`}
      className={`group relative -mx-5 px-5 ${continuacao ? "py-0.5" : "mt-3 py-1"} ${
        meMenciona
          ? "border-l-2 border-anotacao bg-anotacao/[.07] hover:bg-anotacao/10"
          : "hover:bg-[#1F242C]"
      }`}
      onMouseLeave={() => {
        setPaleta(false);
        setConfirmando(false);
      }}
    >
      {m.resposta && <Citacao resposta={m.resposta} membros={p.membros} aoIrPara={p.aoIrPara} />}

      <div className="flex gap-3.5">
        {continuacao ? (
          <span className="w-10 flex-none pt-0.5 text-right text-[10px] text-transparent group-hover:text-apagado">
            {new Date(m.criadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </span>
        ) : (
          <Avatar id={m.autor.id} nome={m.autor.nome} url={m.autor.avatarUrl} />
        )}

        <div className="min-w-0 flex-1">
          {!continuacao && (
            <div className="flex items-baseline gap-2">
              <b className="font-semibold">{m.autor.nome}</b>
              <span className="text-xs text-apagado">{quando(m.criadoEm)}</span>
            </div>
          )}

          {p.editando ? (
            <Edicao
              inicial={m.conteudo}
              aoSalvar={(texto) => p.aoSalvarEdicao(m.id, texto)}
              aoCancelar={() => p.aoEditar(null)}
            />
          ) : (
            m.conteudo && (
              <Texto texto={m.conteudo} membros={p.membros} euId={euId} editado={!!m.editadoEm} />
            )
          )}

          {m.anexos.length > 0 && <Anexos anexos={m.anexos} />}

          {m.reacoes.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {m.reacoes.map((r) => {
                const eu = r.usuarios.includes(euId);
                const nomes = r.usuarios.map((id) => (id === euId ? "você" : (p.membros.get(id)?.nome ?? "alguém")));
                return (
                  <button
                    key={r.emoji}
                    onClick={() => p.aoReagir(m.id, r.emoji)}
                    title={`${nomes.join(", ")} reagiu com ${r.emoji}`}
                    aria-pressed={eu}
                    className={`flex h-7 items-center gap-1.5 rounded-lg border px-2 text-sm ${
                      eu ? "border-destaque/70 bg-destaque/15" : "border-transparent bg-superficie hover:border-borda"
                    }`}
                  >
                    <span>{r.emoji}</span>
                    <span className={`text-xs font-semibold ${eu ? "text-destaque" : "text-suave"}`}>{r.usuarios.length}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Barra de ações: aparece ao passar o mouse */}
      {!p.editando && (
        <div
          className={`absolute -top-4 right-5 z-10 items-center gap-0.5 rounded-lg border border-borda bg-painel p-0.5 shadow-lg ${
            paleta || confirmando ? "flex" : "hidden group-hover:flex"
          }`}
        >
          {confirmando ? (
            <div className="flex items-center gap-1.5 px-2 text-sm">
              <span className="text-suave">Apagar?</span>
              <button onClick={() => p.aoApagar(m.id)} className="rounded bg-aovivo px-2 py-0.5 font-semibold text-[#1A0A08]">
                Apagar
              </button>
              <button onClick={() => setConfirmando(false)} className="rounded px-2 py-0.5 hover:bg-superficie">
                Cancelar
              </button>
            </div>
          ) : paleta ? (
            EMOJIS_REACAO.map((e) => (
              <BotaoAcao key={e} rotulo={`Reagir com ${e}`} onClick={() => { p.aoReagir(m.id, e); setPaleta(false); }}>
                <span className="text-lg leading-none">{e}</span>
              </BotaoAcao>
            ))
          ) : (
            <>
              {EMOJIS_REACAO.slice(0, 3).map((e) => (
                <BotaoAcao key={e} rotulo={`Reagir com ${e}`} onClick={() => p.aoReagir(m.id, e)}>
                  <span className="text-lg leading-none">{e}</span>
                </BotaoAcao>
              ))}
              <BotaoAcao rotulo="Mais reações" onClick={() => setPaleta(true)}>
                <IconeCarinha />
              </BotaoAcao>
              <span className="mx-0.5 h-5 w-px bg-borda" />
              <BotaoAcao rotulo="Responder" onClick={() => p.aoResponder(m)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 6 6v4" />
                </svg>
              </BotaoAcao>
              {minha && (
                <BotaoAcao rotulo="Editar" onClick={() => p.aoEditar(m.id)}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
                    <path d="M4 20l4-1 11-11-3-3L5 16z" />
                  </svg>
                </BotaoAcao>
              )}
              {podeApagar && (
                <BotaoAcao rotulo="Apagar" perigo onClick={() => setConfirmando(true)}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                  </svg>
                </BotaoAcao>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
});

function BotaoAcao({
  rotulo,
  perigo,
  onClick,
  children,
}: {
  rotulo: string;
  perigo?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={rotulo}
      title={rotulo}
      className={`flex h-8 w-8 items-center justify-center rounded-md hover:bg-superficie ${
        perigo ? "text-aovivo" : "text-suave hover:text-texto"
      }`}
    >
      {children}
    </button>
  );
}

function IconeCarinha() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" /><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
    </svg>
  );
}

function Citacao({
  resposta,
  membros,
  aoIrPara,
}: {
  resposta: NonNullable<MensagemGateway["resposta"]>;
  membros: Map<string, MembroResumo>;
  aoIrPara: (id: string) => void;
}) {
  return (
    <div className="mb-0.5 ml-5 flex items-center gap-1.5 text-[13px] text-suave">
      <span aria-hidden className="ml-0.5 h-2.5 w-7 flex-none rounded-tl-md border-l-2 border-t-2 border-borda" />
      {resposta.autor ? (
        <button onClick={() => aoIrPara(resposta.id)} className="flex min-w-0 items-center gap-1.5 hover:text-texto">
          <Avatar id={resposta.autor.id} nome={resposta.autor.nome} url={resposta.autor.avatarUrl} tamanho={16} />
          <b className="flex-none font-semibold">{resposta.autor.nome}</b>
          <span className="truncate">{trechoSemMarcas(resposta.trecho ?? "", membros) || "anexo"}</span>
        </button>
      ) : (
        <span className="italic text-apagado">Mensagem original apagada</span>
      )}
    </div>
  );
}

function trechoSemMarcas(texto: string, membros: Map<string, MembroResumo>) {
  return texto.replace(/<@([0-9A-Z]{26})>/g, (_, id) => `@${membros.get(id)?.nome ?? "alguém"}`);
}

const TOKENS = /(<@[0-9A-Z]{26}>|https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;

/** Texto com menções (<@id> vira @Nome) e links clicáveis. O React escapa o resto. */
function Texto({
  texto,
  membros,
  euId,
  editado,
}: {
  texto: string;
  membros: Map<string, MembroResumo>;
  euId: string;
  editado: boolean;
}) {
  const partes = texto.split(TOKENS);
  return (
    <p className="whitespace-pre-wrap break-words leading-[1.45]">
      {partes.map((p, i) => {
        if (i % 2 === 0) return p;
        if (p.startsWith("<@")) {
          const id = p.slice(2, -1);
          const nome = membros.get(id)?.nome ?? "alguém";
          return (
            <span
              key={i}
              className={`rounded px-1 font-semibold ${id === euId ? "bg-anotacao/25 text-anotacao" : "bg-destaque/15 text-destaque"}`}
            >
              @{nome}
            </span>
          );
        }
        return (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="text-destaque underline-offset-2 hover:underline">
            {p}
          </a>
        );
      })}
      {editado && <span className="ml-1 text-[11px] text-apagado">(editado)</span>}
    </p>
  );
}

function Edicao({
  inicial,
  aoSalvar,
  aoCancelar,
}: {
  inicial: string;
  aoSalvar: (texto: string) => Promise<boolean>;
  aoCancelar: () => void;
}) {
  const [texto, setTexto] = useState(inicial);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  async function salvar() {
    const limpo = texto.trim();
    if (!limpo || limpo === inicial) return aoCancelar();
    if (await aoSalvar(limpo)) aoCancelar();
  }

  return (
    <div className="mt-1">
      <textarea
        ref={ref}
        value={texto}
        maxLength={MENSAGEM_MAX}
        rows={Math.min(8, texto.split("\n").length)}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") aoCancelar();
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            salvar();
          }
        }}
        aria-label="Editar mensagem"
        className="w-full resize-none rounded-lg bg-[#262B35] px-3 py-2 leading-[1.45] outline-none"
      />
      <p className="text-xs text-apagado">
        Esc para <button onClick={aoCancelar} className="text-destaque hover:underline">cancelar</button> · Enter para{" "}
        <button onClick={salvar} className="text-destaque hover:underline">salvar</button>
      </p>
    </div>
  );
}

function tamanhoLegivel(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Imagens, vídeos e áudios aparecem no chat; o resto vira um cartão de download. */
function Anexos({ anexos }: { anexos: AnexoGateway[] }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {anexos.map((a) => {
        const url = `/api/anexos/${a.id}`;
        if (/^image\/(png|jpeg|gif|webp|avif)$/.test(a.tipo)) {
          return (
            <a key={a.id} href={url} target="_blank" rel="noopener noreferrer" title={a.nome} className="block overflow-hidden rounded-lg border border-borda bg-palco">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={a.nome} loading="lazy" className="max-h-[300px] max-w-[min(400px,100%)] object-contain" />
            </a>
          );
        }
        if (/^video\/(mp4|webm)$/.test(a.tipo)) {
          return <video key={a.id} src={url} controls preload="metadata" className="max-h-[300px] max-w-[min(480px,100%)] rounded-lg border border-borda bg-palco" />;
        }
        if (/^audio\//.test(a.tipo)) {
          return <audio key={a.id} src={url} controls preload="metadata" className="w-[min(360px,100%)]" />;
        }
        return (
          <a key={a.id} href={url} className="flex w-[min(360px,100%)] items-center gap-3 rounded-lg border border-borda bg-superficie p-3 hover:border-destaque/50">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden className="flex-none text-destaque">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" />
            </svg>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-destaque">{a.nome}</span>
              <span className="text-xs text-apagado">{tamanhoLegivel(a.tamanho)}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}
