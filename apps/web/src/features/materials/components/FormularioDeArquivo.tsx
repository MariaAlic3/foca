import { useRef, useState } from 'react';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { Label } from '@/lib/ui/label';
import { useEnvio } from '../hooks/useEnvio';
import { enviarArquivo, LIMITE_DO_TITULO, type TipoDeArquivo } from '../services/envio';

interface ConfiguracaoDoArquivo {
  titulo: string;
  rotuloDoArquivo: string;
  rotuloDoBotao: string;
  rotuloOcupado: string;
  accept: string;
  limiteBytes: number;
  limiteLegivel: string;
  sucesso: string;
}

export const CONFIGURACAO_DE_ARQUIVO: Record<TipoDeArquivo, ConfiguracaoDoArquivo> = {
  audio: {
    titulo: 'Enviar um áudio',
    rotuloDoArquivo: 'Arquivo de áudio',
    rotuloDoBotao: 'Enviar áudio',
    rotuloOcupado: 'Transcrevendo…',
    accept: '.mp3,.m4a,.wav,.webm,.ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/webm,audio/ogg',
    limiteBytes: 25 * 1024 * 1024,
    limiteLegivel: '25 MB',
    sucesso: 'Áudio transcrito e salvo como material.',
  },
  pdf: {
    titulo: 'Enviar um PDF',
    rotuloDoArquivo: 'Arquivo PDF',
    rotuloDoBotao: 'Enviar PDF',
    rotuloOcupado: 'Enviando…',
    accept: '.pdf,application/pdf',
    limiteBytes: 5 * 1024 * 1024,
    limiteLegivel: '5 MB',
    sucesso: 'PDF lido e salvo como material.',
  },
};

interface PropsFormularioDeArquivo {
  tipo: TipoDeArquivo;
}

/** Envio de áudio (MAT-04, MAT-05) ou PDF (MAT-02, MAT-03): escolhe o arquivo, título opcional, e a API valida. */
export function FormularioDeArquivo({ tipo }: PropsFormularioDeArquivo) {
  const config = CONFIGURACAO_DE_ARQUIVO[tipo];
  const refArquivo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [titulo, setTitulo] = useState('');
  const [erroDeCampo, setErroDeCampo] = useState('');
  const { enviar, limparMensagens, pendente, erro, aviso } = useEnvio({
    executar: (dados: { arquivo: File; titulo: string }) => enviarArquivo(tipo, dados),
    mensagemDeSucesso: config.sucesso,
    aoSalvar: () => {
      setArquivo(null);
      setTitulo('');
      if (refArquivo.current) refArquivo.current.value = '';
    },
  });

  function validar(): string {
    if (!arquivo) return 'Escolha um arquivo.';
    if (arquivo.size > config.limiteBytes) return `O arquivo passa de ${config.limiteLegivel}.`;
    return '';
  }

  function submeter(evento: React.SyntheticEvent) {
    evento.preventDefault();
    limparMensagens();
    const problema = validar();
    setErroDeCampo(problema);
    if (problema || !arquivo) return;
    enviar({ arquivo, titulo });
  }

  const idDoArquivo = `material-${tipo}-arquivo`;
  const idDoTitulo = `material-${tipo}-titulo`;

  return (
    <form onSubmit={submeter} className="flex flex-col gap-3 rounded-lg border bg-card p-4" noValidate>
      <h2 className="text-base font-semibold">{config.titulo}</h2>
      <div className="flex flex-col gap-1">
        <Label htmlFor={idDoArquivo}>{config.rotuloDoArquivo}</Label>
        <Input
          id={idDoArquivo}
          ref={refArquivo}
          type="file"
          accept={config.accept}
          disabled={pendente}
          aria-describedby={`${idDoArquivo}-ajuda`}
          onChange={(e) => {
            setArquivo(e.target.files?.[0] ?? null);
            setErroDeCampo('');
          }}
        />
        <p id={`${idDoArquivo}-ajuda`} className="text-xs text-muted-foreground">
          Até {config.limiteLegivel}.
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={idDoTitulo}>Título (opcional)</Label>
        <Input
          id={idDoTitulo}
          value={titulo}
          maxLength={LIMITE_DO_TITULO}
          disabled={pendente}
          onChange={(e) => {
            setTitulo(e.target.value);
          }}
        />
      </div>
      <div>
        <Button type="submit" size="sm" disabled={pendente} aria-busy={pendente}>
          {pendente ? config.rotuloOcupado : config.rotuloDoBotao}
        </Button>
      </div>
      {(erroDeCampo || erro) && (
        <p role="alert" className="text-sm text-destructive">
          {erroDeCampo || erro}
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
