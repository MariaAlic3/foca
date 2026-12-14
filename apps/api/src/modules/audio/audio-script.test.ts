import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { executeTool } from '../../agent/tools/index.js';
import { prepararAudio } from '../../agent/tools/preparar-audio.js';
import { NotFoundError, ValidationError } from '../../lib/errors.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { MAX_CARACTERES_DO_AUDIO } from './audio.schemas.js';
import { AudioScriptService, createAudioScriptService, narracaoDoResumo } from './audio-script.service.js';

let banco: BancoDeTeste;
let servico: AudioScriptService;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);
afterAll(async () => {
  await banco.fechar();
});
beforeEach(async () => {
  await banco.limpar();
  servico = createAudioScriptService(banco.prisma);
});

const criarMaterial = (userId: string, textoCompleto = 'Texto curto da aula.') =>
  banco.prisma.material.create({
    data: { userId, tipo: 'texto', titulo: 'Aula', textoCompleto },
    select: { id: true },
  });
const criarResumo = async (userId: string, extra: Record<string, unknown> = {}) => {
  const material = await criarMaterial(userId);
  return banco.prisma.summary.create({
    data: {
      userId,
      materialId: material.id,
      titulo: 'Redes',
      resumo: 'Camadas e protocolos.',
      pontosChave: ['TCP é confiável', 'UDP é rápido', 'IP roteia'],
      perguntasRevisao: ['O que é TCP?', 'O que é UDP?'],
      ...extra,
    },
    select: { id: true },
  });
};
const ctx = (userId: string) => ({ userId, services: { audios: servico } });

describe('AudioScriptService.preparar (CON-03)', () => {
  it('CON-03: texto livre vira um AudioScript calmo, com a contagem de caracteres, sem gerar áudio', async () => {
    const audio = await servico.preparar('u1', { texto: 'Leia isto para mim.' });

    expect(audio).toMatchObject({
      origemTipo: 'texto',
      estilo: 'calmo',
      textoFinal: 'Leia isto para mim.',
      caracteres: 19,
    });
    expect(await banco.prisma.audioScript.count()).toBe(1);
    expect(await banco.prisma.aiUsage.count()).toBe(0); // preparar não gasta cota de voz
  });

  it('CON-03: o resumo vira título, resumo e pontos principais, e guarda o estilo pedido', async () => {
    const resumo = await criarResumo('u1');

    const audio = await servico.preparar('u1', { resumoId: resumo.id, estilo: 'animado' });

    expect(audio).toMatchObject({ origemTipo: 'resumo', estilo: 'animado' });
    expect(audio.textoFinal).toBe(
      'Redes. Camadas e protocolos.\n\nPontos principais:\n- TCP é confiável\n- UDP é rápido\n- IP roteia',
    );
    expect(audio.caracteres).toBe(audio.textoFinal.length);
    const salvo = await banco.prisma.audioScript.findFirstOrThrow();
    expect(salvo.origemId).toBe(resumo.id);
  });

  it('CON-03: o texto do resumo nunca passa do limite, mesmo com muitos pontos-chave', () => {
    const grande = 'a'.repeat(MAX_CARACTERES_DO_AUDIO - 40);

    const texto = narracaoDoResumo({ titulo: 'T', resumo: grande, pontosChave: ['x'.repeat(100), 'y'] });

    expect(texto.length).toBeLessThanOrEqual(MAX_CARACTERES_DO_AUDIO);
    expect(texto).not.toContain('Pontos principais'); // os pontos que não cabem ficam de fora
    expect(
      narracaoDoResumo({ titulo: 'T', resumo: 'a'.repeat(MAX_CARACTERES_DO_AUDIO + 10), pontosChave: [] }).length,
    ).toBe(MAX_CARACTERES_DO_AUDIO);
  });

  it('CON-03: material curto é narrado inteiro; material acima do limite é recusado com orientação', async () => {
    const curto = await criarMaterial('u1', 'Resumo da aula de ontem.');
    const longo = await criarMaterial('u1', 'x'.repeat(MAX_CARACTERES_DO_AUDIO + 1));

    expect(await servico.preparar('u1', { materialId: curto.id })).toMatchObject({
      origemTipo: 'material',
      textoFinal: 'Resumo da aula de ontem.',
    });
    await expect(servico.preparar('u1', { materialId: longo.id })).rejects.toThrow(ValidationError);
    await expect(servico.preparar('u1', { materialId: longo.id })).rejects.toThrow(/resumoId/);
    expect(await banco.prisma.audioScript.count()).toBe(1);
  });

  it('CON-10: resumo, material ou áudio de outra pessoa dá 404 e nada é criado', async () => {
    const resumo = await criarResumo('u2');
    const material = await criarMaterial('u2');
    const audioDela = await banco.prisma.audioScript.create({
      data: { userId: 'u2', origemTipo: 'texto', textoFinal: 'oi', caracteres: 2 },
    });

    await expect(servico.preparar('u1', { resumoId: resumo.id })).rejects.toThrow(NotFoundError);
    await expect(servico.preparar('u1', { materialId: material.id })).rejects.toThrow(NotFoundError);
    await expect(servico.buscar('u1', audioDela.id)).rejects.toThrow(NotFoundError);
    expect(await banco.prisma.audioScript.count()).toBe(1);
  });
});

describe('tool preparar_audio (CON-03)', () => {
  it('CON-03: salva o áudio do usuário da execução e devolve só o id, a origem, o estilo e os caracteres', async () => {
    const resumo = await criarResumo('u1');

    const r = await executeTool([prepararAudio], { name: 'preparar_audio', args: { resumoId: resumo.id } }, ctx('u1'));

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toEqual({
      id: expect.any(String),
      origem: 'resumo',
      estilo: 'calmo',
      caracteres: expect.any(Number),
    });
    const salvo = await banco.prisma.audioScript.findFirstOrThrow();
    expect(salvo.userId).toBe('u1');
  });

  it('CON-03: sem origem, com duas origens ou com texto acima do limite, devolve VALIDATION_ERROR e não cria nada', async () => {
    const casos = [
      {},
      { texto: 'a', resumoId: '00000000-0000-4000-8000-000000000000' },
      { texto: 'a'.repeat(MAX_CARACTERES_DO_AUDIO + 1) },
      { texto: 'oi', estilo: 'furioso' },
    ];
    for (const args of casos) {
      const r = await executeTool([prepararAudio], { name: 'preparar_audio', args }, ctx('u1'));
      expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    }
    expect(await banco.prisma.audioScript.count()).toBe(0);
  });

  it('CON-10: resumo de outra pessoa volta NOT_FOUND ao modelo, e o userId nunca vem dos argumentos', async () => {
    const dela = await criarResumo('u2');

    const r = await executeTool(
      [prepararAudio],
      { name: 'preparar_audio', args: { resumoId: dela.id, userId: 'u2' } },
      ctx('u1'),
    );

    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(await banco.prisma.audioScript.count()).toBe(0);
  });

  it('CON-13: a tool só cria um registro novo, sem apagar nada', () => {
    expect(prepararAudio.name).toBe('preparar_audio');
    expect(prepararAudio.name).not.toMatch(/apag|exclu|delet|remov|atualiz|edit|alter/);
  });
});
