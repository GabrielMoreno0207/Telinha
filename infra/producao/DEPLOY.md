# Deploy da Telinha numa VPS

Uma VPS Linux roda tudo com Docker Compose: o app web (Next.js), o LiveKit (voz e tela, com TURN) e o Caddy (HTTPS automático pelo Let's Encrypt).

```
                 :443 (TLS, separado pelo nome)
navegador ──► Caddy ─┬─ APP_DOMINIO      ─► Next.js      127.0.0.1:3000
                     ├─ LIVEKIT_DOMINIO  ─► LiveKit      :7880 (sinalização)
                     └─ TURN_DOMINIO     ─► LiveKit TURN :5349 (redes que só liberam a 443)
navegador ──► LiveKit mídia direto: UDP 50000–60000, TCP 7881, TURN UDP 3478
```

## O que você precisa

- **VPS** com Ubuntu 24.04 (ou outro Linux), 2 vCPU e 4 GB de RAM, de preferência em São Paulo. A franquia de tráfego é o que mais pesa: veja "Banda" no roteiro.
- **Um domínio** com três nomes apontando (registro A) para o IP da VPS, por exemplo:
  - `telinha.seudominio.com`: o app
  - `lk.telinha.seudominio.com`: o LiveKit
  - `turn.telinha.seudominio.com`: o TURN
- **Docker** com o plugin Compose 2.23 ou mais novo: `curl -fsSL https://get.docker.com | sh`.

## Passo a passo

**1. Leve o código para a VPS.** Por git (recomendado) ou copiando a pasta, por exemplo `scp -r telinha usuario@ip-da-vps:~/`. Não precisa levar `node_modules`, `.next` nem `.env.local`.

**2. Preencha o `.env`:**

```bash
cd ~/telinha/infra/producao
cp .env.example .env
docker run --rm livekit/livekit-server generate-keys   # copie a chave e o segredo
nano .env
```

**3. Abra as portas no firewall.** Na `ufw`:

```bash
sudo ufw allow 22/tcp            # SSH: não se tranque fora
sudo ufw allow 80/tcp            # Let's Encrypt e redirecionamento
sudo ufw allow 443/tcp           # app, LiveKit e TURN/TLS
sudo ufw allow 7881/tcp          # mídia via TCP
sudo ufw allow 3478/udp          # TURN/UDP
sudo ufw allow 50000:60000/udp   # mídia (WebRTC)
sudo ufw allow 30000:40000/udp   # portas de relay do TURN
sudo ufw enable
```

Não abra a 7880 nem a 3000: o Caddy é quem fala com elas. Se o provedor tiver um firewall no painel (security group), libere as mesmas portas lá também.

**4. Suba:**

```bash
docker compose up -d --build
docker compose logs -f caddy     # espere os certificados ("certificate obtained")
```

**5. Teste:** abra `https://APP_DOMINIO` no PC e no celular (agora com microfone, porque é HTTPS), crie uma sala e compartilhe a tela.

## Atualizar

```bash
cd ~/telinha && git pull
cd infra/producao && docker compose up -d --build
```

## Problemas comuns

| Sintoma | Provável causa |
| --- | --- |
| Certificado não sai | DNS ainda não propagou, ou a porta 80 está fechada |
| Sala fica em "Conectando…" | Domínio do LiveKit errado no `.env`, ou a 443 bloqueada |
| Entra na sala mas não vê nem ouve ninguém | Portas UDP fechadas no firewall do provedor. Confira `docker compose logs livekit` |
| Funciona em casa e não no trabalho/faculdade | Rede que só libera a 443: confira o registro DNS do `TURN_DOMINIO` |

## Antes de divulgar o link

Na fase 1, qualquer pessoa que souber o endereço do app pode criar salas e usar a banda da sua VPS. Os códigos de sala são aleatórios, mas o app em si é aberto. Para um grupo de amigos isso basta no começo; login e convites chegam na fase 3.
