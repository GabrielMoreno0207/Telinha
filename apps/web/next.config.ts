import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";
import path from "node:path";

// Em dev, o Next só aceita pedidos vindos de localhost. Liberamos os IPs
// desta máquina na rede local para testar de outro aparelho (http://<ip>:3000).
const ipsDaRede = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === "IPv4" && !i.internal)
  .map((i) => i!.address);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ["127.0.0.1", ...ipsDaRede],
  // Pacotes do monorepo publicados como TypeScript.
  transpilePackages: ["@telinha/shared", "@telinha/db"],
  // Build enxuto para a imagem Docker (apps/web/Dockerfile).
  output: "standalone",
  // Monorepo: o rastreamento de dependências começa na raiz do repositório.
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
};

export default nextConfig;
