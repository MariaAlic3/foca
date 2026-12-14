import { z } from 'zod';

export const MENSAGEM_GENERICA = 'Não foi possível concluir a ação. Tente de novo.';

const PREFIXO_API = '/api/v1';

export const MENSAGEM_TEMPO_ESGOTADO = 'O servidor demorou para responder. Tente de novo.';

export interface DetalhesDoErro {
  /** Status HTTP da resposta. Ausente quando não houve resposta (rede ou tempo esgotado). */
  status?: number;
  /** `error.code` do corpo padrão da API (ex.: DAILY_LIMIT_REACHED), quando veio. */
  codigo?: string;
}

export class ErroApi extends Error {
  readonly mensagem: string;
  readonly status: number | undefined;
  readonly codigo: string | undefined;

  constructor(mensagem: string, detalhes: DetalhesDoErro = {}) {
    super(mensagem);
    this.name = 'ErroApi';
    this.mensagem = mensagem;
    this.status = detalhes.status;
    this.codigo = detalhes.codigo;
  }

  /** Não houve resposta da API: o servidor pode ter feito o trabalho mesmo assim. */
  get semResposta(): boolean {
    return this.status === undefined;
  }
}

const corpoDeErroSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

async function lerJson(resposta: Response): Promise<unknown> {
  try {
    const corpo: unknown = await resposta.json();
    return corpo;
  } catch {
    // Corpo que não é JSON cai na mensagem genérica, sem expor o conteúdo.
    return undefined;
  }
}

interface OpcoesDeRequisicao {
  sinal?: AbortSignal;
  metodo?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  /** Enviado como JSON, ou como multipart quando for um FormData (o navegador define o Content-Type). */
  corpo?: unknown;
}

/** Faz a requisição e devolve a resposta de sucesso; erro de rede ou da API vira ErroApi. */
async function chamarApi(caminho: string, { sinal, metodo = 'GET', corpo }: OpcoesDeRequisicao): Promise<Response> {
  let resposta: Response;
  try {
    resposta = await fetch(`${PREFIXO_API}${caminho}`, {
      method: metodo,
      credentials: 'include',
      signal: sinal,
      ...(corpo === undefined
        ? {}
        : corpo instanceof FormData
          ? { body: corpo }
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
    });
  } catch {
    throw new ErroApi(MENSAGEM_GENERICA);
  }

  if (!resposta.ok) {
    const erro = corpoDeErroSchema.safeParse(await lerJson(resposta));
    throw new ErroApi(erro.success ? erro.data.error.message : MENSAGEM_GENERICA, {
      status: resposta.status,
      ...(erro.success ? { codigo: erro.data.error.code } : {}),
    });
  }
  return resposta;
}

export async function requisitarApi<E extends z.ZodType>(
  caminho: string,
  esquema: E,
  opcoes: OpcoesDeRequisicao = {},
): Promise<z.infer<E>> {
  const resposta = await chamarApi(caminho, opcoes);
  const dados: unknown = await resposta.json();
  return esquema.parse(dados);
}

/**
 * Roda a chamada e, se passar de `limiteMs`, cancela o sinal e rejeita com ErroApi sem status (como a falta de
 * resposta). Para ações que não passam por `useRequisicao` (que já tem o seu limite de 90 segundos).
 */
export function comLimiteDeTempo<T>(executar: (sinal: AbortSignal) => Promise<T>, limiteMs: number): Promise<T> {
  const controle = new AbortController();
  return new Promise<T>((resolver, rejeitar) => {
    const limite = setTimeout(() => {
      controle.abort();
      rejeitar(new ErroApi(MENSAGEM_TEMPO_ESGOTADO));
    }, limiteMs);
    executar(controle.signal).then(
      (dados) => {
        clearTimeout(limite);
        resolver(dados);
      },
      (erro: unknown) => {
        clearTimeout(limite);
        rejeitar(erro instanceof Error ? erro : new ErroApi(MENSAGEM_GENERICA));
      },
    );
  });
}

/** Chamada sem corpo na resposta (ex.: DELETE com 204). Erros são os mesmos de `requisitarApi`. */
export async function executarNaApi(caminho: string, opcoes: OpcoesDeRequisicao = {}): Promise<void> {
  await chamarApi(caminho, opcoes);
}

/** Baixa um arquivo da API (ex.: o WAV da voz natural), com os mesmos erros de `requisitarApi`. */
export async function baixarDaApi(caminho: string, opcoes: Pick<OpcoesDeRequisicao, 'sinal'> = {}): Promise<Blob> {
  const resposta = await chamarApi(caminho, opcoes);
  try {
    return await resposta.blob();
  } catch {
    throw new ErroApi(MENSAGEM_GENERICA);
  }
}
