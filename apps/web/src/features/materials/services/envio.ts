import { ErroApi, MENSAGEM_GENERICA, requisitarApi } from '@/lib/api/cliente';
import { materialSchema, type Material } from '../types/material';

/** Limites da API (MAT-01). A API continua sendo a autoridade; aqui só evitam um envio que já se sabe recusado. */
export const LIMITE_DO_TEXTO = 20_000;
export const LIMITE_DO_TITULO = 200;

export const AVISO_ENVIO_SEM_RESPOSTA =
  'Não recebemos a resposta. O material pode ter sido salvo. Confira a lista antes de enviar de novo.';

/** MAT-01: salva um texto colado como material. A resposta 201 traz também `caracteres`, que a tela não usa. */
export function enviarTexto(dados: { titulo: string; texto: string }, sinal?: AbortSignal): Promise<Material> {
  return requisitarApi('/materials/text', materialSchema, {
    metodo: 'POST',
    corpo: dados,
    ...(sinal ? { sinal } : {}),
  });
}

export interface ResultadoDeFalhaNoEnvio {
  mensagem: string;
  /** Não houve resposta: o servidor pode ter salvo mesmo assim, então a lista deve ser conferida. */
  talvezSalvou: boolean;
}

export function descreverFalhaNoEnvio(falha: unknown): ResultadoDeFalhaNoEnvio {
  if (falha instanceof ErroApi) {
    return falha.semResposta
      ? { mensagem: AVISO_ENVIO_SEM_RESPOSTA, talvezSalvou: true }
      : { mensagem: falha.mensagem, talvezSalvou: false };
  }
  return { mensagem: MENSAGEM_GENERICA, talvezSalvou: false };
}
