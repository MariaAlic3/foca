import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/lib/ui/button';
import { CHAVE_DOS_MATERIAIS } from '../hooks/useMateriais';
import { descreverFalhaNoEnvio, excluirMaterial } from '../services/envio';

export const AVISO_EXCLUSAO_SEM_RESPOSTA =
  'Não recebemos a resposta. O material pode ter sido excluído. Confira a lista.';

interface PropsExcluirMaterial {
  id: string;
  titulo: string;
}

/** Excluir material (MMT-05): pede confirmação antes, porque não dá para desfazer. */
export function ExcluirMaterial({ id, titulo }: PropsExcluirMaterial) {
  const cliente = useQueryClient();
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const { mutate, isPending } = useMutation({
    mutationFn: () => excluirMaterial(id),
    onSuccess: () => {
      // O item sai da lista quando ela recarrega; este componente deixa de existir com ele.
      void cliente.invalidateQueries({ queryKey: CHAVE_DOS_MATERIAIS });
    },
    onError: (falha) => {
      const { mensagem, talvezSalvou } = descreverFalhaNoEnvio(falha);
      setConfirmando(false);
      if (talvezSalvou) setAviso(AVISO_EXCLUSAO_SEM_RESPOSTA);
      else setErro(mensagem);
      // Sem resposta ou 404: o material pode já não existir, então a lista é conferida.
      void cliente.invalidateQueries({ queryKey: CHAVE_DOS_MATERIAIS });
    },
  });

  if (confirmando) {
    return (
      <div role="group" aria-label={`Confirmar exclusão de ${titulo}`} className="flex flex-wrap items-center gap-2">
        <span className="text-sm">Excluir este material? Não dá para desfazer.</span>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={isPending}
          aria-busy={isPending}
          aria-label={`Sim, excluir ${titulo}`}
          onClick={() => {
            setErro('');
            mutate();
          }}
        >
          {isPending ? 'Excluindo…' : 'Sim, excluir'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => {
            setConfirmando(false);
          }}
        >
          Cancelar
        </Button>
      </div>
    );
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Excluir ${titulo}`}
        onClick={() => {
          setErro('');
          setAviso('');
          setConfirmando(true);
        }}
      >
        Excluir
      </Button>
      {erro && (
        <p role="alert" className="basis-full text-sm text-destructive">
          {erro}
        </p>
      )}
      {aviso && (
        <p role="status" className="basis-full rounded border border-dashed bg-muted p-3 text-sm">
          {aviso}
        </p>
      )}
    </>
  );
}
