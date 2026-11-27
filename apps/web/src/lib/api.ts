import { NextResponse } from "next/server";
import { usuarioAtual } from "./auth";

const semCache = { "Cache-Control": "no-store" };

export const erro = (mensagem: string, status: number) =>
  NextResponse.json({ erro: mensagem }, { status, headers: semCache });

export const ok = (dados: unknown, status = 200) =>
  NextResponse.json(dados, { status, headers: semCache });

/** Usuário logado, ou uma resposta 401 pronta para devolver. */
export async function usuarioOu401() {
  const u = await usuarioAtual();
  return u ? { u, resposta: null } : { u: null, resposta: erro("Entre para continuar.", 401) };
}
