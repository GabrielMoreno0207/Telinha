"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Clipes: grava os últimos segundos da tela em foco, no próprio navegador.
//
// O navegador não corta "só os últimos 30 s" de uma gravação em andamento,
// então dois gravadores revezam: cada um recomeça a cada PERIODO, e o
// segundo começa DEFASAGEM depois do primeiro. Sempre há um com entre
// 20 e 40 s gravados; o clipe é o mais longo dos dois.

const PERIODO_MS = 40_000;
const DEFASAGEM_MS = 20_000;
const MINIMO_MS = 3_000;
const CHAVE_LIGADO = "telinha:clipes";

/** Formatos em ordem de preferência: MP4 (H.264) toca em qualquer lugar e costuma usar a placa de vídeo. */
const FORMATOS = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

function formatoSuportado() {
  if (typeof MediaRecorder === "undefined") return null;
  return FORMATOS.find((f) => MediaRecorder.isTypeSupported(f)) ?? null;
}

export type Clipe = { blob: Blob; tipo: string; duracaoS: number };

type Gravador = { rec: MediaRecorder; partes: Blob[]; inicio: number };

/**
 * Mantém o buffer de clipe da tela em foco enquanto `ligado`.
 * `bitrate` (bits/s, vídeo + áudio) é escolhido para o clipe caber no limite do Discord.
 */
export function useBufferClipe(
  video: MediaStreamTrack | undefined,
  audio: MediaStreamTrack | undefined,
  ligado: boolean,
  bitrate: number,
) {
  const gravadores = useRef<(Gravador | null)[]>([null, null]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const fluxo = useRef<MediaStream | null>(null);
  const [gravandoDesde, setGravandoDesde] = useState<number | null>(null);
  const formato = useRef<string | null>(null);

  const parar = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    for (const g of gravadores.current) if (g && g.rec.state !== "inactive") g.rec.stop();
    gravadores.current = [null, null];
    setGravandoDesde(null);
  }, []);

  const iniciarSlot = useCallback(
    (i: number) => {
      const stream = fluxo.current;
      if (!stream || !formato.current || stream.getVideoTracks()[0]?.readyState !== "live") return;
      const audioBps = stream.getAudioTracks().length ? 96_000 : 0;
      const rec = new MediaRecorder(stream, {
        mimeType: formato.current,
        videoBitsPerSecond: Math.max(400_000, bitrate - audioBps),
        audioBitsPerSecond: audioBps || undefined,
      });
      const g: Gravador = { rec, partes: [], inicio: Date.now() };
      rec.ondataavailable = (e) => e.data.size && g.partes.push(e.data);
      rec.start(1000);
      gravadores.current[i] = g;
      // Recomeça depois do período, para o buffer não crescer sem fim.
      timers.current[i] = setTimeout(() => {
        if (gravadores.current[i] === g) {
          g.rec.stop();
          iniciarSlot(i);
        }
      }, PERIODO_MS);
    },
    [bitrate],
  );

  useEffect(() => {
    parar();
    formato.current = formatoSuportado();
    if (!ligado || !video || !formato.current) return;
    fluxo.current = new MediaStream(audio ? [video, audio] : [video]);
    iniciarSlot(0);
    setGravandoDesde(Date.now());
    timers.current[2] = setTimeout(() => iniciarSlot(1), DEFASAGEM_MS);
    return parar;
  }, [ligado, video, audio, iniciarSlot, parar]);

  /** Fecha o gravador com mais tempo e devolve o clipe (o slot recomeça na hora). */
  const salvar = useCallback(async (): Promise<Clipe | null> => {
    const ativos = gravadores.current
      .map((g, i) => ({ g, i }))
      .filter((x): x is { g: Gravador; i: number } => !!x.g && x.g.rec.state === "recording");
    if (!ativos.length) return null;
    const { g, i } = ativos.reduce((a, b) => (a.g.inicio <= b.g.inicio ? a : b));
    const duracaoMs = Date.now() - g.inicio;
    if (duracaoMs < MINIMO_MS) return null;

    clearTimeout(timers.current[i]);
    const pronto = new Promise<void>((r) => g.rec.addEventListener("stop", () => r(), { once: true }));
    g.rec.stop();
    await pronto;
    iniciarSlot(i);
    const tipo = g.rec.mimeType.split(";")[0] || "video/webm";
    return { blob: new Blob(g.partes, { type: tipo }), tipo, duracaoS: Math.round(duracaoMs / 1000) };
  }, [iniciarSlot]);

  return { salvar, gravandoDesde, suportado: formatoSuportado() !== null };
}

export function clipesLigadosSalvo() {
  return typeof localStorage !== "undefined" && localStorage.getItem(CHAVE_LIGADO) === "1";
}
export function salvarClipesLigados(v: boolean) {
  localStorage.setItem(CHAVE_LIGADO, v ? "1" : "0");
}

// ── Janela do clipe ──────────────────────────────────────────────────────

type Config = { discord: boolean; limiteBytes: number; validadeMin: number };

const mb = (b: number) => `${(b / 1048576).toFixed(1).replace(".", ",")} MB`;

/**
 * Mostra o clipe gravado e o que dá para fazer com ele:
 * - Enviar para o Discord (o arquivo vai para o canal e é apagado daqui);
 * - Link temporário (vale o tempo configurado, padrão 1 h);
 * - Baixar, ou descartar.
 * `naNuvem` é falso nas salas rápidas sem login: aí só dá para baixar.
 */
export function ModalClipe({
  clipe,
  naNuvem,
  aoFechar,
}: {
  clipe: Clipe;
  naNuvem: boolean;
  aoFechar: () => void;
}) {
  const [url] = useState(() => URL.createObjectURL(clipe.blob));
  const [config, setConfig] = useState<Config | null>(null);
  const [titulo, setTitulo] = useState("");
  const [clipeId, setClipeId] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [link, setLink] = useState<{ url: string; expiraEm: string } | null>(null);
  const [estado, setEstado] = useState<"livre" | "enviando" | "enviado">("livre");
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const envio = useRef<Promise<string> | null>(null);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(() => {
    if (!naNuvem) return;
    fetch("/api/clipes/config")
      .then((r) => (r.ok ? r.json() : null))
      .then(setConfig)
      .catch(() => setConfig(null));
  }, [naNuvem]);

  const extensao = clipe.tipo === "video/mp4" ? "mp4" : "webm";
  const cabeNoDiscord = !config || clipe.blob.size <= config.limiteBytes;

  /** Sobe o clipe uma vez só (link e Discord usam o mesmo upload). */
  function subir(): Promise<string> {
    envio.current ??= (async () => {
      const r = await fetch("/api/clipes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tipo: clipe.tipo, tamanho: clipe.blob.size, duracaoS: clipe.duracaoS, titulo }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.erro ?? "Não deu para enviar o clipe.");
      await new Promise<void>((ok, falha) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", d.urlEnvio);
        xhr.setRequestHeader("Content-Type", d.tipo);
        xhr.upload.onprogress = (e) => e.lengthComputable && setProgresso(e.loaded / e.total);
        xhr.onload = () => (xhr.status < 300 ? ok() : falha(new Error("O envio do arquivo falhou.")));
        xhr.onerror = () => falha(new Error("O envio do arquivo falhou."));
        xhr.send(clipe.blob);
      });
      setProgresso(null);
      setClipeId(d.id);
      return d.id as string;
    })().catch((e) => {
      envio.current = null;
      setProgresso(null);
      throw e;
    });
    return envio.current;
  }

  async function gerarLink() {
    setErro(null);
    try {
      const id = await subir();
      const r = await fetch(`/api/clipes/${id}/link`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setLink(d);
    } catch (e) {
      setErro((e as Error).message || "Não deu para gerar o link.");
    }
  }

  async function mandarDiscord() {
    setErro(null);
    setEstado("enviando");
    try {
      const id = await subir();
      const r = await fetch(`/api/clipes/${id}/discord`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ titulo }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.erro ?? "O Discord recusou.");
      setEstado("enviado");
      setLink(null); // o arquivo saiu daqui: o link temporário parou de valer
    } catch (e) {
      setEstado("livre");
      setErro((e as Error).message);
    }
  }

  async function descartar() {
    if (clipeId && estado !== "enviado") await fetch(`/api/clipes/${clipeId}`, { method: "DELETE" }).catch(() => {});
    aoFechar();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div role="dialog" aria-modal="true" aria-label="Clipe" className="w-full max-w-xl rounded-2xl border border-superficie bg-painel p-5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-aovivo" />
          <h2 className="font-display text-xl font-bold">Clipe de {clipe.duracaoS} s</h2>
          <span className="ml-auto text-sm text-apagado">{mb(clipe.blob.size)}</span>
        </div>

        <video src={url} controls autoPlay muted className="mt-3 aspect-video w-full rounded-lg bg-palco" />

        {estado === "enviado" ? (
          <div className="mt-4 rounded-lg bg-destaque/10 p-3 text-sm">
            <b className="text-destaque">Enviado para o Discord.</b> O arquivo foi apagado da Telinha e agora
            existe só lá.
          </div>
        ) : (
          <>
            {naNuvem && (
              <input
                value={titulo}
                maxLength={100}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Título (opcional): ex. a granada do Rafa"
                aria-label="Título do clipe"
                className="mt-4 h-11 w-full rounded-lg bg-superficie px-3 outline-none placeholder:text-apagado"
              />
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {naNuvem && config?.discord && (
                <button
                  onClick={mandarDiscord}
                  disabled={estado === "enviando" || !cabeNoDiscord}
                  className="flex h-11 items-center gap-2 rounded-lg bg-[#5865F2] px-4 font-semibold text-white hover:brightness-110 disabled:opacity-50"
                >
                  {estado === "enviando" ? "Enviando…" : "Enviar para o Discord"}
                </button>
              )}
              {naNuvem && (
                <button onClick={gerarLink} disabled={estado === "enviando" || !!link} className="h-11 rounded-lg bg-superficie px-4 font-semibold hover:bg-superficie-2 disabled:opacity-50">
                  Link temporário
                </button>
              )}
              <a href={url} download={`clipe-telinha.${extensao}`} className="flex h-11 items-center rounded-lg bg-superficie px-4 font-semibold hover:bg-superficie-2">
                Baixar
              </a>
              <button onClick={descartar} className="ml-auto h-11 rounded-lg px-4 font-semibold text-aovivo hover:bg-aovivo/10">
                Descartar
              </button>
            </div>

            {progresso !== null && (
              <div className="mt-3 h-1.5 overflow-hidden rounded bg-palco">
                <div className="h-full bg-destaque transition-all" style={{ width: `${Math.round(progresso * 100)}%` }} />
              </div>
            )}

            {link && (
              <div className="mt-3">
                <div className="flex gap-2">
                  <input readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label="Link temporário" className="h-10 min-w-0 flex-1 rounded-lg bg-fundo px-3 font-mono text-xs" />
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(link.url);
                      setCopiado(true);
                    }}
                    className="h-10 rounded-lg bg-destaque px-4 text-sm font-semibold text-[#0E1014]"
                  >
                    {copiado ? "Copiado" : "Copiar"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-apagado">
                  Vale até {new Date(link.expiraEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}. Depois o arquivo é apagado.
                </p>
              </div>
            )}

            <p className="mt-3 text-xs text-apagado">
              {!naNuvem
                ? "Nas salas rápidas, sem login, o clipe fica só no seu computador: use Baixar."
                : config && !config.discord
                  ? "Envio para o Discord ainda não configurado (DISCORD_WEBHOOK_CLIPES no apps/web/.env.local)."
                  : !cabeNoDiscord && config
                    ? `Passa de ${mb(config.limiteBytes)}, o limite do Discord: baixe ou use o link temporário.`
                    : "Ao enviar para o Discord, o arquivo sai da Telinha e fica só lá."}
            </p>
          </>
        )}
        {erro && <p className="mt-2 text-sm text-aovivo">{erro}</p>}
      </div>
    </div>
  );
}

/** Taxa de gravação para um clipe de até 40 s caber em 10 MB (limite do Discord), com folga. */
export const BITRATE_CLIPE = Math.floor((10 * 1048576 * 8 * 0.9) / (PERIODO_MS / 1000));
