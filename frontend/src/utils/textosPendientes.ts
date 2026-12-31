// Textos que se están escribiendo y aún no han pasado a la programación o al curso (ver TextoLargo).
// Antes de guardar se vuelcan todos, para que no se quede fuera lo último tecleado.
const pendientes = new Set<() => void>();

export const registrarTextoPendiente = (volcar: () => void) => {
  pendientes.add(volcar);
  return () => { pendientes.delete(volcar); };
};

export const volcarTextosPendientes = () => pendientes.forEach((volcar) => volcar());
