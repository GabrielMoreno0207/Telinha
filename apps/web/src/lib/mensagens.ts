import type { MensagemGateway } from "@telinha/shared";

type ComDatas = Omit<MensagemGateway, "criadoEm" | "editadoEm"> & {
  criadoEm: string | Date;
  editadoEm: string | Date | null;
};

/**
 * Datas viram texto ISO: o formato do gateway. Serve para o que vem do
 * banco (Date) e para o que vem da API em JSON (string).
 */
export function paraGateway(m: ComDatas): MensagemGateway {
  return {
    ...m,
    criadoEm: new Date(m.criadoEm).toISOString(),
    editadoEm: m.editadoEm ? new Date(m.editadoEm).toISOString() : null,
  };
}
