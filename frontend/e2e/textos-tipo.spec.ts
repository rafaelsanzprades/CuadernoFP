import { test, expect } from '@playwright/test';
import { abrirConDemo } from './helpers';
import { redactarTextoTipo, unir, type SeccionTexto } from '../src/utils/textosTipo';
import { RASGOS_ENTORNO, RASGOS_SOCIOECONOMICO, RASGOS_CONTEXTO_ESCOLAR, RASGOS_INFRAESTRUCTURA, RASGOS_GRUPO } from '../src/data/rasgosContexto';
import { RASGOS_ALUMNADO } from '../src/data/rasgosAlumnado';

const texto = (s: SeccionTexto, ids: string[], v = 0) => redactarTextoTipo(s, ids, v).texto;

test('cada casilla tiene su frase, en las dos versiones', () => {
  const todas: [SeccionTexto, string[]][] = [
    ['entorno', RASGOS_ENTORNO.flatMap((g) => g.items.map((i) => i.id))],
    ['socioeconomico', RASGOS_SOCIOECONOMICO.flatMap((g) => g.items.map((i) => i.id))],
    ['escolar', RASGOS_CONTEXTO_ESCOLAR.flatMap((g) => g.items.map((i) => i.id))],
    ['infraestructura', RASGOS_INFRAESTRUCTURA.flatMap((g) => g.items.map((i) => i.id))],
    ['alumnado', [...RASGOS_ALUMNADO.flatMap((g) => g.items.map((i) => i.id)), ...RASGOS_GRUPO.map((r) => r.id)]],
  ];
  for (const [seccion, ids] of todas) for (const id of ids) for (const v of [0, 1]) {
    expect(texto(seccion, [id], v), `${id} v${v}`).toMatch(/^[A-ZÁÉÍÓÚÑ][^.]*\.$/);
    expect(texto(seccion, [id], v), id).not.toMatch(/undefined|  | ,|\.\./);
  }
});

test('une las casillas en frases correctas', () => {
  expect(unir(['a', 'b', 'c'])).toBe('a, b y c');
  expect(unir(['local', 'internacional'])).toBe('local e internacional');
  expect(texto('entorno', ['ENT-URBANO', 'ENT-INDUSTRIAL', 'TURNO-DIURNO', 'MOD-PRESENCIAL']))
    .toBe('El centro se sitúa en un entorno urbano, cerca de un polígono industrial. Las clases se imparten en turno diurno. Se ofrece en modalidad presencial.');
  expect(texto('escolar', ['ESC-PUBLICO', 'ESC-MEDIANO', 'ESC-ESO', 'ESC-BACHILLERATO', 'ESC-FPGM', 'ESC-FPGS']))
    .toBe('Se trata de un centro público de tamaño mediano. Imparte ESO, Bachillerato y Formación Profesional de grado medio y superior.');
  expect(texto('escolar', ['ESC-PUBLICO', 'ESC-MEDIANO'], 1)).toBe('El centro es público y de tamaño mediano.');
});

test('si dos casillas se contradicen, avisa y no redacta esa frase', () => {
  const r = redactarTextoTipo('escolar', ['ESC-PUBLICO', 'ESC-PRIVADO', 'ESC-ESO']);
  expect(r.texto).toBe('Imparte ESO.');
  expect(r.avisos).toEqual([{ tipo: 'contradiccion', opciones: ['Público', 'Privado'] }]);
  expect(r.sinMarcar).toEqual(['Tamaño del centro']);
  const m = redactarTextoTipo('alumnado', ['AL-MOTIVACION-ALTA', 'GRUPO-MOTIV-BAJA'], 0, { total: 0, edades: [], repetidores: 0 });
  expect(m.texto).toBe('');
  expect(m.avisos.map((a) => a.tipo)).toContain('contradiccion');
});

test('los datos del grupo se cuentan, no se inventan', () => {
  const d = { total: 4, edades: [16, 17, 18, 21], repetidores: 1 };
  expect(redactarTextoTipo('alumnado', ['AL-VIA-ESO', 'GRUPO-COHESION'], 0, d).texto)
    .toBe('El grupo está formado por 4 estudiantes, con una edad media de 18 años. El 50 % es menor de edad. El 25 % repite curso. La vía de acceso predominante es la ESO. El grupo tiene buena cohesión y buen clima.');
  const faltan = redactarTextoTipo('alumnado', [], 0, { ...d, edades: [16] });
  expect(faltan.texto).toBe('El grupo está formado por 4 estudiantes. El 25 % repite curso.');
  expect(faltan.avisos).toContainEqual({ tipo: 'edades', n: 3 });
  expect(redactarTextoTipo('alumnado', ['AL-REPETIDORES'], 0, { ...d, repetidores: 0 }).avisos).toContainEqual({ tipo: 'sinRepetidores' });
});

test('el botón redacta sin llamar a ningún servidor', async ({ page }) => {
  await abrirConDemo(page, '/contexto?tab=entorno');
  const llamadas: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' || r.url().includes('/api/ai')) llamadas.push(r.url()); });
  const bloque = page.getByTestId('texto-tipo-contexto_escolar');
  const boton = bloque.getByRole('button', { name: 'Redactar texto' });
  const cuadro = bloque.getByRole('textbox');
  await expect(bloque.getByText('Sin marcar: Titularidad, Tamaño del centro, Oferta educativa.')).toBeVisible();
  await boton.click();
  await expect(cuadro).toHaveValue('');
  await page.getByRole('checkbox', { name: 'Público', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Mediano', exact: true }).check();
  await expect(bloque.getByText('Sin marcar: Oferta educativa.')).toBeVisible();
  await boton.click();
  await expect(cuadro).toHaveValue('Se trata de un centro público de tamaño mediano.');
  await boton.click();
  await expect(cuadro).toHaveValue('El centro es público y de tamaño mediano.');
  // Lo escrito a mano no se pisa si se dice que no.
  await cuadro.fill('Texto mío.');
  page.once('dialog', (d) => d.dismiss());
  await boton.click();
  await expect(cuadro).toHaveValue('Texto mío.');
  await page.getByRole('checkbox', { name: 'Privado', exact: true }).check();
  await expect(bloque.getByText(/Se contradicen: Público \/ Privado/)).toBeVisible();
  expect(llamadas).toEqual([]);
});

test('el texto del alumnado sale de Matrícula y de las casillas', async ({ page }) => {
  await abrirConDemo(page, '/contexto?tab=alumnado');
  const bloque = page.getByTestId('texto-tipo-alumnado');
  await page.getByRole('checkbox', { name: 'Buena cohesión y clima de grupo' }).check();
  page.on('dialog', (d) => d.accept());
  await bloque.getByRole('button', { name: 'Redactar texto' }).click();
  await expect(bloque.getByRole('textbox')).toHaveValue(/El grupo está formado por \d+ estudiantes.*buena cohesión y buen clima/);
});
