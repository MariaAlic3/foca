import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { descreverFalhaNoEnvio } from '../services/envio';
import type { Material } from '../types/material';
import { CHAVE_DOS_MATERIAIS } from './useMateriais';

interface OpcoesDeEnvio<D> {
  executar: (dados: D) => Promise<Material>;
  mensagemDeSucesso: string;
  /** Chamado só quando o material foi salvo (ex.: limpar o formulário). */
  aoSalvar: () => void;
}

/**
 * Envio de um material: guarda a mensagem de erro (a da API) e o aviso. Sem resposta da rede o material pode ter sido
 * salvo, então avisa e recarrega a lista, sem repetir o envio (áudio gasta cota).
 */
export function useEnvio<D>({ executar, mensagemDeSucesso, aoSalvar }: OpcoesDeEnvio<D>) {
  const cliente = useQueryClient();
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const { mutate, isPending } = useMutation({
    mutationFn: executar,
    onSuccess: () => {
      setAviso(mensagemDeSucesso);
      aoSalvar();
      void cliente.invalidateQueries({ queryKey: CHAVE_DOS_MATERIAIS });
    },
    onError: (falha) => {
      const { mensagem, talvezSalvou } = descreverFalhaNoEnvio(falha);
      if (talvezSalvou) {
        setAviso(mensagem);
        void cliente.invalidateQueries({ queryKey: CHAVE_DOS_MATERIAIS });
      } else {
        setErro(mensagem);
      }
    },
  });

  return {
    pendente: isPending,
    erro,
    aviso,
    enviar: (dados: D) => {
      setErro('');
      setAviso('');
      mutate(dados);
    },
    /** Para o formulário limpar as mensagens antes de uma validação própria. */
    limparMensagens: () => {
      setErro('');
      setAviso('');
    },
  };
}
