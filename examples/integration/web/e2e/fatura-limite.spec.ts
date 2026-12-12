import { expect, test } from '@playwright/test';

async function login(page, user: string) {
  await page.goto('/');
  await page.getByLabel('Usuário').fill(user);
  await page.getByLabel('Senha').fill('test-only');
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test('TEST-7 faturista vê o aviso de autorização ao faturar acima do limite', async ({ page }) => {
  await login(page, 'faturista');
  await page.getByRole('link', { name: 'Faturar atendimento' }).click();
  await page.getByLabel('Valor').fill('1500,00');
  await page.getByRole('button', { name: 'Emitir fatura' }).click();
  await expect(page.getByRole('alert')).toContainText('Valor acima do limite: solicite autorização');
});

test('TEST-7 atendente não vê a opção de faturar', async ({ page }) => {
  await login(page, 'atendente');
  await expect(page.getByRole('link', { name: 'Faturar atendimento' })).toHaveCount(0);
});
