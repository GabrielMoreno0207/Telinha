"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import {
  ANEXOS_ATIVOS,
  ANEXOS_POR_MENSAGEM,
  ANEXO_MAX_BYTES,
  MENSAGEM_MAX,
  type MensagemGateway,
} from "@telinha/shared";
import { usePlataforma } from "./Plataforma";
import { Avatar } from "./comum";
import type { CanalResumo, MembroResumo } from "./tipos";

type Upload = {
  chave: string;
  arquivo: File;
  previa: string | null;
  progresso: number; // 0 a 1
  anexoId: string | null;
  erro: string | null;
};

export type CompositorRef = { adicionarArquivos: (arquivos: FileList | File[]) => void; focar: () => void };

type Props = {
  canal: CanalResumo;
  membros: MembroResumo[];
  resposta: MensagemGateway | null;
  aoCancelarResposta: () => void;
  /** Seta pra cima com o campo vazio: editar a última mensagem minha. */
  aoEditarUltima: () => void;
  aoEnviar: (p: { conteudo: string; respostaA?: string; anexos?: string[] }) => Promise<string | null>;
  digitando: string[];
};

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** O campo de escrever: texto, menções com @, resposta, anexos e "digitando". */
export const Compositor = forwardRef<CompositorRef, Props>(function Compositor(p, ref) {
  const { gateway, gatewayOnline } = usePlataforma();
  const [texto, setTexto] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [mencao, setMencao] = useState<{ busca: string; inicio: number; sel: number } | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const seletor = useRef<HTMLInputElement>(null);
  const mencionados = useRef(new Map<string, string>()); // nome → id
  const ultimoDigitando = useRef(0);

  useImperativeHandle(ref, () => ({ adicionarArquivos, focar: () => campo.current?.focus() }));

  // ── Anexos ────────────────────────────────────────────────────────────
  function atualizar(chave: string, mudanca: Partial<Upload>) {
    setUploads((lista) => lista.map((u) => (u.chave === chave ? { ...u, ...mudanca } : u)));
  }

  function adicionarArquivos(arquivos: FileList | File[]) {
    if (!ANEXOS_ATIVOS) return;
    setErro(null);
    const novos = Array.from(arquivos).slice(0, ANEXOS_POR_MENSAGEM - uploads.length);
    for (const arquivo of novos) {
      const chave = `${arquivo.name}-${arquivo.size}-${Math.random()}`;
      if (arquivo.size > ANEXO_MAX_BYTES) {
        setErro(`"${arquivo.name}" passa de 25 MB.`);
        continue;
      }
      const previa = arquivo.type.startsWith("image/") ? URL.createObjectURL(arquivo) : null;
      setUploads((lista) => [...lista, { chave, arquivo, previa, progresso: 0, anexoId: null, erro: null }]);
      enviarArquivo(chave, arquivo);
    }
  }

  async function enviarArquivo(chave: string, arquivo: File) {
    const r = await fetch("/api/anexos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ canalId: p.canal.id, nome: arquivo.name, tipo: arquivo.type, tamanho: arquivo.size }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return atualizar(chave, { erro: d.erro ?? "Falhou" });

    // XMLHttpRequest em vez de fetch: dá para mostrar o progresso.
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", d.urlEnvio);
    xhr.setRequestHeader("Content-Type", d.tipo);
    xhr.upload.onprogress = (e) => e.lengthComputable && atualizar(chave, { progresso: e.loaded / e.total });
    xhr.onload = () =>
      xhr.status < 300
        ? atualizar(chave, { progresso: 1, anexoId: d.id })
        : atualizar(chave, { erro: "Falhou" });
    xhr.onerror = () => atualizar(chave, { erro: "Falhou" });
    xhr.send(arquivo);
  }

  function remover(chave: string) {
    setUploads((lista) => {
      const u = lista.find((x) => x.chave === chave);
      if (u?.previa) URL.revokeObjectURL(u.previa);
      return lista.filter((x) => x.chave !== chave);
    });
  }

  // ── Menções ───────────────────────────────────────────────────────────
  const candidatos = mencao
    ? p.membros.filter((m) => sem(m.nome).includes(sem(mencao.busca))).slice(0, 6)
    : [];

  function lerMencao(valor: string, cursor: number) {
    const antes = valor.slice(0, cursor);
    const achou = antes.match(/(?:^|\s)@([^\s@]{0,32})$/);
    setMencao(achou ? { busca: achou[1], inicio: cursor - achou[1].length - 1, sel: 0 } : null);
  }

  function escolher(m: MembroResumo) {
    if (!mencao || !campo.current) return;
    const cursor = campo.current.selectionStart;
    const novo = `${texto.slice(0, mencao.inicio)}@${m.nome} ${texto.slice(cursor)}`;
    mencionados.current.set(m.nome, m.id);
    setTexto(novo);
    setMencao(null);
    const pos = mencao.inicio + m.nome.length + 2;
    requestAnimationFrame(() => {
      campo.current?.focus();
      campo.current?.setSelectionRange(pos, pos);
    });
  }

  /** @Nome escolhido na lista vira <@id> (o resto do texto fica como está). */
  function comMencoes(t: string) {
    const nomes = [...mencionados.current.keys()].sort((a, b) => b.length - a.length);
    let saida = t;
    for (const nome of nomes) saida = saida.split(`@${nome}`).join(`<@${mencionados.current.get(nome)}>`);
    return saida;
  }

  // ── Enviar ────────────────────────────────────────────────────────────
  const enviando = uploads.some((u) => !u.anexoId && !u.erro);
  const prontos = uploads.filter((u) => u.anexoId);
  const podeEnviar = gatewayOnline && !enviando && (texto.trim().length > 0 || prontos.length > 0);

  async function enviar() {
    if (!podeEnviar) return;
    const conteudo = comMencoes(texto.trim());
    const anexos = prontos.map((u) => u.anexoId!);
    const guardado = { texto, uploads };
    setTexto("");
    setUploads([]);
    setErro(null);
    const falha = await p.aoEnviar({ conteudo, respostaA: p.resposta?.id, anexos });
    if (falha) {
      setTexto(guardado.texto);
      setUploads(guardado.uploads);
      setErro(falha);
    } else {
      guardado.uploads.forEach((u) => u.previa && URL.revokeObjectURL(u.previa));
      mencionados.current.clear();
      p.aoCancelarResposta();
    }
  }

  function aoDigitar(valor: string, cursor: number) {
    setTexto(valor);
    lerMencao(valor, cursor);
    const agora = Date.now();
    if (valor && gateway && agora - ultimoDigitando.current > 3000) {
      ultimoDigitando.current = agora;
      gateway.emit("digitando", p.canal.id);
    }
  }

  function aoTeclar(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (mencao && candidatos.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const passo = e.key === "ArrowDown" ? 1 : -1;
        setMencao({ ...mencao, sel: (mencao.sel + passo + candidatos.length) % candidatos.length });
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        escolher(candidatos[mencao.sel]);
        return;
      }
      if (e.key === "Escape") {
        setMencao(null);
        return;
      }
    }
    if (e.key === "Escape" && p.resposta) p.aoCancelarResposta();
    if (e.key === "ArrowUp" && !texto && !uploads.length) {
      e.preventDefault();
      p.aoEditarUltima();
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      enviar();
    }
  }

  const linhas = Math.min(8, texto.split("\n").length);
  const quemDigita = p.digitando;

  return (
    <div className="relative mx-5 mb-1 mt-2">
      {/* Lista de menções */}
      {mencao && candidatos.length > 0 && (
        <div role="listbox" aria-label="Mencionar" className="absolute bottom-full left-0 right-0 mb-2 rounded-lg border border-borda bg-painel p-1.5 shadow-xl">
          <div className="px-2 pb-1 text-xs font-semibold tracking-[.06em] text-apagado">MEMBROS</div>
          {candidatos.map((m, i) => (
            <button
              key={m.id}
              role="option"
              aria-selected={i === mencao.sel}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(m);
              }}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left ${i === mencao.sel ? "bg-superficie" : ""}`}
            >
              <Avatar id={m.id} nome={m.nome} url={m.avatarUrl} tamanho={24} />
              <span className="font-semibold">{m.nome}</span>
            </button>
          ))}
        </div>
      )}

      {erro && <p className="mb-1.5 text-sm text-anotacao">{erro}</p>}

      <div className="rounded-[10px] bg-[#262B35]">
        {p.resposta && (
          <div className="flex items-center gap-2 rounded-t-[10px] border-b border-fundo bg-superficie/60 px-4 py-2 text-sm text-suave">
            Respondendo a <b className="text-texto">{p.resposta.autor.nome}</b>
            <button onClick={p.aoCancelarResposta} aria-label="Cancelar resposta" className="ml-auto rounded px-1.5 hover:bg-superficie hover:text-texto">
              ✕
            </button>
          </div>
        )}

        {uploads.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-fundo p-3">
            {uploads.map((u) => (
              <div key={u.chave} className="relative w-[120px] overflow-hidden rounded-lg bg-superficie">
                {u.previa ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.previa} alt="" className="h-20 w-full object-cover" />
                ) : (
                  <div className="flex h-20 items-center justify-center text-3xl text-apagado">📄</div>
                )}
                <div className="truncate px-2 py-1 text-xs" title={u.arquivo.name}>{u.arquivo.name}</div>
                {!u.anexoId && !u.erro && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-palco">
                    <div className="h-full bg-destaque transition-all" style={{ width: `${Math.round(u.progresso * 100)}%` }} />
                  </div>
                )}
                {u.erro && <div className="absolute inset-0 flex items-center justify-center bg-palco/80 text-xs font-semibold text-aovivo">{u.erro}</div>}
                <button onClick={() => remover(u.chave)} aria-label={`Remover ${u.arquivo.name}`} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-palco/80 text-xs hover:bg-aovivo hover:text-[#1A0A08]">
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <div className={`flex items-end gap-2.5 py-1.5 pr-2 ${ANEXOS_ATIVOS ? "pl-3" : "pl-4"}`}>
          {ANEXOS_ATIVOS && (
          <>
          <button
            onClick={() => seletor.current?.click()}
            disabled={uploads.length >= ANEXOS_POR_MENSAGEM}
            aria-label="Anexar arquivo"
            title="Anexar arquivo (até 25 MB)"
            className="mb-1 flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#3A414E] hover:bg-borda disabled:opacity-40"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <input
            ref={seletor}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) adicionarArquivos(e.target.files);
              e.target.value = "";
            }}
          />
          </>
          )}
          <label htmlFor="msg" className="sr-only">Mensagem</label>
          <textarea
            id="msg"
            ref={campo}
            value={texto}
            rows={linhas}
            maxLength={MENSAGEM_MAX}
            onChange={(e) => aoDigitar(e.target.value, e.target.selectionStart)}
            onKeyDown={aoTeclar}
            onClick={(e) => lerMencao(texto, e.currentTarget.selectionStart)}
            onPaste={(e) => {
              if (ANEXOS_ATIVOS && e.clipboardData.files.length) {
                e.preventDefault();
                adicionarArquivos(e.clipboardData.files);
              }
            }}
            placeholder={gatewayOnline ? `Conversar em #${p.canal.nome}` : "Conectando ao chat…"}
            autoComplete="off"
            className="max-h-48 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[15px] leading-[1.45] outline-none placeholder:text-apagado focus-visible:outline-none"
          />
          <button
            onClick={enviar}
            aria-label="Enviar"
            disabled={!podeEnviar}
            className="mb-0.5 flex h-9 w-9 flex-none items-center justify-center rounded-lg text-destaque hover:bg-superficie disabled:opacity-40"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
              <path d="M4 12 20 4l-6 16-3-7-7-1z" />
            </svg>
          </button>
        </div>
      </div>

      <p className="h-5 px-1 pt-0.5 text-xs text-suave" aria-live="polite">
        {quemDigita.length === 1 && <><b>{quemDigita[0]}</b> está digitando…</>}
        {quemDigita.length === 2 && <><b>{quemDigita[0]}</b> e <b>{quemDigita[1]}</b> estão digitando…</>}
        {quemDigita.length > 2 && "Várias pessoas estão digitando…"}
      </p>
    </div>
  );
});
