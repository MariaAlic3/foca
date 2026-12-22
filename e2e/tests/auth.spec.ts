import { expect, test } from '../support/fixtures';

test('TAR-01: cadastro abre a lista de tarefas', async ({ page, usuario }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByLabel('E-mail').fill(usuario.email);
  await page.getByLabel('Senha', { exact: true }).fill(usuario.senha);
  await page.getByRole('button', { name: 'Criar conta' }).click();

  await expect(page.getByRole('heading', { name: 'Tarefas', level: 1 })).toBeVisible();
});

test('E2E-02: loginAs deixa a pessoa logada, e a sessão sobrevive a recarregar a página', async ({ page, logar }) => {
  await logar();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tarefas', level: 1 })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tarefas', level: 1 })).toBeVisible();
});

test('E2E-02: loginAs entra com uma conta que já existe (sair e voltar)', async ({ page, logar }) => {
  const conta = await logar();
  await page.goto('/');
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();

  await logar(conta);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Tarefas', level: 1 })).toBeVisible();
});
