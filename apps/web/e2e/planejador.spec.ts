import { expect, test } from '@playwright/test';
import { criarContaEEntrar } from './apoio';

test.describe('aba Planejar', () => {
  test('PLA-02, PLA-05 e PLA-06: pedir um plano, ver a proposta e confirmar', async ({ page }) => {
    await criarContaEEntrar(page);
    await page.getByRole('button', { name: 'Planejar' }).click();
    await expect(page.getByRole('heading', { name: 'Planejar', level: 1 })).toBeVisible();

    await page
      .getByRole('textbox', { name: 'Mensagem para o Planejador' })
      .fill('Monte um plano para a prova de sexta');
    await page.getByRole('button', { name: 'Enviar' }).click();

    const cartao = page.getByRole('region', { name: 'Proposta de plano' });
    await expect(cartao).toBeVisible();
    await expect(cartao.getByText(/Criar: Revisar normalização/)).toBeVisible();

    await cartao.getByRole('button', { name: 'Confirmar' }).click();
    await expect(cartao.getByText('Plano aplicado: 1 tarefa criada e 1 tarefa reagendada.')).toBeVisible();
  });

  test('PLA-07 e PLA-10: rejeitar não altera nada e o limite diário mostra a mensagem da API', async ({ page }) => {
    await criarContaEEntrar(page);
    await page.getByRole('button', { name: 'Planejar' }).click();
    const campo = page.getByRole('textbox', { name: 'Mensagem para o Planejador' });

    await campo.fill('Monte um plano');
    await page.getByRole('button', { name: 'Enviar' }).click();
    const cartao = page.getByRole('region', { name: 'Proposta de plano' });
    await cartao.getByRole('button', { name: 'Rejeitar' }).click();
    await expect(cartao.getByText('Proposta rejeitada. Nada foi alterado.')).toBeVisible();

    await campo.fill('Passei do limite');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'limite diário' })).toBeVisible();
  });
});
