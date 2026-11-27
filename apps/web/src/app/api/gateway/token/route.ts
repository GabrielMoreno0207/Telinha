import { SignJWT } from "jose";
import { erro, ok, usuarioOu401 } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Token curto (2 min) para conectar no gateway de tempo real. */
export async function GET() {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  const segredo = process.env.GATEWAY_SECRET;
  if (!segredo) return erro("Servidor sem GATEWAY_SECRET.", 500);

  const token = await new SignJWT({ nome: u.nome })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuedAt()
    .setExpirationTime("2m")
    .sign(new TextEncoder().encode(segredo));
  // Lido em tempo de execução (GATEWAY_URL_PUBLICO), para a mesma imagem
  // servir em qualquer endereço.
  const url =
    process.env.GATEWAY_URL_PUBLICO ?? process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:3001";
  return ok({ token, url });
}
