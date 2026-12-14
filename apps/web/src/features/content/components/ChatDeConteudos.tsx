import { Send } from 'lucide-react';
import { useId, useState, type SyntheticEvent } from 'react';
import { MicButton } from '@/features/voice/components/MicButton';
import { acrescentarDitado } from '@/features/voice/services/texto';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { cn } from '@/lib/utils';
import { useConversaDeConteudos, type MensagemDeConteudos } from '../hooks/useConversaDeConteudos';
import { MAX_CARACTERES_DA_MENSAGEM } from '../types/conteudos';
import { CartoesDeConteudo } from './CartoesDeConteudo';

export const MENSAGEM_DE_ESPERA = 'Consultando seus materiais…';

const EXEMPLOS = [
  'Resuma a minha aula mais recente.',
  'O que meus materiais dizem sobre normalização?',
  'Prepare um áudio do resumo de redes.',
];

function Balao({ mensagem }: { mensagem: MensagemDeConteudos }) {
  if (mensagem.tipo === 'pessoa') {
    return (
      <li className="ml-auto max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
        <span className="sr-only">Você: </span>
        <span className="whitespace-pre-line break-words">{mensagem.texto}</span>
      </li>
    );
  }

  if (mensagem.tipo === 'erro') {
    return (
      <li
        role="alert"
        className="max-w-[85%] rounded-lg border border-destructive/50 px-3 py-2 text-sm text-destructive"
      >
        {mensagem.texto}
      </li>
    );
  }

  return (
    <li className="max-w-[95%]">
      <div className={cn('rounded-lg border px-3 py-2 text-sm', mensagem.aviso ? 'border-dashed bg-muted' : 'bg-card')}>
        <span className="sr-only">Agente de Conteúdos: </span>
        {/* Texto do modelo: sempre texto puro, nunca HTML. */}
        <span className="whitespace-pre-line break-words">{mensagem.texto}</span>
      </div>
      <CartoesDeConteudo artifacts={mensagem.artifacts} />
    </li>
  );
}

/** Chat com o Agente de Conteúdos (resumo, busca e áudio sobre os materiais da pessoa). */
export function ChatDeConteudos() {
  const { mensagens, enviando, enviar } = useConversaDeConteudos();
  const [texto, setTexto] = useState('');
  const idDoCampo = useId();
  const idDoErro = useId();

  const tamanho = texto.trim().length;
  const longoDemais = tamanho > MAX_CARACTERES_DA_MENSAGEM;
  const podeEnviar = tamanho > 0 && !longoDemais && !enviando;

  function aoEnviar(evento: SyntheticEvent) {
    evento.preventDefault();
    if (!podeEnviar) return;
    const mensagem = texto.trim();
    setTexto('');
    void enviar(mensagem);
  }

  return (
    <section aria-labelledby={`${idDoCampo}-titulo`} className="flex flex-col gap-4">
      <h2 id={`${idDoCampo}-titulo`} className="text-lg font-semibold">
        Converse com o agente
      </h2>

      {mensagens.length === 0 && (
        <div className="rounded-lg border border-dashed p-6 text-sm">
          <p>
            Peça resumos, faça perguntas sobre os seus materiais ou peça um áudio. O agente só cria conteúdo novo: nada
            é alterado nem excluído.
          </p>
          <p className="mt-3 font-medium">Por exemplo:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {EXEMPLOS.map((exemplo) => (
              <li key={exemplo}>{exemplo}</li>
            ))}
          </ul>
        </div>
      )}

      <ol role="log" aria-live="polite" aria-label="Conversa com o Agente de Conteúdos" className="flex flex-col gap-3">
        {mensagens.map((mensagem) => (
          <Balao key={mensagem.id} mensagem={mensagem} />
        ))}
      </ol>

      {enviando && (
        <p role="status" aria-busy="true" className="text-sm text-muted-foreground">
          {MENSAGEM_DE_ESPERA}
        </p>
      )}

      <form onSubmit={aoEnviar} className="flex flex-col gap-2">
        <label htmlFor={idDoCampo} className="text-sm font-medium">
          Mensagem para o agente
        </label>
        <div className="flex items-start gap-2">
          <Input
            id={idDoCampo}
            value={texto}
            disabled={enviando}
            aria-invalid={longoDemais}
            aria-describedby={longoDemais ? idDoErro : undefined}
            placeholder="Ex.: resuma a aula de redes"
            autoComplete="off"
            onChange={(evento) => {
              setTexto(evento.target.value);
            }}
          />
          <MicButton
            campo="Mensagem para o agente"
            aoTranscrever={(fala) => {
              setTexto((atual) => acrescentarDitado(atual, fala));
            }}
          />
          <Button type="submit" disabled={!podeEnviar}>
            <Send data-icon="inline-start" aria-hidden="true" />
            Enviar
          </Button>
        </div>
        {longoDemais && (
          <p id={idDoErro} role="alert" className="text-sm text-destructive">
            A mensagem passa de {String(MAX_CARACTERES_DA_MENSAGEM)} caracteres. Encurte o texto para enviar.
          </p>
        )}
      </form>
    </section>
  );
}
