import {
  AudioPresets,
  ScreenSharePresets,
  Track,
  VideoPreset,
  type TrackPublishOptions,
} from "livekit-client";

export type QualidadeId = "720p60" | "1080p30" | "1080p60" | "fonte";

type Qualidade = {
  id: QualidadeId;
  rotulo: string;
  /** Limites aplicados à captura. Sem largura/altura = resolução da fonte. */
  largura?: number;
  altura?: number;
  fps: number;
  /** Teto de bitrate da camada principal, em bits/s. */
  bitrate: number;
  /**
   * motion: segura o fps e baixa a resolução se faltar banda (jogo, filme).
   * detail: segura a nitidez e baixa o fps (texto, código, planilha).
   */
  dica: "motion" | "detail";
  /**
   * Camadas menores do simulcast, da menor para a maior. A do meio tem o
   * mesmo fps da principal: quem cai para ela continua vendo fluido.
   */
  camadas: VideoPreset[];
};

const baixa = ScreenSharePresets.h360fps15; // miniaturas e rede muito ruim

export const QUALIDADES: Qualidade[] = [
  {
    id: "720p60",
    rotulo: "720p60",
    largura: 1280,
    altura: 720,
    fps: 60,
    bitrate: 4_500_000,
    dica: "motion",
    camadas: [baixa, new VideoPreset(960, 540, 2_000_000, 60)],
  },
  {
    id: "1080p30",
    rotulo: "1080p30",
    largura: 1920,
    altura: 1080,
    fps: 30,
    bitrate: 5_000_000,
    dica: "detail",
    camadas: [baixa, new VideoPreset(1280, 720, 2_000_000, 30)],
  },
  {
    id: "1080p60",
    rotulo: "1080p60",
    largura: 1920,
    altura: 1080,
    fps: 60,
    bitrate: 9_000_000,
    dica: "motion",
    camadas: [baixa, new VideoPreset(1280, 720, 3_500_000, 60)],
  },
  {
    id: "fonte",
    rotulo: "Fonte",
    fps: 60,
    bitrate: 12_000_000,
    dica: "motion",
    camadas: [baixa, new VideoPreset(1280, 720, 3_500_000, 60)],
  },
];

export const QUALIDADE_PADRAO: QualidadeId = "1080p60";
export const CHAVE_QUALIDADE = "telinha:qualidade";

export function qualidade(id: QualidadeId): Qualidade {
  return QUALIDADES.find((q) => q.id === id) ?? QUALIDADES[2];
}

export function qualidadeSalva(): QualidadeId {
  const salva = localStorage.getItem(CHAVE_QUALIDADE);
  return QUALIDADES.some((q) => q.id === salva) ? (salva as QualidadeId) : QUALIDADE_PADRAO;
}

/** Restrições de vídeo da captura (getDisplayMedia e applyConstraints). */
export function restricoes(id: QualidadeId): MediaTrackConstraints {
  const q = qualidade(id);
  const r: MediaTrackConstraints = { frameRate: { ideal: q.fps, max: q.fps } };
  if (q.largura && q.altura) {
    r.width = { max: q.largura };
    r.height = { max: q.altura };
  }
  return r;
}

/** Como publicar o vídeo da tela. */
export function opcoesVideo(id: QualidadeId): TrackPublishOptions {
  const q = qualidade(id);
  return {
    source: Track.Source.ScreenShare,
    simulcast: true,
    screenShareEncoding: { maxBitrate: q.bitrate, maxFramerate: q.fps },
    screenShareSimulcastLayers: q.camadas,
    degradationPreference: q.dica === "motion" ? "maintain-framerate" : "maintain-resolution",
  };
}

/** Áudio da tela é música/filme, não voz: estéreo, bitrate alto e sem DTX. */
export const OPCOES_AUDIO_TELA: TrackPublishOptions = {
  source: Track.Source.ScreenShareAudio,
  audioPreset: AudioPresets.musicHighQualityStereo,
  forceStereo: true,
  dtx: false, // DTX corta trechos baixos: bom para voz, ruim para filme
};

/**
 * Pede a tela ao navegador. Feito aqui, e não pelo setScreenShareEnabled do
 * LiveKit, para passar opções que ele não expõe (restrictOwnAudio).
 */
export function capturarTela(id: QualidadeId): Promise<MediaStream> {
  const opcoes = {
    video: restricoes(id),
    audio: {
      // Áudio de filme/jogo: nada de tratamento de voz.
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 2,
      // Tira do áudio do sistema o que a própria Telinha toca (a voz dos
      // amigos). Sem isso, compartilhar a tela inteira devolve a voz deles
      // para eles mesmos: o eco. Chrome/Edge 141+; outros ignoram.
      restrictOwnAudio: true,
      suppressLocalAudioPlayback: false,
    },
    systemAudio: "include",
    selfBrowserSurface: "exclude",
    surfaceSwitching: "include",
  };
  return navigator.mediaDevices.getDisplayMedia(opcoes as DisplayMediaStreamOptions);
}
