import { useEffect, useRef, useState } from 'react';

/** Formato enviado à API (MAT-10): a transcrição aceita WebM. */
export const TIPO_DA_GRAVACAO = 'audio/webm';

const MENSAGENS_DE_ERRO: Record<string, string> = {
  NotAllowedError: 'Permita o uso do microfone para gravar.',
  SecurityError: 'Permita o uso do microfone para gravar.',
  NotFoundError: 'Não encontramos um microfone neste aparelho.',
  NotReadableError: 'O microfone está em uso por outro programa. Feche-o e tente de novo.',
};
const MENSAGEM_GENERICA = 'Não foi possível gravar. Tente de novo.';

/** Só grava onde o navegador sabe produzir WebM (o Safari, por exemplo, não sabe): sem isso o botão não aparece. */
export function gravacaoSuportada(): boolean {
  if (typeof navigator === 'undefined' || typeof MediaRecorder === 'undefined') return false;
  if (!('mediaDevices' in navigator) || typeof navigator.mediaDevices.getUserMedia !== 'function') return false;
  return typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(TIPO_DA_GRAVACAO);
}

interface OpcoesDaGravacao {
  /** Recebe o arquivo WebM quando a pessoa para a gravação. */
  aoGravar: (arquivo: File) => void;
}

/** Gravação pelo microfone do navegador (MAT-10). O áudio fica só na memória até ser enviado. */
export function useRecorder({ aoGravar }: OpcoesDaGravacao) {
  const [suportado] = useState(gravacaoSuportada);
  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [erro, setErro] = useState('');
  const gravador = useRef<MediaRecorder | null>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const cronometro = useRef<number | undefined>(undefined);
  const aoGravarAtual = useRef(aoGravar);
  useEffect(() => {
    aoGravarAtual.current = aoGravar;
  });

  function liberarMicrofone() {
    window.clearInterval(cronometro.current);
    cronometro.current = undefined;
    fluxo.current?.getTracks().forEach((faixa) => {
      faixa.stop();
    });
    fluxo.current = null;
    gravador.current = null;
    setGravando(false);
  }

  async function iniciar() {
    if (!suportado || gravador.current) return;
    setErro('');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (falha) {
      const nome = falha instanceof DOMException ? falha.name : '';
      setErro(MENSAGENS_DE_ERRO[nome] ?? MENSAGEM_GENERICA);
      return;
    }
    const pedacos: Blob[] = [];
    const g = new MediaRecorder(stream, { mimeType: TIPO_DA_GRAVACAO });
    g.ondataavailable = (evento) => {
      if (evento.data.size > 0) pedacos.push(evento.data);
    };
    g.onerror = () => {
      setErro(MENSAGEM_GENERICA);
      liberarMicrofone();
    };
    g.onstop = () => {
      const gravou = pedacos.length > 0;
      liberarMicrofone();
      if (gravou) {
        aoGravarAtual.current(new File(pedacos, 'gravacao.webm', { type: TIPO_DA_GRAVACAO }));
      }
    };
    fluxo.current = stream;
    gravador.current = g;
    setSegundos(0);
    setGravando(true);
    cronometro.current = window.setInterval(() => {
      setSegundos((s) => s + 1);
    }, 1000);
    g.start();
  }

  function parar() {
    if (gravador.current?.state === 'recording') gravador.current.stop();
  }

  // Sair da tela desliga o microfone e descarta a gravação em andamento.
  useEffect(
    () => () => {
      const g = gravador.current;
      if (g) {
        g.onstop = null;
        if (g.state === 'recording') g.stop();
      }
      window.clearInterval(cronometro.current);
      fluxo.current?.getTracks().forEach((faixa) => {
        faixa.stop();
      });
    },
    [],
  );

  return { suportado, gravando, segundos, erro, iniciar, parar };
}

/** 75 segundos viram "1:15". */
export function formatarDuracao(segundos: number): string {
  const min = Math.floor(segundos / 60);
  const seg = segundos % 60;
  return `${String(min)}:${String(seg).padStart(2, '0')}`;
}
