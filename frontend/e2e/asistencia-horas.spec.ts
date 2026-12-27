import { test, expect } from '@playwright/test';
import { abrirConDemo } from './helpers';
import { horasDeFalta, withAttendanceHours } from '../src/utils/attendance';
import { horasEmpresaDescontables, PERFILES_COMUNIDAD } from '../src/utils/calificaciones';
import { eliminarAlumnado, ordenarYRenumerarAlumnado } from '../src/utils/renumerarAlumnado';

// 2026-01-12 es lunes.
const horario = { Lun: 3, Mar: 1 };

test('las faltas se cuentan en horas', () => {
  const horas = withAttendanceHours(undefined, '2026-01-12', 'AN01', 2);
  expect(horasDeFalta(horas, horario, '2026-01-12', 'AN01')).toEqual({ horas: 2, detallada: true });
  // Curso anterior, sin horas anotadas: el día completo, marcado como sin detallar.
  expect(horasDeFalta(undefined, horario, '2026-01-12', 'AN01')).toEqual({ horas: 3, detallada: false });
  // Con una sola hora ese día no hay nada que detallar.
  expect(horasDeFalta(undefined, horario, '2026-01-13', 'AN01')).toEqual({ horas: 1, detallada: true });
  expect(withAttendanceHours(horas, '2026-01-12', 'AN01', null)).toEqual({});
});

test('las horas en empresa se descuentan solo donde lo manda la norma', () => {
  const info = { horas_imputadas_feoe: 60, h_feoe: 500, curso: '1º' };
  expect(horasEmpresaDescontables(info, 'aragon')).toBe(60);
  expect(horasEmpresaDescontables({ ...info, ccaa: 'aragon' })).toBe(60);
  expect(horasEmpresaDescontables(info, 'murcia')).toBe(60);
  expect(horasEmpresaDescontables(info, 'andalucia')).toBe(0);
  expect(horasEmpresaDescontables(info, 'galicia')).toBe(0);
  expect(horasEmpresaDescontables({ ...info, curso: '2º' }, 'galicia')).toBe(60);
  expect(horasEmpresaDescontables(info)).toBe(0);
  expect(PERFILES_COMUNIDAD.find((p) => p.id === 'aragon')?.config.asistencia_perdida_pct).toBe(15);
});

test('las horas siguen a cada persona al renumerar y al borrar', () => {
  const curso = {
    df_al: [{ ID: 'AN01', Apellidos: 'Zeta', Nombre: 'A' }, { ID: 'AN02', Apellidos: 'Alfa', Nombre: 'B' }],
    attendance_hours: { '2026-01-12': { AN01: 1, AN02: 2 } },
  };
  expect(ordenarYRenumerarAlumnado(curso).attendance_hours).toEqual({ '2026-01-12': { AN02: 1, AN01: 2 } });
  expect(eliminarAlumnado(curso, 'AN01').attendance_hours).toEqual({ '2026-01-12': { AN02: 2 } });
});

test('pasar lista: la falta anota el día completo y se puede bajar a 1 h', async ({ page }) => {
  await abrirConDemo(page, '/sesiones?tab=asistencia');
  // Un lunes (3 h) del mes abierto.
  const fila = page.locator('details[open] div[id^="dia-"]').filter({ hasText: /^lunes/i }).first();
  await fila.getByTitle('falta', { exact: true }).click();
  const selector = fila.getByLabel('Horas que faltó');
  await expect(selector).toHaveValue('3');
  await selector.selectOption('1');
  await expect(selector).toHaveValue('1');
  await expect(page.locator('details[open] summary').filter({ hasText: '1 h de falta' })).toBeVisible();
  // Al recargar se conserva.
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.locator('details[open] summary').filter({ hasText: '1 h de falta' })).toBeVisible();
  // Y al quitar la falta desaparecen las horas.
  await fila.getByTitle('falta', { exact: true }).click();
  await expect(selector).toHaveCount(0);
  await expect(page.locator('details[open] summary').filter({ hasText: '0 h de falta' })).toBeVisible();
});

test('curso antiguo: las faltas sin horas cuentan el día entero, se avisa y el límite descuenta la empresa', async ({ page }) => {
  const lunes = ['2026-01-12', '2026-01-19', '2026-01-26', '2026-02-02', '2026-02-09', '2026-02-16'];
  const cambiar = (sufijo: string, f: (d: any) => void) =>
    page.route((u) => decodeURIComponent(u.pathname).endsWith(sufijo), async (route) => {
      const json = await (await route.fetch()).json();
      f(Array.isArray(json) ? json[0] : json);
      await route.fulfill({ json });
    });
  // La demo dura 167 h; con 60 en empresa quedan 107 y el 15 % son 16,1 h.
  await cambiar('P 0237-ICTVE.fpp', (d) => { d.info_modulo.horas_imputadas_feoe = 60; d.config_redondeo = { ...d.config_redondeo, perfil_comunidad: 'aragon', asistencia_perdida_pct: 15 }; });
  await cambiar('1A-GM 0237-ICTVE.fpc', (d) => { d.attendance_ledger = Object.fromEntries(lunes.map((x) => [x, { AN01: 'falta' }])); delete d.attendance_hours; });

  await abrirConDemo(page, '/sesiones?tab=asistencia');
  await page.getByText('Acumulado trimestral').first().click();
  await expect(page.getByText('107 h', { exact: true })).toBeVisible();
  await expect(page.getByText('Sin las 60 h en empresa')).toBeVisible();
  await expect(page.getByText(/^16\.[01] h de falta$/)).toBeVisible();
  await expect(page.getByText('Días de falta sin detallar: 6.')).toBeVisible();
  if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/asis.png` });

  await page.goto('/sesiones?tab=abandono');
  // 6 días de 3 h = 18 h de 107: 16,8 %.
  await expect(page.getByText('16.8% de faltas sobre las horas del módulo').first()).toBeVisible();
  if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/aband.png` });
});
