import { test, expect } from '@playwright/test';
import { abrirConDemo } from './helpers';

test.describe('Biblioteca de programaciones', () => {
  test('importa una programación sin datos del centro ni del profesorado', async ({ page }) => {
    await abrirConDemo(page, '/archivos?tab=datos');
    // la demo oculta la botonera de archivos: se pasa a datos reales y se acepta la confirmación de sustituir la programación abierta
    await page.getByRole('button', { name: /Reales|reales/ }).first().click();
    await page.getByText(/^Avanzado:/).click();
    await page.getByRole('button', { name: 'Importar de la biblioteca' }).click();
    await expect(page.getByText('Rafael Sanz Prades').first()).toBeVisible();
    page.on('dialog', d => { d.accept(); });
    await page.getByRole('button', { name: 'Usar' }).first().click();
    await expect(page.getByText(/Programación importada/)).toBeVisible();
    // ya no queda enlazado el fichero abierto antes: el autoguardado lo sustituiría
    await expect.poll(() => page.evaluate(() => new Promise((ok) => {
      const p = indexedDB.open('keyval-store');
      p.onsuccess = () => {
        const q = p.result.transaction('keyval').objectStore('keyval').get('cdd-store-cache-v3');
        q.onsuccess = () => ok(JSON.parse(q.result).state.pdFileSource);
      };
    }))).toEqual({ type: 'new', fileName: '0237-ICTVE-aragon-202526.fpp' });
    // el contenido importado no trae ni centro ni profesorado
    const datos = await page.evaluate(async () => {
      const d = await fetch('/biblioteca/0237-ICTVE-aragon-202526.fpp').then(r => r.json());
      // la autoría y la licencia (H-28) sí van dentro del fichero, en su propio bloque; fuera de él no debe haber nombres
      delete d.autoria;
      const t = JSON.stringify(d);
      return ['Andalán', 'Zaragoza', 'Sanz'].filter(w => t.includes(w));
    });
    expect(datos).toEqual([]);
  });
});
