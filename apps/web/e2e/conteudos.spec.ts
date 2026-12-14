import { expect, test } from '@playwright/test';
import { criarContaEEntrar } from './apoio';

test.describe('aba Conteúdos', () => {
  test('MAT-01, CON-14, CON-01 e CON-03: enviar um material, resumir, pedir ao agente e ouvir o áudio', async ({
    page,
  }) => {
    await criarContaEEntrar(page);

    // Enviar um material (aba Materiais, com o aviso de privacidade antes do primeiro envio).
    await page.getByRole('button', { name: 'Materiais' }).click();
    await page.getByRole('button', { name: 'Entendi, quero enviar' }).click();
    await page.getByLabel('Título do texto').fill('Aula de sistemas operacionais');
    await page.getByLabel('Texto do material').fill('Processos, threads e escalonamento.');
    await page.getByRole('button', { name: 'Salvar texto' }).click();
    await expect(page.getByText('Material salvo.')).toBeVisible();

    // CON-14: resumir pelo botão da aba Conteúdos; o resumo entra na lista de resumos.
    await page.getByRole('button', { name: 'Conteúdos' }).click();
    await expect(page.getByRole('heading', { name: 'Conteúdos', level: 1 })).toBeVisible();
    await expect(page.getByText('Nenhum resumo ainda.')).toBeVisible();
    await page.getByRole('button', { name: 'Resumir Aula de sistemas operacionais' }).click();
    await expect(page.getByRole('region', { name: 'Resumo: Resumo: Aula de sistemas operacionais' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver resumo Resumo: Aula de sistemas operacionais' })).toBeVisible();

    // CON-01 e CON-03: pedir ao agente um áudio; chegam o cartão de resumo e o de áudio.
    await page
      .getByRole('textbox', { name: 'Mensagem para o agente' })
      .fill('Prepare um áudio do resumo da aula mais recente');
    await page.getByRole('button', { name: 'Enviar' }).click();
    const conversa = page.getByRole('log', { name: 'Conversa com o Agente de Conteúdos' });
    await expect(conversa.getByText('Resumi "Aula de sistemas operacionais" e preparei o áudio.')).toBeVisible();
    const cartaoDeAudio = conversa.getByRole('region', { name: 'Áudio preparado' });
    await expect(cartaoDeAudio).toBeVisible();

    // Ouvir: a voz natural é gerada só ao pedir e toca no player.
    await cartaoDeAudio.getByRole('button', { name: 'Voz natural' }).click();
    await expect(cartaoDeAudio.getByLabel('Voz natural')).toBeVisible();
    await expect(cartaoDeAudio.getByRole('link', { name: 'Baixar' })).toBeVisible();
  });

  test('CON-11 e CON-07: limite diário e IA fora do ar mostram a mensagem da API', async ({ page }) => {
    await criarContaEEntrar(page);
    await page.getByRole('button', { name: 'Conteúdos' }).click();

    await page.getByRole('textbox', { name: 'Mensagem para o agente' }).fill('Resuma no limite');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByRole('alert')).toContainText('Você atingiu o limite diário');

    await page.getByRole('textbox', { name: 'Mensagem para o agente' }).fill('IA fora do ar');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'A IA está indisponível' })).toBeVisible();
  });
});
