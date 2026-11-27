"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ANEXOS_ATIVOS, type MensagemGateway } from "@telinha/shared";
import { paraGateway } from "@/lib/mensagens";
import { usePlataforma } from "./Plataforma";
import { Mensagem } from "./Mensagem";
import { Compositor, type CompositorRef } from "./Compositor";
import type { CanalResumo, MembroResumo } from "./tipos";

const AGRUPAR_MS = 5 * 60 * 1000;
const DIGITANDO_MS = 6000;

/** Canal de texto: histórico, mensagens ao vivo, reações, respostas, edição e anexos. */
export function ChatCanal({
  canal,
  iniciais,
  membros,
  eDono,
}: {
  canal: CanalResumo;
  iniciais: MensagemGateway[];
  membros: MembroResumo[];
  eDono: boolean;
}) {
  const { usuario, gateway, aoEventoChat } = usePlataforma();
  const [mensagens, setMensagens] = useState(iniciais);
  const [temMais, setTemMais] = useState(iniciais.length >= 50);
  const [carregando, setCarregando] = useState(false);
  const [resposta, setResposta] = useState<MensagemGateway | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [digitando, setDigitando] = useState<Record<string, number>>({});
  const [arrastando, setArrastando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const compositor = useRef<CompositorRef>(null);
  const colado = useRef(true); // a lista está rolada até o fim?
  const alturaAntes = useRef<number | null>(null);
  const porId = useMemo(() => new Map(membros.map((m) => [m.id, m])), [membros]);

  // ── Eventos do gateway ─────────────────────────────────────────────────
  useEffect(
    () =>
      aoEventoChat((e) => {
        // Só o que é deste canal (os eventos chegam para o grupo inteiro).
        if ((e.tipo === "nova" ? e.mensagem.canalId : e.canalId) !== canal.id) return;
        switch (e.tipo) {
          case "nova":
            if (e.mensagem.canalId !== canal.id) return;
            setMensagens((atual) => (atual.some((x) => x.id === e.mensagem.id) ? atual : [...atual, e.mensagem]));
            setDigitando(({ [e.mensagem.autor.id]: _, ...resto }) => resto);
            return;
          case "editada":
            setMensagens((atual) =>
              atual.map((m) => {
                if (m.id === e.id) return { ...m, conteudo: e.conteudo, editadoEm: e.editadoEm };
                if (m.resposta?.id === e.id) return { ...m, resposta: { ...m.resposta, trecho: e.conteudo.slice(0, 140) } };
                return m;
              }),
            );
            return;
          case "apagada":
            setMensagens((atual) =>
              atual
                .filter((m) => m.id !== e.id)
                .map((m) => (m.resposta?.id === e.id ? { ...m, resposta: { id: e.id, autor: null, trecho: null } } : m)),
            );
            setResposta((r) => (r?.id === e.id ? null : r));
            return;
          case "reacao":
            setMensagens((atual) => atual.map((m) => (m.id === e.mensagemId ? comReacao(m, e.emoji, e.usuarioId, e.ativa) : m)));
            return;
          case "digitando":
            if (e.usuarioId !== usuario.id) setDigitando((d) => ({ ...d, [e.usuarioId]: Date.now() }));
            return;
        }
      }),
    [aoEventoChat, canal.id, usuario.id],
  );

  // "Digitando" some depois de alguns segundos sem notícia.
  useEffect(() => {
    if (!Object.keys(digitando).length) return;
    const t = setInterval(() => {
      const limite = Date.now() - DIGITANDO_MS;
      setDigitando((d) => Object.fromEntries(Object.entries(d).filter(([, t]) => t > limite)));
    }, 1000);
    return () => clearInterval(t);
  }, [digitando]);

  // ── Rolagem ────────────────────────────────────────────────────────────
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) return;
    if (alturaAntes.current !== null) {
      el.scrollTop = el.scrollHeight - alturaAntes.current;
      alturaAntes.current = null;
    } else if (colado.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [mensagens]);

  // Imagens e vídeos crescem depois de carregar: se a pessoa está no fim
  // do chat, continua no fim.
  const conteudo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = lista.current;
    const dentro = conteudo.current;
    if (!el || !dentro) return;
    const obs = new ResizeObserver(() => {
      if (colado.current) el.scrollTop = el.scrollHeight;
    });
    obs.observe(dentro);
    return () => obs.disconnect();
  }, []);

  const carregarAntigas = useCallback(async () => {
    if (carregando || !mensagens.length) return;
    setCarregando(true);
    const r = await fetch(`/api/canais/${canal.id}/mensagens?antes=${mensagens[0].id}`);
    const d = await r.json().catch(() => ({ mensagens: [] }));
    const antigas: MensagemGateway[] = (d.mensagens ?? []).map(paraGateway);
    alturaAntes.current = lista.current?.scrollHeight ?? null;
    setMensagens((atual) => [...antigas, ...atual]);
    setTemMais(antigas.length >= 50);
    setCarregando(false);
  }, [canal.id, carregando, mensagens]);

  // ── Ações ──────────────────────────────────────────────────────────────
  const enviar = useCallback(
    async (p: { conteudo: string; respostaA?: string; anexos?: string[] }) => {
      if (!gateway) return "Sem conexão com o servidor.";
      colado.current = true;
      const r = await gateway
        .timeout(8000)
        .emitWithAck("mensagem:enviar", { canalId: canal.id, ...p })
        .catch(() => null);
      return r?.ok ? null : r ? r.erro : "Sem conexão com o servidor. Tente de novo.";
    },
    [gateway, canal.id],
  );

  const salvarEdicao = useCallback(
    async (id: string, conteudo: string) => {
      const r = await gateway?.timeout(8000).emitWithAck("mensagem:editar", { id, conteudo }).catch(() => null);
      if (!r?.ok) setAviso(r && !r.ok ? r.erro : "Não deu para editar.");
      return !!r?.ok;
    },
    [gateway],
  );

  const apagar = useCallback(
    async (id: string) => {
      const r = await gateway?.timeout(8000).emitWithAck("mensagem:apagar", id).catch(() => null);
      if (!r?.ok) setAviso(r && !r.ok ? r.erro : "Não deu para apagar.");
    },
    [gateway],
  );

  const reagir = useCallback(
    (mensagemId: string, emoji: string) => {
      gateway?.emit("reacao:alternar", { mensagemId, emoji }, (r) => !r.ok && setAviso(r.erro));
    },
    [gateway],
  );

  const responder = useCallback((m: MensagemGateway) => {
    setResposta(m);
    compositor.current?.focar();
  }, []);

  const editar = useCallback((id: string | null) => {
    setEditando(id);
    if (!id) compositor.current?.focar();
  }, []);

  const irPara = useCallback((id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return setAviso("Essa mensagem é antiga: carregue as anteriores para vê-la.");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.animate([{ background: "rgba(94,230,176,.18)" }, { background: "transparent" }], { duration: 1600 });
  }, []);

  function editarUltima() {
    const minha = [...mensagens].reverse().find((m) => m.autor.id === usuario.id);
    if (minha) setEditando(minha.id);
  }

  const nomesDigitando = Object.keys(digitando).map((id) => porId.get(id)?.nome ?? "Alguém");

  return (
    <main
      className="relative flex min-w-0 flex-1 flex-col"
      onDragOver={(e) => {
        if (ANEXOS_ATIVOS && e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setArrastando(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) setArrastando(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setArrastando(false);
        if (e.dataTransfer.files.length) compositor.current?.adicionarArquivos(e.dataTransfer.files);
      }}
    >
      <header className="flex h-14 flex-none items-center gap-3 border-b border-[#12151A] px-5">
        <span className="text-xl text-apagado">#</span>
        <h1 className="font-display text-[17px] font-bold">{canal.nome}</h1>
        {canal.topico && <span className="truncate text-sm text-apagado">{canal.topico}</span>}
      </header>

      <div
        ref={lista}
        onScroll={(e) => {
          const el = e.currentTarget;
          colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-5 pb-2 pt-5"
      >
        <div className="mt-auto" />
        {temMais ? (
          <button onClick={carregarAntigas} disabled={carregando} className="mx-auto mb-4 rounded-full bg-superficie px-4 py-1.5 text-sm text-suave hover:text-texto">
            {carregando ? "Carregando…" : "Carregar mensagens anteriores"}
          </button>
        ) : (
          <div className="mb-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-superficie text-3xl text-apagado">#</div>
            <h2 className="mt-3 font-display text-2xl font-bold">Bem-vindo a #{canal.nome}</h2>
            <p className="text-suave">Este é o começo do canal.</p>
          </div>
        )}

        <div ref={conteudo}>
        {mensagens.map((m, i) => {
          const anterior = mensagens[i - 1];
          const continuacao =
            !!anterior &&
            !m.resposta &&
            anterior.autor.id === m.autor.id &&
            new Date(m.criadoEm).getTime() - new Date(anterior.criadoEm).getTime() < AGRUPAR_MS;
          return (
            <Mensagem
              key={m.id}
              m={m}
              continuacao={continuacao}
              euId={usuario.id}
              eDono={eDono}
              membros={porId}
              editando={editando === m.id}
              aoResponder={responder}
              aoEditar={editar}
              aoSalvarEdicao={salvarEdicao}
              aoApagar={apagar}
              aoReagir={reagir}
              aoIrPara={irPara}
            />
          );
        })}
        </div>
      </div>

      {aviso && (
        <p role="alert" className="mx-5 flex items-center gap-2 text-sm text-anotacao">
          {aviso}
          <button onClick={() => setAviso(null)} className="text-suave hover:text-texto" aria-label="Fechar aviso">✕</button>
        </p>
      )}

      <Compositor
        ref={compositor}
        canal={canal}
        membros={membros.filter((m) => m.id !== usuario.id)}
        resposta={resposta}
        aoCancelarResposta={() => setResposta(null)}
        aoEditarUltima={editarUltima}
        aoEnviar={enviar}
        digitando={nomesDigitando}
      />

      {arrastando && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-destaque bg-fundo/85">
          <p className="font-display text-xl font-bold text-destaque">Solte para anexar em #{canal.nome}</p>
        </div>
      )}
    </main>
  );
}

/** Liga ou desliga a reação de alguém numa mensagem (cópia nova, sem mexer na original). */
function comReacao(m: MensagemGateway, emoji: string, usuarioId: string, ativa: boolean): MensagemGateway {
  const existentes = m.reacoes.find((r) => r.emoji === emoji);
  let reacoes;
  if (ativa) {
    reacoes = existentes
      ? m.reacoes.map((r) => (r.emoji === emoji && !r.usuarios.includes(usuarioId) ? { ...r, usuarios: [...r.usuarios, usuarioId] } : r))
      : [...m.reacoes, { emoji, usuarios: [usuarioId] }];
  } else {
    reacoes = m.reacoes
      .map((r) => (r.emoji === emoji ? { ...r, usuarios: r.usuarios.filter((u) => u !== usuarioId) } : r))
      .filter((r) => r.usuarios.length > 0);
  }
  return { ...m, reacoes };
}
