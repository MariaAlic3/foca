/** Limites e formato da gravação no navegador (MAR-04). Os valores estão justificados em specs/MAR-04-gravacao-audio.md. */

/** O limite de arquivo da API (`LIMITE_DO_AUDIO_BYTES`): 25 MiB. */
export const LIMITE_DO_ARQUIVO_BYTES = 25 * 1024 * 1024;
/** Folga para o último pedaço entregue depois do corte e para o contêiner. */
export const MARGEM_DE_TAMANHO_BYTES = 512 * 1024;
/** A gravação para sozinha ao somar este tanto: 25 MiB menos 512 KiB (25.690.112 bytes). */
export const CORTE_POR_TAMANHO_BYTES = LIMITE_DO_ARQUIVO_BYTES - MARGEM_DE_TAMANHO_BYTES;
/** Aviso de que o limite de tamanho está perto: 90% do corte. */
export const AVISO_DE_TAMANHO_BYTES = Math.floor(CORTE_POR_TAMANHO_BYTES * 0.9);
/** Tempo gravado, sem contar pausas. */
export const LIMITE_DE_TEMPO_SEG = 60 * 60;
export const AVISO_DE_TEMPO_SEG = 55 * 60;
/** Voz clara e arquivo pequeno: uma hora fica perto de 14 MB. */
export const TAXA_DE_BITS = 32_000;
/** O navegador entrega um pedaço por segundo, para contar o tamanho enquanto grava. */
export const INTERVALO_DOS_PEDACOS_MS = 1000;

export interface FormatoDeGravacao {
  /** Tipo passado ao `MediaRecorder`. */
  mime: string;
  /** Extensão do nome do arquivo; a API confere o tipo pelos bytes, não pelo nome. */
  extensao: 'webm' | 'ogg';
}

/** Em ordem de preferência: Chrome, Edge e Safari 18.4+ gravam webm; o Firefox grava ogg. */
const FORMATOS: readonly FormatoDeGravacao[] = [
  { mime: 'audio/webm;codecs=opus', extensao: 'webm' },
  { mime: 'audio/ogg;codecs=opus', extensao: 'ogg' },
];

/** MGR-09 e MGR-11: o primeiro formato que o navegador grava, ou `null` se ele não grava áudio aqui. */
export function escolherFormato(): FormatoDeGravacao | null {
  if (typeof MediaRecorder === 'undefined') return null;
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- `mediaDevices` falta em páginas sem HTTPS
  if (typeof navigator.mediaDevices?.getUserMedia !== 'function') return null;
  return FORMATOS.find((formato) => MediaRecorder.isTypeSupported(formato.mime)) ?? null;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** "Gravação 21-12-2026 17h05.webm": legível na lista e sem caracteres que o sistema de arquivos recusa. */
export function nomeDaGravacao(data: Date, extensao: FormatoDeGravacao['extensao']): string {
  const dia = `${doisDigitos(data.getDate())}-${doisDigitos(data.getMonth() + 1)}-${String(data.getFullYear())}`;
  return `Gravação ${dia} ${doisDigitos(data.getHours())}h${doisDigitos(data.getMinutes())}.${extensao}`;
}

export function criarArquivoDeGravacao(blob: Blob, formato: FormatoDeGravacao, data: Date): File {
  return new File([blob], nomeDaGravacao(data, formato.extensao), { type: blob.type || formato.mime });
}

/** 75 vira "01:15" e 3.725 vira "1:02:05". */
export function formatarTempo(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const resto = doisDigitos(total % 60);
  return horas > 0 ? `${String(horas)}:${doisDigitos(minutos)}:${resto}` : `${doisDigitos(minutos)}:${resto}`;
}
