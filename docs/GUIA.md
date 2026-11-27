# Telinha · guia completo

Plataforma de voz, chat e compartilhamento de tela para um grupo de amigos, pelo navegador.

| Fase | Situação |
| --- | --- |
| 1 · Sala de tela | Pronta. Deploy preparado em `infra/producao/`, ainda não feito |
| 2 · Bot e extras | Pronta: bot `/tela`, grade com foco, qualidade com simulcast, reações |
| 3 · Plataforma | Pronta (local): login, grupos, convites, chat em tempo real, canais de voz com presença |
| 4 · Chat completo | Em andamento. Pronto: respostas, menções, reações, editar/apagar, "digitando". Anexos prontos, mas desativados. Falta: DMs, cargos e permissões, câmera e supressão de ruído |
| 5 · Extras de tela | Começou: clipes dos últimos ~30 s com link temporário e envio para o Discord |

## Estrutura

```
telinha/
├─ apps/
│  ├─ web/        Next.js (App Router) + Tailwind v4: interface e rotas /api
│  │  └─ src/
│  │     ├─ app/
│  │     │  ├─ page.tsx                início: entrar nos grupos ou sala rápida
│  │     │  ├─ entrar/                 login (Discord, ou "entrar como" em dev)
│  │     │  ├─ g/[grupoId]/[canalId]/  a plataforma: grupos | canais | chat/voz | membros
│  │     │  ├─ convite/[codigo]/       aceitar convite
│  │     │  ├─ sala/[id]/              sala rápida por link (fase 1 e bot)
│  │     │  └─ api/                    token LiveKit, token do gateway, grupos,
│  │     │                             canais, convites, histórico de mensagens
│  │     ├─ components/plataforma/     Plataforma (gateway + voz), barras, chat, voz
│  │     ├─ components/sala/           SalaAoVivo, ControlesVoz, Reacoes, PainelVoz
│  │     └─ lib/                       auth, qualidade, sala, api
│  ├─ gateway/    Node + Socket.io + Redis: chat, presença e quem está na voz
│  └─ bot/        discord.js: comando /tela
├─ packages/
│  ├─ db/         Drizzle: schema, migrações e consultas (usado pelo web e pelo gateway)
│  └─ shared/     regras de sala e o protocolo do gateway (tipos)
└─ infra/
   ├─ dados.yml                   Postgres (porta 5433), Redis e RustFS (S3, portas 9000/9001) de dev
   ├─ docker-compose.desktop.yml  LiveKit dev com portas mapeadas + dados  ← Windows/Mac
   ├─ docker-compose.yml          LiveKit dev com network_mode: host + dados  ← Linux
   └─ producao/                   deploy numa VPS (ainda só fases 1 e 2)
```

## Rodar localmente

Requisitos: Node 20+, Docker e pnpm (`corepack enable`, ou use `npx pnpm@10` no lugar de `pnpm`).

```bash
pnpm install
pnpm livekit:desktop   # Windows/Mac: LiveKit + Postgres + Redis + RustFS (deixe aberto)
# no Linux: pnpm livekit
pnpm db:migrar         # cria as tabelas (só na primeira vez e quando o schema mudar)
pnpm dev               # web :3000 + gateway :3001 + bot
```

Abra <http://localhost:3000> e clique em **Entrar nos grupos**.

**Arquivos `.env`** (nenhum vai para o git):

| Arquivo | O que tem |
| --- | --- |
| `apps/web/.env.local` | LiveKit, banco, `NEXTAUTH_SECRET`, `GATEWAY_SECRET`, login do Discord, armazenamento S3 |
| `apps/gateway/.env` | banco, Redis e o **mesmo** `GATEWAY_SECRET` do web |
| `apps/bot/.env` | token do bot e ID do servidor |

Os `.env.example` de cada app mostram tudo. Os segredos são gerados com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

**Por que `livekit:desktop` no Windows:** com `network_mode: host`, o Docker Desktop às vezes não completa a conexão de mídia (o LiveKit anuncia o IP da máquina virtual do Docker). A variante desktop mapeia as portas e anuncia `127.0.0.1`, e funciona sempre.

## Login

- **Discord** (o login de verdade): no [Developer Portal](https://discord.com/developers/applications), na aplicação da Telinha, abra **OAuth2**:
  1. Em **Redirects**, adicione `http://localhost:3000/api/auth/callback/discord`.
  2. Copie o **Client Secret** para `DISCORD_CLIENT_SECRET` em `apps/web/.env.local`. O `DISCORD_CLIENT_ID` já está preenchido.
  3. Reinicie o `pnpm dev`. O botão **Entrar com Discord** aparece em `/entrar`.
  A Telinha pede só o escopo `identify` (nome e avatar): nada de e-mail nem lista de servidores.
- **Entrar como** (só em desenvolvimento): qualquer nome, sem senha, para testar. Não existe em build de produção.

### Testar duas pessoas no mesmo PC

Cada endereço guarda seus cookies: entre como uma pessoa em `http://localhost:3000` e como outra em `http://127.0.0.1:3000` (ou numa janela anônima). Depois do login em `127.0.0.1`, se o navegador voltar para `localhost`, abra de novo o endereço `127.0.0.1`.

## Bot do Discord

O bot roda no seu PC e se conecta ao Discord por conta própria. Com `/tela` (e um `assunto` opcional), ele posta um cartão com o link de uma sala rápida.

1. No [Developer Portal](https://discord.com/developers/applications), em **Bot**, clique em **Reset Token**.
2. `cp apps/bot/.env.example apps/bot/.env`, cole o token em `DISCORD_TOKEN` e, de preferência, o ID do servidor em `DISCORD_GUILD_ID`.
3. Rode `pnpm dev` e convide o bot pelo link que ele mostra no terminal.

**Quando a sala fecha** (todo mundo saiu e o LiveKit encerra a sala, uns 20 s depois), o cartão do `/tela` vira **"Sala de tela encerrada"**, com quanto tempo durou (da primeira entrada à última saída), quantas pessoas passaram e os nomes delas. O bot também responde ao cartão com uma linha de resumo. Como funciona: o LiveKit manda webhooks assinados (entrou, saiu, sala fechou) para o bot em `http://localhost:3002/livekit` (configurado em `LIVEKIT_CONFIG` nos compose de dev), e o bot guarda a sessão na tabela `discord_sessions`. Para editar e responder, o bot precisa ver o canal, enviar mensagens e ler o histórico: o link de convite já pede essas três permissões.

Enquanto tudo roda local, o link postado aponta para `http://localhost:3000`: só abre no seu PC.

## Como funciona

**Plataforma (fase 3)**
- **Grupos** são os "servidores": cada um nasce com `#geral` e o canal de voz `Lobby`. Quem criou o grupo cria canais; qualquer membro gera convite (link de 7 dias).
- **Chat:** a mensagem vai pelo gateway (Socket.io), que confere se a pessoa é membro, grava no Postgres e repassa para o grupo. O histórico carrega de 50 em 50 pela API. Limite de 5 mensagens a cada 3 s.
- **Presença:** o gateway conta as conexões de cada pessoa no Redis e avisa o grupo quando ela fica online ou offline.
- **Voz:** cada canal de voz é uma sala do LiveKit (`canal-<id>`); o token só sai para membros. A voz continua ligada enquanto você navega pelos canais de texto. O app conta ao gateway em que canal você está, se está mudo e se está transmitindo; daí vêm o "AO VIVO", o "Assistir N telas" e o "Na Lobby".
- **Chat completo (fase 4):** passe o mouse numa mensagem para reagir, responder, editar ou apagar (apagar: quem escreveu ou quem criou o grupo). `@` abre a lista de membros; a menção é gravada como `<@id>` e destaca a mensagem para quem foi mencionado. Seta para cima com o campo vazio edita a sua última mensagem. "Fulano está digitando…" some sozinho em 6 s.
- **Anexos:** prontos, mas **desativados** (`ANEXOS_ATIVOS` em `packages/shared/src/gateway.ts`): a Telinha é para tela, e clipes vão para o Discord. Os anexos já enviados continuam aparecendo. Para religar, troque para `true`.
- **Clipes:** na sala, o botão **Clipes** liga um buffer que grava a tela em foco no próprio navegador (dois gravadores revezando, para sempre haver entre 20 e 40 s prontos). **30 s** salva o clipe e abre a janela dele:
  - **Enviar para o Discord:** o servidor manda o arquivo para o canal pelo webhook e apaga a cópia da Telinha. O clipe passa a existir só no Discord.
  - **Link temporário:** sobe o clipe e dá um link que vale 1 hora (`CLIPE_VALIDADE_MIN`). Vencido, o arquivo é apagado.
  - **Baixar** ou **Descartar** (apaga na hora).
  O clipe é gravado em MP4 (H.264) quando o navegador permite, com bitrate para caber nos 10 MB do Discord sem impulso (`DISCORD_LIMITE_MB`). Nas salas rápidas, sem login, só dá para baixar.
- **Webhook dos clipes:** no Discord, abra o canal → **Editar canal** → **Integrações** → **Webhooks** → **Novo webhook** → **Copiar URL do webhook**, e cole em `DISCORD_WEBHOOK_CLIPES` no `apps/web/.env.local`. A URL é um segredo: quem tiver pode postar no canal.
- **Armazenamento em dev:** RustFS, compatível com S3, no lugar do MinIO (que parou de publicar imagens Docker da versão comunitária). Console em <http://localhost:9001> (usuário `telinha`, senha `telinha-dev-segredo`). Em produção, qualquer S3: só muda o `.env`.
- **Gateway autenticado:** o web emite um token de 2 minutos (`/api/gateway/token`, assinado com `GATEWAY_SECRET`) a cada conexão.

**Telas (fases 1 e 2)**
- **Qualidade** (720p60, 1080p30, 1080p60, Fonte; padrão 1080p60) define como a *sua* tela é enviada: resolução, fps, bitrate e camadas do simulcast. Trocar com a tela no ar republica o vídeo sem abrir o seletor de novo.
- **Quem assiste** recebe a camada mais alta na tela em foco e a menor nas miniaturas.
- **Áudio da tela:** estéreo, qualidade de música, sem a voz dos amigos tocada pela própria Telinha (`restrictOwnAudio`, Chrome/Edge 141+).
- **Reações** pelo canal de dados da sala: botão de carinha ou teclas 1 a 7.
- **Ensurdecer** silencia tudo que chega e também o seu microfone.

## Comandos

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | web, gateway e bot em modo dev |
| `pnpm build` | build de produção |
| `pnpm typecheck` | checagem de tipos de todos os pacotes |
| `pnpm livekit:desktop` | LiveKit, Postgres e Redis (Windows/Mac) |
| `pnpm livekit` | o mesmo com `network_mode: host` (Linux) |
| `pnpm livekit:down` | derruba tudo isso |
| `pnpm db:migrar` | aplica as migrações no banco |
| `pnpm db:gerar` | gera migração depois de mudar `packages/db/src/schema.ts` |
| `pnpm db:studio` | abre o Drizzle Studio para ver o banco |

## Produção

`infra/producao/` sobe as fases 1 e 2 numa VPS (Caddy com HTTPS, LiveKit com TURN, web). Passo a passo em [infra/producao/DEPLOY.md](../infra/producao/DEPLOY.md). Ainda falta incluir gateway, Postgres, Redis e bot nesse Compose.
