/**
 * El proyecto: una programación y su curso, que se abren y se guardan juntos.
 *
 * En disco sigue habiendo tres archivos (.fpp, .fpc y el .fpg que los une), para poder compartir una programación sin el
 * alumnado o usarla en varios grupos. Aquí se tratan como uno solo: un «Guardar» escribe lo que haga falta.
 *
 * En el navegador, el permiso sobre los archivos no cabe en la caché del almacén (JSON) y se perdía al recargar: desde
 * entonces «Guardar» fallaba siempre. Se recuerda aparte, en IndexedDB, y al volver se recupera con un clic.
 */
import { get, set } from "idb-keyval";
import { isTauri } from "@tauri-apps/api/core";
import type { AppState, DirRef, FileRef } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import { fileManager } from "@/services/fileManager";
import {
  ensureReadWritePermission, fechaModificacion, getFileRefInDir, listDirFileNames, pickDirectory, readFile, readFileInDir,
  refValida, supportsFileSystemAccess, tienePermiso, writeFileInDir,
} from "@/services/fileBackend";
import { prepareCursoForExport, prepareProgramacionForExport } from "@/services/fileExport";
import { leerFichero, serializarParaGuardar, type AlmacenCifrado } from "@/services/cifradoEspacio";
import { addOrUpdateRecentModule } from "@/services/recentModules";
import { nombreArchivo } from "@/services/nombreArchivo";
import { subeADrive } from "@/services/subeADrive";
import { volcarTextosPendientes } from "@/utils/textosPendientes";

export type Documento = "programacion" | "curso";
export type ResultadoGuardar =
  | { estado: "guardado"; donde: "equipo" | "drive" }
  | { estado: "descargado" | "vacio" | "demo" | "cancelado" | "permiso" | "conflicto" | "error" };

interface Recuerdo { fileName: string; ref: FileRef; modificado: number }
interface Memoria { dir?: DirRef; programacion?: Recuerdo; curso?: Recuerdo }

const CLAVE = "cdd-proyecto-v1";
const DOCS: Documento[] = ["programacion", "curso"];
const estado = () => useAppStore.getState();
const almacen: AlmacenCifrado = { getState: () => estado(), setState: (p) => useAppStore.setState(p) };

const origen = (d: Documento, s: AppState = estado()) => (d === "programacion" ? s.pdFileSource : s.cursoFileSource);
const datos = (d: Documento, s: AppState = estado()): any => (d === "programacion" ? s.moduleData : s.cursoData);
const ponerOrigen = (d: Documento, fileName: string, fileRef: FileRef) =>
  useAppStore.setState(d === "programacion"
    ? { pdFileSource: { type: "local", fileName, fileRef } }
    : { cursoFileSource: { type: "local", fileName, fileRef } });
const exportar = (d: Documento, x: any) => (d === "programacion" ? prepareProgramacionForExport(x) : prepareCursoForExport(x));

/** La programación en blanco que cfp crea para que las pantallas no salgan vacías no es un documento del docente. */
const programacionVacia = (s: AppState) =>
  !s.moduleData || (!s.moduleData.info_modulo?.codigo && !(s.moduleData.df_ud || []).length && !(s.moduleData.df_ra || []).length);
const cursoVacio = (s: AppState) =>
  !s.cursoData || (!(s.cursoData.df_al || []).length && !Object.keys(s.cursoData.info_fechas || {}).length && !Object.keys(s.cursoData.horario || {}).length);

/** Documentos abiertos que merece la pena guardar. Un curso vacío solo cuenta si acompaña a una programación. */
export function documentosAbiertos(s: AppState = estado()): Documento[] {
  const r: Documento[] = [];
  if (!programacionVacia(s)) r.push("programacion");
  if (s.cursoData && (!cursoVacio(s) || r.length > 0)) r.push("curso");
  return r;
}

/** ¿Hay algo abierto que se perdería al abrir otro proyecto? */
export const hayTrabajoSinArchivo = (s: AppState = estado()) =>
  s.dataSource === "local" && !subeADrive(s) &&
  ((!programacionVacia(s) && !refValida(s.pdFileSource.fileRef)) || (!cursoVacio(s) && !refValida(s.cursoFileSource.fileRef)));

const limpio = (x: string) => x.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim();
const sinExtension = (x: string) => x.replace(/\.(fpg|fpp|fpc|json)$/i, "");

export function nombreProyecto(s: AppState = estado()): string {
  if (s.groupFileSource.type === "local" && s.groupFileSource.fileName) return sinExtension(s.groupFileSource.fileName).replace(/^G - /, "");
  const info = s.moduleData?.info_modulo;
  if (info?.codigo) return limpio([info.codigo, info.nombre].filter(Boolean).join(" - ")).slice(0, 80);
  const suelto = s.pdFileSource.fileName || s.cursoFileSource.fileName;
  return suelto ? sinExtension(suelto).replace(/^[PC] - /, "") : "";
}

// ── Memoria de los archivos entre visitas (solo en el navegador) ─────────────

const leerMemoria = async (): Promise<Memoria> => ((await get(CLAVE)) as Memoria | undefined) || {};

export async function recordarArchivos(): Promise<void> {
  if (isTauri()) return;
  const s = estado();
  if (s.dataSource !== "local") return;
  const m: Memoria = {};
  if (s.workspaceHandle && refValida(s.workspaceHandle)) m.dir = s.workspaceHandle;
  for (const d of DOCS) {
    const o = origen(d, s);
    if (o.type === "local" && o.fileName && refValida(o.fileRef)) {
      m[d] = { fileName: o.fileName, ref: o.fileRef!, modificado: await fechaModificacion(o.fileRef!) };
    }
  }
  if (m.dir || m.programacion || m.curso) await set(CLAVE, m);
}

/** Lo que estaba abierto desde un archivo y ha perdido la conexión al recargar. */
async function porReconectar(): Promise<{ m: Memoria; docs: Documento[] }> {
  const s = estado();
  if (isTauri() || s.dataSource !== "local") return { m: {}, docs: [] };
  const m = await leerMemoria();
  const docs = DOCS.filter((d) => {
    const o = origen(d, s);
    return !!datos(d, s) && o.type === "local" && !refValida(o.fileRef) && m[d]?.fileName === o.fileName;
  });
  return { m, docs };
}

/** Al abrir cfp: si el navegador conserva el permiso, se reconecta solo; si no, se ofrece «Continuar». */
export async function reconectarAlAbrir(): Promise<void> {
  const { m, docs } = await porReconectar();
  if (!docs.length) return;
  const refs = [m.dir, ...docs.map((d) => m[d]!.ref)].filter(Boolean) as (DirRef | FileRef)[];
  const concedidos = await Promise.all(refs.map((r) => tienePermiso(r).catch(() => false)));
  if (concedidos.every(Boolean)) await reconectar();
  else useAppStore.setState({ archivosPorReconectar: true });
}

const igual = (a: any, b: any) => JSON.stringify({ ...a, __version__: 0 }) === JSON.stringify({ ...b, __version__: 0 });

/**
 * Recupera los archivos. Hay que llamarla desde un clic: el navegador puede pedir permiso.
 * Si el archivo ha cambiado por fuera desde el último guardado (otro equipo, Drive), no se pisa: se pregunta.
 */
export async function reconectar(): Promise<"ok" | "permiso" | "conflicto" | "error"> {
  const { m, docs } = await porReconectar();
  if (!docs.length) { useAppStore.setState({ archivosPorReconectar: false }); return "ok"; }
  try {
    if (m.dir && !(await ensureReadWritePermission(m.dir))) return "permiso";
    for (const d of docs) if (!(await ensureReadWritePermission(m[d]!.ref))) return "permiso";
    if (m.dir) useAppStore.setState({ workspaceHandle: m.dir });
    const conflictos: Documento[] = [];
    for (const d of docs) {
      const r = m[d]!;
      if ((await fechaModificacion(r.ref)) > r.modificado + 1500) {
        const leido = await leerFichero((await readFile(r.ref)).content, almacen);
        if (leido === null) return "error";
        const enDisco = Array.isArray(leido) ? leido[0] : leido;
        if (!igual(exportar(d, enDisco), exportar(d, datos(d)))) { conflictos.push(d); continue; }
      }
      ponerOrigen(d, r.fileName, r.ref);
    }
    useAppStore.setState({ archivosPorReconectar: conflictos.length > 0, conflictosLocales: conflictos });
    if (conflictos.length) return "conflicto";
    await escribirAbiertos();
    return "ok";
  } catch (e) {
    console.error("No se han podido recuperar los archivos", e);
    return "error";
  }
}

/** Resuelve un conflicto: «equipo» abre el archivo del disco; «navegador» conserva lo de cfp y deja una copia del otro. */
export async function resolverConflicto(d: Documento, elegido: "equipo" | "navegador"): Promise<boolean> {
  const m = await leerMemoria();
  const r = m[d];
  if (!r) return false;
  try {
    const { content } = await readFile(r.ref);
    if (elegido === "equipo") {
      const ok = d === "programacion" ? await fileManager.importProgramacion(content, r.fileName) : await fileManager.importCurso(content, r.fileName);
      if (!ok) return false;
    } else if (m.dir) {
      const ext = /\.[^.]+$/.exec(r.fileName)?.[0] || "";
      await writeFileInDir(m.dir, await nombreLibre(m.dir, `${sinExtension(r.fileName)} (copia del equipo)${ext}`), content);
    }
    ponerOrigen(d, r.fileName, r.ref);
    const quedan = estado().conflictosLocales.filter((x) => x !== d);
    useAppStore.setState({ conflictosLocales: quedan, archivosPorReconectar: quedan.length > 0 });
    return quedan.length > 0 ? true : await escribirAbiertos();
  } catch (e) {
    console.error("No se ha podido resolver el conflicto", e);
    return false;
  }
}

// ── Guardar ─────────────────────────────────────────────────────────────────

async function nombreLibre(dir: DirRef, nombre: string): Promise<string> {
  const ext = /\.[^.]+$/.exec(nombre)?.[0] || "";
  const base = sinExtension(nombre);
  for (let n = 1; ; n++) {
    const x = n === 1 ? `${base}${ext}` : `${base} (${n})${ext}`;
    try { await getFileRefInDir(dir, x); } catch (e: any) {
      if (e?.name === "NotFoundError") return x;
      throw e;
    }
  }
}

function nombrePropuesto(d: Documento): string {
  const s = estado();
  const ext = d === "programacion" ? "fpp" : "fpc";
  const o = origen(d, s);
  if (o.type === "local" && o.fileName) return `${sinExtension(o.fileName)}.${ext}`;
  if (o.fileName && /\.(fpp|fpc|json)$/i.test(o.fileName)) return `${limpio(sinExtension(o.fileName))}.${ext}`;
  const info = s.moduleData?.info_modulo;
  if (d === "programacion" && info?.codigo) return `P - ${nombreProyecto()}.fpp`;
  if (d === "curso" && info?.codigo) return `C - ${cursoAcademico()} - ${info.codigo}.fpc`;
  return nombreArchivo(d);
}

export function cursoAcademico(hoy = new Date()): string {
  const y = hoy.getMonth() < 6 ? hoy.getFullYear() - 1 : hoy.getFullYear();
  return `${y}-${String(y + 1).slice(-2)}`;
}

/** Escribe los documentos que ya tienen archivo (o van a Drive). */
async function escribirAbiertos(): Promise<boolean> {
  let ok = true;
  for (const d of documentosAbiertos()) {
    if (!refValida(origen(d).fileRef) && !subeADrive(estado())) continue;
    ok = (d === "programacion" ? await fileManager.saveProgramacion() : await fileManager.saveCurso()) && ok;
  }
  if (ok) useAppStore.setState({ guardadoEn: Date.now() });
  await recordarArchivos().catch(() => {});
  return ok;
}

/** El .fpg que une programación y curso. Solo si los dos están en la carpeta del proyecto. */
async function guardarGrupo(dir: DirRef): Promise<void> {
  const s = estado();
  const p = s.pdFileSource.fileName, c = s.cursoFileSource.fileName;
  if (!p || !c || programacionVacia(s) || !s.cursoData) return;
  try { await getFileRefInDir(dir, p); await getFileRefInDir(dir, c); } catch { return; }
  let nombre = s.groupFileSource.type === "local" ? s.groupFileSource.fileName : undefined;
  let previo: any = {};
  if (nombre) {
    try { previo = JSON.parse((await readFileInDir(dir, nombre)).content); } catch { nombre = undefined; }
  }
  if (nombre && previo.archivos?.programacion === p && previo.archivos?.curso === c) return;
  if (!nombre) nombre = await nombreLibre(dir, `G - ${nombreProyecto()} - ${cursoAcademico()}.fpg`);
  const grupo = {
    curso_academico: cursoAcademico(), ...previo, tipo: "GRUPO", id: nombre,
    nombre: previo.nombre || sinExtension(nombre).replace(/^G - /, ""), archivos: { ...previo.archivos, programacion: p, curso: c },
  };
  const fileRef = await writeFileInDir(dir, nombre, JSON.stringify(grupo, null, 2));
  useAppStore.setState({ groupFileSource: { type: "local", fileName: nombre, fileRef } });
  addOrUpdateRecentModule({ id: nombre, nombre: grupo.nombre, tipo: "grupo", fileName: nombre, dirRef: dir }).catch(() => {});
}

/** El único «Guardar». Hay que llamarlo desde un clic o una tecla: puede pedir permiso o carpeta. */
export async function guardarProyecto(): Promise<ResultadoGuardar> {
  volcarTextosPendientes();
  if (estado().dataSource === "demo") return { estado: "demo" };
  if (!documentosAbiertos().length) return { estado: "vacio" };
  if (estado().archivosPorReconectar) {
    const r = await reconectar();
    if (r !== "ok") return { estado: r };
  }
  const sinArchivo = documentosAbiertos().filter((d) => !refValida(origen(d).fileRef));
  const aDrive = subeADrive(estado());
  try {
    if (sinArchivo.length && !aDrive) {
      if (!supportsFileSystemAccess()) {
        for (const d of documentosAbiertos()) {
          if (d === "programacion") await fileManager.downloadProgramacion();
          else await fileManager.downloadCurso();
        }
        return { estado: "descargado" };
      }
      let dir = estado().workspaceHandle;
      if (dir && !(await ensureReadWritePermission(dir))) return { estado: "permiso" };
      if (!dir) dir = await pickDirectory();
      if (!dir) return { estado: "cancelado" };
      useAppStore.setState({ workspaceHandle: dir });
      // Si en la carpeta está el archivo del que venía (se perdió la conexión en una visita anterior), se usa ese, no una copia
      const m: Memoria = { ...(await leerMemoria()), dir };
      let recuperable = false;
      for (const d of sinArchivo) {
        const o = origen(d);
        if (o.type !== "local" || !o.fileName) continue;
        try { m[d] = { fileName: o.fileName, ref: await getFileRefInDir(dir, o.fileName), modificado: 0 }; recuperable = true; } catch { /* no está ahí */ }
      }
      if (recuperable && !isTauri()) {
        await set(CLAVE, m);
        const r = await reconectar();
        if (r !== "ok") return { estado: r };
      }
      for (const d of documentosAbiertos().filter((x) => !refValida(origen(x).fileRef))) {
        const texto = await serializarParaGuardar(exportar(d, datos(d)), almacen);
        if (texto === null) return { estado: "cancelado" };
        const nombre = await nombreLibre(dir, nombrePropuesto(d));
        ponerOrigen(d, nombre, await writeFileInDir(dir, nombre, texto));
      }
    }
    if (!(await escribirAbiertos())) return { estado: "error" };
    const dir = estado().workspaceHandle;
    if (dir && refValida(dir)) await guardarGrupo(dir);
    await recordarArchivos().catch(() => {});
    return { estado: "guardado", donde: refValida(estado().pdFileSource.fileRef) || refValida(estado().cursoFileSource.fileRef) ? "equipo" : "drive" };
  } catch (e: any) {
    if (e?.name === "NotAllowedError" || e?.name === "SecurityError") return { estado: "permiso" };
    console.error("Error al guardar el proyecto", e);
    return { estado: "error" };
  }
}

// ── Abrir ───────────────────────────────────────────────────────────────────

export interface ProyectoEnCarpeta { archivo: string; nombre: string; tipo: "proyecto" | "programacion" | "curso"; faltan?: string[] }

/** Proyectos de la carpeta y, detrás, las programaciones y cursos que no están en ninguno. */
export async function listarProyectos(dir: DirRef): Promise<ProyectoEnCarpeta[]> {
  const [grupos, pds, cursos] = await Promise.all([
    listDirFileNames(dir, { extensions: ["fpg"] }), listDirFileNames(dir, { extensions: ["fpp"] }), listDirFileNames(dir, { extensions: ["fpc"] }),
  ]);
  const usados = new Set<string>();
  const r: ProyectoEnCarpeta[] = [];
  for (const g of grupos) {
    try {
      const j = JSON.parse((await readFileInDir(dir, g)).content);
      const partes = [j.archivos?.programacion, j.archivos?.curso].filter(Boolean) as string[];
      partes.forEach((x) => usados.add(x));
      r.push({ archivo: g, nombre: sinExtension(g).replace(/^G - /, ""), tipo: "proyecto", faltan: partes.filter((x) => !pds.includes(x) && !cursos.includes(x) && !x.endsWith(".json")) });
    } catch { /* un .fpg dañado no impide ver los demás */ }
  }
  pds.filter((x) => !usados.has(x)).forEach((x) => r.push({ archivo: x, nombre: sinExtension(x).replace(/^P - /, ""), tipo: "programacion" }));
  cursos.filter((x) => !usados.has(x)).forEach((x) => r.push({ archivo: x, nombre: sinExtension(x).replace(/^C - /, ""), tipo: "curso" }));
  return r;
}

export async function abrirDeCarpeta(dir: DirRef, x: ProyectoEnCarpeta): Promise<boolean> {
  // Lo que está abierto y tiene archivo se guarda antes de cambiar; lo que no lo tiene, lo pregunta la pantalla
  volcarTextosPendientes();
  if (estado().dataSource === "local" && !estado().archivosPorReconectar) await escribirAbiertos().catch(() => false);
  let ok: boolean;
  if (x.tipo === "proyecto") ok = await fileManager.loadGroupFromWorkspace(dir, x.archivo);
  else if (x.tipo === "programacion") {
    ok = await fileManager.loadProgramacionFromWorkspace(dir, x.archivo);
    if (ok) useAppStore.setState({ groupFileSource: { type: "none" } });
  } else {
    const { content, ref } = await readFileInDir(dir, x.archivo);
    if (estado().dataSource === "demo") useAppStore.setState({ dataSource: "local", moduleData: null, activeModuleId: "", pdFileSource: { type: "none" } });
    ok = await fileManager.importCurso(content, x.archivo);
    if (ok) useAppStore.setState({ cursoFileSource: { type: "local", fileName: x.archivo, fileRef: ref }, groupFileSource: { type: "none" } });
  }
  if (ok) {
    useAppStore.setState({ archivosPorReconectar: false, conflictosLocales: [], guardadoEn: null });
    await recordarArchivos().catch(() => {});
  }
  return ok;
}

/** Firefox y Safari no dejan trabajar con una carpeta: se eligen los archivos (programación, curso o los dos) y se guardan descargándolos. */
export async function abrirArchivos(archivos: File[]): Promise<string[]> {
  volcarTextosPendientes();
  const abiertos: string[] = [];
  for (const f of archivos) {
    const texto = await f.text();
    const demo = estado().dataSource === "demo";
    const curso = /\.fpc$/i.test(f.name);
    if (!(curso ? await fileManager.importCurso(texto, f.name) : await fileManager.importProgramacion(texto, f.name))) continue;
    const origenNuevo = { type: "local" as const, fileName: f.name };
    // Al salir de los datos de ejemplo no se arrastra la otra mitad, que es inventada
    if (demo) useAppStore.setState(curso ? { moduleData: null, activeModuleId: "", pdFileSource: { type: "none" } } : { cursoData: null, activeCursoId: "", cursoFileSource: { type: "none" } });
    useAppStore.setState({ dataSource: "local", groupFileSource: { type: "none" }, ...(curso ? { cursoFileSource: origenNuevo } : { pdFileSource: origenNuevo }) });
    abiertos.push(f.name);
  }
  if (abiertos.length) useAppStore.setState({ archivosPorReconectar: false, conflictosLocales: [], guardadoEn: null });
  return abiertos;
}

export async function elegirCarpeta(): Promise<DirRef | null> {
  const dir = await pickDirectory();
  if (dir) { useAppStore.setState({ workspaceHandle: dir }); await recordarArchivos().catch(() => {}); }
  return dir;
}

/** Cómo está lo que hay abierto, para decirlo sin engañar. */
export function estadoGuardado(s: AppState): "demo" | "nada" | "reconectar" | "sin-archivo" | "drive" | "equipo" {
  if (s.dataSource === "demo") return "demo";
  const docs = documentosAbiertos(s);
  if (!docs.length) return "nada";
  if (s.archivosPorReconectar) return "reconectar";
  if (docs.every((d) => refValida(origen(d, s).fileRef))) return "equipo";
  return subeADrive(s) ? "drive" : "sin-archivo";
}
