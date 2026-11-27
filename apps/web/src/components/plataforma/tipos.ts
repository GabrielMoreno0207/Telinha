// Dados que as páginas (servidor) passam para a interface (cliente).

export type GrupoResumo = { id: string; nome: string; donoId: string };

export type CanalResumo = {
  id: string;
  grupoId: string;
  nome: string;
  tipo: "texto" | "voz" | "dm";
  topico: string | null;
};

export type MembroResumo = { id: string; nome: string; avatarUrl: string | null };
