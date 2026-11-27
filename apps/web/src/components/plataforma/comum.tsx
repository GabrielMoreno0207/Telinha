"use client";

import { useEffect, useRef } from "react";
import { corDe } from "@/lib/sala";

/** Avatar redondo: foto do Discord, ou a inicial na cor fixa da pessoa. */
export function Avatar({
  id,
  nome,
  url,
  tamanho = 40,
  anel,
  className = "",
}: {
  id: string;
  nome: string;
  url?: string | null;
  tamanho?: number;
  /** Anel colorido em volta (ex.: falando). */
  anel?: boolean;
  className?: string;
}) {
  const cor = corDe(id);
  const estilo: React.CSSProperties = {
    width: tamanho,
    height: tamanho,
    flex: `0 0 ${tamanho}px`,
    fontSize: Math.round(tamanho * 0.42),
    boxShadow: anel ? `0 0 0 2px var(--color-painel), 0 0 0 4px ${cor}` : undefined,
  };
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        style={estilo}
        className={`rounded-full object-cover ${className}`}
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span
      aria-hidden
      style={{ ...estilo, background: cor }}
      className={`inline-flex items-center justify-center rounded-full font-bold text-[#0E1014] ${className}`}
    >
      {nome.charAt(0).toUpperCase()}
    </span>
  );
}

/** Ícone de grupo: até duas iniciais. */
export function siglaDe(nome: string) {
  // Ignora palavras curtas ("de", "da", "e"): "Rolê de Sexta" vira "RS".
  const todas = nome.trim().split(/\s+/).filter(Boolean);
  const longas = todas.filter((p) => p.length > 2);
  const palavras = longas.length ? longas : todas;
  const sigla =
    palavras.length >= 2 ? palavras[0][0] + palavras[1][0] : (palavras[0] ?? "?").slice(0, 2);
  return sigla.toUpperCase();
}

/** Janela por cima da página. Fecha com Esc ou clicando fora. */
export function Modal({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", esc);
    // Foco no primeiro campo de texto; só sem campo, no primeiro botão.
    const raiz = ref.current;
    (raiz?.querySelector<HTMLElement>("input:not([readonly])") ?? raiz?.querySelector<HTMLElement>("button"))?.focus();
    return () => document.removeEventListener("keydown", esc);
  }, [aoFechar]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="w-full max-w-md rounded-2xl border border-superficie bg-painel p-6"
      >
        <h2 className="font-display text-xl font-bold">{titulo}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export const classeCampo =
  "h-11 w-full rounded-lg bg-superficie px-3 outline-none placeholder:text-apagado";
export const classeBotaoPrincipal =
  "h-11 rounded-lg bg-destaque px-5 font-semibold text-[#0E1014] hover:bg-destaque-claro disabled:opacity-60";
export const classeBotaoSecundario =
  "h-11 rounded-lg bg-superficie px-5 font-semibold hover:bg-superficie-2";

/** "hoje às 20:12", "ontem às 09:03" ou "12/11/2026 20:12". */
export function quando(iso: string) {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const hoje = new Date();
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return `hoje às ${hora}`;
  if (d.toDateString() === ontem.toDateString()) return `ontem às ${hora}`;
  return `${d.toLocaleDateString("pt-BR")} ${hora}`;
}
