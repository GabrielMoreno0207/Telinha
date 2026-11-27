import { AccessToken } from "livekit-server-sdk";
import { NextResponse, type NextRequest } from "next/server";
import { canalSeMembro } from "@telinha/db";
import { limparNome, salaValida } from "@/lib/sala";
import { usuarioAtual } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Duas formas:
 * - GET /api/token?sala=<id>&nome=<nome>: sala avulsa por link (fase 1 e
 *   bot /tela). Qualquer um com o link entra.
 * - GET /api/token?canal=<id>: canal de voz de um grupo. Exige login e
 *   ser membro do grupo; a identidade na sala é o id do usuário.
 * Devolve { token, url } para entrar na sala do LiveKit.
 */
export async function GET(req: NextRequest) {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return NextResponse.json(
      { erro: "Servidor sem LIVEKIT_URL, LIVEKIT_API_KEY ou LIVEKIT_API_SECRET." },
      { status: 500 },
    );
  }

  let sala: string;
  let identidade: string;
  let nome: string;

  const canalId = req.nextUrl.searchParams.get("canal");
  if (canalId) {
    const u = await usuarioAtual();
    if (!u) return NextResponse.json({ erro: "Entre para continuar." }, { status: 401 });
    const canal = await canalSeMembro(u.id, canalId);
    if (!canal || canal.tipo !== "voz") {
      return NextResponse.json({ erro: "Canal de voz não encontrado." }, { status: 404 });
    }
    sala = `canal-${canal.id}`;
    identidade = u.id;
    nome = u.nome;
  } else {
    sala = req.nextUrl.searchParams.get("sala") ?? "";
    const limpo = limparNome(req.nextUrl.searchParams.get("nome") ?? "");
    if (!salaValida(sala)) {
      return NextResponse.json({ erro: "Código de sala inválido." }, { status: 400 });
    }
    if (!limpo) {
      return NextResponse.json({ erro: "Informe um nome de 1 a 32 caracteres." }, { status: 400 });
    }
    nome = limpo;
    // Sufixo aleatório: duas pessoas com o mesmo nome (ou a mesma pessoa
    // em duas abas) não derrubam uma à outra da sala.
    identidade = `${nome}#${crypto.randomUUID().slice(0, 6)}`;
  }

  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: identidade,
    name: nome,
    ttl: "10m", // só vale para entrar; a conexão segue depois de expirar
  });
  at.addGrant({
    room: sala,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  return NextResponse.json(
    { token: await at.toJwt(), url: urlParaQuemPediu(LIVEKIT_URL, req) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Em dev o LIVEKIT_URL é ws://localhost:7880, que só funciona no próprio PC.
 * Quem abriu a página pelo IP da rede (ex.: o celular) recebe o mesmo
 * endereço com esse IP no lugar de localhost.
 */
function urlParaQuemPediu(livekitUrl: string, req: NextRequest): string {
  const url = new URL(livekitUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"];
  // Cabeçalho Host: em dev o req.nextUrl vem sempre como localhost.
  const cabecalho = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  const host = cabecalho.replace(/:\d+$/, "");
  if (local.includes(url.hostname) && !local.includes(host)) url.hostname = host;
  return url.toString().replace(/\/$/, "");
}
