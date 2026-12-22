import type { Page } from '@playwright/test';

/** Cadastra uma conta nova pela tela e espera a aplicação abrir. */
export async function criarContaEEntrar(page: Page, email = 'ana@exemplo.com', senha = 'senha-segura-1') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByRole('heading', { name: 'Tarefas', level: 1 }).waitFor();
}
