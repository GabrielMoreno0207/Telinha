import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Arquivos anexados ficam num armazenamento compatível com S3 (em dev, o
// RustFS de infra/dados.yml; em produção, qualquer S3). O navegador envia
// e baixa direto de lá com links assinados de poucos minutos: os arquivos
// não passam pelo servidor do app.

const bucket = process.env.S3_BUCKET ?? "telinha";

function cliente(endpoint: string | undefined) {
  return new S3Client({
    endpoint,
    region: process.env.S3_REGIAO ?? "us-east-1",
    forcePathStyle: true, // http://host/bucket/chave: o jeito que MinIO/RustFS esperam
    credentials: {
      accessKeyId: process.env.S3_CHAVE ?? "",
      secretAccessKey: process.env.S3_SEGREDO ?? "",
    },
  });
}

// Dois endereços: o servidor fala com o armazenamento por S3_ENDPOINT (no
// Docker, http://arquivos:9000), mas os links assinados vão para o navegador
// e precisam do endereço que ele alcança (S3_ENDPOINT_PUBLICO, ex.
// http://localhost:9000). Fora do Docker os dois são iguais.
const s3 = cliente(process.env.S3_ENDPOINT);
const s3Links = cliente(process.env.S3_ENDPOINT_PUBLICO ?? process.env.S3_ENDPOINT);

let bucketPronto: Promise<void> | null = null;

/** Cria o bucket na primeira vez (em dev ele começa vazio). */
function garantirBucket() {
  bucketPronto ??= (async () => {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    }
    // O navegador envia e baixa direto do armazenamento: precisa de CORS
    // liberando a origem do app.
    const origens = (process.env.S3_CORS_ORIGENS ?? process.env.NEXTAUTH_URL ?? "http://localhost:3000")
      .split(",")
      .map((o) => o.trim());
    await s3.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: origens,
              AllowedMethods: ["PUT", "GET", "HEAD"],
              AllowedHeaders: ["*"],
              ExposeHeaders: ["ETag"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
  })().catch((e) => {
    bucketPronto = null; // tenta de novo na próxima
    throw e;
  });
  return bucketPronto;
}

/** Link para o navegador enviar o arquivo (PUT), válido por 10 minutos. */
export async function linkDeEnvio(chave: string, tipo: string, tamanho: number) {
  await garantirBucket();
  return getSignedUrl(
    s3Links,
    new PutObjectCommand({ Bucket: bucket, Key: chave, ContentType: tipo, ContentLength: tamanho }),
    { expiresIn: 600 },
  );
}

// Abrem direto no navegador. O resto (inclusive SVG e HTML, que poderiam
// rodar script) sempre baixa como arquivo.
const EXIBIVEIS = /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|ogg|wav|webm|mp4))(;.*)?$/;

export function exibivel(tipo: string) {
  return EXIBIVEIS.test(tipo);
}

/** Link para ver ou baixar o arquivo, válido por 5 minutos. */
export async function linkDeLeitura(chave: string, nome: string, tipo: string) {
  const nomeSeguro = encodeURIComponent(nome);
  const inline = exibivel(tipo);
  return getSignedUrl(
    s3Links,
    new GetObjectCommand({
      Bucket: bucket,
      Key: chave,
      ResponseContentType: inline ? tipo : "application/octet-stream",
      ResponseContentDisposition: `${inline ? "inline" : "attachment"}; filename*=UTF-8''${nomeSeguro}`,
    }),
    { expiresIn: 300 },
  );
}

/** Nome de arquivo sem caminho nem caracteres estranhos, para usar na chave. */
export function nomeParaChave(nome: string) {
  const base = nome.split(/[\\/]/).pop() ?? "arquivo";
  return (
    base
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\w.-]+/g, "_")
      .replace(/^\.+/, "")
      .slice(-80) || "arquivo"
  );
}

/** Link de leitura com validade escolhida (em segundos), para compartilhar. */
export async function linkTemporario(chave: string, nome: string, tipo: string, segundos: number) {
  return getSignedUrl(
    s3Links,
    new GetObjectCommand({
      Bucket: bucket,
      Key: chave,
      ResponseContentType: exibivel(tipo) ? tipo : "application/octet-stream",
      ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(nome)}`,
    }),
    { expiresIn: Math.max(60, Math.min(segundos, 7 * 24 * 3600)) },
  );
}

/** Lê o arquivo inteiro (usado para repassar clipes ao Discord). */
export async function lerObjeto(chave: string): Promise<Uint8Array> {
  const r = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: chave }));
  if (!r.Body) throw new Error("arquivo vazio");
  return r.Body.transformToByteArray();
}

export async function apagarObjeto(chave: string) {
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: chave }));
}
