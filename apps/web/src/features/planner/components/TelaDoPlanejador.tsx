import { Send } from 'lucide-react';
import { useId, useState, type SyntheticEvent } from 'react';
import { MicButton } from '@/features/voice/components/MicButton';
import { acrescentarDitado } from '@/features/voice/services/texto';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { cn } from '@/lib/utils';
import { useConversa, type MensagemDaConversa } from '../hooks/useConversa';
import { MAX_CARACTERES_DA_MENSAGEM, NOMES_DAS_TOOLS } from '../types/planejador';
import { CartaoDeProposta } from './CartaoDeProposta';

export const MENSAGEM_DE_ESPERA = 'Consultando seus dados e montando o plano…';

const EXEMPLOS = [
  'Monte um plano para minha prova de banco de dados na sexta.',
  'O que tenho para estudar esta semana?',
  'Como estou indo nos meus estudos?',
];

function ListaDeFerramentas({ ferramentas }: { ferramentas: string[] }) {
  if (ferramentas.length === 0) return null;
  const nomes = ferramentas.map((tool) => NOMES_DAS_TOOLS[tool] ?? tool);
  return <p className="mt-2 text-xs text-muted-foreground">Consultou: {nomes.join(', ')}.</p>;
}

function BalaoDaConversa({ mensagem }: { mensagem: MensagemDaConversa }) {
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
        <span className="sr-only">Planejador: </span>
        {/* Texto do modelo: sempre texto puro, nunca HTML (PLA-13). */}
        <span className="whitespace-pre-line break-words">{mensagem.texto}</span>
        {mensagem.ferramentas && <ListaDeFerramentas ferramentas={mensagem.ferramentas} />}
      </div>
      {mensagem.proposta && <CartaoDeProposta proposta={mensagem.proposta} />}
    </li>
  );
}

export function TelaDoPlanejador() {
  const { mensagens, enviando, enviar } = useConversa();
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
    <div className="mt-6 flex max-w-3xl flex-col gap-4">
      {mensagens.length === 0 && (
        <div className="rounded-lg border border-dashed p-6 text-sm">
          <p>Peça ao Planejador para organizar seus estudos. Nada muda nas suas tarefas sem a sua confirmação.</p>
          <p className="mt-3 font-medium">Por exemplo:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {EXEMPLOS.map((exemplo) => (
              <li key={exemplo}>{exemplo}</li>
            ))}
          </ul>
        </div>
      )}

      <ol role="log" aria-live="polite" aria-label="Conversa com o Planejador" className="flex flex-col gap-3">
        {mensagens.map((mensagem) => (
          <BalaoDaConversa key={mensagem.id} mensagem={mensagem} />
        ))}
      </ol>

      {enviando && (
        <p role="status" aria-busy="true" className="text-sm text-muted-foreground">
          {MENSAGEM_DE_ESPERA}
        </p>
      )}

      <form onSubmit={aoEnviar} className="flex flex-col gap-2">
        <label htmlFor={idDoCampo} className="text-sm font-medium">
          Mensagem para o Planejador
        </label>
        <div className="flex items-start gap-2">
          <Input
            id={idDoCampo}
            value={texto}
            disabled={enviando}
            aria-invalid={longoDemais}
            aria-describedby={longoDemais ? idDoErro : undefined}
            placeholder="Ex.: monte um plano para a prova de sexta"
            autoComplete="off"
            onChange={(evento) => {
              setTexto(evento.target.value);
            }}
          />
          <MicButton
            campo="Mensagem para o Planejador"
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
    </div>
  );
}
