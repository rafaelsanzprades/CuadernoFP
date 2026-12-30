import { test, expect, Page } from '@playwright/test';
import { abrirConDemo } from './helpers';

/** App de escritorio simulada: `version` es la que ofrece el servidor de actualizaciones; null, ninguna; 'sinred', falla. */
async function abrirEscritorio(page: Page, version: string | null | 'sinred') {
  await abrirConDemo(page, '/inicio');
  await page.addInitScript((version) => {
    const w = window as unknown as Record<string, unknown>;
    w.isTauri = true;
    w.__pedidos = [];
    w.__TAURI_INTERNALS__ = {
      transformCallback: () => 1, metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
      invoke: async (orden: string) => {
        (w.__pedidos as string[]).push(orden);
        if (orden !== 'plugin:updater|check') return null;
        if (version === 'sinred') throw new Error('sin conexión');
        return version ? { rid: 1, available: true, version, currentVersion: '26.12.1', rawJson: {} } : null;
      },
    };
  }, version);
  await page.goto('/inicio');
}

test('en la web no sale el cartel de actualización', async ({ page }) => {
  await abrirConDemo(page, '/inicio');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Actualizado', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Descargar actualización' })).toHaveCount(0);
});

test('escritorio al día: cartel verde, centrado en la fila del título', async ({ page }) => {
  await abrirEscritorio(page, null);
  const cartel = page.getByText('Actualizado', { exact: true });
  await expect(cartel).toBeVisible();
  const [c, h, m] = await Promise.all([cartel.boundingBox(), page.getByRole('heading', { level: 1 }).boundingBox(), page.locator('main').boundingBox()]);
  expect(Math.abs(c!.x + c!.width / 2 - (m!.x + m!.width / 2))).toBeLessThan(12);
  expect(Math.abs(c!.y + c!.height / 2 - (h!.y + h!.height / 2))).toBeLessThan(6);
  await page.screenshot({ path: 'test-results/aviso-verde.png' });
});

test('escritorio con versión nueva: el cartel amarillo la descarga', async ({ page }) => {
  await abrirEscritorio(page, '99.1.1');
  const boton = page.getByRole('button', { name: 'Descargar actualización' });
  await expect(boton).toBeVisible();
  await page.screenshot({ path: 'test-results/aviso-amarillo.png' });
  await boton.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pedidos: string[] }).__pedidos)).toContain('plugin:updater|download');
});

test('escritorio sin conexión: no dice que está actualizado', async ({ page }) => {
  await abrirEscritorio(page, 'sinred');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pedidos: string[] }).__pedidos)).toContain('plugin:updater|check');
  await expect(page.getByText('Actualizado', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Descargar actualización' })).toHaveCount(0);
});
