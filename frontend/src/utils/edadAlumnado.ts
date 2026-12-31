// Edad del alumnado calculada a partir de la fecha de nacimiento (DD/MM/AAAA).
// Edad se guarda también en el curso porque la leen los documentos del
// servidor; aquí solo se mantiene al día. Sin una fecha completa y válida se
// respeta la edad escrita a mano.

export function edadDesdeNacimiento(nacimiento: unknown, hoy: Date): number | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(String(nacimiento ?? ""));
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(a, mes - 1, d);
  if (fecha.getFullYear() !== a || fecha.getMonth() !== mes - 1 || fecha.getDate() !== d) return null;
  const cumplido = hoy.getMonth() > mes - 1 || (hoy.getMonth() === mes - 1 && hoy.getDate() >= d);
  const edad = hoy.getFullYear() - a - (cumplido ? 0 : 1);
  return edad >= 0 && edad <= 120 ? edad : null;
}

/** Devuelve el curso con Edad al día; si no cambia nada, el mismo objeto. */
export function conEdadesAlDia<T extends Record<string, any>>(curso: T, hoy: Date): T {
  if (!Array.isArray(curso?.df_al)) return curso;
  let cambia = false;
  const df_al = curso.df_al.map((al: any) => {
    const edad = edadDesdeNacimiento(al?.Nacimiento, hoy);
    if (edad === null || al.Edad === edad) return al;
    cambia = true;
    return { ...al, Edad: edad };
  });
  return cambia ? { ...curso, df_al } : curso;
}
