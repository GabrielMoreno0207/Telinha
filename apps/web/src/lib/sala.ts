// Regras de sala vêm do pacote compartilhado; aqui fica só o que é da interface.
export { NOME_MAX, SALA_RE, limparNome, normalizarSala, novaSala, salaValida } from "@telinha/shared";

const CORES = ["#5EE6B0", "#FF9F7A", "#7CC4FF", "#FFC24B", "#C9A0FF", "#FF8FB8"];

/** Cor fixa por pessoa, para o avatar ser sempre o mesmo. */
export function corDe(identidade: string): string {
  let h = 0;
  for (const c of identidade) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CORES[h % CORES.length];
}

export const CHAVE_NOME = "telinha:nome";
