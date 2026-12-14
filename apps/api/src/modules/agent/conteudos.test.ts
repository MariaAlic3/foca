import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarConteudos } from '../../agent/definitions/conteudos.js';
import { AgentRunsRepository, ToolCallsRepository } from '../../agent/runs/index.js';
import { loadConfig } from '../../lib/config.js';
import { NotFoundError } from '../../lib/errors.js';
import { FakeLlmProvider, step, type FakeStep } from '../../providers/llm/index.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como, request } from '../../test/helpers.js';
import { createAudioScriptService } from '../audio/audio-script.service.js';
import { FocusRepository } from '../focus/focus.repository.js';
import { FocusService } from '../focus/focus.service.js';
import { MaterialsRepository } from '../materials/materials.repository.js';
import { MaterialsService } from '../materials/materials.service.js';
import { createProposalsService } from '../proposals/proposals.routes.js';
import type { ResumoSalvo } from '../summaries/summaries.schemas.js';
import { TasksRepository } from '../tasks/tasks.repository.js';
import { TasksService } from '../tasks/tasks.service.js';
import { usageSemLimite } from '../usage/usage.service.js';
import { AgentService } from './agent.service.js';

const CONTEUDOS = '/api/v1/agent/conteudos/runs';
const MATERIAIS = '/api/v1/materials/text';

let banco: BancoDeTeste;
let app: ReturnType<typeof buildTestApp>['app'];
let llm: FakeLlmProvider;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
  montar([]);
});

afterAll(async () => {
  await banco.fechar();
});

function montar(passos: FakeStep[], env: Record<string, string> = {}) {
  llm = new FakeLlmProvider(passos);
  app = buildTestApp(env, banco.prisma, { llm }).app;
}

const resumoValido = (titulo = 'Redes de computadores') =>
  step.json({
    titulo,
    resumo: 'Resumo fiel do material.',
    pontosChave: ['ponto 1', 'ponto 2', 'ponto 3'],
    perguntasRevisao: ['pergunta 1?', 'pergunta 2?'],
  });

const conversar = (userId: string, mensagem = 'Resume a aula de redes') =>
  como(app, userId).post(CONTEUDOS).send({ mensagem });
const criarMaterial = async (userId: string, titulo = 'Aula de redes') =>
  (await como(app, userId).post(MATERIAIS).send({ titulo, texto: 'Conteúdo da aula de redes.' })).body.id as string;
const gerarResumo = (materialId: string) =>
  step.toolCalls({ name: 'gerar_resumo', args: { materialId, tamanho: 'curto' } });
const usoDe = async (tipo: string, userId = 'u1') =>
  (await banco.prisma.aiUsage.aggregate({ where: { userId, tipo: tipo as never }, _sum: { quantidade: true } }))._sum
    .quantidade ?? 0;
const chamadasDe = (runId: string) =>
  banco.prisma.toolCall.findMany({ where: { runId }, orderBy: { iteracao: 'asc' } });

describe('Conteúdos: rota', () => {
  it('CON-01: lista, resume e devolve o resumo criado como artifact', async () => {
    const materialId = await criarMaterial('u1');
    montar([step.toolCalls('listar_materiais'), gerarResumo(materialId), resumoValido(), step.text('Resumo salvo.')]);

    const res = await conversar('u1');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'completed', mensagem: 'Resumo salvo.', iteracoes: 3 });
    expect(res.body.artifacts).toHaveLength(1);
    expect(res.body.artifacts[0]).toMatchObject({ tipo: 'resumo', materialId, titulo: 'Redes de computadores' });
    const salvo = await banco.prisma.summary.findUniqueOrThrow({ where: { id: res.body.artifacts[0].id } });
    expect(salvo.userId).toBe('u1');
    expect(await usoDe('conteudos')).toBe(1);
    expect(await usoDe('resumo')).toBe(1); // o resumo gasta a própria cota, não a de conteúdos
    expect(llm.pending).toBe(0);
  });

  it('CON-03: resume e depois prepara o áudio do resumo, devolvendo os dois como artifacts na ordem', async () => {
    const materialId = await criarMaterial('u1');
    // O id do resumo só existe depois de criado: o roteiro (usado quando a fila acaba) lê o id do resultado da tool.
    llm = new FakeLlmProvider([gerarResumo(materialId), resumoValido()], 'fake', (chamada) => {
      const ultima = (chamada.params as { messages: { role: string; name?: string; content: string }[] }).messages.at(
        -1,
      );
      const dados = ultima?.role === 'tool' ? (JSON.parse(ultima.content) as { data?: { id?: string } }) : undefined;
      if (ultima?.name === 'gerar_resumo' && dados?.data?.id) {
        return step.toolCalls({ name: 'preparar_audio', args: { resumoId: dados.data.id, estilo: 'animado' } });
      }
      return step.text('Resumo e áudio prontos.');
    });
    app = buildTestApp({}, banco.prisma, { llm }).app;

    const res = await conversar('u1', 'Resume a aula e me dá um áudio dela');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('completed');
    expect(res.body.artifacts.map((a: { tipo: string }) => a.tipo)).toEqual(['resumo', 'audio']);
    expect(res.body.artifacts[1]).toMatchObject({ tipo: 'audio', origemTipo: 'resumo', estilo: 'animado' });
    expect(res.body.artifacts[1].textoFinal).toContain('Redes de computadores');
    expect(await banco.prisma.audioScript.count()).toBe(1);
    expect(await usoDe('caracteres_tts')).toBe(0); // preparar não gasta voz: só o botão Ouvir gasta
  });

  it('CON-10: pedir áudio de um resumo de outra pessoa dá NOT_FOUND ao modelo e não cria áudio nem artifact', async () => {
    const material = await banco.prisma.material.create({
      data: { userId: 'u2', tipo: 'texto', titulo: 'Dela', textoCompleto: 'x' },
    });
    const dela = await banco.prisma.summary.create({
      data: {
        userId: 'u2',
        materialId: material.id,
        titulo: 'T',
        resumo: 'R',
        pontosChave: ['a', 'b', 'c'],
        perguntasRevisao: ['p', 'q'],
      },
    });
    montar([
      step.toolCalls({ name: 'preparar_audio', args: { resumoId: dela.id } }),
      step.text('Não encontrei esse resumo.'),
    ]);

    const res = await conversar('u1', 'Faz um áudio do resumo');

    expect(res.status).toBe(200);
    expect(res.body.artifacts).toEqual([]);
    const [registro] = await chamadasDe(res.body.runId);
    expect(registro?.erro).toMatchObject({ code: 'NOT_FOUND' });
    expect(await banco.prisma.audioScript.count()).toBe(0);
  });

  it('CON-01: execução sem resumo devolve artifacts vazio', async () => {
    montar([step.text('Você ainda não tem materiais.')]);

    const res = await conversar('u1', 'Quais materiais eu tenho?');

    expect(res.body).toMatchObject({ status: 'completed', artifacts: [] });
  });

  it('CON-07: erro de tool volta ao modelo e a API continua respondendo 200', async () => {
    montar([step.toolCalls({ name: 'listar_materiais', args: { de: 'ontem' } }), step.text('Não consegui consultar.')]);

    const res = await conversar('u1');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'completed', mensagem: 'Não consegui consultar.', artifacts: [] });
    const [chamada] = await chamadasDe(res.body.runId);
    expect(chamada?.erro).not.toBeNull();
  });

  it('CON-08: o modelo que nunca termina para em max_iterations, com mensagem, e os resumos criados voltam', async () => {
    const materialId = await criarMaterial('u1');
    montar(
      [gerarResumo(materialId), resumoValido(), step.toolCalls('listar_materiais'), step.toolCalls('listar_materiais')],
      { CONTENT_MAX_ITERATIONS: '3' },
    );

    const res = await conversar('u1');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('max_iterations');
    expect(res.body.mensagem).toContain('limite de passos');
    expect(res.body.artifacts).toHaveLength(1); // o resumo criado antes de estourar não se perde
    expect((await banco.prisma.agentRun.findUniqueOrThrow({ where: { id: res.body.runId } })).status).toBe(
      'max_iterations',
    );
  });

  it('CON-10: ler, buscar ou resumir material de outra pessoa dá NOT_FOUND ao modelo e nada é criado', async () => {
    const dela = await criarMaterial('u2', 'Segredo');
    const chamadas = [
      { name: 'ler_material', args: { materialId: dela } },
      { name: 'buscar_nos_materiais', args: { consulta: 'aula', materialId: dela } },
      { name: 'gerar_resumo', args: { materialId: dela, tamanho: 'curto' } },
    ];
    for (const chamada of chamadas) {
      montar([step.toolCalls(chamada), step.text('Não achei esse material.')]);

      const res = await conversar('u1');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: 'completed', artifacts: [] });
      const [registro] = await chamadasDe(res.body.runId);
      expect(registro?.tool).toBe(chamada.name);
      expect(registro?.erro).toMatchObject({ code: 'NOT_FOUND' });
    }
    expect(await banco.prisma.summary.count()).toBe(0);
    expect(await usoDe('resumo')).toBe(0);
  });

  it('CON-13: nenhuma tool do agente altera ou exclui dados', () => {
    const nomes = criarConteudos(loadConfig({ NODE_ENV: 'test' })).tools.map((t) => t.name);
    expect(nomes.filter((n) => /apag|exclu|delet|remov|atualiz|edit|alter/.test(n))).toEqual([]);
    expect(nomes).toContain('gerar_resumo'); // só gerar_resumo e preparar_audio criam; as demais só leem
    expect(nomes).toContain('preparar_audio');
  });
});

describe('Conteúdos: limites e falhas', () => {
  it('CON-11: acima do limite diário de conteudos, responde 429 e não chama o modelo', async () => {
    montar([step.text('um'), step.text('dois')], { CONTENT_DAILY_LIMIT: '1' });

    expect((await conversar('u1')).status).toBe(200);
    const segunda = await conversar('u1');

    expect(segunda.status).toBe(429);
    expect(segunda.body.error.code).toBe('DAILY_LIMIT_REACHED');
    expect(llm.pending).toBe(1);
    expect((await conversar('u2')).status).toBe(200); // o limite é por pessoa
  });

  it('CON-11: sem provedor de IA, responde 503 AI_UNAVAILABLE sem consumir o limite', async () => {
    const semIa = buildTestApp({}, banco.prisma).app;

    const res = await como(semIa, 'u1').post(CONTEUDOS).send({ mensagem: 'oi' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect(await banco.prisma.aiUsage.count()).toBe(0);
  });

  it('CON-11: falha do provedor responde 503, a execução fecha como failed e o uso é devolvido', async () => {
    montar([step.error(new Error('quota exceeded: detalhe interno'))]);

    const res = await conversar('u1');

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect(JSON.stringify(res.body)).not.toContain('detalhe interno');
    expect(res.body.artifacts).toBeUndefined(); // limite conhecido: o 503 não carrega artifacts
    const run = await banco.prisma.agentRun.findFirstOrThrow();
    expect(run).toMatchObject({ agente: 'conteudos', status: 'failed' });
    expect(await usoDe('conteudos')).toBe(0);
  });

  it('CON-11: mensagem vazia ou grande demais responde 400; sem sessão, 401', async () => {
    expect((await conversar('u1', '   ')).status).toBe(400);
    expect((await conversar('u1', 'x'.repeat(2001))).status).toBe(400);
    const semSessao = await request(app).post(CONTEUDOS).send({ mensagem: 'oi' });
    expect(semSessao.status).toBe(401);
    expect(llm.calls).toHaveLength(0);
    expect(await banco.prisma.aiUsage.count()).toBe(0);
  });
});

describe('Conteúdos: artifacts que não dá para ler', () => {
  const ID_VAZIO = '';
  const ID_LEGIVEL = '11111111-1111-4111-8111-111111111111';
  const ID_SUMIDO = '22222222-2222-4222-8222-222222222222';
  const MATERIAL = '33333333-3333-4333-8333-333333333333';

  const resumo = (id: string): ResumoSalvo => ({
    id,
    materialId: MATERIAL,
    titulo: 'Resumo',
    resumo: 'Texto.',
    pontosChave: ['a', 'b', 'c'],
    perguntasRevisao: ['x?', 'y?'],
    criadoEm: new Date(),
  });

  it('CON-08: id sem texto legível ou resumo que sumiu são ignorados, sem quebrar a resposta max_iterations', async () => {
    const ids = [ID_VAZIO, ID_LEGIVEL, ID_SUMIDO];
    let chamada = 0;
    llm = new FakeLlmProvider(
      ids.map(() => step.toolCalls({ name: 'gerar_resumo', args: { materialId: MATERIAL, tamanho: 'curto' } })),
    );
    const config = loadConfig({ NODE_ENV: 'test', CONTENT_MAX_ITERATIONS: '3' });
    const servico = new AgentService({
      llm,
      usage: usageSemLimite,
      runs: new AgentRunsRepository(banco.prisma),
      toolCalls: new ToolCallsRepository(banco.prisma),
      tasks: new TasksService(new TasksRepository(banco.prisma)),
      focus: new FocusService(new FocusRepository(banco.prisma)),
      proposals: createProposalsService(banco.prisma, config),
      materials: new MaterialsService(new MaterialsRepository(banco.prisma)),
      summaries: {
        gerar: async () => resumo(ids[chamada++] ?? ID_VAZIO),
        buscar: async (_userId, id) => {
          if (id === ID_SUMIDO) throw new NotFoundError('Resumo não encontrado.');
          return resumo(id);
        },
      },
      audios: createAudioScriptService(banco.prisma),
      config,
    });

    const res = await servico.executarConteudos('u1', 'Resume tudo');

    expect(res.status).toBe('max_iterations');
    expect(res.artifacts.map((a) => a.id)).toEqual([ID_LEGIVEL]);
  });
});
