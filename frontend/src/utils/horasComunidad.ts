// Horas y curso de un módulo según la comunidad elegida en «Comunidad / Territorio».
// Si no hay comunidad, o no tenemos su dato, no se rellena nada: las horas las pone el docente.

const NOMBRE_EN_CATALOGO: Record<string, string> = {
  andalucia: "Andalucía", aragon: "Aragón", asturias: "Asturias", baleares: "Illes Balears", canarias: "Canarias",
  cantabria: "Cantabria", "castilla-mancha": "Castilla-La Mancha", "castilla-leon": "Castilla y León",
  cataluna: "Cataluña", extremadura: "Extremadura", galicia: "Galicia", "la-rioja": "La Rioja",
  madrid: "Comunidad de Madrid", murcia: "Región de Murcia", navarra: "Navarra", "pais-vasco": "País Vasco",
  valencia: "Comunitat Valenciana", ceuta: "Ceuta (Ministerio)", melilla: "Melilla (Ministerio)",
};

export interface HorasComunidad {
  comunidad: string;
  horas: number;
  curso: string;
  fuente: string | null;
}

export function horasDeComunidad(modulo: any, ccaa: string | undefined): HorasComunidad | null {
  const comunidad = ccaa ? NOMBRE_EN_CATALOGO[ccaa] : undefined;
  if (!comunidad || !Array.isArray(modulo?.ccaa)) return null;
  const fila = modulo.ccaa.find((c: any) => c.comunidad === comunidad && c.horas);
  if (!fila) return null;
  // Sin curso en el catálogo y con nota: el módulo se reparte entre los dos cursos.
  const curso = fila.curso || (fila.nota?.startsWith("Se imparte en los dos cursos") ? "Ambos" : modulo.curso);
  return { comunidad, horas: fila.horas, curso, fuente: fila.fuente ?? null };
}
