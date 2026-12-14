import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { Label } from '@/lib/ui/label';
import { CHAVE_DOS_MATERIAIS } from '../hooks/useMateriais';
import { descreverFalhaNoEnvio, enviarTexto, LIMITE_DO_TEXTO, LIMITE_DO_TITULO } from '../services/envio';

export const MENSAGEM_TEXTO_SALVO = 'Material salvo.';

function validar(titulo: string, texto: string): string {
  if (!titulo) return 'Informe um título.';
  if (!texto) return 'Cole o texto do material.';
  if (texto.length > LIMITE_DO_TEXTO) return `O texto passa de ${LIMITE_DO_TEXTO.toLocaleString('pt-BR')} caracteres.`;
  return '';
}

/** Colar um texto e salvá-lo como material (MAT-01). */
export function FormularioDeTexto() {
  const cliente = useQueryClient();
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [erroDeCampo, setErroDeCampo] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const { mutate, isPending } = useMutation({
    mutationFn: (dados: { titulo: string; texto: string }) => enviarTexto(dados),
    onSuccess: () => {
      setTitulo('');
      setTexto('');
      setAviso(MENSAGEM_TEXTO_SALVO);
    },
    onError: (falha) => {
      const { mensagem, talvezSalvou } = descreverFalhaNoEnvio(falha);
      if (talvezSalvou) setAviso(mensagem);
      else setErro(mensagem);
    },
    // Em sucesso ou sem resposta a lista é recarregada; com erro da API nada foi salvo.
    onSettled: (_dados, falha) => {
      if (!falha || descreverFalhaNoEnvio(falha).talvezSalvou) {
        void cliente.invalidateQueries({ queryKey: CHAVE_DOS_MATERIAIS });
      }
    },
  });

  function enviar(evento: React.SyntheticEvent) {
    evento.preventDefault();
    setErro('');
    setAviso('');
    const tituloAparado = titulo.trim();
    const textoAparado = texto.trim();
    const problema = validar(tituloAparado, textoAparado);
    setErroDeCampo(problema);
    if (problema) return;
    mutate({ titulo: tituloAparado, texto: textoAparado });
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 rounded-lg border bg-card p-4" noValidate>
      <h2 className="text-base font-semibold">Colar um texto</h2>
      <div className="flex flex-col gap-1">
        <Label htmlFor="material-texto-titulo">Título do texto</Label>
        <Input
          id="material-texto-titulo"
          value={titulo}
          maxLength={LIMITE_DO_TITULO}
          disabled={isPending}
          onChange={(e) => {
            setTitulo(e.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="material-texto-conteudo">Texto do material</Label>
        <textarea
          id="material-texto-conteudo"
          rows={6}
          value={texto}
          disabled={isPending}
          aria-describedby="material-texto-contador"
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 md:text-sm"
        />
        <p
          id="material-texto-contador"
          className={`text-xs tabular-nums ${texto.length > LIMITE_DO_TEXTO ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {texto.length.toLocaleString('pt-BR')} de {LIMITE_DO_TEXTO.toLocaleString('pt-BR')} caracteres
        </p>
      </div>
      <div>
        <Button type="submit" size="sm" disabled={isPending} aria-busy={isPending}>
          {isPending ? 'Salvando…' : 'Salvar texto'}
        </Button>
      </div>
      {erroDeCampo && (
        <p role="alert" className="text-sm text-destructive">
          {erroDeCampo}
        </p>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      {aviso && (
        <p role="status" className="rounded border border-dashed bg-muted p-3 text-sm">
          {aviso}
        </p>
      )}
    </form>
  );
}
