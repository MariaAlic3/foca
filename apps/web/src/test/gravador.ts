import { vi } from 'vitest';

/**
 * Simuladores do microfone e do `MediaRecorder` (o jsdom não tem nenhum dos dois), no molde de `voz.ts`.
 * Instale no teste e chame `restaurar()` no `afterEach`.
 */

export class FaixaFalsa extends EventTarget {
  readyState: 'live' | 'ended' = 'live';
  readonly stop = vi.fn(() => {
    // Como no navegador: parar pelo código não dispara o evento `ended`.
    this.readyState = 'ended';
  });

  /** O microfone foi desligado ou desconectado por fora (o navegador dispara `ended`). */
  desconectar() {
    this.readyState = 'ended';
    this.dispatchEvent(new Event('ended'));
  }
}

export class StreamFalso {
  readonly faixas = [new FaixaFalsa()];
  getTracks() {
    return this.faixas;
  }
  getAudioTracks() {
    return this.faixas;
  }
}

/** Pedaço de áudio com o tamanho que o teste quiser, sem alocar megabytes. */
export function pedacoDe(bytes: number): Blob {
  const pedaco = new Blob(['x']);
  Object.defineProperty(pedaco, 'size', { value: bytes });
  return pedaco;
}

type Evento = { data: Blob };

export class GravadorFalso {
  static instancias: GravadorFalso[] = [];
  static tiposSuportados = new Set<string>();
  static isTypeSupported(tipo: string) {
    return GravadorFalso.tiposSuportados.has(tipo);
  }

  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  ondataavailable: ((evento: Evento) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  timeslice: number | undefined;
  readonly mimeType: string;
  /** Bytes do pedaço final que o `stop()` entrega, como o navegador faz. */
  bytesAoParar = 1000;

  constructor(
    readonly stream: StreamFalso,
    readonly opcoes: { mimeType?: string; audioBitsPerSecond?: number } = {},
  ) {
    this.mimeType = opcoes.mimeType ?? '';
    GravadorFalso.instancias.push(this);
  }

  start(timeslice?: number) {
    this.timeslice = timeslice;
    this.state = 'recording';
  }
  pause() {
    this.state = 'paused';
  }
  resume() {
    this.state = 'recording';
  }
  stop() {
    if (this.state === 'inactive') throw new DOMException('já parou', 'InvalidStateError');
    this.state = 'inactive';
    if (this.bytesAoParar > 0) this.emitir(this.bytesAoParar);
    this.onstop?.();
  }

  /** O navegador entrega um pedaço da gravação. */
  emitir(bytes: number) {
    this.ondataavailable?.({ data: pedacoDe(bytes) });
  }
}

export interface OpcoesDoGravadorFalso {
  /** `negar` rejeita com NotAllowedError, `sem-microfone` com NotFoundError e `pendente` só resolve com `liberarPermissao`. */
  permissao?: 'permitir' | 'negar' | 'sem-microfone' | 'pendente';
  /** Tipos que `MediaRecorder.isTypeSupported` aceita. */
  tipos?: string[];
}

export function instalarGravador({
  permissao = 'permitir',
  tipos = ['audio/webm;codecs=opus'],
}: OpcoesDoGravadorFalso = {}) {
  GravadorFalso.instancias = [];
  GravadorFalso.tiposSuportados = new Set(tipos);
  const streams: StreamFalso[] = [];
  let liberar: (() => void) | undefined;

  const getUserMedia = vi.fn((): Promise<StreamFalso> => {
    if (permissao === 'negar') return Promise.reject(new DOMException('negado', 'NotAllowedError'));
    if (permissao === 'sem-microfone') return Promise.reject(new DOMException('sem microfone', 'NotFoundError'));
    const entregar = () => {
      const stream = new StreamFalso();
      streams.push(stream);
      return stream;
    };
    if (permissao === 'pendente') {
      return new Promise((resolver) => {
        liberar = () => {
          resolver(entregar());
        };
      });
    }
    return Promise.resolve(entregar());
  });

  vi.stubGlobal('MediaRecorder', GravadorFalso);
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  const criarUrl = vi.fn(() => 'blob:gravacao-falsa');
  const revogarUrl = vi.fn();
  Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: revogarUrl });

  return {
    getUserMedia,
    criarUrl,
    revogarUrl,
    streams,
    /** Resolve o pedido de permissão que ficou aberto (`permissao: 'pendente'`). */
    liberarPermissao: () => {
      liberar?.();
    },
    /** O gravador criado pela última gravação. */
    gravador: () => {
      const ultimo = GravadorFalso.instancias.at(-1);
      if (!ultimo) throw new Error('Nenhum MediaRecorder foi criado.');
      return ultimo;
    },
    /** Desfaz o que `instalarGravador` instalou. */
    restaurar: () => {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(navigator, 'mediaDevices');
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    },
  };
}

/** Navegador sem `MediaRecorder` nem microfone (MGR-09). */
export function instalarNavegadorSemGravacao() {
  vi.stubGlobal('MediaRecorder', undefined);
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
  return {
    restaurar: () => {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(navigator, 'mediaDevices');
    },
  };
}
