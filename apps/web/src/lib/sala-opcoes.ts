import type { RoomOptions } from "livekit-client";

// Fora do componente para o LiveKitRoom não recriar a sala a cada render.
export const OPCOES_SALA: RoomOptions = {
  // Sem adaptiveStream: a camada de cada tela é escolhida à mão (foco = alta).
  // Com ele, um palco menor que 1080p puxava a camada de 720p.
  adaptiveStream: false,
  dynacast: true, // camadas que ninguém está vendo param de ser enviadas
  audioCaptureDefaults: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
};
