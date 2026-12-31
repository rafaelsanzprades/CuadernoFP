import { test, expect, Page } from '@playwright/test';
import { abrirConDemo } from './helpers';

// Archivos: un proyecto (programación y curso) con un solo «Guardar». El selector de carpetas no se puede manejar desde una prueba:
// se sustituye por una carpeta privada del navegador, que da el mismo tipo de permiso y también se conserva al recargar.
async function preparar(page: Page) {
  await page.addInitScript(() => {
    const carpeta = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('proyectos', { create: true });
    (window as any).showDirectoryPicker = carpeta;
    if (localStorage.getItem('pedir-permiso')) {
      let dado = false;
      FileSystemHandle.prototype.queryPermission = async () => (dado ? 'granted' : 'prompt');
      FileSystemHandle.prototype.requestPermission = async () => { dado = true; return 'granted'; };
    }
  });
  await abrirConDemo(page, '/inicio');
  await page.waitForTimeout(1000);
  await page.goto('/404-para-soltar-el-almacen');
  // Programación y curso propios, abiertos pero sin archivo
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => r(q.result); });
    const texto: string = await new Promise((r) => { const q = db.transaction('keyval').objectStore('keyval').get('cdd-store-cache-v3'); q.onsuccess = () => r(q.result); });
    const e = JSON.parse(texto);
    Object.assign(e.state, { dataSource: 'local', pdFileSource: { type: 'none' }, cursoFileSource: { type: 'none' }, groupFileSource: { type: 'none' } });
    await new Promise<void>((r) => { const t = db.transaction('keyval', 'readwrite'); t.objectStore('keyval').put(JSON.stringify(e), 'cdd-store-cache-v3'); t.oncomplete = () => r(); });
  });
  await page.goto('/archivos?tab=datos');
}
const panel = (page: Page) => page.locator('#proyecto-panel');
const archivos = (page: Page) => page.evaluate(async () => {
  const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('proyectos', { create: true });
  const r: Record<string, string> = {};
  for await (const h of (d as any).values()) {
    if (h.name.endsWith('.crswap')) continue; // temporal del navegador mientras escribe
    try { r[h.name] = await (await h.getFile()).text(); } catch { /* se estaba sustituyendo */ }
  }
  return r;
});
const guardar = async (page: Page) => {
  await panel(page).getByRole('button', { name: 'Guardar' }).click();
  await expect(panel(page).getByText(/Guardado a las/)).toBeVisible();
};
const cambiarTexto = async (page: Page, texto: string) => {
  await page.goto('/instrumentos?tab=procedimientos');
  const c = page.locator('main textarea').nth(1);
  await c.fill(texto);
  await c.blur();
};

test('un solo «Guardar» escribe la programación, el curso y su unión', async ({ page }) => {
  await preparar(page);
  await expect(panel(page).getByText('Sin guardar en tu equipo')).toBeVisible();
  await guardar(page);
  await expect.poll(async () => Object.keys(await archivos(page)).length).toBe(3);
  const f = await archivos(page);
  const n = Object.keys(f).sort();
  expect(n.map((x) => x.slice(-4)).sort()).toEqual(['.fpc', '.fpg', '.fpp']);
  const grupo = JSON.parse(f[n.find((x) => x.endsWith('.fpg'))!]);
  expect(n).toContain(grupo.archivos.programacion);
  expect(n).toContain(grupo.archivos.curso);
  // guardar otra vez no crea más archivos
  await guardar(page);
  await page.waitForTimeout(3000); // que acabe también el guardado automático
  await expect.poll(async () => Object.keys(await archivos(page)).sort()).toEqual(n);
});

test('tras recargar, sigue guardando en el mismo archivo', async ({ page }) => {
  await preparar(page);
  await guardar(page);
  await cambiarTexto(page, 'Texto tras recargar');
  await expect.poll(async () => Object.values(await archivos(page)).join(), { timeout: 15000 }).toContain('Texto tras recargar');
  await expect.poll(async () => Object.keys(await archivos(page)).length).toBe(3);
});

test('si el navegador pide permiso, un clic en «Continuar» lo recupera', async ({ page }) => {
  await preparar(page);
  await guardar(page);
  await page.evaluate(() => localStorage.setItem('pedir-permiso', '1'));
  await cambiarTexto(page, 'Escrito antes de continuar');
  await page.waitForTimeout(1000);
  await page.goto('/archivos?tab=datos');
  await expect(panel(page).getByText('Pulsa «Continuar»')).toBeVisible();
  await panel(page).getByRole('button', { name: 'Continuar' }).click();
  await expect(panel(page).getByText(/Guardado a las/)).toBeVisible();
  expect(Object.values(await archivos(page)).join()).toContain('Escrito antes de continuar');
});

for (const caso of ['carpeta', 'pantalla'] as const) {
  test(`si el archivo ha cambiado por fuera, pregunta: ${caso}`, async ({ page }) => {
    await preparar(page);
    await guardar(page);
    await page.waitForTimeout(2000);
    // Otro equipo cambia la programación
    await page.evaluate(async () => {
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('proyectos');
      for await (const h of (d as any).values()) {
        if (!h.name.endsWith('.fpp')) continue;
        const j = JSON.parse(await (await h.getFile()).text());
        const x = Array.isArray(j) ? j[0] : j;
        x.textos_pd_eval_informacion = 'Cambio del otro equipo';
        const w = await h.createWritable(); await w.write(JSON.stringify(j)); await w.close();
      }
    });
    await page.goto('/archivos?tab=datos');
    const dialogo = page.getByRole('dialog', { name: 'Hay dos versiones distintas' });
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: caso === 'carpeta' ? 'La de la carpeta' : /La que tengo en pantalla/ }).click();
    await expect(dialogo).toBeHidden();
    // los tres archivos (y la copia, si toca) siguen ahí cuando acaba de escribir
    await expect.poll(async () => Object.keys(await archivos(page)).length).toBe(caso === 'carpeta' ? 3 : 4);
    const f = await archivos(page);
    const copia = Object.keys(f).find((x) => x.includes('(copia del equipo)'));
    const principal = Object.keys(f).find((x) => x.endsWith('.fpp') && x !== copia)!;
    if (caso === 'carpeta') {
      expect(copia).toBeUndefined();
      expect(f[principal]).toContain('Cambio del otro equipo');
    } else {
      expect(f[copia!]).toContain('Cambio del otro equipo');
      expect(f[principal]).not.toContain('Cambio del otro equipo');
    }
  });
}

test('con datos de ejemplo no dice que guarda', async ({ page }) => {
  await abrirConDemo(page, '/archivos?tab=datos');
  await expect(panel(page).getByText('Proyecto de ejemplo')).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Guardar' })).toHaveCount(0);
});

test('sin acceso a carpetas (Firefox, Safari) se abren y se descargan los archivos', async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).showDirectoryPicker; delete (window as any).showOpenFilePicker; });
  await abrirConDemo(page, '/archivos?tab=datos');
  const elegir = page.waitForEvent('filechooser');
  await panel(page).getByRole('button', { name: 'Abrir', exact: true }).click();
  await (await elegir).setFiles('public/demo/202526 P 0223-OA.fpp');
  await expect(panel(page).getByText('202526 P 0223-OA.fpp')).toBeVisible();
  await expect(panel(page).getByText('Sin guardar en tu equipo')).toBeVisible();
  const descarga = page.waitForEvent('download');
  await panel(page).getByRole('button', { name: 'Guardar' }).click();
  expect((await descarga).suggestedFilename()).toMatch(/\.fpp$/);
});
