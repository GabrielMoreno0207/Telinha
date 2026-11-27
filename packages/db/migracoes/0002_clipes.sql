CREATE TABLE "clips" (
	"id" text PRIMARY KEY NOT NULL,
	"dono_id" text NOT NULL,
	"chave" text NOT NULL,
	"tipo" text NOT NULL,
	"tamanho" integer NOT NULL,
	"duracao_s" integer NOT NULL,
	"titulo" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"enviado_discord_em" timestamp with time zone,
	"apagado_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "clips" ADD CONSTRAINT "clips_dono_id_users_id_fk" FOREIGN KEY ("dono_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clips_expira_idx" ON "clips" USING btree ("expira_em");