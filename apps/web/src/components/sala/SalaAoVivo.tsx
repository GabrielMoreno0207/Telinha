"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  VideoTrack,
  useConnectionState,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTracks,
  type TrackReference,
} from "@livekit/components-react";
import {
  ConnectionState,
  RemoteTrackPublication,
  Track,
  VideoQuality,
  type LocalTrack,
} from "livekit-client";
import {
  CHAVE_QUALIDADE,
  OPCOES_AUDIO_TELA,
  QUALIDADES,
  QUALIDADE_PADRAO,
  capturarTela,
  opcoesVideo,
  qualidade,
  qualidadeSalva,
  restricoes,
  type QualidadeId,
} from "@/lib/qualidade";
import {
  IconeFone,
  IconeFoneMudo,
  IconeLink,
  IconeMic,
  IconeMicMudo,
  IconePararTela,
  IconeSair,
  IconeTela,
  IconeTelaCheia,
  IconeVoltar,
} from "../icones";
import { PainelVoz } from "./PainelVoz";
import { useControlesVoz } from "./ControlesVoz";
import {
  BITRATE_CLIPE,
  ModalClipe,
  clipesLigadosSalvo,
  salvarClipesLigados,
  useBufferClipe,
  type Clipe,
} from "./Clipes";
import { BotaoReacoes, CamadaReacoes, useReacoes } from "./Reacoes";

const chave = (t: TrackReference) => t.publication.trackSid;

type Props = {
  /** Título quando ninguém está compartilhando (ex.: "Sala tela-abc" ou "Jogatina"). */
  titulo: string;
  /**
   * Dentro da plataforma (canal de voz): sem link de voltar, sem painel
   * lateral (a plataforma já mostra quem está na voz) e sem copiar link.
   */
  embutida?: boolean;
};

export function SalaAoVivo({ titulo, embutida = false }: Props) {
  const sala = useRoomContext();
  const estado = useConnectionState();
  const participantes = useParticipants();
  const { localParticipant, isScreenShareEnabled } = useLocalParticipant();
  const { micLigado, ensurdecido, alternarMic, alternarFone, erroMic } = useControlesVoz();
  const telas = useTracks([Track.Source.ScreenShare]);

  const [focoSid, setFocoSid] = useState<string | null>(null);
  const [qualidadeId, setQualidadeId] = useState<QualidadeId>(QUALIDADE_PADRAO);
  const [trocando, setTrocando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const podeCompartilhar =
    typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

  const foco = telas.find((t) => chave(t) === focoSid) ?? telas[0];
  const { flutuando, reagir } = useReacoes();

  // Clipes: buffer dos últimos segundos da tela em foco (só se a pessoa ligou).
  const [clipesLigados, setClipesLigados] = useState(false);
  const [clipe, setClipe] = useState<Clipe | null>(null);
  const [salvandoClipe, setSalvandoClipe] = useState(false);
  useEffect(() => setClipesLigados(clipesLigadosSalvo()), []);
  const videoFoco = foco?.publication.track?.mediaStreamTrack;
  const audioFoco = foco?.participant.getTrackPublication(Track.Source.ScreenShareAudio)?.track?.mediaStreamTrack;
  const buffer = useBufferClipe(videoFoco, audioFoco, clipesLigados && !!foco, BITRATE_CLIPE);

  function alternarClipes(v: boolean) {
    setClipesLigados(v);
    salvarClipesLigados(v);
  }

  async function salvarClipe() {
    setSalvandoClipe(true);
    const c = await buffer.salvar();
    setSalvandoClipe(false);
    if (c) setClipe(c);
    else setAviso("O clipe ainda está aquecendo: espere uns segundos e tente de novo.");
  }

  useEffect(() => setQualidadeId(qualidadeSalva()), []);

  // Quem assiste: a tela em foco vem na camada mais alta; as outras, só
  // na menor (bastam para a miniatura). O servidor ainda baixa a camada
  // se a rede de quem assiste não aguentar.
  useEffect(() => {
    for (const t of telas) {
      if (t.publication instanceof RemoteTrackPublication) {
        t.publication.setVideoQuality(t === foco ? VideoQuality.HIGH : VideoQuality.LOW);
      }
    }
  }, [telas, foco]);

  async function compartilhar() {
    let stream: MediaStream;
    try {
      stream = await capturarTela(qualidadeId);
    } catch (err) {
      // Cancelar o seletor do navegador não é erro.
      if (err instanceof Error && err.name === "NotAllowedError") return;
      throw err;
    }
    const [video] = stream.getVideoTracks();
    const [audio] = stream.getAudioTracks();
    try {
      video.contentHint = qualidade(qualidadeId).dica;
      const pub = await localParticipant.publishTrack(video, opcoesVideo(qualidadeId));
      if (audio) await localParticipant.publishTrack(audio, OPCOES_AUDIO_TELA);
      setFocoSid(pub.trackSid);
    } catch (err) {
      await pararTela();
      stream.getTracks().forEach((t) => t.stop());
      throw err;
    }
  }

  async function pararTela() {
    for (const fonte of [Track.Source.ScreenShare, Track.Source.ScreenShareAudio]) {
      const trilha = localParticipant.getTrackPublication(fonte)?.track;
      if (trilha) await localParticipant.unpublishTrack(trilha as LocalTrack, true);
    }
  }

  async function alternarTela() {
    setAviso(null);
    try {
      if (isScreenShareEnabled) await pararTela();
      else await compartilhar();
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "Não deu para compartilhar a tela.");
    }
  }

  // Trocar a qualidade com a tela no ar: ajusta a captura e republica o
  // vídeo com o bitrate e as camadas novas, sem abrir o seletor de novo.
  async function escolherQualidade(nova: QualidadeId) {
    if (nova === qualidadeId || trocando) return;
    setQualidadeId(nova);
    localStorage.setItem(CHAVE_QUALIDADE, nova);
    const trilha = localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track;
    if (!trilha) return;
    setTrocando(true);
    try {
      const mst = trilha.mediaStreamTrack;
      await mst.applyConstraints(restricoes(nova)).catch(() => {});
      mst.contentHint = qualidade(nova).dica;
      await localParticipant.unpublishTrack(trilha as LocalTrack, false);
      const pub = await localParticipant.publishTrack(mst, opcoesVideo(nova));
      setFocoSid(pub.trackSid);
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "Não deu para trocar a qualidade.");
    } finally {
      setTrocando(false);
    }
  }

  async function copiarLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1800);
  }

  const nomeDe = (t: TrackReference) =>
    t.participant.isLocal ? "Você" : t.participant.name || t.participant.identity;

  return (
    <div className={`flex flex-wrap bg-fundo ${embutida ? "h-full" : "min-h-screen"}`}>
      <main className="flex min-w-0 flex-[999_1_640px] flex-col gap-4 px-6 pb-5">
        {/* Cabeçalho */}
        <header className="flex min-h-16 flex-wrap items-center gap-3 border-b border-superficie py-2">
          {!embutida && (
            <>
              <Link href="/" className="flex items-center gap-1.5 text-sm text-suave hover:text-texto">
                <IconeVoltar />
                Telinha
              </Link>
              <span className="h-5 w-px bg-borda" />
            </>
          )}
          <h1 className="font-display text-lg font-bold">
            {!foco ? titulo : foco.participant.isLocal ? "Sua tela" : `Tela de ${nomeDe(foco)}`}
          </h1>
          {telas.length > 0 && (
            <span className="rounded bg-aovivo px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-[#1A0A08]">
              AO VIVO
            </span>
          )}

          <div
            role="group"
            aria-label="Qualidade da sua tela"
            title="Qualidade com que a sua tela é enviada. Quem assiste recebe a camada que a rede aguenta."
            className="ml-auto flex gap-1 rounded-[10px] bg-painel p-1"
          >
            {QUALIDADES.map((q) => (
              <button
                key={q.id}
                aria-pressed={q.id === qualidadeId}
                onClick={() => escolherQualidade(q.id)}
                disabled={trocando}
                className={`h-8 rounded-[7px] px-3 text-[13px] font-semibold ${
                  q.id === qualidadeId
                    ? "bg-destaque text-[#0E1014]"
                    : "text-suave hover:text-texto"
                }`}
              >
                {q.rotulo}
              </button>
            ))}
          </div>
        </header>

        {/* Palco: a tela em foco */}
        <Palco foco={foco} nome={foco ? nomeDe(foco) : ""} assistindo={participantes.length}>
          {!foco && (
            <div className="flex flex-col items-center gap-4 text-center">
              <IconeTela className="h-10 w-10 text-apagado" />
              <p className="text-suave">Ninguém está mostrando a tela ainda.</p>
              {podeCompartilhar && (
                <button
                  onClick={alternarTela}
                  className="h-11 rounded-xl bg-destaque px-5 font-semibold text-[#0E1014] hover:bg-destaque-claro"
                >
                  Compartilhar tela
                </button>
              )}
            </div>
          )}
          <CamadaReacoes flutuando={flutuando} />
          {estado !== ConnectionState.Connected && (
            <div className="absolute inset-0 flex items-center justify-center bg-palco/80 text-suave">
              {estado === ConnectionState.Reconnecting ? "Reconectando…" : "Conectando…"}
            </div>
          )}
        </Palco>

        {/* Miniaturas + controles */}
        <div className="flex w-full flex-wrap items-stretch gap-3">
          {telas.map((t) => (
            <button
              key={chave(t)}
              onClick={() => setFocoSid(chave(t))}
              aria-pressed={t === foco}
              className={`w-[140px] rounded-[10px] border-2 bg-painel p-2 text-left ${
                t === foco ? "border-destaque" : "border-transparent hover:border-borda"
              }`}
            >
              <span className="block h-[70px] overflow-hidden rounded-md bg-palco">
                <VideoTrack trackRef={t} className="h-full w-full object-contain" />
              </span>
              <span className="mt-1.5 block truncate text-[13px] font-semibold">{nomeDe(t)}</span>
            </button>
          ))}
          {podeCompartilhar && !isScreenShareEnabled && telas.length > 0 && (
            <button
              onClick={alternarTela}
              className="flex w-[140px] flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[#3A414E] p-2 text-[13px] font-semibold text-suave hover:text-texto"
            >
              <IconeTela />
              Mostrar a sua
            </button>
          )}

          <nav
            aria-label="Controles"
            className="ml-auto flex flex-wrap items-center gap-2 rounded-[14px] bg-painel p-2.5"
          >
            <BotaoDock
              rotulo={micLigado ? "Desligar microfone" : "Ligar microfone"}
              ativo={!micLigado}
              alerta
              onClick={alternarMic}
              disabled={ensurdecido}
            >
              {micLigado ? <IconeMic /> : <IconeMicMudo />}
            </BotaoDock>
            <BotaoDock
              rotulo={ensurdecido ? "Voltar a ouvir" : "Ensurdecer"}
              ativo={ensurdecido}
              alerta
              onClick={alternarFone}
            >
              {ensurdecido ? <IconeFoneMudo /> : <IconeFone />}
            </BotaoDock>
            <span className="h-7 w-px bg-borda" />
            {podeCompartilhar && (
              <button
                onClick={alternarTela}
                className={`flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold ${
                  isScreenShareEnabled
                    ? "border-2 border-aovivo bg-aovivo/15 text-aovivo"
                    : "bg-destaque text-[#0E1014] hover:bg-destaque-claro"
                }`}
              >
                {isScreenShareEnabled ? <IconePararTela /> : <IconeTela />}
                {isScreenShareEnabled ? "Parar de compartilhar" : "Compartilhar tela"}
              </button>
            )}
            <BotaoReacoes onReagir={reagir} />
            {buffer.suportado && (
              <div className="flex items-center">
                <button
                  onClick={() => (clipesLigados ? salvarClipe() : alternarClipes(true))}
                  disabled={!foco || salvandoClipe}
                  title={
                    !foco
                      ? "Clipes: precisa de uma tela no ar"
                      : clipesLigados
                        ? "Salvar clipe dos últimos ~30 s"
                        : "Ligar clipes (grava os últimos segundos da tela em foco)"
                  }
                  className={`flex h-11 items-center gap-1.5 px-3 text-[13px] font-semibold disabled:opacity-40 ${
                    clipesLigados ? "rounded-l-xl bg-superficie hover:bg-superficie-2" : "rounded-xl bg-superficie text-suave hover:bg-superficie-2 hover:text-texto"
                  }`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FF5D4D" strokeWidth="2" aria-hidden>
                    <circle cx="12" cy="12" r="8" />
                    <circle cx="12" cy="12" r="3" fill={clipesLigados && foco ? "#FF5D4D" : "none"} className={clipesLigados && foco ? "animate-pulse" : ""} />
                  </svg>
                  {salvandoClipe ? "Salvando…" : clipesLigados ? "30 s" : "Clipes"}
                </button>
                {clipesLigados && (
                  <button
                    onClick={() => alternarClipes(false)}
                    title="Desligar clipes"
                    aria-label="Desligar clipes"
                    className="flex h-11 w-7 items-center justify-center rounded-r-xl border-l border-fundo bg-superficie text-xs text-apagado hover:bg-superficie-2 hover:text-texto"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
            {!embutida && (
              <BotaoDock rotulo={copiado ? "Link copiado" : "Copiar link da sala"} onClick={copiarLink}>
                <IconeLink />
              </BotaoDock>
            )}
            <button
              onClick={() => sala.disconnect()}
              aria-label={embutida ? "Sair da voz" : "Sair da sala"}
              title={embutida ? "Sair da voz" : "Sair da sala"}
              className="flex h-11 w-[52px] items-center justify-center rounded-xl bg-aovivo text-[#1A0A08] hover:brightness-110"
            >
              <IconeSair />
            </button>
          </nav>
        </div>

        {(aviso || erroMic) && (
          <p role="alert" className="w-full text-sm text-anotacao">
            {aviso ?? erroMic}
          </p>
        )}
        {copiado && (
          <p className="w-full text-sm text-destaque">
            Link copiado. Mande para quem vai entrar.
          </p>
        )}
      </main>

      {clipe && <ModalClipe clipe={clipe} naNuvem={embutida} aoFechar={() => setClipe(null)} />}

      {!embutida && (
        <PainelVoz
          participantes={participantes}
          transmitindo={new Set(telas.map((t) => t.participant.identity))}
        />
      )}
    </div>
  );
}

function Palco({
  foco,
  nome,
  assistindo,
  children,
}: {
  foco: TrackReference | undefined;
  nome: string;
  assistindo: number;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);

  function telaCheia() {
    if (document.fullscreenElement) document.exitFullscreen();
    else ref.current?.requestFullscreen();
  }

  return (
    <section
      ref={ref}
      aria-label="Transmissão"
      onDoubleClick={foco ? telaCheia : undefined}
      className="relative mx-auto flex aspect-video max-h-[calc(100vh-190px)] w-full items-center [container-type:size] justify-center overflow-hidden rounded-[14px] border border-superficie bg-palco"
    >
      {foco && <VideoTrack trackRef={foco} className="h-full w-full object-contain" />}

      {foco && (
        <>
          <div className="absolute left-3.5 top-3.5 flex gap-1.5">
            <span className="rounded-md bg-palco/80 px-2 py-1 text-xs font-semibold">{nome}</span>
          </div>
          <div className="absolute right-3.5 top-3.5 flex items-center gap-2">
            <span className="rounded-full bg-palco/80 px-2.5 py-1 text-xs font-semibold">
              {assistindo} na sala
            </span>
            <button
              onClick={telaCheia}
              aria-label="Tela cheia"
              title="Tela cheia (ou clique duas vezes)"
              className="flex h-7 w-7 items-center justify-center rounded-md bg-palco/80 text-suave hover:text-texto"
            >
              <IconeTelaCheia />
            </button>
          </div>
        </>
      )}
      {children}
    </section>
  );
}

function BotaoDock({
  rotulo,
  ativo = false,
  alerta = false,
  disabled,
  onClick,
  children,
}: {
  rotulo: string;
  ativo?: boolean;
  /** Estado ativo em vermelho (mudo/ensurdecido) em vez de destaque. */
  alerta?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const cor = ativo
    ? alerta
      ? "bg-aovivo/15 text-aovivo"
      : "bg-destaque/15 text-destaque"
    : "bg-superficie text-texto hover:bg-superficie-2";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={rotulo}
      aria-pressed={ativo}
      title={rotulo}
      className={`flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-40 ${cor}`}
    >
      {children}
    </button>
  );
}
