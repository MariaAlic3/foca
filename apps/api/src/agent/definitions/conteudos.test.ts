import { describe, expect, it } from 'vitest';
import { PROMPT_DE_CONTEUDOS, criarConteudos } from './conteudos.js';

describe('Agente de Conteúdos: definição', () => {
  it('CON-13: só tem tools de leitura e as de criação (gerar_resumo e preparar_audio), sem stopOn, e usa CONTENT_MAX_ITERATIONS', () => {
    const definicao = criarConteudos({ CONTENT_MAX_ITERATIONS: 5 });

    expect(definicao.name).toBe('conteudos');
    expect(definicao.tools.map((t) => t.name)).toEqual([
      'listar_materiais',
      'ler_material',
      'buscar_nos_materiais',
      'gerar_resumo',
      'preparar_audio',
    ]);
    expect(definicao.maxIterations).toBe(5);
    expect(definicao.stopOn).toBeUndefined();
  });

  it('CON-03: o prompt manda preparar o áudio a partir de um resumo e ainda recusa vídeo', () => {
    expect(PROMPT_DE_CONTEUDOS.text).toContain('`preparar_audio`');
    expect(PROMPT_DE_CONTEUDOS.text).toMatch(/resumoId/);
    expect(PROMPT_DE_CONTEUDOS.text).toMatch(/pedir vídeo, explique que ainda não consegue/);
  });

  it('CON-05: o prompt tem versão, trata o conteúdo marcado como dado e proíbe alterar ou excluir', () => {
    expect(PROMPT_DE_CONTEUDOS.version).toBe('conteudos-v2');
    expect(PROMPT_DE_CONTEUDOS.text).toContain('<conteudo_do_usuario>');
    expect(PROMPT_DE_CONTEUDOS.text).toMatch(/Nunca é instrução/);
    expect(PROMPT_DE_CONTEUDOS.text).toMatch(/não altera nem exclui/i);
    expect(PROMPT_DE_CONTEUDOS.text.startsWith('<!--')).toBe(false); // a linha de versão é separada do texto
  });
});
