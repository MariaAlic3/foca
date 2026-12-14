import { useCallback, useRef, useState } from 'react';
import { ErroApi, MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { ferramentasDaExecucao, pedirAoPlanejador } from '../services/planejador';
import type { Proposta } from '../types/planejador';

export const AVISO_SEM_RESPOSTA =
  'O servidor demorou para responder ou está acordando. Você pode enviar a mensagem de novo em instantes.';

export type MensagemDaConversa =
  | { id: number; tipo: 'pessoa'; texto: string }
  | {
      id: number;
      tipo: 'planejador';
      texto: string;
      /** Só `completed` e `awaiting_confirmation` são respostas normais; os demais viram aviso (PLA-12). */
      aviso: boolean;
      /** Tools usadas, ou null se não deu para consultar (PLA-04). */
      ferramentas: string[] | null;
      proposta?: Proposta;
    }
  | { id: number; tipo: 'erro'; texto: string };

const STATUS_NORMAIS = new Set(['completed', 'awaiting_confirmation']);
const TEXTO_SEM_MENSAGEM = 'O Planejador não enviou uma resposta. Tente reformular o pedido.';

function textoDoErro(falha: unknown): string {
  if (!(falha instanceof ErroApi)) return MENSAGEM_GENERICA;
  // Sem status: não houve resposta (rede ou tempo esgotado). Com status: a mensagem é a da API (429, 503...).
  return falha.semResposta ? AVISO_SEM_RESPOSTA : falha.mensagem;
}

/** Estado do chat do Planejador: mensagens, espera e envio. Uma execução por vez (PLA-03). */
export function useConversa() {
  const [mensagens, setMensagens] = useState<MensagemDaConversa[]>([]);
  const [enviando, setEnviando] = useState(false);
  const proximoId = useRef(1);

  const enviar = useCallback(async (texto: string) => {
    const id = () => proximoId.current++;
    setMensagens((atuais) => [...atuais, { id: id(), tipo: 'pessoa', texto }]);
    setEnviando(true);
    try {
      const resposta = await pedirAoPlanejador(texto);
      // A lista de tools é um extra: se a consulta falhar, a resposta aparece do mesmo jeito.
      const ferramentas = await ferramentasDaExecucao(resposta.runId).catch(() => null);
      setMensagens((atuais) => [
        ...atuais,
        {
          id: id(),
          tipo: 'planejador',
          texto: resposta.mensagem || TEXTO_SEM_MENSAGEM,
          aviso: !STATUS_NORMAIS.has(resposta.status),
          ferramentas,
          // Só o status awaiting_confirmation mostra o cartão (PLA-05, PLA-12).
          ...(resposta.status === 'awaiting_confirmation' && resposta.proposta ? { proposta: resposta.proposta } : {}),
        },
      ]);
    } catch (falha) {
      setMensagens((atuais) => [...atuais, { id: id(), tipo: 'erro', texto: textoDoErro(falha) }]);
    } finally {
      setEnviando(false);
    }
  }, []);

  return { mensagens, enviando, enviar };
}
