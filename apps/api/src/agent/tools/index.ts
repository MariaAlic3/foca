export {
  defineTool,
  executeTool,
  serializarResultado,
  toDeclaration,
  truncarResultado,
  TOOL_RESULT_MAX_CHARS,
  type Tool,
  type ToolContext,
  type ToolResult,
  type ToolServices,
} from './define-tool.js';
export { ABRE_CONTEUDO, FECHA_CONTEUDO, conteudoDoUsuario } from './conteudo-do-usuario.js';

// Cada tool nova é exportada daqui e entra na definição do agente certo (agent/definitions/).
export { listarTarefas, LIMITE_DE_TAREFAS } from './listar-tarefas.js';
export { consultarFoco, MAX_DIAS_DE_FOCO } from './consultar-foco.js';
export { gerarResumo } from './gerar-resumo.js';
export { prepararAudio } from './preparar-audio.js';
export { listarMateriais, LIMITE_DE_MATERIAIS } from './listar-materiais.js';
export { lerMaterial, TAMANHO_DA_PARTE } from './ler-material.js';
export { buscarNosMateriais, LIMITE_DE_TRECHOS } from './buscar-nos-materiais.js';
export { proporPlano } from './propor-plano.js';
export {
  obterServico,
  type AudiosParaTools,
  type FocoDoDia,
  type FocoParaTools,
  type MaterialParaTools,
  type MateriaisParaTools,
  type PropostasParaTools,
  type ResumosParaTools,
  type TarefasParaTools,
} from './servicos.js';
