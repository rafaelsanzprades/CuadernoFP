import { test, expect, Page } from '@playwright/test';
import { abrirConDemo } from './helpers';

// Google simulado: nunca se llama al de verdad. `estado` es lo que responde Drive.
type Google = { estado: number | 'sinred'; subidas: string[]; existe: boolean };

async function prepararGoogle(page: Page): Promise<Google> {
  const g: Google = { estado: 200, subidas: [], existe: false };
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({
    contentType: 'text/javascript',
    body: `window.google={accounts:{oauth2:{revoke(){},initTokenClient:(c)=>({requestAccessToken:()=>c.callback({access_token:'prueba'})})}}};`,
  }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const url = r.request().url();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (url.includes('userinfo')) return r.fulfill({ json: { email: 'prueba@example.com' }, headers: cors });
    if (g.estado === 'sinred') return r.abort();
    if (g.estado !== 200) return r.fulfill({ status: g.estado, json: {}, headers: cors });
    if (url.includes('/upload/')) { g.subidas.push(r.request().method()); g.existe = true; return r.fulfill({ json: { id: '1' }, headers: cors }); }
    return r.fulfill({ json: { files: g.existe ? [{ id: '1' }] : [] }, headers: cors });
  });
  return g;
}

/** Deja la app como tras recargar con Drive conectado: datos propios, cuenta «conectada» y ningún token en memoria. */
async function abrirConDriveConectado(page: Page, ruta: string) {
  await abrirConDemo(page, '/inicio');
  // Se espera a que la app haya guardado sus datos en IndexedDB…
  await expect.poll(() => editarAlmacen(page, false)).toBe(true);
  // …y se cambian con la app cerrada (un fichero suelto del mismo origen): si sigue abierta, los sobrescribe
  await page.goto('/manifest.json');
  expect(await editarAlmacen(page, true)).toBe(true);
  await page.goto(ruta);
}

const editarAlmacen = (page: Page, escribir: boolean) => page.evaluate((escribir) => new Promise<boolean>((ok) => {
  const p = indexedDB.open('keyval-store');
  p.onsuccess = () => {
    if (!p.result.objectStoreNames.contains('keyval')) return ok(false);
    const s = p.result.transaction('keyval', 'readwrite').objectStore('keyval');
    const q = s.get('cdd-store-cache-v3');
    q.onsuccess = () => {
      const d = q.result && JSON.parse(q.result);
      if (!d?.state?.moduleData || !d.state.cursoData) return ok(false);
      if (!escribir) return ok(true);
      Object.assign(d.state, { dataSource: 'local', isDriveConnected: true, autoSyncDrive: true, googleClientId: 'prueba', isSidebarOpen: true });
      s.put(JSON.stringify(d), 'cdd-store-cache-v3').onsuccess = () => ok(true);
    };
  };
}), escribir);

const caducado = /no se ha subido a Google Drive porque la conexión ha caducado/;
const fallo = /no se ha subido a Google Drive\. Comprueba la conexión/;

test('tras recargar, avisa de que la conexión ha caducado y no dice «Guardado»', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube');
  await expect(page.getByText('Conexión caducada')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect(page.getByText(caducado)).toHaveCount(1);
  await expect(page.getByText('Guardado con éxito')).toHaveCount(0);
  expect(g.subidas).toEqual([]);
});

test('al volver a conectar sube lo que estaba abierto y quita el aviso', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube');
  await page.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect(page.getByText('Sincronizando con prueba@example.com')).toBeVisible();
  await expect.poll(() => g.subidas.length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toHaveCount(0);
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Guardado con éxito')).toBeVisible();
});

test('si Drive falla, avisa; si vuelve a funcionar, el aviso se va', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube');
  await page.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect.poll(() => g.subidas.length).toBeGreaterThan(1);

  for (const estado of ['sinred', 500] as const) {
    const antes = g.subidas.length;
    g.estado = estado;
    await page.keyboard.press('Control+s');
    await expect(page.getByText(fallo)).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toBeVisible();
    expect(g.subidas.length).toBe(antes);
    g.estado = 200;
    await page.keyboard.press('Control+s');
    await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toHaveCount(0);
  }

  // Google deja de aceptar el permiso (caduca al cabo de una hora)
  g.estado = 401;
  await page.keyboard.press('Control+s');
  await expect(page.getByText(caducado)).toHaveCount(1);
  await expect(page.getByText('Conexión caducada')).toBeVisible();
});
