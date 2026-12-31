import { repartoIgualitario } from '@/utils/calificaciones';
import { volcarTextosPendientes } from '@/utils/textosPendientes';
import { useAppStore } from "@/store/useAppStore";
import { ModuleData, CursoData, FileSource, DirRef, FileRef } from "@/types";
import { addOrUpdateRecentModule } from "@/services/recentModules";
import {
  pickOpenFile, pickSaveFile, pickDirectory, writeFile, readFile,
  listDirFileNames, readFileInDir, refValida, writeFileInDir,
} from "@/services/fileBackend";
import { prepareProgramacionForExport, prepareProgramacionAsTemplate, prepareCursoForExport } from "@/services/fileExport";
import { serializarParaGuardar, leerFichero, type AlmacenCifrado } from "@/services/cifradoEspacio";
import { getApiBase } from "@/services/apiBase";
import { nombreArchivo } from "@/services/nombreArchivo";
import { subeADrive } from "@/services/subeADrive";
export type DataSourceType = 'demo' | 'local';

// ─── Helpers ────────────────────────────────────────────────

/** Trigger browser download of a JSON string as a file */
function downloadJson(dataStr: string, filename: string) {
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Todos los de esa extensión, se llamen como se llamen; de los .json, solo los que llevan el prefijo de cfp. */
async function listarTipo(dir: DirRef, prefijo: string, ext: string): Promise<string[]> {
  const [propios, json] = await Promise.all([listDirFileNames(dir, { extensions: [ext] }), listDirFileNames(dir, { prefix: prefijo, extensions: ['json'] })]);
  return [...propios, ...json].sort();
}

const cursoEnBlanco = (): CursoData => ({
  df_al: [], df_sgmt: [], df_feoe: [], df_eval: [],
  daily_ledger: {}, attendance_ledger: {}, profesional_ledger: {},
  horario: {}, info_fechas: {}, calendar_notes: {}, planning_ledger: {}, plano_clase: {},
  __version__: 1,
});

const almacenCifrado: AlmacenCifrado = {
  getState: () => useAppStore.getState(),
  setState: (parcial) => useAppStore.setState(parcial),
};

/** Texto que se guarda, cifrado si el cifrado está activo. null = el usuario canceló al pedirle la clave. */
const serializeData = (data: any) => serializarParaGuardar(data, almacenCifrado);

// ─── DEMO prefetch cache ────────────────────────────────────
// Descarga los 3 JSON de la DEMO (fpg/fpp/fpc) en segundo plano tan pronto
// como se sabe que el WelcomeWizard se va a mostrar (sin datos locales
// todavia), sin esperar a que el usuario pulse "Probar con DEMO" -- ver
// prefetchDemoData(). loadDemoData() reutiliza esa misma promesa si ya esta
// en curso; si prefetchDemoData() nunca se llamo, o fallo, hace el fetch
// normal como si no existiera esta cache.
interface DemoBundle { groupData: any; pdData: any; cursoData: any }
const demoPrefetchCache = new Map<string, Promise<DemoBundle>>();

function resolveDemoGroupId(groupId?: string): string {
  if (!groupId || groupId === '0237' || groupId === '0237-1a') return '202526 G 1A-GM 0237-ICTVE.fpg';
  return groupId;
}

async function fetchDemoBundle(fpgName: string): Promise<DemoBundle> {
  const fpgRes = await fetch(`/demo/${encodeURIComponent(fpgName)}`);
  if (!fpgRes.ok) throw new Error(`Failed to fetch /demo/${fpgName}`);
  const groupData = JSON.parse(await fpgRes.text());
  if (groupData.tipo !== "GRUPO" || !groupData.archivos) throw new Error("Invalid .fpg format");

  const fppRes = await fetch(`/demo/${encodeURIComponent(groupData.archivos.programacion)}`);
  if (!fppRes.ok) throw new Error(`Failed to fetch /demo/${groupData.archivos.programacion}`);
  const pdData = JSON.parse(await fppRes.text());

  const fpcRes = await fetch(`/demo/${encodeURIComponent(groupData.archivos.curso)}`);
  if (!fpcRes.ok) throw new Error(`Failed to fetch /demo/${groupData.archivos.curso}`);
  const cursoDataArray = JSON.parse(await fpcRes.text());
  const cursoData = Array.isArray(cursoDataArray) ? cursoDataArray[0] : cursoDataArray;

  return { groupData, pdData, cursoData };
}

// ─── File Manager ───────────────────────────────────────────

export const fileManager = {

  // ── DEMO ────────────────────────────────────────────────

  /** Empieza a descargar los ficheros DEMO en segundo plano antes de que el
   * usuario pulse "Probar con DEMO" -- pensado para llamarse al montar el
   * WelcomeWizard (el primer instante en que se sabe que no hay datos
   * locales). Fire-and-forget: si falla, loadDemoData() simplemente
   * reintenta el fetch desde cero, como si esta funcion no se hubiera
   * llamado nunca. */
  prefetchDemoData(groupId?: string): void {
    const fpgName = resolveDemoGroupId(groupId);
    if (demoPrefetchCache.has(fpgName)) return;
    const promise = fetchDemoBundle(fpgName);
    demoPrefetchCache.set(fpgName, promise);
    promise.catch(() => { demoPrefetchCache.delete(fpgName); });
  },

  /** `soloSiSigueDemo`: para las cargas automáticas (efectos al abrir una página). Si mientras se descargan los ficheros el usuario
   * pasa a datos reales, no se vuelve a «demo» al terminar. Las cargas pedidas por el usuario («Recargar demo», elegir una demo) lo dejan en false. */
  async loadDemoData(groupId?: string, soloSiSigueDemo = false): Promise<void> {
    const fpgName = resolveDemoGroupId(groupId);
    const moduleCode = fpgName.includes('0223') ? '0223' : '0237';

    try {
      // Reutiliza el prefetch si ya esta en curso/listo (ver
      // prefetchDemoData); se borra de la cache al consumirse para que una
      // segunda carga de la DEMO (p.ej. "restablecer datos DEMO") siempre
      // traiga un objeto fresco y no reutilice el mismo pdData/cursoData
      // que el resto de la app pueda haber mutado mientras tanto.
      const bundlePromise = demoPrefetchCache.get(fpgName) || fetchDemoBundle(fpgName);
      demoPrefetchCache.delete(fpgName);
      const { groupData, pdData, cursoData } = await bundlePromise;
      if (soloSiSigueDemo && useAppStore.getState().dataSource !== 'demo') return;

      // Extract IDs
      const pdId = pdData.id || `${moduleCode}-pd`;
      const cursoId = cursoData.id || `${moduleCode}-curso`;

      // Set state -- en una sola llamada a setState (no 8 store.setXxx()
      // sueltas): cada set() individual dispara su propia escritura async a
      // IndexedDB (persist middleware), y si el usuario navega/recarga muy
      // rapido tras cargar la DEMO, solo la primera escritura (con
      // dataSource pero sin activeModuleId/moduleData todavia) llega a
      // completarse -- la recarga siguiente rehidrata ese estado a medias
      // ("No hay programación cargada" hasta cambiar de pestaña). Un unico
      // set() = una unica escritura atomica con el estado ya completo.
      useAppStore.setState({
        dataSource: "demo",
        activeModuleId: pdId,
        moduleData: pdData,
        activeCursoId: cursoId,
        cursoData: cursoData,
        // Demo files have no local file handle, but we store the filename for UI
        pdFileSource: { type: 'none', fileName: groupData.archivos.programacion },
        cursoFileSource: { type: 'none', fileName: groupData.archivos.curso },
        groupFileSource: { type: 'none', fileName: fpgName },
      });

    } catch (e) {
      console.error("Error loading demo data from fpg:", e);
    }
  },

  /** Create a blank Programación + Curso (local-first, no backend write) so REALES
   * pages render normally with no data loaded yet. Defaults to "sin nombre"; pass
   * pdName/cursoName to seed a named Archivos instead (used by the welcome wizard's
   * "Crear mis archivos" flow). */
  createBlankLocalData(pdName?: string, cursoName?: string): void {
    const pdId = pdName ? `${pdName}-pd` : 'sin-nombre-pd';
    const pdLabel = pdName ? `Programación ${pdName}` : 'Programación sin nombre';
    const cursoId = pdName ? `${pdName}-curso-${cursoName || ''}` : 'sin-nombre-curso';
    const cursoLabel = cursoName ? `Curso ${cursoName}` : 'Curso sin nombre';

    // Una sola llamada a setState -- ver nota en loadDemoData() sobre por
    // que varias store.setXxx() sueltas pueden persistir a medias si el
    // usuario navega justo despues.
    useAppStore.setState({
      activeModuleId: pdId,
      moduleData: {
        info_modulo: { nombre: pdLabel },
        df_ud: [], df_sesiones: [], df_ra: [], df_ce: [], df_tareas: [], df_act: [],
        df_instr: [], df_indicadores: [], df_rubricas: [],
        dual_regimen: 'ninguno', eqavet_evaluacion: {}, config_contexto: {},
      },
      pdFileSource: { type: 'new', fileName: pdLabel },
      activeCursoId: cursoId,
      cursoData: {
        df_al: [], df_eval: [], daily_ledger: {}, attendance_ledger: {},
        horario: {}, info_fechas: {}, plano_clase: {},
      },
      cursoFileSource: { type: 'new', fileName: cursoLabel },
      groupFileSource: { type: 'new', fileName: pdName ? `Grupo ${pdName}` : 'Grupo sin nombre' },
    });
  },

  // ── NEW (Wizard) ────────────────────────────────────────

  /** Create a new empty programación from catalog data */
  async createNewProgramacion(moduleCode: string, moduleName: string, extras?: Record<string, any>): Promise<boolean> {
    try {
      // Fetch RA/CE from catalog
      let df_ra: any[] = [];
      let df_ce: any[] = [];
      try {
        const degreeCode = extras?.titulo_codigo;
        const url = degreeCode
          ? `${getApiBase()}/api/catalog/module/${moduleCode}?degree_code=${encodeURIComponent(degreeCode)}`
          : `${getApiBase()}/api/catalog/module/${moduleCode}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          if (json.status === 'success' && json.data?.ra) {
            const apiRas = json.data.ra;
            df_ra = apiRas.map((r: any) => ({
              id_ra: r.id,
              desc_ra: r.descripcion,
              Descripción: r.descripcion,
              peso_ra: 0,
              "Peso (%)": 0,
              is_dual: false,
            }));
            df_ce = [];
            apiRas.forEach((r: any) => {
              if (r.ce && r.ce.length > 0) {
                const pesos = repartoIgualitario(r.ce.length); // suman 100 (con 9 criterios, 99 si se reparte en enteros iguales)
                r.ce.forEach((c: any, i: number) => {
                  df_ce.push({
                    id_ce: c.id,
                    CE: c.id,
                    id_ra: r.id,
                    RA: r.id,
                    desc_ce: c.descripcion,
                    Descripción: c.descripcion,
                    peso_ce: pesos[i],
                    "Peso (%)": pesos[i],
                    is_dual: false,
                    UD: "",
                  });
                });
              }
            });
          }
        }
      } catch (err) {
        console.warn("Could not fetch catalog for module", moduleCode, err);
      }

      const newModuleData: ModuleData = {
        df_ud: [],
        df_sesiones: [],
        df_ra,
        df_ce,
        df_tareas: [],
        df_act: [],
        df_instr: [],
        df_pr: [],
        df_dua: [],
        df_contingencia: [],
        df_ace: [],
        info_modulo: {
          codigo: moduleCode,
          nombre: moduleName,
          ...(extras || {})
        },
        config_contexto: {},
        config_aula: {},
        config_redondeo: {},
        dual_regimen: "ninguno",
        eqavet_evaluacion: {},
        __version__: 1,
      };

      const id = `${moduleCode}-pd`;
      const { cursoAcademico } = await import('@/services/proyecto');
      const cursoFile = `C - ${cursoAcademico()} - ${moduleCode}.fpc`;
      const fileName = `P - ${moduleCode} - ${moduleName.replace(/[\\/:*?"<>|]/g, '')}.fpp`;

      // Un unico setState atomico (dataSource + activeModuleId + moduleData
      // juntos) -- ver nota en loadDemoData(): si se hiciera setDataSource("local")
      // por separado antes del fetch al catalogo, una navegacion/recarga durante
      // ese fetch podria persistir dataSource="local" sin moduleData todavia.
      useAppStore.setState({
        dataSource: "local",
        activeModuleId: id,
        moduleData: newModuleData,
        pdFileSource: { type: 'new', fileName },
        // Proyecto nuevo: su curso empieza en blanco. Antes se quedaba el que hubiera abierto, también el de ejemplo con su alumnado
        activeCursoId: cursoFile,
        cursoData: cursoEnBlanco(),
        cursoFileSource: { type: 'new', fileName: cursoFile },
        groupFileSource: { type: 'none' },
        archivosPorReconectar: false,
        conflictosLocales: [],
        guardadoEn: null,
      });

      // Con la carpeta ya elegida, los archivos se crean al momento
      if (useAppStore.getState().workspaceHandle) {
        const { guardarProyecto } = await import('@/services/proyecto');
        await guardarProyecto();
      }

      return true;
    } catch (e) {
      console.error("Error creating new programación", e);
      return false;
    }
  },

  /** Clone the currently active programación into a new independent .fpp
   * (item 32, "Nuevo curso a partir de esta programación"): switches the
   * active moduleData/pdFileSource to the clone so the teacher edits the
   * copy, not the original. Sin usuarios reales de estos ficheros todavía,
   * así que no hace falta preservar el id/nombre original más allá de un
   * sufijo legible. */
  async cloneProgramacion(suffix: string): Promise<boolean> {
    const store = useAppStore.getState();
    const { moduleData, activeModuleId } = store;
    if (!moduleData) return false;

    const cloned: ModuleData = JSON.parse(JSON.stringify(moduleData));
    const newId = `${activeModuleId || 'pd'}-${suffix}`.replace(/[\\/:*?"<>|]/g, '');
    const fileName = `P - ${newId}.fpp`;

    useAppStore.setState({ activeModuleId: newId, moduleData: cloned });

    const dir = store.workspaceHandle;
    if (dir) {
      try {
        const fileRef = await writeFileInDir(dir, fileName, JSON.stringify(cloned, null, 2));
        useAppStore.getState().setPdFileSource({ type: 'local', fileName, fileRef });
      } catch (e) {
        console.error("Failed to write cloned PD to workspace", e);
        useAppStore.getState().setPdFileSource({ type: 'new', fileName });
      }
    } else {
      useAppStore.getState().setPdFileSource({ type: 'new', fileName });
    }

    return true;
  },

  /** Create a new empty curso */
  async createNewCurso(cursoName: string, year: string): Promise<boolean> {
    const newCursoData = cursoEnBlanco();

    const fileName = `C - ${year} - ${cursoName.replace(/[\\/:*?"<>|]/g, '')}.fpc`;
    const id = fileName;

    // setState atomico (dataSource + activeCursoId + cursoData) -- ver nota
    // en loadDemoData().
    useAppStore.setState({ dataSource: "local", activeCursoId: id, cursoData: newCursoData });

    const dir = useAppStore.getState().workspaceHandle;
    const pdFileSource = useAppStore.getState().pdFileSource;
    if (dir) {
      try {
        const fileRef = await writeFileInDir(dir, fileName, JSON.stringify(newCursoData, null, 2));
        useAppStore.getState().setCursoFileSource({ type: 'local', fileName, fileRef });

        // Also create the Group file
        const groupFileName = `G - ${cursoName.replace(/[\\/:*?"<>|]/g, '')} - ${year}.fpg`;

        let relatedPd = "";
        if (pdFileSource.type === 'local' && pdFileSource.fileName) {
          relatedPd = pdFileSource.fileName;
        }

        const groupData = {
          tipo: "GRUPO",
          id: groupFileName,
          nombre: cursoName,
          curso_academico: year,
          archivos: {
            programacion: relatedPd,
            curso: fileName
          }
        };

        await writeFileInDir(dir, groupFileName, JSON.stringify(groupData, null, 2));

        addOrUpdateRecentModule({
          id: groupFileName, nombre: cursoName,
          tipo: 'grupo', fileName: groupFileName, dirRef: dir,
        }).catch(() => {});

      } catch (e) {
        console.error("Failed to write new Curso to workspace", e);
        useAppStore.getState().setCursoFileSource({ type: 'new', fileName });
      }
    } else {
      useAppStore.getState().setCursoFileSource({ type: 'new', fileName });
    }

    return true;
  },

  /** Create a new curso with demo data (appends " Demo" to student last names) */
  async createNewCursoFromDemo(cursoName: string, year: string): Promise<boolean> {
    const store = useAppStore.getState();
    const activeModuleId = store.activeModuleId;
    if (!activeModuleId) return false;

    // Fetch demo curso data from the real .fpc demo file matching the active module
    const demoFileName = activeModuleId.includes('0223')
      ? '202526 C 2-GM 0223-OA.fpc'
      : '202526 C 1A-GM 0237-ICTVE.fpc';
    let demoCursoData: any;
    try {
      const res = await fetch(`/demo/${encodeURIComponent(demoFileName)}`);
      if (!res.ok) throw new Error('Failed to fetch demo curso');
      const cursoArray = await res.json();
      demoCursoData = Array.isArray(cursoArray) ? cursoArray[0] : cursoArray;
    } catch (e) {
      console.error("Error fetching demo curso for new curso:", e);
      return false;
    }

    const newCursoData: CursoData = JSON.parse(JSON.stringify(demoCursoData));
    
    if (newCursoData.df_al) {
      newCursoData.df_al.forEach((al: any) => {
        if (al.Apellidos) {
          al.Apellidos = al.Apellidos + " Demo";
        } else {
          al.Apellidos = "Demo";
        }
      });
    }
    
    // Convert to version 1 to start fresh
    newCursoData.__version__ = 1;

    // We want the ID to start with 0237 so Header formats it correctly
    const id = `0237-demo-${year}`;

    // Update store with new curso -- setState atomico, ver nota en loadDemoData().
    useAppStore.setState({
      dataSource: "local",
      activeCursoId: id,
      cursoData: newCursoData,
      cursoFileSource: { type: 'new', fileName: `${id}.fpc` },
    });
    return true;
  },

  // ── OPEN (File picker + drag & drop) ────────────────────

  /** Open file via file picker (preserves ref for save) */
  async openProgramacionWithHandle(): Promise<boolean> {
    const picked = await pickOpenFile({ description: 'Programación Cuaderno FP', extensions: ['fpp', 'json'] });
    if (!picked) return false; // User cancelled
    const { ref, name, content } = picked;
    const success = await this.importProgramacion(content, name);
    if (success) {
      const store = useAppStore.getState();
      store.setPdFileSource({ type: 'local', fileRef: ref, fileName: name });
      addOrUpdateRecentModule({
        id: name, nombre: name.replace(/\.(fpp|json)$/i, ''),
        tipo: 'programacion', fileName: name, fileRef: ref,
      }).catch(() => {});
    }
    return success;
  },

  /** Reopen a programación from an already-held FileRef (ítem 35,
   * "Módulos recientes" — evita volver a mostrar el selector de fichero si el
   * permiso sigue vigente). Deja propagar el error (p.ej. NotFoundError si el
   * fichero se movió/borró) en vez de tragárselo — el llamador (el panel de
   * recientes) necesita distinguir "no se encuentra" de otros fallos para
   * decidir si quita la entrada o no. */
  async openProgramacionFromHandle(ref: FileRef): Promise<boolean> {
    const { name, content } = await readFile(ref);
    const success = await this.importProgramacion(content, name);
    if (success) {
      useAppStore.getState().setPdFileSource({ type: 'local', fileRef: ref, fileName: name });
    }
    return success;
  },

  /** Reopen a curso from an already-held FileRef (ítem 35). Ver
   * nota de openProgramacionFromHandle sobre por qué no atrapa el error. */
  async openCursoFromHandle(ref: FileRef): Promise<boolean> {
    const { name, content } = await readFile(ref);
    const success = await this.importCurso(content, name);
    if (success) {
      useAppStore.getState().setCursoFileSource({ type: 'local', fileRef: ref, fileName: name });
    }
    return success;
  },

  /** Open curso via file picker */
  async openCursoWithHandle(): Promise<boolean> {
    const picked = await pickOpenFile({ description: 'Curso Cuaderno FP', extensions: ['fpc', 'json'] });
    if (!picked) return false;
    const { ref, name, content } = picked;
    const success = await this.importCurso(content, name);
    if (success) {
      const store = useAppStore.getState();
      store.setCursoFileSource({ type: 'local', fileRef: ref, fileName: name });
      addOrUpdateRecentModule({
        id: name, nombre: name.replace(/\.(fpc|json)$/i, ''),
        tipo: 'curso', fileName: name, fileRef: ref,
      }).catch(() => {});
    }
    return success;
  },

  // ── WORKSPACE (Directory picking for groups) ────────────────────

  async openWorkspaceDirectory(): Promise<DirRef | null> {
    const dir = await pickDirectory();
    if (dir) useAppStore.getState().setWorkspaceHandle(dir);
    return dir;
  },

  async scanGroupsInWorkspace(dir: DirRef): Promise<string[]> {
    try {
      return await listarTipo(dir, 'G - ', 'fpg');
    } catch (e) {
      console.error("Error scanning groups", e);
      return [];
    }
  },

  async scanWorkspaceFiles(dir: DirRef): Promise<{grupos: string[], programaciones: string[], cursos: string[]}> {
    try {
      const [grupos, programaciones, cursos] = await Promise.all([
        listarTipo(dir, 'G - ', 'fpg'),
        listarTipo(dir, 'P - ', 'fpp'),
        listarTipo(dir, 'C - ', 'fpc'),
      ]);
      return { grupos, programaciones, cursos };
    } catch (e) {
      console.error("Error scanning workspace files", e);
      return { grupos: [], programaciones: [], cursos: [] };
    }
  },

  async loadGroupFromWorkspace(dir: DirRef, groupFileName: string): Promise<boolean> {
    try {
      const { content: groupText, ref: groupRef } = await readFileInDir(dir, groupFileName);
      const groupData = JSON.parse(groupText);

      // Formato real del .fpg: { tipo: "GRUPO", archivos: { programacion, curso } } (ver createGroup y los .fpg de demo)
      const archivosGrupo = groupData.archivos;
      if (groupData.tipo !== 'GRUPO' || !(archivosGrupo?.programacion || archivosGrupo?.curso)) {
        throw new Error("Invalid group file format");
      }
      // Un grupo hecho sin curso o sin programación también se abre, con lo que tenga
      if (!archivosGrupo.curso) return await this.loadProgramacionFromWorkspace(dir, archivosGrupo.programacion);
      if (!archivosGrupo.programacion) throw new Error('El grupo no tiene programación');

      // Read Programacion
      const pdFileName = archivosGrupo.programacion.endsWith('.fpp') || archivosGrupo.programacion.endsWith('.json') ? archivosGrupo.programacion : `${archivosGrupo.programacion}.fpp`;
      const { content: pdText, ref: pdRef } = await readFileInDir(dir, pdFileName);

      // Read Curso
      const cursoFileName = archivosGrupo.curso.endsWith('.fpc') || archivosGrupo.curso.endsWith('.json') ? archivosGrupo.curso : `${archivosGrupo.curso}.fpc`;
      const { content: cursoText, ref: cursoRef } = await readFileInDir(dir, cursoFileName);

      // Set Source explicitly to local to break away from demo
      useAppStore.getState().setDataSource('local');

      // Import them into state
      const pdSuccess = await this.importProgramacion(pdText, pdFileName);
      const cursoSuccess = await this.importCurso(cursoText, cursoFileName);

      if (pdSuccess && cursoSuccess) {
        // Also update file sources to use these refs for saving -- setState
        // atomico, ver nota en loadDemoData().
        useAppStore.setState({
          pdFileSource: { type: 'local', fileRef: pdRef, fileName: pdFileName },
          cursoFileSource: { type: 'local', fileRef: cursoRef, fileName: cursoFileName },
          groupFileSource: { type: 'local', fileRef: groupRef, fileName: groupFileName },
        });
        addOrUpdateRecentModule({
          id: groupFileName, nombre: groupData.nombre || groupFileName.replace(/\.(fpg|json)$/i, ''),
          tipo: 'grupo', fileName: groupFileName, dirRef: dir,
        }).catch(() => {});
        return true;
      }
      return false;
    } catch (e) {
      console.error("Error loading group", e);
      return false;
    }
  },

  async loadProgramacionFromWorkspace(dir: DirRef, pdFileName: string): Promise<boolean> {
    try {
      const { content: pdText, ref: pdRef } = await readFileInDir(dir, pdFileName);

      useAppStore.getState().setDataSource('local');
      const pdSuccess = await this.importProgramacion(pdText, pdFileName);

      if (pdSuccess) {
        // setState atomico (incluye el "descargar" el curso anterior) -- ver
        // nota en loadDemoData().
        useAppStore.setState({
          pdFileSource: { type: 'local', fileRef: pdRef, fileName: pdFileName },
          activeCursoId: "",
          cursoData: null,
          cursoFileSource: { type: 'none' },
        });
        return true;
      }
      return false;
    } catch (e) {
      console.error("Error loading programacion", e);
      return false;
    }
  },

  // ── SAVE (overwrite original) ───────────────────────────

  /** Save programación: overwrite original file if available, always sync Drive */
  async saveProgramacion(): Promise<boolean> {
    volcarTextosPendientes();
    const store = useAppStore.getState();
    const { activeModuleId, moduleData, pdFileSource } = store;
    if (!activeModuleId || !moduleData) return false;

    const exportData = prepareProgramacionForExport(moduleData);
    const jsonStr = await serializeData(exportData);
    if (jsonStr === null) return false;

    let localSaved = false;

    // 1. Overwrite original file
    if (pdFileSource.type === 'local' && pdFileSource.fileRef && refValida(pdFileSource.fileRef)) {
      try {
        await writeFile(pdFileSource.fileRef, jsonStr);
        localSaved = true;
      } catch (e: any) {
        if (e?.name !== 'AbortError') console.error("Error saving to local file", e);
        return false;
      }
    }

    // 2. Sync to Google Drive if connected
    if (subeADrive(useAppStore.getState())) {
      const { subirADrive } = await import('@/services/driveSync');
      const subido = await subirADrive(nombreArchivo('programacion'), jsonStr);
      if (!subido && !localSaved) return false;
    }

    // 3. Update version
    // Lo que haya ahora, no lo de antes de escribir: si se siguió editando mientras guardaba, no se pierde
    const ahora = useAppStore.getState().moduleData || moduleData;
    store.setModuleData({ ...ahora, __version__: (ahora.__version__ || 0) + 1 });
    return true;
  },

  /** Save curso: overwrite original file if available, always sync Drive */
  async saveCurso(): Promise<boolean> {
    volcarTextosPendientes();
    const store = useAppStore.getState();
    const { activeCursoId, cursoData, cursoFileSource } = store;
    if (!activeCursoId || !cursoData) return false;

    const exportData = prepareCursoForExport(cursoData);
    const jsonStr = await serializeData(exportData);
    if (jsonStr === null) return false;

    let localSaved = false;

    // 1. Overwrite original file
    if (cursoFileSource.type === 'local' && cursoFileSource.fileRef && refValida(cursoFileSource.fileRef)) {
      try {
        await writeFile(cursoFileSource.fileRef, jsonStr);
        localSaved = true;
      } catch (e: any) {
        if (e?.name !== 'AbortError') console.error("Error saving to local curso file", e);
        return false;
      }
    }

    // 2. Sync to Google Drive if connected
    if (subeADrive(useAppStore.getState())) {
      const { subirADrive } = await import('@/services/driveSync');
      const subido = await subirADrive(nombreArchivo('curso'), jsonStr);
      if (!subido && !localSaved) return false;
    }

    // 3. Update version
    const ahora = useAppStore.getState().cursoData || cursoData;
    store.setCursoData({ ...ahora, __version__: (ahora.__version__ || 0) + 1 });
    return true;
  },

  // ── SAVE AS (new destination) ───────────────────────────

  /** Save programación as a new file (always downloads) */
  async saveAsProgramacion(): Promise<boolean> {
    const store = useAppStore.getState();
    const { activeModuleId, moduleData } = store;
    if (!activeModuleId || !moduleData) return false;

    const jsonStr = await serializeData(prepareProgramacionForExport(moduleData));
    if (jsonStr === null) return false;

    const picked = await pickSaveFile(nombreArchivo('programacion'), { description: 'Programación Cuaderno FP', extensions: ['fpp'] });
    if (!picked) return false;

    try {
      await writeFile(picked.ref, jsonStr);
      store.setPdFileSource({ type: 'local', fileRef: picked.ref, fileName: picked.name });
      return true;
    } catch (e: any) {
      if (e?.name === 'AbortError') return false;
      console.error("Error in save as programación", e);
      return false;
    }
  },

  /** Save curso as a new file (always downloads) */
  async saveAsCurso(): Promise<boolean> {
    const store = useAppStore.getState();
    const { activeCursoId, cursoData } = store;
    if (!activeCursoId || !cursoData) return false;

    const jsonStr = await serializeData(prepareCursoForExport(cursoData));
    if (jsonStr === null) return false;

    const picked = await pickSaveFile(nombreArchivo('curso'), { description: 'Curso Cuaderno FP', extensions: ['fpc'] });
    if (!picked) return false;

    try {
      await writeFile(picked.ref, jsonStr);
      store.setCursoFileSource({ type: 'local', fileRef: picked.ref, fileName: picked.name });
      return true;
    } catch (e: any) {
      if (e?.name === 'AbortError') return false;
      console.error("Error in save as curso", e);
      return false;
    }
  },

  // ── DOWNLOAD COPY (always downloads, doesn't change source) ──

  /** Download a copy of programación (legacy export) */
  async downloadProgramacion() {
    const { moduleData } = useAppStore.getState();
    if (!moduleData) return;
    const exportData = prepareProgramacionForExport(moduleData);
    const jsonStr = await serializeData(exportData);
    if (jsonStr !== null) downloadJson(jsonStr, nombreArchivo('programacion'));
  },

  /** Descarga la programación como PLANTILLA para compartir: sin centro, profesorado,
   * contexto del grupo ni medidas por alumno (ver prepareProgramacionAsTemplate). */
  downloadPlantilla() {
    const { activeModuleId, moduleData } = useAppStore.getState();
    if (!moduleData) return;
    const exportData = prepareProgramacionAsTemplate(moduleData);
    downloadJson(JSON.stringify(exportData, null, 2), `${activeModuleId || 'programacion'}-plantilla.fpp`);
  },

  /** Download a copy of curso (legacy export) */
  async downloadCurso() {
    const { cursoData } = useAppStore.getState();
    if (!cursoData) return;
    const exportData = prepareCursoForExport(cursoData);
    const jsonStr = await serializeData(exportData);
    if (jsonStr !== null) downloadJson(jsonStr, nombreArchivo('curso'));
  },

  // ── IMPORT (from text, used by open + drag & drop) ──────

  async importProgramacion(jsonStr: string, filename: string): Promise<boolean> {
    try {
      let parsed = await leerFichero(jsonStr, almacenCifrado);
      if (parsed === null) return false;

      parsed = Array.isArray(parsed) ? parsed[0] : parsed;
      if (!parsed || !parsed.df_ud) return false;

      // El identificador empieza por el código del módulo: con él se busca en el catálogo. Sacado del nombre del archivo, «P - 0237 - …» daba «P»
      const id = parsed.info_modulo?.codigo ? `${parsed.info_modulo.codigo}-pd` : filename.replace('.fpp', '').replace('.json', '') || "imported-pd";

      // Fetch curriculum to reconstruct descriptions
      const moduleCode = parsed.info_modulo?.codigo || id.split('-')[0];
      try {
        const degreeCode = parsed.info_modulo?.titulo_codigo;
        const url = degreeCode
          ? `${getApiBase()}/api/catalog/module/${moduleCode}?degree_code=${encodeURIComponent(degreeCode)}`
          : `${getApiBase()}/api/catalog/module/${moduleCode}`;
        const res = await fetch(url);
        if (res.ok) {
          const catalogData = await res.json();
          if (catalogData.status === 'success' && catalogData.data) {
            const apiRas = catalogData.data.ra;

            // Reconstruct RAs
            if (parsed.df_ra && Array.isArray(parsed.df_ra)) {
              parsed.df_ra.forEach((ra: any) => {
                const apiRa = apiRas.find((r: any) => r.id === ra.id_ra || r.id === ra.RA);
                if (apiRa) {
                  ra.desc_ra = apiRa.descripcion;
                  ra.Descripción = apiRa.descripcion;
                }
              });
            } else if (apiRas && apiRas.length > 0) {
              parsed.df_ra = apiRas.map((r: any) => ({
                id_ra: r.id,
                desc_ra: r.descripcion, Descripción: r.descripcion,
                peso_ra: 0, "Peso (%)": 0,
                is_dual: false
              }));
            }

            // Reconstruct CEs and calculate weight without decimals
            if (parsed.df_ce && Array.isArray(parsed.df_ce)) {
              parsed.df_ce.forEach((ce: any) => {
                const apiRa = apiRas.find((r: any) => r.id === ce.id_ra || r.id === ce.RA);
                if (apiRa && apiRa.ce) {
                  const apiCe = apiRa.ce.find((c: any) => c.id === ce.id_ce || c.id === ce.CE);
                  if (apiCe) {
                    ce.desc_ce = apiCe.descripcion;
                    ce.Descripción = apiCe.descripcion;
                  }

                  // Automatically assign equal weight without decimals if weight is 0 or undefined
                  const peso = ce.peso_ce || ce["Peso (%)"];
                  if (!peso) {
                    const weight = repartoIgualitario(apiRa.ce.length)[Math.max(0, apiRa.ce.indexOf(apiCe))];
                    ce.peso_ce = weight;
                    ce["Peso (%)"] = weight;
                  }
                }
              });
            } else if (apiRas && apiRas.length > 0) {
              parsed.df_ce = [];
              apiRas.forEach((r: any) => {
                if (r.ce && r.ce.length > 0) {
                  const pesos = repartoIgualitario(r.ce.length); // suman 100 (con 9 criterios, 99 si se reparte en enteros iguales)
                  r.ce.forEach((c: any, i: number) => {
                    parsed.df_ce.push({
                      id_ce: c.id, CE: c.id,
                      id_ra: r.id, RA: r.id,
                      desc_ce: c.descripcion, Descripción: c.descripcion,
                      peso_ce: pesos[i], "Peso (%)": pesos[i],
                      is_dual: false, UD: ""
                    });
                  });
                }
              });
            }
          }
        }
      } catch (err) {
        console.warn("Could not fetch curriculum for module", moduleCode);
      }

      // setState atomico -- ver nota en loadDemoData(); esta funcion la usan
      // varios flujos de apertura (selector de fichero, recientes, workspace).
      useAppStore.setState({ activeModuleId: id, moduleData: parsed });
      return true;
    } catch (e) {
      return false;
    }
  },

  async importCurso(jsonStr: string, filename: string): Promise<boolean> {
    try {
      let parsed = await leerFichero(jsonStr, almacenCifrado);
      if (parsed === null) return false;

      parsed = Array.isArray(parsed) ? parsed[0] : parsed;
      if (!parsed || !parsed.df_al) return false;
      const id = filename.replace('.fpc', '').replace('.json', '') || "imported-curso";
      // setState atomico -- ver nota en importProgramacion() / loadDemoData().
      useAppStore.setState({ activeCursoId: id, cursoData: parsed });
      return true;
    } catch (e) {
      return false;
    }
  },


  getDataSourceType(): DataSourceType {
    return useAppStore.getState().dataSource;
  },

  setDataSourceType(type: DataSourceType) {
    useAppStore.getState().setDataSource(type);
    if (type === 'demo') {
      this.loadDemoData();
    }
  },

  async validateWorkspaceLinks(dir: DirRef): Promise<{
    brokenGroups: { groupName: string; missingFile: string; type: 'programacion' | 'curso' }[];
  }> {
    const brokenGroups: { groupName: string; missingFile: string; type: 'programacion' | 'curso' }[] = [];
    const files = await this.scanWorkspaceFiles(dir);

    for (const g of files.grupos) {
      try {
        const { content: text } = await readFileInDir(dir, g);
        const data = JSON.parse(text);

        if (data.tipo === "GRUPO" && data.archivos) {
          if (data.archivos.programacion && !files.programaciones.includes(data.archivos.programacion)) {
            brokenGroups.push({ groupName: g, missingFile: data.archivos.programacion, type: 'programacion' });
          }
          if (data.archivos.curso && !files.cursos.includes(data.archivos.curso)) {
            brokenGroups.push({ groupName: g, missingFile: data.archivos.curso, type: 'curso' });
          }
        }
      } catch (e) {
        console.warn("Failed to validate group file", g, e);
      }
    }

    return { brokenGroups };
  },

  async fixWorkspaceLink(
    dir: DirRef,
    groupName: string,
    type: 'programacion' | 'curso',
    newFileName: string
  ): Promise<boolean> {
    try {
      const { content: text } = await readFileInDir(dir, groupName);
      const data = JSON.parse(text);

      if (data.tipo === "GRUPO" && data.archivos) {
        data.archivos[type] = newFileName;
        await writeFileInDir(dir, groupName, JSON.stringify(data, null, 2));
        return true;
      }
      return false;
    } catch (e) {
      console.error("Failed to fix group link", e);
      return false;
    }
  }
};
