import { getServerSession, type NextAuthOptions } from "next-auth";
import type { Provider } from "next-auth/providers/index";
import DiscordProvider from "next-auth/providers/discord";
import CredentialsProvider from "next-auth/providers/credentials";
import { redirect } from "next/navigation";
import { salvarUsuarioDiscord, usuarioDev, usuarioPorId } from "@telinha/db";
import { limparNome } from "@telinha/shared";

/** Login de desenvolvimento ("entrar como"): só fora de produção. */
// TELINHA_LOGIN_DEV=1 liga também num build de produção (ex.: tudo no Docker,
// só no seu PC). Nunca ligue num servidor aberto: qualquer um entra como qualquer nome.
export const loginDevAtivo =
  process.env.NODE_ENV !== "production" || process.env.TELINHA_LOGIN_DEV === "1";
export const loginDiscordAtivo = !!(
  process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET
);

const providers: Provider[] = [];

if (loginDiscordAtivo) {
  providers.push(
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID!,
      clientSecret: process.env.DISCORD_CLIENT_SECRET!,
      // O Discord devolve ?iss=https://discord.com na volta do login (RFC 9207);
      // sem o emissor declarado aqui, a checagem falha com "issuer must be configured".
      issuer: "https://discord.com",
      // Só o perfil (nome e avatar). Sem e-mail, sem lista de servidores.
      authorization: { params: { scope: "identify" } },
    }),
  );
}

if (loginDevAtivo) {
  providers.push(
    CredentialsProvider({
      id: "dev",
      name: "Desenvolvimento",
      credentials: { nome: { label: "Nome", type: "text" } },
      async authorize(credenciais) {
        const nome = limparNome(credenciais?.nome ?? "");
        if (!nome) return null;
        const u = await usuarioDev(nome);
        return { id: u.id, name: u.nome, image: u.avatarUrl };
      },
    }),
  );
}

type PerfilDiscord = {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
};

export const authOptions: NextAuthOptions = {
  providers,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/entrar" },
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (account?.provider === "discord" && profile) {
        const p = profile as PerfilDiscord;
        const u = await salvarUsuarioDiscord({
          discordId: p.id,
          nome: p.global_name || p.username,
          avatarUrl: p.avatar
            ? `https://cdn.discordapp.com/avatars/${p.id}/${p.avatar}.png?size=128`
            : null,
        });
        token.uid = u.id;
        token.name = u.nome;
        token.picture = u.avatarUrl;
      } else if (account?.provider === "dev" && user) {
        token.uid = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid) {
        session.user = { id: token.uid, name: token.name ?? "", image: token.picture };
      }
      return session;
    },
  },
};

/** Quem está logado (conferido no banco), ou null. */
export async function usuarioAtual() {
  const sessao = await getServerSession(authOptions);
  const id = sessao?.user?.id;
  return id ? ((await usuarioPorId(id)) ?? null) : null;
}

/** Para páginas: manda para o login se ninguém estiver logado. */
export async function exigirUsuario(volta: string) {
  const u = await usuarioAtual();
  if (!u) redirect(`/entrar?volta=${encodeURIComponent(volta)}`);
  return u;
}
