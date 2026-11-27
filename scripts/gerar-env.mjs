// Cria o .env da raiz para o docker-compose.yml, com segredos aleatórios.
//   node scripts/gerar-env.mjs
// Não sobrescreve um .env que já existe.
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const destino = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(destino)) {
  console.log(".env já existe: nada a fazer. Apague-o se quiser gerar de novo.");
  process.exit(0);
}

const segredo = () => randomBytes(32).toString("base64url");

writeFileSync(
  destino,
  `# Gerado por scripts/gerar-env.mjs. Não vai para o git.

# Segredos internos (já preenchidos, aleatórios)
NEXTAUTH_SECRET=${segredo()}
GATEWAY_SECRET=${segredo()}

# "Entrar como" sem senha (1 = ligado). Use 0 se abrir a Telinha para a rede.
TELINHA_LOGIN_DEV=1

# IP que o navegador usa para a mídia. 127.0.0.1 = só este PC.
# Para outros aparelhos da rede, o IP do PC (ex.: 192.168.0.10).
TELINHA_IP=127.0.0.1

# ── Discord (tudo opcional) ─────────────────────────────────────────────
# Login com Discord: Developer Portal > OAuth2 (Client ID e Client Secret).
# Redirect a cadastrar: http://localhost:3000/api/auth/callback/discord
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=

# Bot /tela: Developer Portal > Bot > Reset Token. GUILD_ID = ID do servidor.
DISCORD_TOKEN=
DISCORD_GUILD_ID=

# Clipes no Discord: canal > Editar > Integrações > Webhooks > Copiar URL
DISCORD_WEBHOOK_CLIPES=
DISCORD_LIMITE_MB=10
`,
);
console.log("Criado .env com segredos novos. Preencha a parte do Discord se quiser usar.");
