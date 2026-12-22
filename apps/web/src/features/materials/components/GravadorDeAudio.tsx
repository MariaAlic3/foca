import { Mic, Pause, Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { Label } from '@/lib/ui/label';
import { useEnvio } from '../hooks/useEnvio';
import { useGravador, type ErroDoGravador, type MotivoDaParada } from '../hooks/useGravador';
import { formatarTempo } from '../services/gravacao';
import { enviarArquivo, LIMITE_DO_TITULO } from '../services/envio';

const MENSAGEM_DE_ERRO: Record<ErroDoGravador, string> = {
  negado:
    'O acesso ao microfone está bloqueado. Libere o microfone nas permissões do site (ícone ao lado do endereço) e toque em Gravar de novo. Você também pode enviar um arquivo de áudio.',
  'sem-microfone': 'Não encontramos um microfone. Conecte um e toque em Gravar de novo, ou envie um arquivo de áudio.',
  falhou: 'Não foi possível gravar. Tente de novo ou envie um arquivo de áudio.',
  vazia: 'A gravação ficou vazia. Toque em Gravar para tentar de novo.',
};

const MENSAGEM_DA_PARADA: Record<MotivoDaParada, string> = {
  tamanho: 'A gravação chegou ao limite de 25 MB e parou. Ouça e envie, ou grave o resto em outro áudio.',
  tempo: 'A gravação chegou a 60 minutos e parou. Ouça e envie, ou grave o resto em outro áudio.',
  desconectado:
    'O microfone foi desconectado e a gravação parou. O que foi gravado até aqui está guardado: ouça e envie.',
};

const AVISO_DE_PERTO = {
  tempo: 'Perto do limite de 60 minutos. A gravação para sozinha e você pode enviar o que gravou.',
  tamanho: 'A gravação está perto do limite de 25 MB. Ela para sozinha e você pode enviar o que gravou.',
};

/**
 * Gravação de áudio pelo navegador (MAT-10, MGR-01 a MGR-13). A gravação fica só na memória até a pessoa enviar;
 * o envio reaproveita o do arquivo de áudio (`POST /materials/audio`, MAT-04).
 */
export function GravadorDeAudio() {
  const gravador = useGravador();
  const [titulo, setTitulo] = useState('');
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  const { enviar, limparMensagens, pendente, erro, aviso } = useEnvio({
    executar: (dados: { arquivo: File; titulo: string }) => enviarArquivo('audio', dados),
    mensagemDeSucesso: 'Áudio transcrito e salvo como material.',
    aoSalvar: () => {
      setTitulo('');
      setConfirmandoDescarte(false);
      gravador.descartar();
    },
  });
  const { suportado, estado, gravacao } = gravador;

  // Os botões trocam de lugar a cada etapa: leva o foco ao próximo controle para quem usa teclado ou leitor de tela.
  const refGravar = useRef<HTMLButtonElement>(null);
  const refParar = useRef<HTMLButtonElement>(null);
  const refPlayer = useRef<HTMLAudioElement>(null);
  const estadoAnterior = useRef(estado);
  useEffect(() => {
    const antes = estadoAnterior.current;
    estadoAnterior.current = estado;
    if (estado === 'gravando' && antes === 'pedindo') refParar.current?.focus();
    if (estado === 'ocioso' && antes === 'parado') refGravar.current?.focus();
  }, [estado]);
  useEffect(() => {
    if (gravacao) refPlayer.current?.focus();
  }, [gravacao]);

  if (!suportado) {
    return (
      <div role="group" aria-labelledby="gravador-titulo" className="flex flex-col gap-2 rounded-lg border bg-card p-4">
        <h2 id="gravador-titulo" className="text-base font-semibold">
          Gravar um áudio
        </h2>
        <p className="text-sm text-muted-foreground">
          Este navegador não grava áudio. Para usar uma gravação, envie um arquivo de áudio no formulário acima.
        </p>
      </div>
    );
  }

  const gravando = estado === 'gravando' || estado === 'pausado';
  const mensagemDeErro = gravador.erro ? MENSAGEM_DE_ERRO[gravador.erro] : '';

  return (
    <div role="group" aria-labelledby="gravador-titulo" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <h2 id="gravador-titulo" className="text-base font-semibold">
        Gravar um áudio
      </h2>

      {(estado === 'ocioso' || estado === 'pedindo') && (
        <>
          <p className="text-xs text-muted-foreground">
            A gravação fica só neste navegador até você enviar. Até 60 minutos ou 25 MB.
          </p>
          <div>
            <Button
              type="button"
              size="sm"
              ref={refGravar}
              disabled={estado === 'pedindo'}
              aria-busy={estado === 'pedindo'}
              onClick={() => {
                limparMensagens();
                void gravador.iniciar();
              }}
            >
              <Mic data-icon="inline-start" aria-hidden="true" />
              {estado === 'pedindo' ? 'Aguardando permissão…' : 'Gravar'}
            </Button>
          </div>
        </>
      )}

      {gravando && (
        <>
          <p className="flex items-center gap-2 text-sm">
            <span
              role="status"
              className={
                estado === 'gravando'
                  ? 'inline-flex items-center gap-1.5 font-medium text-destructive'
                  : 'inline-flex items-center gap-1.5 font-medium'
              }
            >
              <span
                aria-hidden="true"
                className={
                  estado === 'gravando'
                    ? 'size-2 rounded-full bg-destructive motion-safe:animate-pulse'
                    : 'size-2 rounded-full bg-muted-foreground'
                }
              />
              {estado === 'gravando' ? 'Gravando' : 'Pausado'}
            </span>
            <time className="tabular-nums">{formatarTempo(gravador.segundos)}</time>
          </p>
          {gravador.pertoDoLimite && (
            <p role="status" className="text-sm text-muted-foreground">
              {AVISO_DE_PERTO[gravador.pertoDoLimite]}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {estado === 'gravando' ? (
              <Button type="button" size="sm" variant="outline" onClick={gravador.pausar}>
                <Pause data-icon="inline-start" aria-hidden="true" />
                Pausar
              </Button>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={gravador.continuar}>
                <Play data-icon="inline-start" aria-hidden="true" />
                Continuar
              </Button>
            )}
            <Button ref={refParar} type="button" size="sm" onClick={gravador.parar}>
              <Square data-icon="inline-start" aria-hidden="true" />
              Parar
            </Button>
          </div>
        </>
      )}

      {estado === 'parado' && !gravacao && <p className="text-sm text-muted-foreground">Preparando a gravação…</p>}

      {estado === 'parado' && gravacao && (
        <>
          {gravador.motivo && (
            <p role="status" className="rounded border border-dashed bg-muted p-3 text-sm">
              {MENSAGEM_DA_PARADA[gravador.motivo]}
            </p>
          )}
          <audio
            ref={refPlayer}
            tabIndex={0}
            controls
            src={gravacao.url}
            aria-label="Ouvir a gravação"
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Duração: {formatarTempo(gravador.segundos)}. Nada foi enviado ainda.
          </p>
          <div className="flex flex-col gap-1">
            <Label htmlFor="gravador-titulo-do-material">Título da gravação (opcional)</Label>
            <Input
              id="gravador-titulo-do-material"
              name="titulo"
              autoComplete="off"
              value={titulo}
              maxLength={LIMITE_DO_TITULO}
              disabled={pendente}
              onChange={(e) => {
                setTitulo(e.target.value);
              }}
            />
          </div>
          {confirmandoDescarte ? (
            <div role="group" aria-label="Confirmar descarte" className="flex flex-wrap items-center gap-2">
              <p className="text-sm">Descartar esta gravação?</p>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => {
                  setConfirmandoDescarte(false);
                  limparMensagens();
                  gravador.descartar();
                }}
              >
                Sim, descartar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setConfirmandoDescarte(false);
                }}
              >
                Manter
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={pendente}
                aria-busy={pendente}
                onClick={() => {
                  limparMensagens();
                  enviar({ arquivo: gravacao.arquivo, titulo });
                }}
              >
                {pendente ? 'Transcrevendo…' : 'Enviar gravação'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pendente}
                onClick={() => {
                  setConfirmandoDescarte(true);
                }}
              >
                Descartar
              </Button>
            </div>
          )}
        </>
      )}

      {(mensagemDeErro || erro) && (
        <p role="alert" className="text-sm text-destructive">
          {mensagemDeErro || erro}
        </p>
      )}
      {aviso && (
        <p role="status" className="rounded border border-dashed bg-muted p-3 text-sm">
          {aviso}
        </p>
      )}
    </div>
  );
}
