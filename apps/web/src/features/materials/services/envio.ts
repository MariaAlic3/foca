import { comLimiteDeTempo, ErroApi, executarNaApi, MENSAGEM_GENERICA, requisitarApi } from '@/lib/api/cliente';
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

export type TipoDeArquivo = 'audio' | 'pdf';

/** A transcrição de um áudio longo demora: o limite é maior que o dos 90 s de uma consulta comum. */
const LIMITE_DE_TEMPO_DO_ENVIO_MS = 150_000;

/**
 * MAT-04 e MAT-02: envia um arquivo em `multipart/form-data` (campo `arquivo`, título opcional). O arquivo é
 * processado em memória pela API e descartado. Sem resposta dentro do limite, rejeita como falta de resposta.
 */
export function enviarArquivo(tipo: TipoDeArquivo, dados: { arquivo: File; titulo: string }): Promise<Material> {
  const corpo = new FormData();
  corpo.append('arquivo', dados.arquivo);
  if (dados.titulo.trim()) corpo.append('titulo', dados.titulo.trim());
  return comLimiteDeTempo(
    (sinal) => requisitarApi(`/materials/${tipo}`, materialSchema, { metodo: 'POST', corpo, sinal }),
    LIMITE_DE_TEMPO_DO_ENVIO_MS,
  );
}

/** MMT-05: apaga o material e os trechos dele (204, sem corpo). */
export function excluirMaterial(id: string): Promise<void> {
  return executarNaApi(`/materials/${encodeURIComponent(id)}`, { metodo: 'DELETE' });
}
