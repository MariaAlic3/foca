import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { AVISO_SEM_RESPOSTA } from '@/features/planner/hooks/useConversa';
import { CHAVE_DOS_MATERIAIS } from '@/features/materials/hooks/useMateriais';
import { ErroApi, MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { pedirAosConteudos } from '../services/conteudos';
import type { Artifact } from '../types/conteudos';

export type MensagemDeConteudos =
  | { id: number; tipo: 'pessoa'; texto: string }
  | {
      id: number;
      tipo: 'agente';
      texto: string;
      /** Só `completed` é resposta normal; os demais status viram aviso. */
      aviso: boolean;
      artifacts: Artifact[];
    }
  | { id: number; tipo: 'erro'; texto: string };

const TEXTO_SEM_MENSAGEM = 'O agente não enviou uma resposta. Tente reformular o pedido.';

/** O 503 não devolve os artifacts (decisão 66): um resumo já salvo só aparece na lista de resumos. */
export const AVISO_RESUMO_PODE_TER_SIDO_SALVO =
  'Se você pediu um resumo, ele pode ter sido salvo: confira a lista de resumos.';

function textoDoErro(falha: unknown): string {
  if (!(falha instanceof ErroApi)) return MENSAGEM_GENERICA;
  // Sem status: não houve resposta (rede ou tempo esgotado). Com status: a mensagem é a da API (429, 503...).
  if (falha.semResposta) return AVISO_SEM_RESPOSTA;
  return falha.status === 503 ? `${falha.mensagem} ${AVISO_RESUMO_PODE_TER_SIDO_SALVO}` : falha.mensagem;
}

/** Estado do chat do Agente de Conteúdos: mensagens, espera e envio. Uma execução por vez. */
export function useConversaDeConteudos() {
  const cliente = useQueryClient();
  const [mensagens, setMensagens] = useState<MensagemDeConteudos[]>([]);
  const [enviando, setEnviando] = useState(false);
  const proximoId = useRef(1);

  const atualizarLista = useCallback(() => {
    void cliente.invalidateQueries({ queryKey: CHAVE_DOS_MATERIAIS });
  }, [cliente]);

  const enviar = useCallback(
    async (texto: string) => {
      const id = () => proximoId.current++;
      setMensagens((atuais) => [...atuais, { id: id(), tipo: 'pessoa', texto }]);
      setEnviando(true);
      try {
        const resposta = await pedirAosConteudos(texto);
        setMensagens((atuais) => [
          ...atuais,
          {
            id: id(),
            tipo: 'agente',
            texto: resposta.mensagem || TEXTO_SEM_MENSAGEM,
            aviso: resposta.status !== 'completed',
            artifacts: resposta.artifacts,
          },
        ]);
        if (resposta.artifacts.some((a) => a.tipo === 'resumo')) atualizarLista();
      } catch (falha) {
        setMensagens((atuais) => [...atuais, { id: id(), tipo: 'erro', texto: textoDoErro(falha) }]);
        // Sem resposta ou 503, um resumo pode ter sido salvo: a lista confere.
        if (!(falha instanceof ErroApi) || falha.semResposta || falha.status === 503) atualizarLista();
      } finally {
        setEnviando(false);
      }
    },
    [atualizarLista],
  );

  return { mensagens, enviando, enviar };
}
