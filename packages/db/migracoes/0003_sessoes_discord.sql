CREATE TABLE "discord_sessions" (
	"sala" text PRIMARY KEY NOT NULL,
	"canal_discord_id" text NOT NULL,
	"mensagem_discord_id" text NOT NULL,
	"formato" text NOT NULL,
	"aberta_por" text NOT NULL,
	"assunto" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"iniciada_em" timestamp with time zone,
	"ultima_saida_em" timestamp with time zone,
	"encerrada_em" timestamp with time zone,
	"participantes" text[] DEFAULT '{}'::text[] NOT NULL
);
