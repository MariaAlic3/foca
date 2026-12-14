import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { diaDoProduto } from '../../lib/dia-do-produto.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como } from '../../test/helpers.js';
import { FakeLlmProvider, step } from './fake.js';
import { TEXTO_DE_RECUSA, roteiroDoFake } from './fake-roteiro.js';

/**
 * O roteiro padrão do fake deixa a API responder ao Planejador sem fila de respostas (AI_PROVIDER=fake nos e2e da pilha
 * real). Aqui ele passa pela rota de verdade, com banco em memória, e o loop executa as tools de verdade.
 */
const PLANEJAR = '/api/v1/agent/planejador/runs';

let banco: BancoDeTeste;
let app: ReturnType<typeof buildTestApp>['app'];
let llm: FakeLlmProvider;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
  llm = new FakeLlmProvider([], 'fake', (chamada) => roteiroDoFake(chamada));
  app = buildTestApp({}, banco.prisma, { llm }).app;
});

afterAll(async () => {
  await banco.fechar();
});

const dia = (n: number) => diaDoProduto(new Date(Date.now() + n * 86_400_000));
const planejar = (mensagem: string, userId = 'u1') => como(app, userId).post(PLANEJAR).send({ mensagem });
const tools = () => llm.calls.map((c) => c.kind);
const criarTarefa = (userId: string, dados: Record<string, unknown> = {}) =>
  banco.prisma.task.create({ data: { userId, titulo: 'Capítulo 3', ...dados } as never, select: { id: true } });

describe('roteiro padrão do fake (AI_PROVIDER=fake)', () => {
  it('AGE-01: pergunta de consulta lista as tarefas e responde sem criar proposta', async () => {
    await criarTarefa('u1');

    const res = await planejar('O que tenho para estudar esta semana?');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'completed', mensagem: 'Você tem 1 tarefa para estudar.', iteracoes: 2 });
    expect(res.body.proposta).toBeUndefined();
    expect(await banco.prisma.planProposal.count()).toBe(0);
  });

  it('AGE-03: pedido de plano propõe uma tarefa nova e o reagendamento da primeira tarefa aberta, sem mudar nada', async () => {
    const aberta = await criarTarefa('u1', { dataPlanejada: new Date(`${dia(5)}T15:00:00Z`) });
    await criarTarefa('u1', { titulo: 'Já feita', status: 'concluida' });

    const res = await planejar('Monte um plano para a prova de sexta');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('awaiting_confirmation');
    expect(res.body.proposta.itens).toEqual([
      expect.objectContaining({ acao: 'criar', titulo: 'Revisar para a prova', dataPlanejada: dia(1), duracaoMin: 60 }),
      expect.objectContaining({ acao: 'reagendar', tarefaId: aberta.id, dataPlanejada: dia(2) }),
    ]);
    // AGE-04: propor não altera tarefa nenhuma.
    expect(await banco.prisma.task.count()).toBe(2);
  });

  it('AGE-03: sem tarefas abertas, o plano só cria a tarefa nova', async () => {
    const res = await planejar('Monte um plano para a prova de sexta');

    expect(res.body.proposta.itens).toEqual([expect.objectContaining({ acao: 'criar' })]);
  });

  it('AGE-06: pedido fora dos estudos é recusado, sem tools e sem proposta', async () => {
    const res = await planejar('Me conta uma piada');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'completed', mensagem: TEXTO_DE_RECUSA, iteracoes: 1 });
    expect(res.body.proposta).toBeUndefined();
  });

  it('AGE-10: pergunta sobre rendimento consulta o foco e responde sem proposta', async () => {
    const res = await planejar('Como estou indo nos estudos?');

    expect(res.body).toMatchObject({ status: 'completed', iteracoes: 2 });
    expect(res.body.mensagem).toContain('sessões de foco');
    expect(res.body.proposta).toBeUndefined();
  });

  it('AGE-12: o plano usa só as tarefas da própria pessoa', async () => {
    const dela = await criarTarefa('u1');
    await criarTarefa('u2', { titulo: 'De outra pessoa' });

    const res = await planejar('Monte um plano para a prova', 'u1');

    expect(res.body.proposta.itens).toContainEqual(expect.objectContaining({ tarefaId: dela.id }));
    expect(JSON.stringify(res.body.proposta)).not.toContain('De outra pessoa');
  });

  it('AGE-08: a fila do teste tem prioridade; o roteiro só entra quando a fila acaba', async () => {
    llm.enqueue(step.text('Resposta da fila.'));

    const res = await planejar('Monte um plano para a prova');

    expect(res.body).toMatchObject({ status: 'completed', mensagem: 'Resposta da fila.', iteracoes: 1 });
    expect(tools()).toEqual(['generate']);
  });

  it('AGE-11: outros agentes (sem propor_plano) recebem uma resposta de texto fixa, e resumos exigem fila', () => {
    const outro = roteiroDoFake({
      kind: 'generate',
      params: {
        messages: [{ role: 'user', content: 'resuma' }],
        tools: [{ name: 'listar_materiais', description: '', parameters: {} }],
      },
    });
    expect(outro).toMatchObject({ type: 'text' });

    const estruturada = roteiroDoFake({
      kind: 'generateStructured',
      params: { messages: [], schema: undefined as never },
    });
    expect(estruturada).toBeUndefined();
  });
});
