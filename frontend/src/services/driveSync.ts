// Subida a Google Drive con aviso. Antes el resultado de driveService.saveFile() se descartaba: la app decía
// «Guardado» aunque la conexión hubiera caducado (en la web, al recargar o al cabo de una hora) y a Drive no llegara nada.
import toast from "react-hot-toast";
import i18n from "@/i18n";
import { useAppStore } from "@/store/useAppStore";
import { driveService, CUALQUIER_VERSION, type ArchivoDrive } from "@/services/driveService";
import { fileManager } from "@/services/fileManager";

const ID_AVISO = "drive-sin-subir";
const colas = new Map<string, Promise<unknown>>();
const fallidos = new Set<string>();

function avisar(motivo: "sesion" | "error" | "conflicto") {
  useAppStore.getState().setDriveAviso(motivo);
  // Mismo id: el autoguardado puede fallar cada pocos segundos y no debe amontonar avisos
  toast.error(
    motivo === "sesion"
      ? i18n.t("toasts.googleDrive.sinSubirSesion", { defaultValue: "Este cambio no se ha subido a Google Drive porque la conexión ha caducado. Vuelve a conectar tu cuenta en Archivos › Nube." })
      : motivo === "conflicto"
        ? i18n.t("toasts.googleDrive.sinSubirConflicto", { defaultValue: "Este cambio no se ha subido: en Google Drive hay otra versión de este archivo. Elige con cuál te quedas en Archivos › Nube." })
        : i18n.t("toasts.googleDrive.sinSubirError", { defaultValue: "Este cambio no se ha subido a Google Drive. Comprueba la conexión: se volverá a intentar la próxima vez que guardes." }),
    { id: ID_AVISO, duration: 8000 },
  );
}

const anotarVersion = (nombre: string, version: string) =>
  useAppStore.setState((s) => ({ driveVersiones: { ...s.driveVersiones, [nombre]: version } }));

/** Ese archivo ya no tiene nada pendiente. Si era el último, se quita el aviso. */
function resuelto(nombre: string) {
  fallidos.delete(nombre);
  useAppStore.setState((s) => ({ driveConflictos: s.driveConflictos.filter((n) => n !== nombre) }));
  if (fallidos.size === 0) limpiarAvisoDrive();
}

/** Sube el fichero y devuelve si ha llegado a Drive. Si no llega, avisa. Las subidas de un mismo fichero van en fila,
 *  para que dos guardados seguidos no creen dos ficheros iguales ni gane el más antiguo. */
export async function subirADrive(nombre: string, contenido: string): Promise<boolean> {
  const anterior = colas.get(nombre) ?? Promise.resolve();
  const turno = anterior.then(async () => {
    const r = await driveService.saveFile(nombre, contenido, useAppStore.getState().driveVersiones[nombre]);
    // Antes de que empiece la siguiente subida de la fila, o tomaría la nuestra por la de otro equipo
    if (r.estado === "ok") anotarVersion(nombre, r.version);
    return r.estado;
  });
  colas.set(nombre, turno);
  const resultado = await turno;
  if (colas.get(nombre) === turno) colas.delete(nombre);

  if (resultado === "ok") {
    resuelto(nombre);
    return true;
  }
  // Si el usuario ha desconectado mientras subía, no hay nada que avisar
  if (!useAppStore.getState().isDriveConnected) return false;
  fallidos.add(nombre);
  if (resultado === "conflicto") {
    useAppStore.setState((s) => ({ driveConflictos: [...new Set([...s.driveConflictos, nombre])] }));
  }
  avisar(resultado);
  return false;
}

/** Al conectar o desconectar la cuenta: el aviso anterior ya no vale. */
export function limpiarAvisoDrive() {
  fallidos.clear();
  useAppStore.setState({ driveAviso: null, driveConflictos: [] });
  toast.dismiss(ID_AVISO);
}

const esCurso = (nombre: string) => /\.fpc$/i.test(nombre);

/** El usuario prefiere lo que tiene abierto: sustituye la versión que hay en Drive. */
export async function sustituirEnDrive(nombre: string): Promise<boolean> {
  anotarVersion(nombre, CUALQUIER_VERSION);
  resuelto(nombre);
  const s = useAppStore.getState();
  return (await (esCurso(nombre) ? s.saveCursoData() : s.saveModuleData())) === true;
}

/** Abre un archivo guardado en Drive como documento de trabajo: los siguientes guardados van a ese mismo archivo. */
export async function abrirDeDrive(archivo: ArchivoDrive): Promise<boolean> {
  const descarga = await driveService.descargar(archivo.id);
  if (typeof descarga === "string") {
    if (descarga === "sesion") useAppStore.getState().setDriveAviso("sesion");
    return false;
  }
  const curso = esCurso(archivo.name);
  const ok = curso
    ? await fileManager.importCurso(descarga.texto, archivo.name)
    : await fileManager.importProgramacion(descarga.texto, archivo.name);
  if (!ok) return false;

  const origen = { type: "local" as const, fileName: archivo.name };
  const vacio = { type: "none" as const };
  useAppStore.setState((s) => ({
    ...(curso ? { cursoFileSource: origen } : { pdFileSource: origen }),
    // Al salir de los datos de ejemplo, el otro documento de ejemplo no puede quedarse como si fuera propio
    ...(s.dataSource === "demo"
      ? {
          dataSource: "local" as const, groupFileSource: vacio,
          ...(curso ? { moduleData: null, activeModuleId: "", pdFileSource: vacio } : { cursoData: null, activeCursoId: "", cursoFileSource: vacio }),
        }
      : {}),
    driveVersiones: { ...s.driveVersiones, [archivo.name]: archivo.md5Checksum || CUALQUIER_VERSION },
  }));
  // Lo pendiente del documento de ese tipo que estaba abierto antes ya no tiene arreglo ni sentido
  [...fallidos].filter((n) => esCurso(n) === curso).forEach(resuelto);
  return true;
}
