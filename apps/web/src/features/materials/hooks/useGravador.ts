import { useEffect, useRef, useState } from 'react';
import { useTravaDeSaida } from '@/lib/saida/travaDeSaida';
import {
  AVISO_DE_TAMANHO_BYTES,
  AVISO_DE_TEMPO_SEG,
  CORTE_POR_TAMANHO_BYTES,
  criarArquivoDeGravacao,
  escolherFormato,
  INTERVALO_DOS_PEDACOS_MS,
  LIMITE_DE_TEMPO_SEG,
  TAXA_DE_BITS,
} from '../services/gravacao';

/**
 * `pedindo`: esperando a permissão do microfone. `parado`: a gravação acabou (com ou sem o arquivo pronto, que
 * chega no fim do `stop()`).
 */
export type EstadoDoGravador = 'ocioso' | 'pedindo' | 'gravando' | 'pausado' | 'parado';

/** Por que a gravação parou sozinha (MGR-07 e MGR-13). Não há motivo quando a pessoa tocou em Parar. */
export type MotivoDaParada = 'tamanho' | 'tempo' | 'desconectado';

export type ErroDoGravador = 'negado' | 'sem-microfone' | 'falhou' | 'vazia';

export interface Gravacao {
  arquivo: File;
  /** URL local para ouvir antes de enviar; é revogada ao descartar. */
  url: string;
}

const INTERVALO_DO_RELOGIO_MS = 250;

function classificarFalhaDoMicrofone(falha: unknown): ErroDoGravador {
  const nome = falha instanceof DOMException ? falha.name : '';
  if (nome === 'NotAllowedError' || nome === 'SecurityError') return 'negado';
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError') return 'sem-microfone';
  return 'falhou';
}

/**
 * Máquina de estados do `MediaRecorder` (MAR-04). Tudo fica na memória: nada é enviado até a tela chamar o envio
 * com `gravacao.arquivo`. Sair da tela, descartar ou parar sempre desliga o microfone.
 */
export function useGravador() {
  // O suporte não muda durante a visita: escolhe uma vez.
  const [formato] = useState(escolherFormato);
  const [estado, setEstado] = useState<EstadoDoGravador>('ocioso');
  const [segundos, setSegundos] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [erro, setErro] = useState<ErroDoGravador | null>(null);
  const [motivo, setMotivo] = useState<MotivoDaParada | null>(null);
  const [gravacao, setGravacao] = useState<Gravacao | null>(null);

  // O estado "de verdade" vive no ref para os toques e eventos seguidos verem o valor atual, sem esperar o React.
  const estadoRef = useRef<EstadoDoGravador>('ocioso');
  const geracaoRef = useRef(0);
  const gravadorRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pedacosRef = useRef<Blob[]>([]);
  const bytesRef = useRef(0);
  const urlRef = useRef<string | null>(null);
  const motivoRef = useRef<MotivoDaParada | null>(null);
  const tempoRef = useRef({ acumulado: 0, inicio: 0 });

  function mudarEstado(novo: EstadoDoGravador) {
    estadoRef.current = novo;
    setEstado(novo);
  }

  function segundosGravados(): number {
    const { acumulado, inicio } = tempoRef.current;
    return acumulado + (estadoRef.current === 'gravando' ? (Date.now() - inicio) / 1000 : 0);
  }

  function liberarMicrofone() {
    streamRef.current?.getTracks().forEach((faixa) => {
      faixa.stop();
    });
    streamRef.current = null;
  }

  function revogarUrl() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }

  /** Solta tudo sem produzir gravação: o gravador antigo não pode mais mexer no estado. */
  function encerrarSemResultado() {
    geracaoRef.current += 1;
    const gravador = gravadorRef.current;
    if (gravador) {
      gravador.ondataavailable = null;
      gravador.onstop = null;
      gravador.onerror = null;
      if (gravador.state !== 'inactive') gravador.stop();
    }
    gravadorRef.current = null;
    liberarMicrofone();
    revogarUrl();
    pedacosRef.current = [];
    bytesRef.current = 0;
  }

  function concluir(geracao: number, formatoUsado: NonNullable<typeof formato>) {
    if (geracao !== geracaoRef.current) return;
    // O navegador parou sozinho (ex.: microfone desconectado) antes de a tela pedir.
    if (estadoRef.current === 'gravando' || estadoRef.current === 'pausado') {
      tempoRef.current.acumulado = segundosGravados();
      motivoRef.current ??= 'desconectado';
      setMotivo(motivoRef.current);
      mudarEstado('parado');
    }
    liberarMicrofone();
    gravadorRef.current = null;

    const blob = new Blob(pedacosRef.current, { type: formatoUsado.mime });
    pedacosRef.current = [];
    if (blob.size === 0) {
      setErro('vazia');
      setMotivo(null);
      mudarEstado('ocioso');
      return;
    }
    const arquivo = criarArquivoDeGravacao(blob, formatoUsado, new Date());
    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    setSegundos(Math.floor(tempoRef.current.acumulado));
    setGravacao({ arquivo, url });
  }

  /** `parar()` sem motivo é a pessoa tocando em Parar. */
  function parar(porque?: MotivoDaParada) {
    const gravador = gravadorRef.current;
    if (!gravador || (estadoRef.current !== 'gravando' && estadoRef.current !== 'pausado')) return;
    tempoRef.current.acumulado = segundosGravados();
    setSegundos(Math.floor(tempoRef.current.acumulado));
    motivoRef.current = porque ?? null;
    setMotivo(motivoRef.current);
    // Antes do stop(): o último pedaço e o onstop chegam por eventos e não podem reabrir a gravação.
    mudarEstado('parado');
    if (gravador.state !== 'inactive') gravador.stop();
  }

  async function iniciar() {
    // Um toque só de cada vez: o ref troca na hora, antes de o React redesenhar o botão.
    if (estadoRef.current !== 'ocioso' || !formato) return;
    const geracao = ++geracaoRef.current;
    mudarEstado('pedindo');
    setErro(null);
    setMotivo(null);
    motivoRef.current = null;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (falha) {
      if (geracao !== geracaoRef.current) return;
      setErro(classificarFalhaDoMicrofone(falha));
      mudarEstado('ocioso');
      return;
    }
    // A pessoa saiu (ou descartou) enquanto o navegador pedia a permissão: desliga o microfone que acabou de chegar.
    if (geracao !== geracaoRef.current) {
      stream.getTracks().forEach((faixa) => {
        faixa.stop();
      });
      return;
    }

    let gravador: MediaRecorder;
    try {
      gravador = new MediaRecorder(stream, { mimeType: formato.mime, audioBitsPerSecond: TAXA_DE_BITS });
    } catch {
      stream.getTracks().forEach((faixa) => {
        faixa.stop();
      });
      setErro('falhou');
      mudarEstado('ocioso');
      return;
    }

    streamRef.current = stream;
    gravadorRef.current = gravador;
    pedacosRef.current = [];
    bytesRef.current = 0;
    setBytes(0);
    setSegundos(0);

    gravador.ondataavailable = (evento) => {
      if (geracao !== geracaoRef.current || evento.data.size === 0) return;
      pedacosRef.current.push(evento.data);
      bytesRef.current += evento.data.size;
      setBytes(bytesRef.current);
      if (bytesRef.current >= CORTE_POR_TAMANHO_BYTES) parar('tamanho');
    };
    gravador.onstop = () => {
      concluir(geracao, formato);
    };
    gravador.onerror = () => {
      if (geracao !== geracaoRef.current) return;
      setErro('falhou');
      parar();
    };
    stream.getAudioTracks().forEach((faixa) => {
      faixa.addEventListener('ended', () => {
        if (geracao === geracaoRef.current) parar('desconectado');
      });
    });

    tempoRef.current = { acumulado: 0, inicio: Date.now() };
    gravador.start(INTERVALO_DOS_PEDACOS_MS);
    mudarEstado('gravando');
  }

  function pausar() {
    const gravador = gravadorRef.current;
    if (!gravador || estadoRef.current !== 'gravando') return;
    gravador.pause();
    tempoRef.current.acumulado = segundosGravados();
    mudarEstado('pausado');
    setSegundos(Math.floor(tempoRef.current.acumulado));
  }

  function continuar() {
    const gravador = gravadorRef.current;
    if (!gravador || estadoRef.current !== 'pausado') return;
    gravador.resume();
    tempoRef.current.inicio = Date.now();
    mudarEstado('gravando');
  }

  function descartar() {
    encerrarSemResultado();
    setGravacao(null);
    setSegundos(0);
    setBytes(0);
    setMotivo(null);
    motivoRef.current = null;
    setErro(null);
    mudarEstado('ocioso');
  }

  // Relógio: só roda gravando. O tempo vem das horas do relógio (não de contar ticks), então a aba em segundo
  // plano, que atrasa os timers, não descontrola o limite de 60 minutos.
  useEffect(() => {
    if (estado !== 'gravando') return;
    const id = setInterval(() => {
      const atual = segundosGravados();
      setSegundos(Math.floor(atual));
      if (atual >= LIMITE_DE_TEMPO_SEG) parar('tempo');
    }, INTERVALO_DO_RELOGIO_MS);
    return () => {
      clearInterval(id);
    };
    // As funções leem só refs; o efeito depende apenas do estado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  // Sair da tela: desliga o microfone e solta a gravação (MGR-06).
  useEffect(() => {
    return () => {
      encerrarSemResultado();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useTravaDeSaida(estado !== 'ocioso');

  return {
    suportado: formato !== null,
    estado,
    segundos,
    erro,
    motivo,
    gravacao,
    pertoDoLimite:
      estado === 'gravando' || estado === 'pausado'
        ? segundos >= AVISO_DE_TEMPO_SEG
          ? ('tempo' as const)
          : bytes >= AVISO_DE_TAMANHO_BYTES
            ? ('tamanho' as const)
            : null
        : null,
    iniciar,
    pausar,
    continuar,
    parar: () => {
      parar();
    },
    descartar,
  };
}
