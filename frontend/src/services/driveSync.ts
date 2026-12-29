// Subida a Google Drive con aviso. Antes el resultado de driveService.saveFile() se descartaba: la app decía
// «Guardado» aunque la conexión hubiera caducado (en la web, al recargar o al cabo de una hora) y a Drive no llegara nada.
import toast from "react-hot-toast";
import i18n from "@/i18n";
import { useAppStore } from "@/store/useAppStore";
import { driveService } from "@/services/driveService";

const ID_AVISO = "drive-sin-subir";
const colas = new Map<string, Promise<unknown>>();
const fallidos = new Set<string>();

function avisar(motivo: "sesion" | "error") {
  useAppStore.getState().setDriveAviso(motivo);
  // Mismo id: el autoguardado puede fallar cada pocos segundos y no debe amontonar avisos
  toast.error(
    motivo === "sesion"
      ? i18n.t("toasts.googleDrive.sinSubirSesion", { defaultValue: "Este cambio no se ha subido a Google Drive porque la conexión ha caducado. Vuelve a conectar tu cuenta en Archivos › Nube." })
      : i18n.t("toasts.googleDrive.sinSubirError", { defaultValue: "Este cambio no se ha subido a Google Drive. Comprueba la conexión: se volverá a intentar la próxima vez que guardes." }),
    { id: ID_AVISO, duration: 8000 },
  );
}

/** Sube el fichero y devuelve si ha llegado a Drive. Si no llega, avisa. Las subidas de un mismo fichero van en fila,
 *  para que dos guardados seguidos no creen dos ficheros iguales ni gane el más antiguo. */
export async function subirADrive(nombre: string, contenido: string): Promise<boolean> {
  const anterior = colas.get(nombre) ?? Promise.resolve();
  const turno = anterior.then(() => driveService.saveFile(nombre, contenido));
  colas.set(nombre, turno);
  const resultado = await turno;
  if (colas.get(nombre) === turno) colas.delete(nombre);

  if (resultado === "ok") {
    fallidos.delete(nombre);
    if (fallidos.size === 0) limpiarAvisoDrive();
    return true;
  }
  // Si el usuario ha desconectado mientras subía, no hay nada que avisar
  if (!useAppStore.getState().isDriveConnected) return false;
  fallidos.add(nombre);
  avisar(resultado);
  return false;
}

/** Al conectar o desconectar la cuenta: el aviso anterior ya no vale. */
export function limpiarAvisoDrive() {
  fallidos.clear();
  useAppStore.getState().setDriveAviso(null);
  toast.dismiss(ID_AVISO);
}
