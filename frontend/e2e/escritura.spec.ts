import { test, expect } from '@playwright/test';
import { abrirConDemo } from './helpers';
import { siguienteId } from '../src/utils/siguienteId';
import { repartoIgualitario } from '../src/utils/calificaciones';

// Fallos vistos el 2026-12-31 al reproducir la programación 3013 en cfp web.

test('un texto largo tecleado deprisa no pierde letras', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await abrirConDemo(page, '/instrumentos?tab=procedimientos');
  const cuadro = page.locator('main textarea').nth(1);
  await cuadro.fill('');
  await cuadro.click();
  const texto = 'La duración y la evaluación del profesorado en el taller. '.repeat(10);
  await page.keyboard.type(texto);
  await expect(cuadro).toHaveValue(texto);
  // al cambiar de pestaña enseguida y volver, sigue ahí
  await page.getByRole('main').getByRole('button', { name: 'Resumen' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Procedimientos' }).click();
  await expect(page.locator('main textarea').nth(1)).toHaveValue(texto);
  // y al recargar, también
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.locator('main textarea').nth(1)).toHaveValue(texto);
  expect(errores.filter((e) => /Maximum update depth|#185/.test(e))).toEqual([]);
});

test('la primera columna de criterios se puede marcar', async ({ page }) => {
  await abrirConDemo(page, '/instrumentos?tab=trimestres');
  const celda = page.locator('main table tbody tr:visible').first().locator('td').nth(5);
  const antes = await celda.locator('input').isChecked();
  await celda.click();
  await expect(celda.locator('input')).toBeChecked({ checked: !antes });
});

test('los códigos nuevos no repiten uno que ya existe', () => {
  expect(siguienteId('ACT', [{ id_act: 'ACT01' }, { id_act: 'ACT03' }], 'id_act')).toBe('ACT04');
  expect(siguienteId('UD', [], 'id_ud')).toBe('UD01');
});

test('el reparto de criterios suma siempre 100', () => {
  for (let n = 1; n <= 15; n++) expect(repartoIgualitario(n).reduce((a, b) => a + b, 0)).toBe(100);
});
