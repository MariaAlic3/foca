import type { Page } from '@playwright/test';
import { LIMITE_DO_PLANEJADOR, URL_WEB } from '../support/ambiente';
import { expect, loginAs, test } from '../support/fixtures';

/**
 * e2e do Planejador com a pilha real (web + API + Postgres) e AI_PROVIDER=fake. A API usa o roteiro padrão do fake
 * (apps/api/src/providers/llm/fake-roteiro.ts), então as respostas são fixas e não gastam cota. Cobre a tela da HOM-08
 * contra as rotas da HOM-06 e HOM-07. Os evals (docs/agentes/evals.md) são quem testa o modelo de verdade.
 */
const cabecalhos = { Origin: URL_WEB };
const PLANEJAR = '/api/v1/agent/planejador/runs';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

interface TarefaDaApi {
  id: string;
  titulo: string;
  dataPlanejada: string | null;
}

async function criarTarefaPelaApi(page: Page, titulo: string, diasAteAData = 5): Promise<TarefaDaApi> {
  const resposta = await page.request.post('/api/v1/tasks', {
    headers: cabecalhos,
    data: { titulo, prazo: dia(10), dataPlanejada: dia(diasAteAData), duracaoEstimadaMin: 45 },
  });
  expect(resposta.ok(), `criar a tarefa "${titulo}" (status ${String(resposta.status())})`).toBe(true);
  return (await resposta.json()) as TarefaDaApi;
}

async function tarefasDaApi(page: Page): Promise<TarefaDaApi[]> {
  return (await (await page.request.get('/api/v1/tasks')).json()) as TarefaDaApi[];
}

async function abrirPlanejar(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Planejar' }).click();
  await expect(page.getByRole('heading', { name: 'Planejar', level: 1 })).toBeVisible();
}

async function pedir(page: Page, mensagem: string) {
  await page.getByRole('textbox', { name: 'Mensagem para o Planejador' }).fill(mensagem);
  await page.getByRole('button', { name: 'Enviar' }).click();
}

const cartao = (page: Page) => page.getByRole('region', { name: 'Proposta de plano' });

test.describe('Planejador com a API real e o provedor fake', () => {
  test.beforeEach(async ({ logar }) => {
    await logar();
  });

  test('AGE-04: pedir um plano mostra a proposta e confirmar cria e reagenda as tarefas', async ({ page }) => {
    const original = await criarTarefaPelaApi(page, 'Capítulo 3');
    await abrirPlanejar(page);

    await pedir(page, 'Monte um plano para a prova de sexta');

    // Antes de confirmar, nada mudou nas tarefas (a proposta só fica guardada).
    await expect(cartao(page)).toBeVisible();
    await expect(cartao(page).getByText(/^Criar: Revisar para a prova/)).toBeVisible();
    await expect(cartao(page).getByText(/^Reagendar: Capítulo 3/)).toBeVisible();
    await expect(page.getByText(/Consultou: suas tarefas, a proposta de plano\./)).toBeVisible();
    expect(await tarefasDaApi(page)).toEqual([expect.objectContaining({ id: original.id })]);

    await cartao(page).getByRole('button', { name: 'Confirmar' }).click();

    await expect(cartao(page).getByText('Plano aplicado: 1 tarefa criada e 1 tarefa reagendada.')).toBeVisible();
    const depois = await tarefasDaApi(page);
    expect(depois).toHaveLength(2);
    expect(depois.map((t) => t.titulo).sort()).toEqual(['Capítulo 3', 'Revisar para a prova']);
    expect(depois.find((t) => t.id === original.id)?.dataPlanejada).not.toBe(original.dataPlanejada);

    // A aba Tarefas mostra a tarefa nova sem recarregar a página (a lista foi atualizada).
    await page.getByRole('button', { name: 'Tarefas' }).click();
    await expect(page.getByRole('heading', { name: 'Revisar para a prova' })).toBeVisible();
  });

  test('AGE-04: rejeitar a proposta não muda nenhuma tarefa', async ({ page }) => {
    const original = await criarTarefaPelaApi(page, 'Capítulo 3');
    await abrirPlanejar(page);
    await pedir(page, 'Monte um plano para a prova de sexta');

    await cartao(page).getByRole('button', { name: 'Rejeitar' }).click();

    await expect(cartao(page).getByText('Proposta rejeitada. Nada foi alterado.')).toBeVisible();
    await expect(cartao(page).getByRole('button', { name: 'Confirmar' })).toHaveCount(0);
    expect(await tarefasDaApi(page)).toEqual([original]);
  });

  test('AGE-01: pergunta de consulta responde com as tarefas e sem cartão de proposta', async ({ page }) => {
    await criarTarefaPelaApi(page, 'Capítulo 3');
    await abrirPlanejar(page);

    await pedir(page, 'O que tenho para estudar esta semana?');

    await expect(page.getByText('Você tem 1 tarefa para estudar.')).toBeVisible();
    await expect(page.getByText('Consultou: suas tarefas.')).toBeVisible();
    await expect(cartao(page)).toHaveCount(0);
  });

  test('AGE-06: pedido fora dos estudos é recusado, sem proposta e sem tarefas novas', async ({ page }) => {
    await abrirPlanejar(page);

    await pedir(page, 'Me conta uma piada');

    await expect(page.getByText(/Só posso ajudar com a organização dos seus estudos/)).toBeVisible();
    await expect(cartao(page)).toHaveCount(0);
    expect(await tarefasDaApi(page)).toEqual([]);
  });

  test('AGE-13: passou do limite diário de execuções, a tela mostra a mensagem da API', async ({ page }) => {
    // A API dos e2e usa PLANNER_DAILY_LIMIT baixo (e2e/playwright.config.ts); pela API é rápido e não gasta cota.
    for (let i = 0; i < LIMITE_DO_PLANEJADOR; i++) {
      const resposta = await page.request.post(PLANEJAR, {
        headers: cabecalhos,
        data: { mensagem: 'O que tenho para estudar?' },
      });
      expect(resposta.status(), `execução ${String(i + 1)}`).toBe(200);
    }
    await abrirPlanejar(page);

    await pedir(page, 'O que tenho para estudar?');

    await expect(page.getByRole('alert').filter({ hasText: /limite diário/i })).toBeVisible();
    await expect(cartao(page)).toHaveCount(0);
  });

  test('AGE-12: outra pessoa não confirma nem rejeita a proposta (404) e a proposta continua pendente', async ({
    page,
    browser,
  }) => {
    await criarTarefaPelaApi(page, 'Capítulo 3');
    const execucao = await page.request.post(PLANEJAR, {
      headers: cabecalhos,
      data: { mensagem: 'Monte um plano para a prova' },
    });
    const { proposta } = (await execucao.json()) as { proposta: { id: string } };

    const contexto = await browser.newContext({ baseURL: URL_WEB });
    try {
      const intrusa = await contexto.newPage();
      await loginAs(intrusa);
      for (const acao of ['confirm', 'reject']) {
        const r = await intrusa.request.post(`/api/v1/agent/proposals/${proposta.id}/${acao}`, { headers: cabecalhos });
        expect(r.status(), acao).toBe(404);
      }
    } finally {
      await contexto.close();
    }

    const dona = await page.request.get(`/api/v1/agent/proposals/${proposta.id}`);
    expect(await dona.json()).toMatchObject({ id: proposta.id, status: 'pendente' });
    expect(await tarefasDaApi(page)).toHaveLength(1);
  });
});
