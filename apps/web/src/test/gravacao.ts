import { vi } from 'vitest';

/** `MediaRecorder` e `getUserMedia` falsos (o jsdom não tem nenhum). Desfaça com `vi.unstubAllGlobals()`. */
export class GravadorFalso {
  static ultimo: GravadorFalso | null = null;
  static tiposAceitos = ['audio/webm'];
  static isTypeSupported = (tipo: string) => GravadorFalso.tiposAceitos.includes(tipo);

  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((evento: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(
    readonly fluxo: MediaStream,
    readonly opcoes?: MediaRecorderOptions,
  ) {
    GravadorFalso.ultimo = this;
  }

  start = vi.fn(() => {
    this.state = 'recording';
  });

  stop = vi.fn(() => {
    this.state = 'inactive';
    this.onstop?.();
  });

  /** O navegador entrega os pedaços gravados antes de avisar do fim. */
  entregar(conteudo = 'audio') {
    this.ondataavailable?.({ data: new Blob([conteudo], { type: 'audio/webm' }) });
  }
}

export function instalarGravacao(opcoes: { negarMicrofone?: boolean } = {}) {
  const parar = vi.fn();
  const fluxo = { getTracks: () => [{ stop: parar }] } as unknown as MediaStream;
  const getUserMedia = vi.fn(() =>
    opcoes.negarMicrofone ? Promise.reject(new DOMException('negado', 'NotAllowedError')) : Promise.resolve(fluxo),
  );
  GravadorFalso.ultimo = null;
  GravadorFalso.tiposAceitos = ['audio/webm'];
  vi.stubGlobal('MediaRecorder', GravadorFalso);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  return { getUserMedia, pararFaixa: parar };
}
