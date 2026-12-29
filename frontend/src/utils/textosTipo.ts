import { RASGOS_ENTORNO, RASGOS_SOCIOECONOMICO, RASGOS_CONTEXTO_ESCOLAR, RASGOS_INFRAESTRUCTURA, type GrupoRasgos } from "@/data/rasgosContexto";
import { RASGOS_ALUMNADO } from "@/data/rasgosAlumnado";

// Textos tipo: redactan un párrafo a partir de las casillas marcadas. Sin IA y sin red: todo ocurre en el equipo del docente.
// Reglas: (1) solo se dice lo que está marcado o contado, sin deducir nada; (2) no se asocia género, origen ni nivel
// socioeconómico con capacidades o comportamiento; (3) si dos casillas se contradicen, esa frase se omite y se avisa.

export type SeccionTexto = "entorno" | "socioeconomico" | "escolar" | "infraestructura" | "alumnado";

/** Dos opciones marcadas que no pueden ser ciertas a la vez, o un dato que no cuadra. */
export type Aviso =
  | { tipo: "contradiccion"; opciones: string[] }
  | { tipo: "edades"; n: number }
  | { tipo: "sinRepetidores" }
  | { tipo: "sinAlumnado" };

export interface TextoTipo {
  texto: string;
  /** Grupos de casillas sin ninguna marcada. */
  sinMarcar: string[];
  avisos: Aviso[];
}

export interface DatosGrupo {
  total: number;
  /** Edades conocidas (puede haber menos que alumnado). */
  edades: number[];
  repetidores: number;
}

export const NUM_VERSIONES = 2;

const GRUPOS: Record<SeccionTexto, GrupoRasgos[]> = {
  entorno: RASGOS_ENTORNO,
  socioeconomico: RASGOS_SOCIOECONOMICO,
  escolar: RASGOS_CONTEXTO_ESCOLAR,
  infraestructura: RASGOS_INFRAESTRUCTURA,
  alumnado: RASGOS_ALUMNADO,
};

const EXCLUYENTES: string[][] = [
  ["ENT-URBANO", "ENT-RURAL"],
  ["SOCIO-NIVEL-ALTO", "SOCIO-NIVEL-MEDIO", "SOCIO-NIVEL-BAJO", "SOCIO-NIVEL-MIXTO"],
  ["SOCIO-PARO-BAJO", "SOCIO-PARO-MEDIO", "SOCIO-PARO-ALTO"],
  ["ESC-PUBLICO", "ESC-CONCERTADO", "ESC-PRIVADO"],
  ["ESC-PEQUENO", "ESC-MEDIANO", "ESC-GRANDE"],
  ["INFRA-EQUIPO-ACTUALIZADO", "INFRA-EQUIPO-LIMITADO"],
  ["INFRA-EQUIPO-SUFICIENTE", "INFRA-EQUIPO-LIMITADO"],
  ["INFRA-CONECTIVIDAD-BUENA", "INFRA-CONECTIVIDAD-LIMITADA"],
];

/** «a, b y c», con «e» ante el sonido i. */
export function unir(partes: string[], nexo: "y" | "o" = "y"): string {
  if (partes.length < 2) return partes[0] || "";
  const ultima = partes[partes.length - 1];
  const n = nexo === "y" ? (/^h?i(?![aeo])/i.test(ultima) ? "e" : "y") : (/^h?o/i.test(ultima) ? "u" : "o");
  return `${partes.slice(0, -1).join(", ")} ${n} ${ultima}`;
}

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const frase = (s: string) => (s ? `${mayuscula(s)}.` : "");

const ZONA: Record<string, string> = { "ENT-URBANO": "un entorno urbano", "ENT-RURAL": "un entorno rural", "ENT-PERIFERIA": "un barrio periférico" };
const TURNO: Record<string, string> = { "TURNO-DIURNO": "diurno", "TURNO-VESPERTINO": "vespertino", "TURNO-MIXTO": "mixto" };
const MODALIDAD: Record<string, string> = { "MOD-PRESENCIAL": "presencial", "MOD-SEMIPRESENCIAL": "semipresencial", "MOD-DISTANCIA": "a distancia" };
const SECTOR: Record<string, string> = { "SOCIO-INDUSTRIAL": "industrial", "SOCIO-SERVICIOS": "de servicios", "SOCIO-AGRICOLA": "agrícola y ganadero", "SOCIO-TURISTICO": "turístico" };
const NIVEL: Record<string, string> = { "SOCIO-NIVEL-ALTO": "alto", "SOCIO-NIVEL-MEDIO": "medio", "SOCIO-NIVEL-BAJO": "bajo", "SOCIO-NIVEL-MIXTO": "diverso" };
const PARO: Record<string, string> = { "SOCIO-PARO-BAJO": "baja", "SOCIO-PARO-MEDIO": "media", "SOCIO-PARO-ALTO": "alta" };
const TITULARIDAD: Record<string, string> = { "ESC-PUBLICO": "público", "ESC-CONCERTADO": "privado concertado", "ESC-PRIVADO": "privado" };
const TAMANO: Record<string, string> = { "ESC-PEQUENO": "pequeño", "ESC-MEDIANO": "mediano", "ESC-GRANDE": "grande" };
const ETAPA: Record<string, string> = { "ESC-ESO": "ESO", "ESC-BACHILLERATO": "Bachillerato" };
const GRADO: Record<string, string> = { "ESC-FPB": "básico", "ESC-FPGM": "medio", "ESC-FPGS": "superior" };
const AULA: Record<string, string> = { "INFRA-AULA-TALLER": "un aula-taller", "INFRA-AULA-CONVENCIONAL": "un aula convencional", "INFRA-AULA-INFORMATICA": "un aula de informática" };
const EQUIPO: Record<string, string> = { "INFRA-EQUIPO-ACTUALIZADO": "está actualizado", "INFRA-EQUIPO-SUFICIENTE": "es suficiente", "INFRA-EQUIPO-LIMITADO": "es limitado" };
const CONEXION: Record<string, string> = { "INFRA-CONECTIVIDAD-BUENA": "buena", "INFRA-CONECTIVIDAD-LIMITADA": "limitada" };
const PROCEDENCIA: Record<string, string> = { "AL-PROC-LOCAL": "local", "AL-PROC-COMARCAL": "comarcal", "AL-PROC-OTRAS-PROV": "de otras provincias", "AL-PROC-INTERNACIONAL": "internacional" };
const VIA: Record<string, string> = { "AL-VIA-ESO": "la ESO", "AL-VIA-PRUEBA": "la prueba de acceso", "AL-VIA-OTRO-CICLO": "otro ciclo formativo", "AL-VIA-BACHILLERATO": "el Bachillerato" };

function redactarEntorno(de: (m: Record<string, string>) => string[], tiene: (id: string) => boolean, v: number): string[] {
  const zona = unir(de(ZONA)), poligono = tiene("ENT-INDUSTRIAL"), turno = de(TURNO), modalidad = de(MODALIDAD);
  const cerca = v ? "próximo a un polígono industrial" : "cerca de un polígono industrial";
  return [
    zona || poligono ? `el centro ${v ? "está ubicado" : "se sitúa"} ${zona ? `en ${zona}${poligono ? `, ${cerca}` : ""}` : "cerca de un polígono industrial"}` : "",
    turno.length ? `${v ? "el módulo se cursa" : "las clases se imparten"} en ${turno.length > 1 ? "los turnos" : "turno"} ${unir(turno)}` : "",
    modalidad.length ? `${v ? "la enseñanza se desarrolla en" : "se ofrece en"} ${modalidad.length > 1 ? "las modalidades" : "modalidad"} ${unir(modalidad)}` : "",
  ];
}

function redactarSocioeconomico(de: (m: Record<string, string>) => string[], tiene: (id: string) => boolean, v: number): string[] {
  const sector = de(SECTOR), nivel = de(NIVEL)[0], paro = de(PARO)[0], empresas = tiene("SOCIO-EMPRESAS-SECTOR");
  const s = sector.length > 1
    ? (v ? `la actividad económica de la zona se reparte sobre todo entre los sectores ${unir(sector)}` : `en la zona predominan los sectores ${unir(sector)}`)
    : sector.length ? (v ? `la actividad económica de la zona corresponde sobre todo al sector ${sector[0]}` : `en la zona predomina el sector ${sector[0]}`) : "";
  const hay = "hay empresas del sector cercanas al centro";
  return [
    s,
    nivel ? (v ? `las familias tienen, en general, un nivel socioeconómico ${nivel}` : `el nivel socioeconómico de las familias es ${nivel}`) : "",
    paro ? `la tasa de paro ${v ? "de la zona " : ""}es ${paro}${empresas ? ` y ${hay}` : ""}` : empresas ? hay : "",
  ];
}

function redactarEscolar(de: (m: Record<string, string>) => string[], v: number): string[] {
  const titularidad = de(TITULARIDAD)[0], tamano = de(TAMANO)[0], etapas = de(ETAPA), grados = de(GRADO);
  // «ESO, Bachillerato y Formación Profesional de grado medio y superior»: la FP va al final con su propia enumeración.
  const oferta = unir([...etapas, ...(grados.length ? [`Formación Profesional de grado ${unir(grados)}`] : [])]);
  return [
    titularidad ? `${v ? "el centro es" : "se trata de un centro"} ${titularidad}${tamano ? `${v ? " y" : ""} de tamaño ${tamano}` : ""}` : tamano ? `el centro es de tamaño ${tamano}` : "",
    oferta ? `${v ? "su oferta educativa incluye" : "imparte"} ${oferta}` : "",
  ];
}

function redactarInfraestructura(de: (m: Record<string, string>) => string[], v: number): string[] {
  const aulas = unir(de(AULA)), equipo = unir(de(EQUIPO)), conexion = de(CONEXION)[0];
  return [
    aulas ? `${v ? "para el módulo se dispone de" : "el módulo se imparte en"} ${aulas}` : "",
    equipo ? `el equipamiento ${v ? "disponible " : ""}${equipo}` : "",
    conexion ? (v ? `la conectividad del espacio es ${conexion}` : `la conexión a internet es ${conexion}`) : "",
  ];
}

const pct = (n: number, total: number) => `${Math.round((n / total) * 100)} %`;

function redactarAlumnado(de: (m: Record<string, string>) => string[], tiene: (id: string) => boolean, v: number, datos: DatosGrupo, avisos: Aviso[]): string[] {
  const { total, edades, repetidores } = datos;
  const conTodasLasEdades = total > 0 && edades.length === total;
  const media = conTodasLasEdades ? (edades.reduce((a, b) => a + b, 0) / total).toFixed(1).replace(".", ",").replace(",0", "") : "";
  const menores = edades.filter((e) => e < 18).length;
  if (total === 0) avisos.push({ tipo: "sinAlumnado" });
  else if (!conTodasLasEdades) avisos.push({ tipo: "edades", n: total - edades.length });

  const alta = tiene("AL-MOTIVACION-ALTA") || tiene("GRUPO-MOTIV-ALTA"), baja = tiene("AL-MOTIVACION-BAJA") || tiene("GRUPO-MOTIV-BAJA");
  if (alta && baja) avisos.push({ tipo: "contradiccion", opciones: ["Motivación alta", "Motivación baja/irregular"] });
  const muchosRepetidores = tiene("AL-REPETIDORES") || tiene("GRUPO-REPETIDORES");
  if (muchosRepetidores && total > 0 && repetidores === 0) avisos.push({ tipo: "sinRepetidores" });

  const rasgos = [
    tiene("GRUPO-HETEROG") ? "es heterogéneo en edad y procedencia" : "",
    tiene("AL-DIVERSIDAD-ALTA") ? "reúne perfiles muy diversos" : "",
    tiene("GRUPO-COHESION") ? "tiene buena cohesión y buen clima" : "",
    tiene("GRUPO-CONVIVENCIA") ? "presenta dificultades de convivencia" : "",
    alta && !baja ? (tiene("GRUPO-MOTIV-ALTA") ? "muestra una motivación e implicación altas" : "muestra una motivación alta") : "",
    baja && !alta ? (tiene("GRUPO-MOTIV-BAJA") ? "muestra poca motivación e implicación" : "muestra una motivación baja o irregular") : "",
  ].filter(Boolean);
  const procedencia = de(PROCEDENCIA), via = de(VIA);

  return [
    total > 0 ? `${v ? "el grupo cuenta con" : "el grupo está formado por"} ${total === 1 ? "una persona" : `${total} estudiantes`}${media ? (total === 1 ? `, de ${media} años` : `, con una edad media de ${media} años`) : ""}` : "",
    conTodasLasEdades && total > 1 ? (menores === 0 ? "todo el alumnado es mayor de edad" : menores === total ? "todo el alumnado es menor de edad" : `el ${pct(menores, total)} es menor de edad`) : "",
    total > 1 && repetidores > 0 ? `el ${pct(repetidores, total)} repite curso` : muchosRepetidores && total === 0 ? "hay una presencia significativa de alumnado que repite" : "",
    procedencia.length ? `la procedencia mayoritaria es ${unir(procedencia)}` : "",
    via.length > 1 ? `las vías de acceso predominantes son ${unir(via)}` : via.length ? `la vía de acceso predominante es ${via[0]}` : "",
    rasgos.length ? `${v ? "en conjunto, el grupo" : "el grupo"} ${unir(rasgos)}` : "",
    tiene("GRUPO-NIVEL-DISPAR") ? "el nivel competencial de partida es muy dispar" : "",
    tiene("GRUPO-ABSENTISMO") ? "el absentismo es significativo" : "",
    tiene("GRUPO-TRABAJO") ? (v ? "una parte del alumnado compagina los estudios con un trabajo" : "parte del alumnado compagina estudio y trabajo") : "",
    tiene("GRUPO-ADULTOS") ? "hay alumnado adulto o que ha accedido por otras vías" : "",
  ];
}

/**
 * @param seleccionados ids marcados (en «alumnado», los rasgos rápidos y los del grupo juntos)
 * @param version 0 o 1: dos redacciones distintas de los mismos datos
 */
export function redactarTextoTipo(seccion: SeccionTexto, seleccionados: string[], version = 0, datos: DatosGrupo = { total: 0, edades: [], repetidores: 0 }): TextoTipo {
  const avisos: Aviso[] = [];
  const grupos = GRUPOS[seccion];
  const etiqueta = (id: string) => grupos.flatMap((g) => g.items).find((i) => i.id === id)?.label || id;

  const fuera = new Set<string>();
  for (const conjunto of EXCLUYENTES) {
    const marcados = conjunto.filter((id) => seleccionados.includes(id) && grupos.some((g) => g.items.some((i) => i.id === id)));
    if (marcados.length > 1) {
      marcados.forEach((id) => fuera.add(id));
      avisos.push({ tipo: "contradiccion", opciones: marcados.map(etiqueta) });
    }
  }
  const validos = seleccionados.filter((id) => !fuera.has(id));
  const tiene = (id: string) => validos.includes(id);
  const de = (mapa: Record<string, string>) => Object.keys(mapa).filter(tiene).map((id) => mapa[id]);
  const v = version % NUM_VERSIONES;

  const frases =
    seccion === "entorno" ? redactarEntorno(de, tiene, v)
    : seccion === "socioeconomico" ? redactarSocioeconomico(de, tiene, v)
    : seccion === "escolar" ? redactarEscolar(de, v)
    : seccion === "infraestructura" ? redactarInfraestructura(de, v)
    : redactarAlumnado(de, tiene, v, datos, avisos);

  return {
    texto: frases.map(frase).filter(Boolean).join(" "),
    sinMarcar: grupos.filter((g) => !g.items.some((i) => seleccionados.includes(i.id))).map((g) => g.grupo),
    avisos,
  };
}
