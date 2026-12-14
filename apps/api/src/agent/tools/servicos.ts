import type { FiltroDeTarefas, ResultadoDaBusca } from '../../modules/tasks/tasks.schemas.js';
import type { GerarResumoInput } from '../../modules/summaries/summary.service.js';
import type { ResumoSalvo } from '../../modules/summaries/summaries.schemas.js';
import type { MaterialResumo, TrechoEncontrado } from '../../modules/materials/materials.schemas.js';
import type { PropostaCriada, PropostaInput } from '../../modules/proposals/proposals.schemas.js';
import type { AudioPreparado, PrepararAudioInput } from '../../modules/audio/audio.schemas.js';
import type { ToolContext } from './define-tool.js';

/**
 * Portas: o que as tools de leitura esperam dos services. Ficam aqui (e não nos módulos) para a tool depender só
 * do formato de que precisa. Os services reais as cumprem por estrutura (o TasksService já cumpre
 * `TarefasParaTools`), e nos testes entra um fake. O loop monta `ctx.services = { tasks, focus, ... }`.
 */

export interface TarefasParaTools {
  buscar(userId: string, filtro: FiltroDeTarefas, limite: number): Promise<ResultadoDaBusca>;
}

/** Foco de um dia (dia civil em Brasília). Dias sem nenhuma sessão não precisam aparecer. */
export interface FocoDoDia {
  /** YYYY-MM-DD */
  dia: string;
  /** Soma dos segundos efetivos das sessões do dia. */
  segundosEfetivos: number;
  /** Soma das distrações (saídas da aba) das sessões do dia. */
  distracoes: number;
  sessoes: number;
}

/**
 * Contrato que o serviço de foco (GRA-05) precisa cumprir para a tool `consultar_foco`.
 * `de` e `ate` são dias YYYY-MM-DD em Brasília, inclusivos. Só conta sessões do `userId`, agrupadas pelo dia em
 * que começaram, em ordem crescente de dia.
 */
export interface FocoParaTools {
  resumoPorDia(userId: string, de: string, ate: string): Promise<FocoDoDia[]>;
}

/**
 * Contrato que o SummaryService (MAR-06) cumpre para a tool `gerar_resumo`: o mesmo `gerar` da rota.
 * `signal` é o cancelamento do agente (ctx.signal).
 */
export interface ResumosParaTools {
  gerar(userId: string, input: GerarResumoInput, signal?: AbortSignal): Promise<ResumoSalvo>;
}

/** Contrato que o AudioScriptService cumpre para a tool `preparar_audio`: salva o texto a narrar, sem chamar o TTS. */
export interface AudiosParaTools {
  preparar(userId: string, input: PrepararAudioInput): Promise<AudioPreparado>;
}

/** Material como a tool `listar_materiais` o recebe do service (sem o texto, com matéria e tamanho). */
export interface MaterialParaTools extends MaterialResumo {
  materia: string | null;
  caracteres: number;
}

/**
 * Contrato que o MaterialsService (MAR-01) cumpre para as tools de leitura de materiais (MAR-05).
 * `inicio` e `fim` são instantes UTC (`fim` exclusivo). Tudo filtra pelo `userId`; material de outra pessoa é NOT_FOUND.
 */
export interface MateriaisParaTools {
  listarParaAgente(
    userId: string,
    filtro: { inicio?: Date; fim?: Date; tipo?: MaterialResumo['tipo']; materia?: string },
    limite: number,
  ): Promise<{ itens: MaterialParaTools[]; total: number }>;
  lerParte(
    userId: string,
    id: string,
    parte: number,
    tamanhoDaParte: number,
  ): Promise<{ titulo: string; tipo: MaterialResumo['tipo']; parte: number; totalDePartes: number; texto: string }>;
  buscarTrechos(
    userId: string,
    consulta: string,
    materialId: string | undefined,
    limite: number,
  ): Promise<TrechoEncontrado[]>;
}

/** Contrato que o ProposalsService cumpre para a tool `propor_plano`: salva uma proposta pendente, sem alterar tarefas. */
export interface PropostasParaTools {
  criar(userId: string, runId: string, input: PropostaInput): Promise<PropostaCriada>;
}

/**
 * Pega um service do contexto. Service que falta é erro de montagem do agente (não culpa do modelo ou da pessoa):
 * lança Error comum, que o `executeTool` devolve como INTERNAL_ERROR genérico e registra no log com o detalhe.
 */
export function obterServico<T>(ctx: ToolContext, nome: string): T {
  const servico = ctx.services[nome];
  if (!servico) throw new Error(`service "${nome}" não foi configurado no contexto da tool`);
  return servico as T;
}
