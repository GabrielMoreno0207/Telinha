// Regras de sala usadas pelo app web (página e /api/token) e pelo bot.

/** Código da sala: letras minúsculas, números e hífen. */
export const SALA_RE = /^[a-z0-9][a-z0-9-]{2,39}$/;

export const NOME_MAX = 32;

export function salaValida(id: string): boolean {
  return SALA_RE.test(id);
}

/** Tira espaços extras e devolve null se o nome não servir. */
export function limparNome(nome: string): string | null {
  const limpo = nome.replace(/\s+/g, " ").trim();
  if (limpo.length < 1 || limpo.length > NOME_MAX) return null;
  return limpo;
}

/** Transforma o que a pessoa digitou num código de sala válido. */
export function normalizarSala(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

/**
 * Código novo e difícil de adivinhar: "<assunto>-<8 caracteres>".
 * Sem assunto, o começo é "tela". Ex.: novaSala("Filme às 21h") → "filme-as-21h-k3x9q0za".
 */
export function novaSala(assunto?: string): string {
  const prefixo = normalizarSala(assunto ?? "").slice(0, 24).replace(/-$/, "") || "tela";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const sufixo = Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("");
  return `${prefixo}-${sufixo}`;
}
