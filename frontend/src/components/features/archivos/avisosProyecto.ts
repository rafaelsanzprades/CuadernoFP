import toast from "react-hot-toast";
import type { TFunction } from "i18next";
import type { ResultadoGuardar } from "@/services/proyecto";

/** Un mensaje por resultado, igual en el botón «Guardar», en Ctrl+S y en la barra lateral. */
export function avisarGuardado(r: ResultadoGuardar, t: TFunction) {
  switch (r.estado) {
    case "guardado":
      toast.success(r.donde === "drive"
        ? t('toasts.proyecto.guardadoDrive', { defaultValue: 'Proyecto guardado en Drive.' })
        : t('toasts.proyecto.guardado', { defaultValue: 'Proyecto guardado en tu carpeta.' }));
      break;
    case "descargado":
      toast.success(t('toasts.proyecto.descargado', { defaultValue: 'Tu navegador no deja escribir en una carpeta: los archivos se han descargado. Con Chrome o Edge se guardan solos.' }), { duration: 7000 });
      break;
    case "demo":
      toast(t('toasts.proyecto.demo', { defaultValue: 'Son datos de ejemplo: no se guardan. Crea un proyecto nuevo o abre el tuyo.' }), { icon: 'ℹ️' });
      break;
    case "vacio":
      toast(t('toasts.proyecto.vacio', { defaultValue: 'Todavía no hay nada que guardar.' }), { icon: 'ℹ️' });
      break;
    case "permiso":
      toast.error(t('toasts.proyecto.permiso', { defaultValue: 'El navegador no ha dado permiso para escribir en la carpeta. Vuelve a pulsar y elige «Permitir».' }), { duration: 7000 });
      break;
    case "error":
      toast.error(t('toasts.proyecto.error', { defaultValue: 'No se ha podido guardar. Puede que el archivo esté abierto en otro programa o que la carpeta ya no exista.' }), { duration: 7000 });
      break;
    // cancelado: el docente ha cerrado la ventana; conflicto: ya se le está preguntando
  }
}
