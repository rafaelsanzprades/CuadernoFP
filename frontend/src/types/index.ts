import { z } from "zod";

export const SesionSchema = z.object({
  ID: z.string(),
  id_ud: z.string(),
  Num_Orden: z.number().or(z.string().transform(Number)),
  Horas: z.number().or(z.string().transform(Number)),
  Tipo_Actividad: z.string(),
  RA_CE: z.string().optional().nullable(),
  // % del instrumento de evaluación cuando esta sesión puntúa (p. ej. examen,
  // corrección de cuaderno) — vacío/null si la sesión no se evalúa.
  IE: z.number().optional().nullable(),
  Contenidos: z.string().optional().nullable(),
  Aspectos_Clave: z.string().optional().nullable(),
  Recursos: z.string().optional().nullable(),
});
export type Sesion = z.infer<typeof SesionSchema>;

export const UnidadDidacticaSchema = z.object({
  id_ud: z.string(),
  desc_ud: z.string(),
  horas_ud: z.number(),
  ra_mappings: z.record(z.string(), z.any()).optional().nullable(),
  // Ítem 5 (Alcántara-Alabort, bloque 5): agrupación libre de UD bajo un
  // mismo bloque de contenidos, para la pestaña "Contenidos -> UD" y su PDF.
  // Texto libre (mismo patrón que Instrumento.categoria) -- varias UD
  // comparten bloque escribiendo el mismo texto, sin catálogo propio.
  bloque_contenido: z.string().optional().nullable(),
});
export type UnidadDidactica = z.infer<typeof UnidadDidacticaSchema>;

export const TareaSchema = z.object({
  ID: z.string(),
  id_act: z.string().optional(),
  Nombre_Tarea: z.string().optional().nullable(),
  Reto: z.string().optional().nullable(),
  RA_Asociados: z.string().optional().nullable(),
  Instrumento: z.string().optional().nullable(),
  desc_act: z.string().optional().nullable(),
});
export type Tarea = z.infer<typeof TareaSchema>;

// Ciclo de vida del alumno sin borrado (soft-delete): "Baja", "Convalidado" y
// "No matriculado" conservan el histórico de notas/asistencia pero quedan fuera
// de las vistas activas (ver utils/alumnado.ts).
export const ESTADOS_ALUMNO = ["Alta", "Baja", "Convalidado", "No matriculado"] as const;
export type EstadoAlumno = (typeof ESTADOS_ALUMNO)[number];

export const AlumnadoSchema = z.object({
  ID: z.string().optional(),
  student_id: z.string().optional(),
  Nombre: z.string().optional(),
  Apellidos: z.string().optional(),
  Estado: z.enum(ESTADOS_ALUMNO).optional(),
  Edad: z.number().optional().nullable(),
  Nacimiento: z.string().optional(),
  Repite: z.boolean().optional(),
  Matricula: z.string().optional(),
  Comentarios: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  Movil: z.string().optional().nullable(),
  // Grupo de evaluación (GEv, modelo de Edo Gual): a qué subgrupo pertenece
  // este alumno a efectos de evaluación (p.ej. pérdida de evaluación
  // continua) -- sin valor, cuenta como "general". Ver
  // moduleData.grupos_evaluacion y filtrarPorGev() en utils/calificaciones.ts.
  gev: z.string().optional().nullable(),
});
export type Alumnado = z.infer<typeof AlumnadoSchema>;

export const ResultadoAprendizajeSchema = z.object({
  id_ra: z.string(),
  desc_ra: z.string().optional().nullable(),
  peso_ra: z.number().optional(),
  is_dual: z.boolean().optional().nullable(),
  // RA imprescindible: con la regla de superación «imprescindibles» (config_redondeo.regla_superacion) hay que superarlo para aprobar el módulo.
  imprescindible: z.boolean().optional().nullable(),
});
export type ResultadoAprendizaje = z.infer<typeof ResultadoAprendizajeSchema>;

export const CriterioEvaluacionSchema = z.object({
  id_ce: z.string(),
  id_ra: z.string(),
  id_ud: z.string().optional(),
  desc_ce: z.string().optional().nullable(),
  peso_ce: z.number().optional(),
  // FEOE (Anexo XI b): además de marcar el RA/CE como parte de la modalidad
  // dual, is_dual es también el criterio que usa FeoeEmpresaTab.tsx para
  // decidir qué CE transcribe el tutor de empresa -- antes había un campo
  // "feoe" aparte con su propio checkbox en esa pantalla, una segunda
  // selección redundante que no se enteraba de esta; se unificaron el
  // 2026-09-20 a petición de Rafael.
  is_dual: z.boolean().optional().nullable(),
  // Relevancia del CE (inspirado en el "Nivel" de CONF_CE/CONF_EV de Edo
  // Gual, pero con escala relativa a un punto neutro en vez de una escala
  // absoluta): forma alternativa de fijar `peso_ce` a partir de un concepto
  // en vez de un número — ver repartoPonderado()/PESO_RELEVANCIA_CE en
  // utils/calificaciones.ts. "normal" (=) es el punto de partida de todo CE,
  // "menos" (-) la mitad de peso, "mas" (+) el doble. No lo usa el motor de
  // cálculo directamente, solo alimenta el botón "Repartir por relevancia"
  // de curriculo/page.tsx.
  relevancia_ce: z.enum(["menos", "normal", "mas"]).optional().nullable(),
});
export type CriterioEvaluacion = z.infer<typeof CriterioEvaluacionSchema>;

export const IndicadorSchema = z.object({
  id_indicador: z.string(),
  id_ce: z.string(),
  descripcion: z.string(),
  peso: z.number().optional().default(1),
  is_basico: z.boolean().optional().default(false),
});
export type Indicador = z.infer<typeof IndicadorSchema>;

export const InstrumentoSchema = z.object({
  id_instrumento: z.string(),
  titulo: z.string(),
  tipo: z.enum(["rubrica", "lista_control", "escala_valoracion", "prueba_objetiva", "registro_observacion", "diario", "otro"]),
  escala: z.enum(["discreta_4", "discreta_letras", "continua_10"]),
  evaluacion: z.enum(["Ev1", "Ev2", "Ev3", "EvFO", "EvFE"]),
  agente: z.enum(["heteroevaluacion", "coevaluacion", "autoevaluacion"]).optional().default("heteroevaluacion"),
  peso_global: z.number().optional().default(1),
  indicadores_vinculados: z.array(z.string()).optional().default([]),
  // Ítem 12 de la Fase 2: quién cumplimenta este instrumento — el tutor de
  // empresa en fase dual/FEOE, o el profesorado del centro (caso habitual).
  origen: z.enum(["centro", "empresa"]).optional().default("centro"),
  // Ítem 30 de la Fase 2 (modelo JEG): un instrumento "ordinario" sigue la
  // cadena normal Indicador->CE->RA. Uno de "recuperacion" (R1/R2/R3/RF, según
  // el periodo `evaluacion`) salta el CE y pondera directamente en el RA, y su
  // resultado sustituye al de la vía ordinaria para ese RA cuando hay dato.
  // Uno de "extraordinaria" (EvFE) se calcula igual pero se mantiene en una
  // hoja de resultados aparte, nunca mezclado con la evaluación ordinaria.
  procedimiento: z.enum(["ordinario", "recuperacion", "extraordinaria"]).optional().default("ordinario"),
  // Grupo de evaluación (GEv, modelo de Edo Gual): a qué subgrupo de
  // moduleData.grupos_evaluacion pertenece este instrumento -- sin valor,
  // cuenta como "general". Al calcular la nota de un alumno solo cuentan
  // los instrumentos cuyo GEv coincide con el GEv de ese alumno (ver
  // filtrarPorGev() en utils/calificaciones.ts) -- así un instrumento de
  // "PDEvContinua" solo aplica a los alumnos marcados como tal, sin
  // mezclarse con las actividades normales del "Gran grupo".
  gev: z.string().optional().nullable(),
});
export type Instrumento = z.infer<typeof InstrumentoSchema>;

// Rúbrica reutilizable: un conjunto de criterios cuya puntuación máxima suma
// exactamente 10, cada uno con niveles de desempeño (descripción + puntos).
// Se enlaza opcionalmente a una actividad de `df_act` vía `rubrica_id` (ver
// InstrumentoConfigModal) y se usa para calificarla en DetalleAlumnadoTab sin
// tocar el motor de cálculo: el resultado se guarda como una nota 0-10 más,
// igual que si se hubiera tecleado directamente.
export const NivelRubricaSchema = z.object({
  id_nivel: z.string(),
  descripcion: z.string(),
  puntos: z.number(),
});
export type NivelRubrica = z.infer<typeof NivelRubricaSchema>;

export const CriterioRubricaSchema = z.object({
  id_criterio: z.string(),
  descripcion: z.string(),
  puntuacion_maxima: z.number(),
  niveles: z.array(NivelRubricaSchema).optional().default([]),
});
export type CriterioRubrica = z.infer<typeof CriterioRubricaSchema>;

export const RubricaSchema = z.object({
  id_rubrica: z.string(),
  nombre: z.string(),
  descripcion: z.string().optional().nullable(),
  criterios: z.array(CriterioRubricaSchema).optional().default([]),
});
export type Rubrica = z.infer<typeof RubricaSchema>;

export const CalificacionSchema = z.object({
  id_calificacion: z.string(),
  id_alumno: z.string(),
  id_instrumento: z.string(),
  id_indicador: z.string(),
  valor: z.number().nullable(), // Null means not evaluated yet
  nota_calculada: z.number().optional().nullable(), // The continuous equivalent 0-10 based on scale
  justificacion: z.string().optional(),
  timestamp: z.number().optional(),
});
export type Calificacion = z.infer<typeof CalificacionSchema>;


export const SeguimientoUDSchema = z.record(z.string(), z.any()).and(
  z.object({
    id_ud: z.string(),
    horas_ud: z.number().optional(),
    Total_Imp: z.number().optional(),
  })
);
export type SeguimientoUD = z.infer<typeof SeguimientoUDSchema>;

export const ModuleDataSchema = z.object({
  df_ud: z.array(UnidadDidacticaSchema).optional(),
  df_sesiones: z.array(SesionSchema).optional(),
  df_ra: z.array(ResultadoAprendizajeSchema).optional(),
  df_ce: z.array(CriterioEvaluacionSchema).optional(),
  df_tareas: z.array(TareaSchema).optional(),
  df_act: z.array(z.any()).optional(),
  df_instr: z.array(InstrumentoSchema).optional(),
  df_indicadores: z.array(IndicadorSchema).optional(),
  df_rubricas: z.array(RubricaSchema).optional(),
  df_pr: z.array(z.any()).optional(),
  df_dua: z.array(z.any()).optional(),
  df_contingencia: z.array(z.any()).optional(),
  df_ace: z.array(z.any()).optional(),
  
  // FP Dual y EQAVET (Fase 4 / Sprint C)
  dual_regimen: z.enum(["ninguno", "general", "intensivo"]).optional().default("ninguno"),
  eqavet_evaluacion: z.record(z.string(), z.any()).optional(),

  // Escalas de evaluación cualitativas (EEv): niveles nombrados con un
  // coeficiente de conversión a la nota numérica 0-10, independientes de ella.
  escalas_evaluacion: z.array(z.object({
    id: z.string(),
    nombre: z.string(),
    coeficiente: z.number(),
  })).optional(),

  // % de cada tipo de instrumento de evaluación, por trimestre (sustituye a
  // la tabla de "criterios de calificación" de la PD-). Lista abierta, no
  // limitada a los 4 tipos fijos que usan los boletines/actas.
  instrumentos_pct_trimestre: z.array(z.object({
    id: z.string(),
    categoria: z.string().optional(),
    nombre: z.string(),
    pct_1t: z.number(),
    pct_2t: z.number(),
    pct_3t: z.number(),
  })).optional(),

  // Grupos de evaluación (GEv, modelo de Edo Gual): subgrupos de alumnado a
  // efectos de evaluación (p.ej. pérdida de evaluación continua), cada uno
  // con su propio conjunto de instrumentos -- ver Instrumento.gev,
  // Alumnado.gev y filtrarPorGev() en utils/calificaciones.ts. Si está
  // vacío, se usan los 3 tipificados por defecto (GRUPOS_EVALUACION_DEFECTO).
  grupos_evaluacion: z.array(z.object({
    id: z.string(),
    nombre: z.string(),
  })).optional(),

  info_modulo: z.record(z.string(), z.any()).optional(),
  config_contexto: z.record(z.string(), z.any()).optional(),
  config_aula: z.record(z.string(), z.any()).optional(),
  config_redondeo: z.record(z.string(), z.any()).optional(),
  medidas_inclusion: z.array(z.string()).optional(),
  texto_inclusion_libre: z.string().optional(),
  instrumentos_seleccionados: z.array(z.string()).optional(),
  recursos_espacios: z.array(z.string()).optional(),
  metodologias_seleccionadas: z.array(z.string()).optional(),
  texto_metodologia_libre: z.string().optional(),
  elementos_transversales: z.array(z.string()).optional(),
  medidas_contingencia: z.array(z.string()).optional(),
  texto_contingencia_libre: z.string().optional(),
  
  // Fase 5: Textos Narrativos para Generación de PD (Modelo JEG)
  textos_pd_contexto_geografico: z.string().optional(),
  textos_pd_contexto_socioeconomico: z.string().optional(),
  textos_pd_contexto_escolar: z.string().optional(),
  textos_pd_caracteristicas_alumnado: z.string().optional(),
  
  textos_pd_feoe_organizacion: z.string().optional(),
  textos_pd_feoe_seguimiento: z.string().optional(),
  
  textos_pd_eval_informacion: z.string().optional(),
  textos_pd_eval_perdida_continua: z.string().optional(),
  textos_pd_eval_recuperacion: z.string().optional(),
  textos_pd_eval_pendientes: z.string().optional(),
  
  textos_pd_metodologia_labor_coordinada: z.string().optional(),
  textos_pd_inclusion: z.string().optional(),
  textos_pd_contingencia_profesor: z.string().optional(),
  textos_pd_contingencia_alumnado: z.string().optional(),
  
  textos_pd_bibliografia: z.string().optional(),
  textos_pd_publicidad: z.string().optional(),
  textos_pd_seguimiento_programacion: z.string().optional(),
  textos_pd_convivencia: z.string().optional(),
  df_anexos: z.array(z.object({ id: z.string(), titulo: z.string().optional(), texto: z.string().optional() })).optional(),

  __version__: z.number().optional(),
});
export type ModuleData = z.infer<typeof ModuleDataSchema>;



// Histórico append-only de cambios de calificación (ítem 33) — registro de
// respaldo ante una reclamación de nota (ítem 34), no de sesión (a diferencia
// de zundo/temporal, que se pierde al recargar). Monousuario, sin purga.
export const HistorialCalificacionEntrySchema = z.object({
  fecha: z.string(),
  alumno_id: z.string(),
  campo: z.string(),
  valor_anterior: z.union([z.number(), z.null()]),
  valor_nuevo: z.union([z.number(), z.null()]),
});
export type HistorialCalificacionEntry = z.infer<typeof HistorialCalificacionEntrySchema>;

// Reclamación de nota (ítem 34) — registro de que una nota ha sido reclamada,
// su motivo y cómo se resolvió. `referencia` es el campo de nota reclamado
// (mismo valor que `campo` en HistorialCalificacionEntry, p.ej. un id_act o
// "Nota_Final_FO"), para poder cruzar con el histórico como evidencia.
export const ReclamacionSchema = z.object({
  id: z.string(),
  alumno_id: z.string(),
  referencia: z.string(),
  fecha_reclamacion: z.string(),
  motivo: z.string(),
  estado: z.enum(["pendiente", "resuelta"]).default("pendiente"),
  resolucion: z.string().optional(),
  fecha_resolucion: z.string().optional(),
});
export type Reclamacion = z.infer<typeof ReclamacionSchema>;

export const CursoDataSchema = z.object({
  df_al: z.array(AlumnadoSchema).optional(),
  df_sgmt: z.array(SeguimientoUDSchema).optional(),
  df_eval: z.array(z.any()).optional(),
  df_calificaciones: z.array(CalificacionSchema).optional(),
  historial_calificaciones: z.array(HistorialCalificacionEntrySchema).optional(),
  df_reclamaciones: z.array(ReclamacionSchema).optional(),
  df_feoe: z.array(z.any()).optional(),
  daily_ledger: z.record(z.string(), z.any()).optional(),
  // Asistencia (presente/falta/retraso) por fecha y alumno/a. Antes vivía en
  // el servidor (tabla attendance_records) -- migrado a local el 2026-09-22
  // (Ítem 45, 00 IDEAS.md) porque contradecía "el servidor es ciego".
  // Forma: { [fecha_ISO]: { [alumno_ID]: "presente"|"falta"|"retraso"|"" } }
  attendance_ledger: z.record(z.string(), z.any()).optional(),
  // Horas que falta cada alumno/a cada día: { [fecha_ISO]: { [alumno_ID]: horas } }. Sin dato = el día completo (utils/attendance.ts).
  attendance_hours: z.record(z.string(), z.record(z.string(), z.number())).optional(),
  profesional_ledger: z.record(z.string(), z.any()).optional(),
  horario: z.record(z.string(), z.any()).optional(),
  info_fechas: z.record(z.string(), z.any()).optional(),
  calendar_notes: z.record(z.string(), z.any()).optional(),
  planning_ledger: z.record(z.string(), z.any()).optional(),
  plano_clase: z.record(z.string(), z.any()).optional(),
  rasgos_grupo: z.array(z.string()).optional(),
  __version__: z.number().optional(),
}).passthrough();
export type CursoData = z.infer<typeof CursoDataSchema>;

export const GlobalDataSchema = z.object({
  titulos: z.array(z.any()).optional(),
  modulos: z.array(z.any()).optional(),
  profesores: z.array(z.any()).optional(),
  grupos: z.array(z.any()).optional(),
  instrumentos: z.array(z.any()).optional(),
  recursos: z.array(z.any()).optional(),
  crm_empresas: z.array(z.any()).optional(),
  regionId: z.number().optional().default(1),
}).passthrough();
export type GlobalData = z.infer<typeof GlobalDataSchema>;

export interface Degree {
  id: number;
  name: string;
  code: string;
  level: string;
}

// Referencia opaca a un fichero/carpeta real en disco -- 'handle' bajo la
// File System Access API del navegador (Chrome/Edge), 'path' bajo Tauri
// (plugin-dialog/plugin-fs no trabajan con handles, solo con rutas de
// texto). Ver frontend/src/services/fileBackend.ts, que es el único sitio
// que debe leer/escribir estas refs -- el resto de la app las trata como
// opacas.
export type FileRef =
  | { kind: 'handle'; handle: FileSystemFileHandle }
  | { kind: 'path'; path: string };

export type DirRef =
  | { kind: 'handle'; handle: FileSystemDirectoryHandle }
  | { kind: 'path'; path: string };

export interface FileSource {
  type: 'none' | 'new' | 'local' | 'drive';
  fileRef?: FileRef;
  driveFileId?: string;
  fileName?: string;
  /** Distingue en Drive un documento que aún no tiene fichero propio (services/nombreArchivo.ts) */
  marca?: string;
}

export interface Family {
  id: number;
  name: string;
  degrees: Degree[];
}

export interface AppState {
  activeModuleId: string;
  setActiveModuleId: (id: string) => void;
  activeCursoId: string;
  setActiveCursoId: (id: string) => void;
  
  moduleData: ModuleData | null;
  setModuleData: (data: ModuleData | null) => void;
  updateDataFrame: (key: keyof ModuleData, data: any[]) => void;
  updateModuleData: (key: keyof ModuleData, data: any) => void;
  updateInfoModulo: (key: string, value: any) => void;
  
  cursoData: CursoData | null;
  setCursoData: (data: CursoData | null) => void;
  updateCursoData: (key: keyof CursoData, data: any) => void;
  
  globalData: GlobalData | null;
  setGlobalData: (data: GlobalData | null) => void;
  updateGlobalData: (key: keyof GlobalData, data: any) => void;
  
  saveModuleData: () => Promise<boolean | 'conflict'>;
  saveCursoData: () => Promise<boolean | 'conflict'>;
  
  isSidebarOpen: boolean;
  toggleSidebar: () => void;
  isWizardOpen: boolean;
  setWizardOpen: (open: boolean) => void;
  
  dataSource: 'demo' | 'local';
  setDataSource: (source: 'demo' | 'local') => void;
  
  isDriveConnected: boolean;
  setDriveConnected: (connected: boolean) => void;
  driveUserEmail: string | null;
  setDriveUserEmail: (email: string | null) => void;
  /** Último guardado que no llegó a Drive y por qué. Solo en memoria. */
  driveAviso: 'sesion' | 'error' | 'conflicto' | null;
  setDriveAviso: (aviso: 'sesion' | 'error' | 'conflicto' | null) => void;
  /** Archivos que no se han subido porque en Drive hay otra versión (guardada desde otro equipo). Solo en memoria. */
  driveConflictos: string[];
  /** Por nombre de archivo, la versión (md5) de Drive que se guardó o abrió por última vez desde este navegador. */
  driveVersiones: Record<string, string>;
  googleClientId: string;
  setGoogleClientId: (id: string) => void;
  

  isLoadingData: boolean;
  setLoadingData: (loading: boolean) => void;

  pdFileSource: FileSource;
  setPdFileSource: (source: FileSource) => void;
  cursoFileSource: FileSource;
  setCursoFileSource: (source: FileSource) => void;
  groupFileSource: FileSource;
  setGroupFileSource: (source: FileSource) => void;
  workspaceHandle: DirRef | null;
  setWorkspaceHandle: (handle: DirRef | null) => void;

  /** Había archivos abiertos y el navegador pide un clic para volver a escribir en ellos (services/proyecto.ts). No se guarda. */
  archivosPorReconectar: boolean;
  /** Documentos cuyo archivo ha cambiado por fuera desde el último guardado. No se guarda. */
  conflictosLocales: ('programacion' | 'curso')[];
  /** Hora del último guardado en un archivo o en Drive. No se guarda. */
  guardadoEn: number | null;

  syncStatus: 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';
  setSyncStatus: (status: 'idle' | 'unsaved' | 'saving' | 'saved' | 'error') => void;

  /** Solo en memoria: nunca se guarda en el navegador ni en disco */
  encryptionKey: string | null;
  setEncryptionKey: (key: string | null) => void;
  /** El espacio de trabajo se guarda cifrado (se persiste; la clave, no) */
  cifradoActivo: boolean;
  /** Texto fijo cifrado con la clave: permite comprobar que la clave escrita es la de siempre */
  verificadorClave: string | null;
}
