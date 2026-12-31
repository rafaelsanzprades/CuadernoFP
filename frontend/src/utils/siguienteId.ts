/** Siguiente código libre («ACT13»): el mayor que haya más uno. Contar las filas repetía códigos al borrar una y añadir otra. */
export function siguienteId(prefijo: string, filas: any[], campo: string): string {
  const usados = filas.map((f) => {
    const m = new RegExp(`^${prefijo}0*(\\d+)`).exec(String(f?.[campo] ?? ""));
    return m ? Number(m[1]) : 0;
  });
  return `${prefijo}${(Math.max(0, ...usados) + 1).toString().padStart(2, "0")}`;
}
