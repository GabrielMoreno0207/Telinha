import { ok, usuarioOu401 } from "@/lib/api";
import { LIMITE_DISCORD_BYTES, VALIDADE_CLIPE_MIN, discordConfigurado } from "@/lib/clipes";

/** O que a interface de clipes precisa saber: se dá para mandar ao Discord e o limite. */
export async function GET() {
  const { u, resposta } = await usuarioOu401();
  if (!u) return resposta;
  return ok({
    discord: discordConfigurado(),
    limiteBytes: LIMITE_DISCORD_BYTES,
    validadeMin: VALIDADE_CLIPE_MIN,
  });
}
