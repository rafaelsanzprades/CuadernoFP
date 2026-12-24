// Pantalla y pestaña de la aplicación → capítulo del manual en rafaelsanzprades.es.
// Cada capítulo del manual explica una pestaña (el mismo reparto que el mapa de la
// aplicación, capítulo c-3 del manual). Si una pestaña no tiene capítulo propio se
// abre el índice del manual. Páginas sin entrada aquí (p. ej. Normativa) no muestran enlace.
export const MANUAL_BASE = "https://www.rafaelsanzprades.es/aplicacion-cuaderno-fp/";

const CAPITULOS: Record<string, Record<string, string>> = {
  inicio: { "*": "1-1-que-es-cuaderno-fp-y-como-se-usa-el-manual-cuaderno-fp.html" },
  archivos: {
    datos: "1-4-tus-archivos-grupo-programacion-y-curso.html",
    verificacion: "1-5-verificar-que-tu-trabajo-esta-completo.html",
    "*": "1-4-tus-archivos-grupo-programacion-y-curso.html",
  },
  ayuda: { "*": "1-6-ayuda-dentro-de-la-aplicacion.html" },
  catalogo: {
    familias: "2-1-familias-profesionales.html",
    "ecp-incual": "2-2-estandares-de-competencia.html",
    titulos: "2-3-titulos-y-modulos.html",
    modulos: "2-3-titulos-y-modulos.html",
    "ra-ce": "2-4-resultados-de-aprendizaje-y-criterios-de-evaluacion.html",
    autonomias: "13-1-autonomias.html",
  },
  contexto: { identificacion: "3-1-identificacion.html", entorno: "3-2-entorno.html", alumnado: "3-3-alumnado.html" },
  curriculo: {
    "relacion-ra-ce": "4-1-relacion-ra-ce.html",
    "contribucion-og-ra": "4-2-contribucion-og-ra.html",
    "unidades-didacticas": "4-3-unidades-didacticas.html",
    "secuenciacion-ud": "4-4-secuenciacion-de-ud.html",
    "proyectos-retos": "4-5-proyectos-y-retos.html",
  },
  metodologias: {
    estrategias: "5-1-estrategias-e-innovacion.html",
    "recursos-espacios": "5-2-recursos-y-espacios.html",
    diversidad: "5-3-atencion-a-la-diversidad.html",
    contingencia: "5-4-plan-de-contingencia.html",
    transversales: "5-5-transversales.html",
  },
  instrumentos: {
    resumen: "6-1-resumen.html",
    trimestres: "6-2-trimestres.html",
    rubricas: "6-3-rubricas.html",
    jeg: "6-4-modelo-jeg.html",
    evaluacion: "6-5-evaluacion.html",
    procedimientos: "6-6-procedimientos.html",
  },
  calendario: {
    fechas: "7-1-fechas-y-horario.html",
    eventos: "7-2-eventos-y-festivos.html",
    mensual: "7-3-vista-mensual.html",
    agenda: "7-4-agenda.html",
  },
  alumnado: {
    matricula: "8-1-matricula.html",
    orientacion: "8-2-orientacion.html",
    plano: "8-3-plano-de-aula.html",
    perfil: "8-4-perfil-del-grupo.html",
  },
  sesiones: { asistencia: "9-1-asistencia.html", lectivas: "9-2-diario-de-sesiones-lectivas.html", abandono: "9-3-abandono.html" },
  calificaciones: { academicas: "10-1-academicas.html", trimestral: "10-2-trimestral.html", reclamaciones: "10-3-reclamaciones.html" },
  cierre: {
    expediente: "11-1-expediente.html",
    "avance-ud": "11-2-avance-de-ud.html",
    "progreso-ra-ud": "11-3-progreso-ra-ud.html",
    mejora: "11-4-mejora.html",
  },
  magia: { programacion: "12-1-programacion-didactica.html", curso: "12-2-documentos-del-curso.html" },
  legal: { aviso: "14-1-aviso-legal-y-licencias.html", privacidad: "14-2-privacidad.html", accesibilidad: "14-3-accesibilidad.html" },
};

/** URL del capítulo del manual para una pantalla y pestaña, o null si la pantalla no tiene manual. */
export function urlManual(pantalla: string, tab: string | null | undefined): string | null {
  const m = CAPITULOS[pantalla];
  if (!m) return null;
  const f = (tab && m[tab]) || m["*"];
  return MANUAL_BASE + (f || "");
}
