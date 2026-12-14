import { readFileSync } from 'node:fs';
import type { Config } from '../../lib/config.js';
import { separarVersao } from '../../modules/summaries/summaries.prompt.js';
import { buscarNosMateriais, gerarResumo, lerMaterial, listarMateriais, prepararAudio } from '../tools/index.js';
import type { AgentDefinition, PromptFile } from '../types.js';

/** Caminho relativo a este arquivo: o build copia src/agent/prompts para dist/agent/prompts. */
const ARQUIVO_DO_PROMPT = new URL('../prompts/conteudos.md', import.meta.url);

/** Lido uma vez, na subida do módulo. A versão (`conteudos-v2`) vai para o log de cada execução. */
export function carregarPromptDeConteudos(): PromptFile {
  const { versao, texto } = separarVersao(readFileSync(ARQUIVO_DO_PROMPT, 'utf8'));
  return { version: versao, text: texto };
}

export const PROMPT_DE_CONTEUDOS: PromptFile = carregarPromptDeConteudos();

/**
 * Definição do Agente de Conteúdos (docs/agentes/conteudos.md). Sem `stopOn`: pode encadear tools (listar, ler e
 * resumir) e só para na resposta final, em três erros de tool seguidos ou em CONTENT_MAX_ITERATIONS.
 * Só tools de leitura e as de criação (`gerar_resumo` e `preparar_audio`, que gravam um registro novo): nenhuma
 * altera ou exclui (CON-13). `gerar_roteiro_video` (CON-04) ainda não existe e entra aqui quando for feita.
 */
export function criarConteudos(config: Pick<Config, 'CONTENT_MAX_ITERATIONS'>): AgentDefinition {
  return {
    name: 'conteudos',
    prompt: PROMPT_DE_CONTEUDOS,
    tools: [listarMateriais, lerMaterial, buscarNosMateriais, gerarResumo, prepararAudio],
    maxIterations: config.CONTENT_MAX_ITERATIONS,
  };
}
