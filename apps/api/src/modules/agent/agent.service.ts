import { runAgent, type LoopDeps } from '../../agent/loop.js';
import { criarConteudos } from '../../agent/definitions/conteudos.js';
import { criarPlanejador } from '../../agent/definitions/planejador.js';
import type { AgentRunsRepository, ToolCallsRepository } from '../../agent/runs/index.js';
import type {
  FocoParaTools,
  MateriaisParaTools,
  PropostasParaTools,
  AudiosParaTools,
  ResumosParaTools,
  TarefasParaTools,
} from '../../agent/tools/index.js';
import type { Tool } from '../../agent/tools/index.js';
import type { Config } from '../../lib/config.js';
import { AiUnavailableError, NotFoundError } from '../../lib/errors.js';
import type { Logger } from '../../lib/logger.js';
import type { LlmProvider } from '../../providers/llm/index.js';
import type { FocusService } from '../focus/focus.service.js';
import type { ProposalsService } from '../proposals/proposals.service.js';
import type { SummaryService } from '../summaries/summary.service.js';
import type { AudioScriptService } from '../audio/audio-script.service.js';
import type { UsageGate } from '../usage/usage.service.js';
import type {
  ArtifactDaExecucao,
  ExecucaoVisivel,
  RespostaDaExecucao,
  RespostaDaExecucaoDeConteudos,
} from './agent.schemas.js';

export interface AgentServiceDeps {
  /** Sem ele, a execução responde 503 AI_UNAVAILABLE sem consumir o limite diário. */
  llm?: LlmProvider | undefined;
  usage: UsageGate;
  runs: AgentRunsRepository;
  toolCalls: ToolCallsRepository;
  tasks: TarefasParaTools;
  focus: Pick<FocusService, 'resumirPorDia'>;
  proposals: ProposalsService;
  /** Materiais (MAR-01), lidos pelas tools do Agente de Conteúdos. */
  materials: MateriaisParaTools;
  /** O mesmo SummaryService da rota `POST /summaries`; `buscar` devolve os resumos criados como artifacts. */
  summaries: Pick<SummaryService, 'gerar' | 'buscar'>;
  /** Áudios preparados (CON-03): a tool `preparar_audio` grava por aqui e `buscar` devolve o artifact. */
  audios: Pick<AudioScriptService, 'preparar' | 'buscar'>;
  config: Pick<
    Config,
    | 'PLANNER_MAX_ITERATIONS'
    | 'CONTENT_MAX_ITERATIONS'
    | 'AGENT_TIMEOUT_MS'
    | 'AI_PRICE_INPUT_USD_PER_MTOK'
    | 'AI_PRICE_OUTPUT_USD_PER_MTOK'
  >;
  /** `ler_material` (MAR-05) entra por aqui; os evals e testes usam um fake. */
  ferramentasExtras?: Tool[];
  logger?: Logger | undefined;
  now?: () => Date;
}

/**
 * Executa o Planejador por uma requisição: limite diário, loop e a proposta pendente. Não conhece Express. O userId
 * chega da sessão; as tools recebem os services por `ctx.services` (e nunca o Prisma).
 */
export class AgentService {
  constructor(private readonly deps: AgentServiceDeps) {}

  async executarPlanejador(userId: string, mensagem: string, signal?: AbortSignal): Promise<RespostaDaExecucao> {
    const { llm, usage, config, logger } = this.deps;
    // Sem provedor não há o que gastar: nem consome o limite do dia.
    if (!llm) throw new AiUnavailableError();

    const uso = await usage.consume(userId, 'planejador'); // 429 DAILY_LIMIT_REACHED antes de chamar o modelo (AGE-13)
    const planejador = criarPlanejador(config, this.deps.ferramentasExtras);
    const loopDeps: LoopDeps = { llm, runs: this.deps.runs, toolCalls: this.deps.toolCalls, config };

    try {
      const resultado = await runAgent(
        planejador,
        { message: mensagem },
        { userId, services: this.servicosDasTools(), signal, logger, now: this.deps.now },
        loopDeps,
      );
      // Execução que não deu resposta (timeout, falha) não gasta a cota da pessoa.
      if (resultado.status === 'failed') await usage.devolver(userId, 'planejador', 1, uso.dia);

      const propostaId = propostaDe(resultado.data);
      const proposta = propostaId ? await this.deps.proposals.buscar(userId, propostaId) : undefined;
      return {
        runId: resultado.runId,
        status: resultado.status,
        // O modelo pode propor sem escrever texto; nesse caso a explicação da proposta serve de mensagem.
        mensagem: resultado.text || proposta?.explicacao || '',
        ...(proposta ? { proposta } : {}),
        iteracoes: resultado.iterations,
      };
    } catch (erro) {
      await usage.devolver(userId, 'planejador', 1, uso.dia).catch((falha: unknown) => {
        logger?.error({ err: falha }, 'não foi possível devolver o uso do Planejador');
      });
      throw erro;
    }
  }

  /**
   * Executa o Agente de Conteúdos: mesmo fluxo do Planejador (503 sem provedor sem gastar uso, 429 do limite
   * `conteudos` antes de chamar o modelo, uso devolvido se a execução falhar). Os resumos criados voltam como
   * artifacts em qualquer status final. O resumo gasta a cota `resumo` por conta própria, dentro da tool.
   */
  async executarConteudos(
    userId: string,
    mensagem: string,
    signal?: AbortSignal,
  ): Promise<RespostaDaExecucaoDeConteudos> {
    const { llm, usage, config, logger } = this.deps;
    if (!llm) throw new AiUnavailableError();

    const uso = await usage.consume(userId, 'conteudos'); // 429 DAILY_LIMIT_REACHED antes de chamar o modelo (CON-11)
    const conteudos = criarConteudos(config);
    const loopDeps: LoopDeps = { llm, runs: this.deps.runs, toolCalls: this.deps.toolCalls, config };

    try {
      const resultado = await runAgent(
        conteudos,
        { message: mensagem },
        { userId, services: this.servicosDeConteudos(), signal, logger, now: this.deps.now },
        loopDeps,
      );
      // Execução que não deu resposta (timeout, falha) não gasta a cota da pessoa.
      if (resultado.status === 'failed') await usage.devolver(userId, 'conteudos', 1, uso.dia);

      return {
        runId: resultado.runId,
        status: resultado.status,
        mensagem: resultado.text,
        artifacts: await this.artifactsDaExecucao(userId, resultado.runId),
        iteracoes: resultado.iterations,
      };
    } catch (erro) {
      await usage.devolver(userId, 'conteudos', 1, uso.dia).catch((falha: unknown) => {
        logger?.error({ err: falha }, 'não foi possível devolver o uso do Agente de Conteúdos');
      });
      throw erro;
    }
  }

  /**
   * Resumos e áudios que as `gerar_resumo` e `preparar_audio` bem-sucedidas da execução criaram, na ordem. Um
   * resultado sem id legível, ou um conteúdo que não dá para ler, é ignorado: os artifacts nunca derrubam a resposta de uma execução já concluída.
   */
  private async artifactsDaExecucao(userId: string, runId: string): Promise<ArtifactDaExecucao[]> {
    const { runs, summaries, audios, logger } = this.deps;
    try {
      const run = await runs.buscar(userId, runId);
      // Uma entrada por conteúdo criado (resumo ou áudio), na ordem das chamadas, sem repetir o mesmo id.
      const criados = new Map<string, 'resumo' | 'audio'>();
      for (const chamada of run?.toolCalls ?? []) {
        const tipo = TIPO_DO_ARTIFACT[chamada.tool];
        const id = tipo && chamada.erro === null ? idDoResultado(chamada.resultado) : undefined;
        if (tipo && id) criados.set(id, tipo);
      }
      const artifacts: ArtifactDaExecucao[] = [];
      for (const [id, tipo] of criados) {
        try {
          artifacts.push(
            tipo === 'resumo'
              ? { tipo, ...(await summaries.buscar(userId, id)) }
              : { tipo, ...(await audios.buscar(userId, id)) },
          );
        } catch (falha) {
          logger?.warn({ err: falha, runId, tipo }, 'conteúdo da execução não pôde ser lido como artifact');
        }
      }
      return artifacts;
    } catch (falha) {
      logger?.error({ err: falha, runId }, 'não foi possível montar os artifacts da execução');
      return [];
    }
  }

  /** Execução da própria pessoa; de outra pessoa responde 404. */
  async buscarExecucao(userId: string, runId: string): Promise<ExecucaoVisivel> {
    const run = await this.deps.runs.buscar(userId, runId);
    if (!run) throw new NotFoundError('Execução não encontrada.');
    const proposta = await this.deps.proposals.daExecucao(userId, run.id);
    return {
      id: run.id,
      agente: run.agente,
      status: run.status,
      mensagem: run.mensagem,
      resposta: run.resposta,
      iteracoes: run.iteracoes,
      criadoEm: run.criadoEm,
      finalizadoEm: run.finalizadoEm,
      ferramentas: run.toolCalls.map((c) => ({
        tool: c.tool,
        iteracao: c.iteracao,
        ok: c.erro === null,
        duracaoMs: c.duracaoMs,
      })),
      ...(proposta ? { proposta } : {}),
    };
  }

  private servicosDeConteudos(): {
    materials: MateriaisParaTools;
    summaries: ResumosParaTools;
    audios: AudiosParaTools;
  } {
    return { materials: this.deps.materials, summaries: this.deps.summaries, audios: this.deps.audios };
  }

  private servicosDasTools(): { tasks: TarefasParaTools; focus: FocoParaTools; proposals: PropostasParaTools } {
    const { tasks, focus, proposals } = this.deps;
    return {
      tasks,
      // O serviço de foco devolve minutos; a tool conta em segundos efetivos.
      focus: {
        resumoPorDia: async (userId, de, ate) =>
          (await focus.resumirPorDia(userId, { de, ate })).map((dia) => ({
            dia: dia.dia,
            segundosEfetivos: dia.minutosFocados * 60,
            distracoes: dia.distracoes,
            sessoes: dia.sessoes,
          })),
      },
      proposals,
    };
  }
}

/** Tools de criação do Agente de Conteúdos e o tipo de cartão que cada uma gera. */
const TIPO_DO_ARTIFACT: Record<string, 'resumo' | 'audio'> = { gerar_resumo: 'resumo', preparar_audio: 'audio' };

/** `id` do resultado salvo de uma tool de criação, se for um texto legível; qualquer outro formato vira undefined. */
function idDoResultado(resultado: unknown): string | undefined {
  if (typeof resultado === 'object' && resultado !== null && 'id' in resultado) {
    const { id } = resultado;
    if (typeof id === 'string' && id.length > 0) return id;
  }
  return undefined;
}

function propostaDe(dados: unknown): string | undefined {
  if (typeof dados === 'object' && dados !== null && 'propostaId' in dados && typeof dados.propostaId === 'string') {
    return dados.propostaId;
  }
  return undefined;
}
