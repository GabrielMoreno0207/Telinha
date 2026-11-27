"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { RoomAudioRenderer, useLocalParticipant } from "@livekit/components-react";

// Microfone, fone (ensurdecer) e o áudio que chega da sala. Fica num
// contexto porque, na plataforma, esses botões aparecem também no painel
// do usuário, fora do palco da sala. Precisa estar dentro do <LiveKitRoom>.

type ControlesVoz = {
  micLigado: boolean;
  ensurdecido: boolean;
  alternarMic: () => Promise<void>;
  alternarFone: () => Promise<void>;
  erroMic: string | null;
};

const Contexto = createContext<ControlesVoz | null>(null);

export function ControlesVozProvider({ children }: { children: React.ReactNode }) {
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const [ensurdecido, setEnsurdecido] = useState(false);
  const [erroMic, setErroMic] = useState<string | null>(null);
  const micAntesDeEnsurdecer = useRef(true);

  const alternarMic = useCallback(async () => {
    if (ensurdecido) return;
    setErroMic(null);
    await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => {
      setErroMic(
        window.isSecureContext
          ? "Não deu para usar o microfone. Confira a permissão do navegador."
          : "Sem HTTPS o navegador não libera o microfone.",
      );
    });
  }, [ensurdecido, isMicrophoneEnabled, localParticipant]);

  // Como no Discord: ensurdecer também silencia o seu microfone.
  const alternarFone = useCallback(async () => {
    if (!ensurdecido) {
      micAntesDeEnsurdecer.current = isMicrophoneEnabled;
      setEnsurdecido(true);
      await localParticipant.setMicrophoneEnabled(false).catch(() => {});
    } else {
      setEnsurdecido(false);
      if (micAntesDeEnsurdecer.current) {
        await localParticipant.setMicrophoneEnabled(true).catch(() => {});
      }
    }
  }, [ensurdecido, isMicrophoneEnabled, localParticipant]);

  return (
    <Contexto.Provider
      value={{ micLigado: isMicrophoneEnabled, ensurdecido, alternarMic, alternarFone, erroMic }}
    >
      <RoomAudioRenderer muted={ensurdecido} />
      {children}
    </Contexto.Provider>
  );
}

export function useControlesVoz() {
  const c = useContext(Contexto);
  if (!c) throw new Error("useControlesVoz fora do ControlesVozProvider");
  return c;
}
