import { expect, test, type Page } from '@playwright/test';
import { criarContaEEntrar } from './apoio';

/** Grava materiais no mock da pessoa logada e recarrega; a sessão do mock continua no localStorage. */
async function semearMateriais(page: Page, titulos: string[]) {
  await page.evaluate((lista) => {
    const email = localStorage.getItem('foca-mock-sessao') ?? '';
    const contas = JSON.parse(localStorage.getItem('foca-mock-contas') ?? '{}') as Record<string, { id: string }>;
    const id = contas[email]?.id ?? '';
    const materiais = lista.map((titulo, i) => ({
      id: `material-e2e-${String(i)}`,
      tipo: 'texto',
      titulo,
      subjectId: null,
      criadoEm: `2026-12-1${String(i)}T15:00:00.000Z`,
    }));
    localStorage.setItem(`foca-mock-materiais:${id}`, JSON.stringify({ materiais, resumos: [] }));
  }, titulos);
  await page.reload();
}

async function abrirMateriais(page: Page) {
  await page.getByRole('button', { name: 'Materiais' }).click();
  await expect(page.getByRole('heading', { name: 'Materiais', level: 1 })).toBeVisible();
}

test.describe('botão Resumir', () => {
  test('RSF-05, RSF-06 e RSF-07: resumir, resumir de novo e ver o último resumo depois de recarregar', async ({
    page,
  }) => {
    await criarContaEEntrar(page);
    await abrirMateriais(page);

    await expect(page.getByRole('heading', { name: 'Normalização em bancos de dados' })).toBeVisible();
    await page.getByRole('radio', { name: 'Curto' }).first().check();
    await page.getByRole('button', { name: 'Resumir Normalização em bancos de dados' }).click();

    await expect(
      page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 }),
    ).toBeVisible();
    await expect(page.getByText('Pontos-chave')).toBeVisible();
    await expect(page.getByText('Perguntas de revisão')).toBeVisible();

    await page.getByRole('button', { name: 'Resumir de novo Normalização em bancos de dados' }).click();
    await expect(
      page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 }),
    ).toBeVisible();

    // Recarrega: o último resumo é oferecido, e o conteúdo só vem ao apertar "Ver resumo".
    await page.reload();
    await abrirMateriais(page);
    await expect(page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 })).toHaveCount(
      0,
    );
    await page.getByRole('button', { name: 'Ver resumo de Normalização em bancos de dados' }).click();
    await expect(
      page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 }),
    ).toBeVisible();
  });

  test('RSF-08: limite diário e excesso de requisições mostram a mensagem da API', async ({ page }) => {
    await criarContaEEntrar(page);
    await semearMateriais(page, ['Aula no limite diário', 'Aula com muitas requisições']);
    await abrirMateriais(page);

    await page.getByRole('button', { name: 'Resumir Aula no limite diário' }).click();
    await expect(page.getByRole('alert')).toContainText('Você atingiu o limite diário de resumos.');

    await page.getByRole('button', { name: 'Resumir Aula com muitas requisições' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Muitas requisições.' })).toBeVisible();
  });

  test('RSF-09: IA fora do ar mostra a mensagem da API e mantém o botão ativo', async ({ page }) => {
    await criarContaEEntrar(page);
    await semearMateriais(page, ['Aula com IA fora do ar']);
    await abrirMateriais(page);

    await page.getByRole('button', { name: 'Resumir Aula com IA fora do ar' }).click();
    await expect(page.getByRole('alert')).toContainText('A IA está indisponível no momento.');
    await expect(page.getByRole('button', { name: 'Resumir Aula com IA fora do ar' })).toBeEnabled();
  });

  test('RSF-03: sem materiais, mostra a frase curta e nenhum botão Resumir', async ({ page }) => {
    await criarContaEEntrar(page);
    await semearMateriais(page, []);
    await abrirMateriais(page);

    await expect(page.getByText('Você ainda não tem materiais.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Resumir/ })).toHaveCount(0);
  });
});

test.describe('envio de materiais', () => {
  test('MAT-09, MAT-01, MAT-04, MAT-02 e MMT-05: aviso antes do primeiro envio, texto, áudio, PDF e excluir', async ({
    page,
  }) => {
    await criarContaEEntrar(page);
    await abrirMateriais(page);

    // MAT-09: antes de confirmar, só o aviso (com Google e Groq) aparece, sem formulário de envio.
    const aviso = page.getByRole('region', { name: 'Antes de enviar seu material' });
    await expect(aviso).toContainText('IA do Google (Gemini)');
    await expect(aviso).toContainText('Groq');
    await expect(page.getByRole('button', { name: 'Salvar texto' })).toHaveCount(0);
    await aviso.getByRole('button', { name: 'Entendi, quero enviar' }).click();
    await expect(aviso).toHaveCount(0);

    // Depois de confirmar, o aviso não volta ao recarregar.
    await page.reload();
    await abrirMateriais(page);
    await expect(page.getByRole('button', { name: 'Salvar texto' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Antes de enviar seu material' })).toHaveCount(0);

    // MAT-01
    await page.getByLabel('Título do texto').fill('Resumo de sistemas operacionais');
    await page.getByLabel('Texto do material').fill('Processos, threads e escalonamento.');
    await page.getByRole('button', { name: 'Salvar texto' }).click();
    await expect(page.getByText('Material salvo.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Resumo de sistemas operacionais' })).toBeVisible();

    // MAT-04
    await page.getByLabel('Arquivo de áudio').setInputFiles({
      name: 'aula-de-redes.mp3',
      mimeType: 'audio/mpeg',
      buffer: Buffer.from('audio'),
    });
    await page.getByRole('button', { name: 'Enviar áudio' }).click();
    await expect(page.getByText('Áudio transcrito e salvo como material.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'aula-de-redes' })).toBeVisible();

    // MAT-02
    await page.getByLabel('Arquivo PDF').setInputFiles({
      name: 'apostila.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
    });
    await page.getByLabel('Título (opcional)').last().fill('Apostila de banco de dados');
    await page.getByRole('button', { name: 'Enviar PDF' }).click();
    await expect(page.getByText('PDF lido e salvo como material.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Apostila de banco de dados' })).toBeVisible();

    // MMT-05
    await page.getByRole('button', { name: 'Excluir Resumo de sistemas operacionais' }).click();
    await page.getByRole('button', { name: 'Sim, excluir Resumo de sistemas operacionais' }).click();
    await expect(page.getByRole('heading', { name: 'Resumo de sistemas operacionais' })).toHaveCount(0);
  });
});

test.describe('gravação de áudio', () => {
  test('MGR-01, MGR-04, MGR-05 e MGR-06: gravar, ouvir, descartar e enviar a gravação', async ({ page }) => {
    await criarContaEEntrar(page);
    await abrirMateriais(page);
    await page.getByRole('button', { name: 'Entendi, quero enviar' }).click();

    // MGR-01: o gravador só pede o microfone ao tocar em Gravar.
    await page.getByRole('button', { name: 'Gravar' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Gravando' })).toBeVisible();
    await page.waitForTimeout(1500);

    // MGR-04: depois de parar, dá para ouvir antes de enviar.
    await page.getByRole('button', { name: 'Parar' }).click();
    await expect(page.getByLabel('Ouvir a gravação')).toBeVisible();

    // MGR-06: descartar pede confirmação e volta ao início, sem enviar nada.
    await page.getByRole('button', { name: 'Descartar' }).click();
    await page.getByRole('button', { name: 'Sim, descartar' }).click();
    await expect(page.getByRole('button', { name: 'Gravar' })).toBeVisible();

    // MGR-05: grava de novo e envia com título.
    await page.getByRole('button', { name: 'Gravar' }).click();
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Parar' }).click();
    await page.getByLabel('Título da gravação (opcional)').fill('Aula gravada');
    await page.getByRole('button', { name: 'Enviar gravação' }).click();
    await expect(page.getByText('Áudio transcrito e salvo como material.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aula gravada' })).toBeVisible();
    await expect(page.getByLabel('Ouvir a gravação')).toHaveCount(0);
  });
});
