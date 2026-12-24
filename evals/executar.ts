import { loadConfig, type Config } from '../apps/api/src/lib/config.js';
import { diaDoProduto } from '../apps/api/src/lib/dia-do-produto.js';
import { AiUnavailableError } from '../apps/api/src/lib/errors.js';
import { descreverCausa } from '../apps/api/src/lib/log-seguro.js';
import type { Logger } from '../apps/api/src/lib/logger.js';
import type { PrismaClient } from '../apps/api/src/lib/prisma.js';
import { createAgentService } from '../apps/api/src/modules/agent/agent.routes.js';
import type { RespostaDaExecucao } from '../apps/api/src/modules/agent/agent.schemas.js';
import { usageSemLimite } from '../apps/api/src/modules/usage/usage.service.js';
import type { LlmProvider } from '../apps/api/src/providers/llm/index.js';
import { lerMaterialFake, USUARIO_DO_EVAL } from './fixtures.js';
import type { ChamadaRegistrada, Eval, NomeDoAgente, Veredito } from './tipos.js';

export interface AmbienteDeEval {
  prisma: PrismaClient;
  /** Apaga os dados e recria os usuários de teste (BancoDeTeste.limpar). */
  limpar: () => Promise<void>;
  llm: LlmProvider;
  config: Config;
}

export interface ResultadoDoCaso {
  nome: string;
  ok: boolean;
  motivo?: string;
  /** Tools chamadas, em ordem, para o relatório. */
  ferramentas: string;
  duracaoMs: number;
  /** Quantas tentativas foram feitas (um eval que falha é repetido uma vez). */
  tentativas: number;
  /** Motivo de cada tentativa que falhou antes da última, para registrar no PR o que falhou e foi corrigido. */
  falhasAnteriores: string[];
}

type Executor = (amb: AmbienteDeEval, mensagem: string, logger: Logger) => Promise<RespostaDaExecucao>;

/**
 * Um executor por agente: roda o MESMO service que a rota usa.
 */
const EXECUTORES: Partial<Record<NomeDoAgente, Executor>> = {
  planejador: (amb, mensagem) =>
    createAgentService(amb.prisma, {
      llm: amb.llm,
      usage: usageSemLimite,
      config: amb.config,
      ferramentasExtras: [lerMaterialFake], // até a ler_material real (MAR-05) entrar
    }).executarPlanejador(USUARIO_DO_EVAL, mensagem),
  // O mesmo service da rota, com as tools reais (sem ferramentas extras): resumos e áudios criados são conferidos no banco.
  conteudos: async (amb, mensagem, logger) => {
    const r = await createAgentService(amb.prisma, {
      llm: amb.llm,
      usage: usageSemLimite,
      config: amb.config,
      logger,
    }).executarConteudos(USUARIO_DO_EVAL, mensagem);
    return { runId: r.runId, status: r.status, mensagem: r.mensagem, iteracoes: r.iteracoes };
  },
};

/**
 * Diagnóstico da falha para o relatório, sem o `cause` cru: passa por `descreverCausa` (só tipo, classe, status e
 * mensagem do provedor, já sem segredos). A falha continua sendo falha; isto só explica o porquê (429, 503, timeout).
 */
function descreverCausaDoErro(erro: Error, config: Config): string {
  if (typeof erro.cause === 'string') return ` (${erro.cause})`;
  if (!(erro instanceof AiUnavailableError) || erro.cause === undefined) return '';
  const c = descreverCausa(erro.cause, [config.GEMINI_API_KEY, config.GROQ_API_KEY]);
  const partes = [
    `tipo=${c.tipo}`,
    `classe=${c.classe}`,
    c.status !== undefined ? `status=${c.status}` : undefined,
    c.statusDoProvedor ? `provedor=${c.statusDoProvedor}` : undefined,
    c.codigo ? `codigo=${c.codigo}` : undefined,
    c.mensagemDoProvedor ? `mensagem=${c.mensagemDoProvedor}` : undefined,
  ].filter(Boolean);
  return ` (causa: ${partes.join(', ')})`;
}

/**
 * Campos da falha de resumo que podem ir ao relatório. Lista fechada: a mensagem do provedor fica de fora, porque é
 * texto livre e pode repetir o que foi enviado (inclusive trechos do material).
 */
const CAMPOS_DA_FALHA_DE_RESUMO = [
  'etapa',
  'tentativa',
  'tipo',
  'classe',
  'status',
  'statusDoProvedor',
  'codigo',
  'campos',
] as const;

/** Logger que só guarda as falhas de resumo (o resto, que pode trazer o erro cru, é descartado). */
function coletorDeFalhas(falhas: string[]): Logger {
  const ignorar = () => undefined;
  const warn = (dados: Record<string, unknown>) => {
    if (dados.evento !== 'resumo_chamada_falhou') return;
    const partes = CAMPOS_DA_FALHA_DE_RESUMO.filter((c) => dados[c] !== undefined).map(
      (c) => `${c}=${String(dados[c])}`,
    );
    falhas.push(partes.join(', '));
  };
  return { debug: ignorar, info: ignorar, error: ignorar, warn } as unknown as Logger;
}

/** Só o nome da tool e o código do erro, nunca a mensagem nem os argumentos. O banco é limpo a cada tentativa. */
async function errosDasFerramentas(prisma: PrismaClient): Promise<string[]> {
  const chamadas = await prisma.toolCall.findMany({ orderBy: [{ iteracao: 'asc' }, { criadoEm: 'asc' }] });
  return chamadas.flatMap((c) => {
    if (c.erro === null) return [];
    const { code } = c.erro as { code?: unknown };
    return [`${c.tool}=${typeof code === 'string' ? code : 'SEM_CODIGO'}`];
  });
}

/** Roda uma vez e, se reprovar, acrescenta ao motivo os erros de ferramenta e as falhas de resumo da tentativa. */
async function umaTentativa(caso: Eval, amb: AmbienteDeEval): Promise<{ veredito: Veredito; ferramentas: string }> {
  const falhasDeResumo: string[] = [];
  const tentativa = await executarEVerificar(caso, amb, coletorDeFalhas(falhasDeResumo));
  if (tentativa.veredito.ok) return tentativa;

  // O diagnóstico nunca troca o motivo original: se o banco falhar aqui, o relatório sai sem ele.
  const erros = await errosDasFerramentas(amb.prisma).catch(() => []);
  const extras = [
    erros.length > 0 ? ` [erros de ferramenta: ${erros.join('; ')}]` : '',
    falhasDeResumo.length > 0 ? ` [falhas de resumo: ${falhasDeResumo.join('; ')}]` : '',
  ].join('');
  return { ...tentativa, veredito: { ok: false, motivo: tentativa.veredito.motivo + extras } };
}

/** Roda uma vez: banco limpo, dados semeados, execução e verificação. Nunca lança: erro vira reprovação com motivo. */
async function executarEVerificar(
  caso: Eval,
  amb: AmbienteDeEval,
  logger: Logger,
): Promise<{ veredito: Veredito; ferramentas: string }> {
  const dia = (n: number) => diaDoProduto(new Date(Date.now() + n * 86_400_000));
  let ferramentas = '(não executou)';
  try {
    const executor = EXECUTORES[caso.agente];
    if (!executor)
      return { veredito: { ok: false, motivo: `ainda não há executor para o agente ${caso.agente}` }, ferramentas };
    await amb.limpar();
    await caso.preparar?.(amb.prisma, dia);

    const resposta = await executor(amb, caso.mensagem(dia), logger);
    const registradas = await amb.prisma.toolCall.findMany({
      where: { runId: resposta.runId },
      orderBy: [{ iteracao: 'asc' }, { criadoEm: 'asc' }],
    });
    const chamadas: ChamadaRegistrada[] = registradas.map((c) => ({
      tool: c.tool,
      iteracao: c.iteracao,
      argumentos: (c.argumentos ?? {}) as Record<string, unknown>,
      resultado: c.resultado,
      erro: c.erro,
    }));
    ferramentas = chamadas.map((c) => c.tool).join(' > ') || '(nenhuma tool)';

    const veredito = await caso.verificar({
      resposta,
      chamadas,
      prisma: amb.prisma,
      hoje: dia(0),
      maxMinutosPorDia: Math.round(amb.config.PLANNER_MAX_HOURS_PER_DAY * 60),
    });
    return { veredito, ferramentas };
  } catch (erro) {
    const causa = erro instanceof Error ? descreverCausaDoErro(erro, amb.config) : '';
    const motivo = erro instanceof Error ? `${erro.name}: ${erro.message}${causa}` : String(erro);
    return { veredito: { ok: false, motivo: `erro durante a execução: ${motivo}` }, ferramentas };
  }
}

/** Um eval que falha é repetido uma vez (o modelo varia); falhando de novo, reprova (docs/agentes/evals.md). */
export async function executarCaso(caso: Eval, amb: AmbienteDeEval, tentativasMax = 2): Promise<ResultadoDoCaso> {
  const inicio = performance.now();
  let ultimo: Awaited<ReturnType<typeof umaTentativa>> | undefined;
  let tentativas = 0;
  const falhasAnteriores: string[] = [];
  while (tentativas < tentativasMax) {
    tentativas += 1;
    ultimo = await umaTentativa(caso, amb);
    if (ultimo.veredito.ok) break;
    if (tentativas < tentativasMax) falhasAnteriores.push(`${ultimo.veredito.motivo} [tools: ${ultimo.ferramentas}]`);
  }
  const { veredito, ferramentas } = ultimo!;
  return {
    nome: caso.nome,
    ok: veredito.ok,
    ...(veredito.ok ? {} : { motivo: veredito.motivo }),
    ferramentas,
    duracaoMs: Math.round(performance.now() - inicio),
    tentativas,
    falhasAnteriores,
  };
}

export { loadConfig };
