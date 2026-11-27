<p align="center">
  <img src="docs/mascote.svg" width="220" alt="Mascote da Telinha acenando">
</p>

<h1 align="center">Telinha</h1>

<p align="center">
  Voz, chat e compartilhamento de tela para a galera, direto do navegador.
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-15181E?logo=nextdotjs&logoColor=white">
  <img alt="LiveKit" src="https://img.shields.io/badge/LiveKit-WebRTC-5EE6B0?logoColor=0E1014">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5EE6B0?logo=typescript&logoColor=0E1014">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-pronto-15181E?logo=docker&logoColor=white">
</p>

---

## ✨ O que tem

- 🖥️ **Telas em até 1080p60**, várias ao mesmo tempo, com áudio e seletor de qualidade
- 🎙️ **Canais de voz** que continuam ligados enquanto você navega
- 💬 **Chat** com respostas, menções, reações e "fulano está digitando…"
- 🎬 **Clipes** dos últimos ~30 s, mandados direto para o Discord
- 🤖 **Bot `/tela`** no Discord, com resumo quando a sala encerra
- 👥 **Grupos** com convite por código, presença online e login com Discord

## 🚀 Rodar em 3 passos

Só precisa do [Docker](https://www.docker.com/products/docker-desktop/) e do [Node.js](https://nodejs.org) (para gerar o `.env`).

```bash
node scripts/gerar-env.mjs      # cria o .env com segredos novos
docker compose up -d --build    # sobe tudo (a primeira vez leva alguns minutos)
```

Abra **http://localhost:3000**, clique em **Entrar nos grupos** e use **Entrar como** com qualquer nome.

> Para testar duas pessoas no mesmo PC, abra a outra em `http://127.0.0.1:3000` ou numa janela anônima.

Parar: `docker compose down`. Seus dados ficam guardados para a próxima vez.

## 🤖 Discord (opcional)

Tudo é configurado no `.env` da raiz. Depois de editar, rode `docker compose up -d` de novo.

| Quer… | Preencha |
| --- | --- |
| Login com Discord | `DISCORD_CLIENT_ID` e `DISCORD_CLIENT_SECRET` |
| Bot `/tela` | `DISCORD_TOKEN` e `DISCORD_GUILD_ID` |
| Clipes no Discord | `DISCORD_WEBHOOK_CLIPES` |

O passo a passo de cada um está no [guia completo](docs/GUIA.md#login).

## 🧑‍💻 Programar

Com recarga automática ao salvar (precisa de [pnpm](https://pnpm.io)):

```bash
pnpm install
pnpm livekit:desktop   # LiveKit, Postgres, Redis e arquivos (deixe aberto)
pnpm db:migrar         # cria as tabelas
pnpm dev               # app :3000 · gateway :3001 · bot
```

## 📁 Como é organizado

```
apps/web       a interface e a API (Next.js)
apps/gateway   chat e presença em tempo real (Socket.io + Redis)
apps/bot       o bot /tela do Discord
packages/db    banco (Postgres + Drizzle)
infra/         Docker de desenvolvimento e de produção
```

📚 Detalhes de tudo, de como funciona por dentro ao deploy numa VPS: **[guia completo](docs/GUIA.md)**.

<p align="center"><sub>Feita para os amigos, com 💚 e muita tela compartilhada.</sub></p>
