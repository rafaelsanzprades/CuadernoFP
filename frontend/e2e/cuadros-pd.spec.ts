import { test, expect, Page } from '@playwright/test';
import { abrirConDemo } from './helpers';

const programacion = (page: Page) => page.evaluate(() => new Promise<any>((ok) => {
  const p = indexedDB.open('keyval-store');
  p.onsuccess = () => {
    const q = p.result.transaction('keyval').objectStore('keyval').get('cdd-store-cache-v3');
    q.onsuccess = () => ok(JSON.parse(q.result).state.moduleData);
  };
}));

test('seguimiento, convivencia y anexos se guardan con la programación', async ({ page }) => {
  await abrirConDemo(page, '/instrumentos?tab=procedimientos');
  await page.getByLabel('Cómo se sigue y se valora esta programación').fill('Reviso cada mes.');
  await expect.poll(async () => (await programacion(page)).textos_pd_seguimiento_programacion).toBe('Reviso cada mes.');

  await page.goto('/metodologias?tab=diversidad');
  await page.getByLabel('Normas de convivencia e igualdad en el aula y el taller').fill('Trato igual.');
  await expect.poll(async () => (await programacion(page)).textos_pd_convivencia).toBe('Trato igual.');

  await page.goto('/contexto?tab=identificacion');
  const anadir = page.getByRole('button', { name: 'Añadir un anexo' });
  await anadir.click();
  await anadir.click();
  await page.getByLabel('Título del anexo').nth(0).fill('Fichas');
  await page.getByLabel('Texto del anexo').nth(0).fill('Texto de las fichas');
  await page.getByLabel('Título del anexo').nth(1).fill('Planos');
  await page.getByRole('button', { name: 'Subir el anexo' }).nth(1).click();
  await expect(page.getByLabel('Texto del anexo').nth(1)).toHaveValue('Texto de las fichas');
  const anexos = async () => ((await programacion(page)).df_anexos || []).map((a: any) => [a.titulo, a.texto]);
  await expect.poll(anexos).toEqual([['Planos', ''], ['Fichas', 'Texto de las fichas']]);
  // vacío se quita sin preguntar; con texto, pregunta
  let preguntas = 0;
  page.on('dialog', (d) => { preguntas++; d.dismiss(); });
  await page.getByRole('button', { name: 'Quitar el anexo' }).nth(1).click();
  await expect.poll(() => preguntas).toBe(1);
  await expect.poll(async () => (await anexos()).length).toBe(2);
});
