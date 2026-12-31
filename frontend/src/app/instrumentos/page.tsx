"use client";
import { siguienteId } from "@/utils/siguienteId";
import { TabSync } from "@/components/ui/TabSync";
import { BarChart, Check, ClipboardCheck, FileEdit, FolderOpen, Scale, Wrench, CheckSquare, Square, X, BookMarked } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import { useAppStore } from "@/store/useAppStore";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { MotionWrapper } from "@/components/ui/MotionWrapper";
import { StickyPageHeader } from "@/components/ui/StickyPageHeader";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SectionIndex } from "@/components/ui/SectionIndex";
import { AccordionBlock } from "@/components/ui/AccordionBlock";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { CampoDecimal } from "@/components/ui/CampoDecimal";
import { InstrumentoConfigModal } from "@/components/features/instrumentos/InstrumentoConfigModal";
import { JegModeloTab } from "@/components/features/instrumentos/JegModeloTab";
import { GestionRubricasTab } from "@/components/features/instrumentos/GestionRubricasTab";
import { CatalogoInstrumentos } from "@/components/features/instrumentos/CatalogoInstrumentos";
import { DatosTab } from "@/components/features/modulo/DatosTab";
import { ContextoTab } from "@/components/features/modulo/ContextoTab";
import { ProcedimientosTab } from "@/components/features/evaluacion/ProcedimientosTab";
import { DEFAULT_INSTRUMENTOS_PCT } from "@/data/defaultInstrumentosPct";
import { sincronizarIndicadorAuto } from "@/utils/calificaciones";
import { getApiBase } from "@/services/apiBase";

const normalizeTipo = (t: string) => {
  if (!t) return "Exámenes teóricos";
  if (t === "Teoria") return "Exámenes teóricos";
  if (t === "Practica") return "Exámenes prácticos";
  if (t === "Informes") return "Informes de ejercicios";
  if (t === "Tareas") return "Cuaderno de tareas";
  if (t === "Recuperacion") return "Recuperaciones";
  return t;
};

export default function InstrumentosPage() {
  const { activeModuleId, moduleData, setModuleData, updateDataFrame, saveModuleData, cursoData, dataSource } = useAppStore();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  const TABS = [
    { id: "resumen", label:  <span className="flex items-center gap-2"><BarChart className="w-4 h-4 shrink-0" /> {t('tabs.resumen')}</span>, cleanLabel: t('tabs.resumen') },
    { id: "trimestres", label:  <span className="flex items-center gap-2"><FileEdit className="w-4 h-4 shrink-0" /> {t('tabs.trimestres', {defaultValue: 'Trimestres'})}</span>, cleanLabel: t('tabs.trimestres', {defaultValue: 'Trimestres'}) },
    { id: "rubricas", label:  <span className="flex items-center gap-2"><BookMarked className="w-4 h-4 shrink-0" /> {t('tabs.instrumentos.rubricas.nav', {defaultValue: 'Rúbricas'})}</span>, cleanLabel: t('tabs.instrumentos.rubricas.nav', {defaultValue: 'Rúbricas'}) },
    { id: "jeg", label:  <span className="flex items-center gap-2"><Settings2 className="w-4 h-4 shrink-0" /> {t('tabs.instrumentos.jeg.nav', {defaultValue: 'Modelo JEG'})}</span>, cleanLabel: t('tabs.instrumentos.jeg.nav', {defaultValue: 'Modelo JEG'}) },
    { id: "evaluacion", label:  <span className="flex items-center gap-2"><Scale className="w-4 h-4 shrink-0" /> {t('tabs.instrumentos.evaluacion.label', {defaultValue: 'Evaluación'})}</span>, cleanLabel: t('tabs.instrumentos.evaluacion.label', {defaultValue: 'Evaluación'}) },
    { id: "procedimientos", label:  <span className="flex items-center gap-2"><ClipboardCheck className="w-4 h-4 shrink-0" /> {t('tabs.instrumentos.procedimientos.label', {defaultValue: 'Procedimientos'})}</span>, cleanLabel: t('tabs.instrumentos.procedimientos.label', {defaultValue: 'Procedimientos'}) },
  ];
  const [activeTabRaw, setActiveTab] = useState("resumen");
  // Compat con enlaces antiguos a ?tab=tri1/tri2/tri3, fusionadas ahora en
  // una sola pestaña "Trimestres" con acordeón (a petición de Rafael,
  // 2026-09-18).
  const activeTab = ["tri1", "tri2", "tri3"].includes(activeTabRaw) ? "trimestres" : activeTabRaw;
  const activeTabCleanLabel = TABS.find(tab => tab.id === activeTab)?.cleanLabel;

  const TAB_DESCRIPTIONS: Record<string, string> = {
    resumen: t('tabs.instrumentos.resumen.desc', {defaultValue: 'Visión global de los instrumentos de evaluación utilizados (RD 659/2023, Art. 136).'}),
    trimestres: t('tabs.instrumentos.trimestres.desc', {defaultValue: 'Instrumentos de evaluación planificados para cada trimestre.'}),
    rubricas: t('tabs.instrumentos.rubricas.desc', {defaultValue: 'Rúbricas reutilizables: define criterios (que deben sumar 10 puntos entre todos) y niveles de desempeño, y asígnalas a cualquier instrumento desde su Configuración avanzada.'}),
    evaluacion: t('tabs.instrumentos.evaluacion.desc', {defaultValue: 'Catálogo de instrumentos, reglas de redondeo y compensación, ponderación por trimestres y escalas cualitativas.'}),
    procedimientos: t('tabs.instrumentos.procedimientos.desc', {defaultValue: 'Información y procedimientos de evaluación, modelo de recuperación, criterios de calificación y textos del modelo simplificado.'}),
    jeg: t('tabs.instrumentos.jeg.desc', {defaultValue: 'Modelo JEG por indicadores: configuración del motor de calificación real de la app.'}),
  };

  // Índice de bloques -- solo en las pestañas con 2+ bloques reales.
  const SECTION_INDEX_ITEMS: Record<string, { id: string; label: string }[]> = {
    evaluacion: [
      { id: "instrumentos-catalogo", label: t('campos.instrumentos.catalogoTitulo', {defaultValue: 'Catálogo de instrumentos de evaluación y de calificación'}) },
      { id: "datos-reglas-redondeo", label: t('campos.modulo.tituloReglasRedondeo', {defaultValue: 'Reglas de redondeo y compensación'}) },
      { id: "datos-instrumentos-evaluacion", label: t('campos.modulo.tituloPonderacionInstrumentos', {defaultValue: '% Ponderación e instrumentos de evaluación'}) },
      { id: "datos-escalas-evaluacion", label: t('campos.modulo.tituloEscalasEvaluacion', {defaultValue: 'Escalas de evaluación cualitativas'}) },
    ],
    procedimientos: [
      { id: "procedimientos-evaluacion-inicial", label: t('campos.evaluacion.tituloEvaluacionInicial', {defaultValue: 'Evaluación inicial'}) },
      { id: "procedimientos-modelo-recuperacion", label: t('campos.evaluacion.tituloModeloRecuperacion', {defaultValue: 'Modelo de recuperación'}) },
      { id: "procedimientos-informacion", label: t('campos.evaluacion.tituloInformacionProcedimientos', {defaultValue: 'Información y procedimientos'}) },
      { id: "procedimientos-seguimiento", label: t('campos.evaluacion.seguimientoTitulo', {defaultValue: 'Seguimiento y valoración de la programación'}) },
      { id: "procedimientos-criterios-calificacion", label: t('campos.evaluacion.tituloCriteriosCalificacionSimplificado', {defaultValue: 'Criterios de calificación (texto específico modelo simplificado, pd=)'}) },
      { id: "contexto-modelo-simplificado", label: t('campos.contexto.tituloModeloSimplificado', {defaultValue: 'Textos del modelo simplificado (pd=)'}) },
    ],
    jeg: [
      { id: "instrumentos-indicadores-ce", label: t('campos.instrumentos.indicadoresPorCeTitulo', {defaultValue: 'Indicadores por criterio de evaluación'}) },
      { id: "instrumentos-grupos-evaluacion", label: t('campos.instrumentos.gruposEvaluacionTitulo', {defaultValue: 'Grupos de evaluación (GEv)'}) },
      { id: "instrumentos-instrumentos-jeg", label: t('campos.instrumentos.instrumentosModeloJegTitulo', {defaultValue: 'Instrumentos (modelo JEG)'}) },
      { id: "instrumentos-matriz-cobertura", label: t('campos.instrumentos.matrizCoberturaTitulo', { defaultValue: 'Matriz de cobertura CE × Instrumento' }) },
      { id: "instrumentos-calificaciones-indicador", label: t('campos.instrumentos.calificacionesPorIndicadorTitulo', {defaultValue: 'Calificaciones por indicador'}) },
    ],
  };

  /** Trimestre que debe abrirse por defecto en el acordeón: el que contiene
   * la fecha efectiva de hoy (DEMO = 2 de mayo fijo, REAL = fecha real) si
   * es el 2º o 3er trimestre; en cualquier otro caso (antes de curso, en
   * pleno 1er trimestre, entre trimestres o tras acabar el curso) se abre
   * el 1er trimestre. */
  const trimestreAbiertoPorDefecto = (() => {
    const parseIso = (s?: string) => {
      if (!s) return null;
      const [y, m, d] = s.split("-").map(Number);
      if (!y || !m || !d) return null;
      return new Date(y, m - 1, d);
    };
    const infoFechas = cursoData?.info_fechas || {};
    const hoy = dataSource === 'demo' ? new Date(new Date().getFullYear(), 4, 2) : new Date();
    const dentroDe = (iniKey: string, finKey: string) => {
      const ini = parseIso(infoFechas[iniKey]);
      const fin = parseIso(infoFechas[finKey]);
      return !!(ini && fin && hoy >= ini && hoy <= fin);
    };
    if (dentroDe("ini_2t", "fin_2t")) return "2T";
    if (dentroDe("ini_3t", "fin_3t")) return "3T";
    return "1T";
  })();

  const [isRecoveryModalOpen, setIsRecoveryModalOpen] = useState(false);
  const [recoveryTri, setRecoveryTri] = useState<string>("");
  const [recoverySourceId, setRecoverySourceId] = useState<string>("");
  const [recoveryMethod, setRecoveryMethod] = useState<string>("Sobrescribir");

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [activeConfigActIdx, setActiveConfigActIdx] = useState<number | null>(null);

  // Edición masiva de la matriz criterio<->instrumento (decisión F, Fase 2, ver
  // RF Ideas/propuesta-motor-calificacion-2026-08-16.md). Arrastrar sobre varias
  // celdas las selecciona (sin cambiar su valor todavía); un clic simple sin
  // arrastre sigue alternando esa única celda al vuelo, como siempre.
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);
  const dragStartCellRef = useRef<string | null>(null);

  useEffect(() => {
    const onMouseUp = () => {
      if (isDraggingRef.current && !dragMovedRef.current) {
        // Fue un clic simple, sin arrastre real: alterna esa única celda.
        // updateDataFrame se llama directamente aquí (no anidado dentro de un
        // updater de setState de otro componente) para evitar el aviso de
        // React "Cannot update a component while rendering a different component".
        const only = dragStartCellRef.current;
        if (only) {
          const currentAct = moduleData?.df_act || [];
          const [globalIdxStr, ce] = only.split("::");
          const globalIdx = Number(globalIdxStr);
          const current = currentAct[globalIdx]?.[ce] === true;
          const nuevoValor = !current;
          const newAct = [...currentAct];
          newAct[globalIdx] = { ...newAct[globalIdx], [ce]: nuevoValor };
          updateDataFrame("df_act", newAct);

          // Modo automático del Motor JEG (Ítem 42, punto 6): crea/gestiona el
          // Indicador correspondiente sin que el profesor tenga que hacerlo a mano.
          const sync = sincronizarIndicadorAuto(newAct[globalIdx], ce, nuevoValor, moduleData?.df_instr || [], moduleData?.df_indicadores || []);
          updateDataFrame("df_instr", sync.df_instr);
          updateDataFrame("df_indicadores", sync.df_indicadores);
        }
        setSelectedCells(new Set());
      }
      isDraggingRef.current = false;
      dragMovedRef.current = false;
      dragStartCellRef.current = null;
    };
    window.addEventListener("mouseup", onMouseUp);
    return () => window.removeEventListener("mouseup", onMouseUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleData]);

  const cellKey = (globalIdx: number, ce: string) => `${globalIdx}::${ce}`;

  const handleCellMouseDown = (globalIdx: number, ce: string) => {
    isDraggingRef.current = true;
    dragMovedRef.current = false;
    dragStartCellRef.current = cellKey(globalIdx, ce);
    setSelectedCells(new Set([cellKey(globalIdx, ce)]));
  };

  const handleCellMouseEnter = (globalIdx: number, ce: string) => {
    if (!isDraggingRef.current) return;
    dragMovedRef.current = true;
    setSelectedCells((prev) => new Set(prev).add(cellKey(globalIdx, ce)));
  };

  const applyBulkSelection = (value: boolean) => {
    const currentAct = moduleData?.df_act || [];
    const newAct = [...currentAct];
    let df_instr = moduleData?.df_instr || [];
    let df_indicadores = moduleData?.df_indicadores || [];
    selectedCells.forEach((key) => {
      const [globalIdxStr, ce] = key.split("::");
      const globalIdx = Number(globalIdxStr);
      newAct[globalIdx] = { ...newAct[globalIdx], [ce]: value };
      // Modo automático del Motor JEG (Ítem 42, punto 6) -- ver comentario en onMouseUp.
      const sync = sincronizarIndicadorAuto(newAct[globalIdx], ce, value, df_instr, df_indicadores);
      df_instr = sync.df_instr;
      df_indicadores = sync.df_indicadores;
    });
    updateDataFrame("df_act", newAct);
    updateDataFrame("df_instr", df_instr);
    updateDataFrame("df_indicadores", df_indicadores);
    setSelectedCells(new Set());
  };

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (activeModuleId && !moduleData) {
          const res = await fetch(`${getApiBase()}/api/module/${activeModuleId}`);
          const data = await res.json();
          if (data.status === "success") setModuleData(data.data);
        }
      } catch (err) {
        console.error("Error fetching data:", err);
      }
      setLoading(false);
    };

    if (activeModuleId) {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [activeModuleId, moduleData, setModuleData]);

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage("");
    const ok = await saveModuleData();
    if (ok) {
      setSaveMessage(t('toasts.comun.guardadoCorrectamente', {defaultValue: 'Guardado correctamente'}));
      setTimeout(() => setSaveMessage(""), 3000);
    } else {
      setSaveMessage(t('toasts.comun.errorGuardar', {defaultValue: 'Error al guardar'}));
    }
    setSaving(false);
  };

  if (!activeModuleId) {
    return (
      <div className="flex min-h-screen bg-background">
      <TabSync activeTab={activeTab} setActiveTab={setActiveTab} />
        <Sidebar />
        <div className="flex-1 flex flex-col relative z-10 min-w-0">
          <Header breadcrumbSuffix={activeTabCleanLabel} />
          <main id="main-content" tabIndex={-1} className="flex-1 p-8 content-area">
            <MotionWrapper>
              <Card className="p-12 text-center flex flex-col items-center justify-center gap-4 bg-[var(--glass-bg)] border border-[var(--glass-border)] rounded-xl">
                <FileEdit className="w-16 h-16 text-muted-foreground opacity-50" />
                <h2 className="text-heading font-bold">{t('campos.comun.sinProgramacionCargadaTitulo', {defaultValue: 'No hay programación cargada'})}</h2>
                <p className="text-muted mb-4">{t('campos.comun.sinProgramacionCargadaDesc', {defaultValue: 'Debes abrir o crear un archivo de programación en tu Archivos.'})}</p>
                <Link href="/archivos?tab=datos">
                  <Button variant="primary" className="gap-2">
                    <FolderOpen className="w-4 h-4" /> {t('common.ir_a_mis_archivos', {defaultValue: 'Ir a mis archivos'})}
                  </Button>
                </Link>
              </Card>
            </MotionWrapper>
          </main>
        </div>
      </div>
    );
  }

  if (loading || !moduleData) {
    return <LoadingSpinner text={t('common.cargando', {defaultValue: 'Cargando...'})} />;
  }

  const df_ce = moduleData?.df_ce || [];
  const df_act = moduleData?.df_act || [];
  
  const instrumentosPct = (moduleData?.instrumentos_pct_trimestre && moduleData.instrumentos_pct_trimestre.length > 0)
    ? moduleData.instrumentos_pct_trimestre
    : DEFAULT_INSTRUMENTOS_PCT;

  const ce_clean = df_ce.filter((ce: any) => ce.id_ce && ce.id_ce.trim() !== "");
  const lista_ce_ids = ce_clean.map((ce: any) => ce.id_ce);

  const trimestres = [
    { key: "1T", nombre: "1er trimestre", pctField: "pct_1t" as const },
    { key: "2T", nombre: "2º trimestre", pctField: "pct_2t" as const },
    { key: "3T", nombre: "3er trimestre", pctField: "pct_3t" as const }
  ];

  const handleUpdateAct = (globalIdx: number, field: string, value: any) => {
    const newAct = [...df_act];
    newAct[globalIdx] = { ...newAct[globalIdx], [field]: value };
    updateDataFrame("df_act", newAct);
  };

  const handleAddAct = (tri: string) => {
    const newAct = [...df_act];
    const newId = siguienteId("ACT", newAct, "id_act");
    const newEntry: any = {
      id_act: newId,
      tri_act: tri,
      Tipo: instrumentosPct[0]?.nombre || "Exámenes teóricos", // el mismo que enseña el desplegable
      desc_act: "",
      ce_vinc: "",
      peso_act: 0,
      crit_calif: "",
      is_active: true
    };
    lista_ce_ids.forEach((ce: string) => newEntry[ce] = false);
    newAct.push(newEntry);
    updateDataFrame("df_act", newAct);
  };

  const renderTrimestreTab = (triKey: string, triNombre: string) => {
    if (lista_ce_ids.length === 0) {
      return (
        <Card className="p-6 border-l-4 border-l-yellow-500">
          <h3 className="text-subheading font-bold text-warning mb-2">{t('campos.instrumentos.faltanCriteriosEvaluacionTitulo', {defaultValue: 'Faltan criterios de evaluación'})}</h3>
          <p className="text-foreground/80">{t('campos.instrumentos.faltanCriteriosEvaluacionDesc', {defaultValue: "Primero añade Criterios de evaluación en la pestaña 'Matrices'."})}</p>
        </Card>
      );
    }

    const actTri = df_act.filter((act: any) => String(act.tri_act).toUpperCase() === triKey);
    const sumaPeso = actTri.reduce((sum: number, act: any) => sum + (Number(act.peso_act) || 0), 0);

    return (
      <div className="space-y-3 animate-in fade-in duration-500">
                              
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-heading font-extrabold text-foreground tracking-tight flex items-center gap-3">
              <span className="inline-flex"><FileEdit className="w-[1.2em] h-[1.2em] mr-1" /></span> {t('campos.instrumentos.instrumentosEvaluacionTrimestreTitulo', {triNombre, defaultValue: 'Instrumentos de Evaluación - {{triNombre}}'})}
            </h2>
            <p className="text-muted mt-1">{t('campos.instrumentos.detalleInstrumentosTrimestreDesc', {defaultValue: 'Detalle de los instrumentos de evaluación organizados para este trimestre.'})}</p>
          </div>
          <div className="flex items-center gap-6 text-body">
            <span className="text-muted">{t('campos.instrumentos.numActividades', {count: actTri.length, defaultValue: '{{count}} actividades'})}</span>
            <span className="text-info font-mono bg-info/10 px-4 py-2 rounded-lg text-subheading">Σ {sumaPeso.toFixed(0)}%</span>
          </div>
        </div>

        <div className="bg-foreground/5 rounded-lg border border-[var(--glass-border)] overflow-hidden">
          <div className="p-4 bg-foreground/10 overflow-x-auto">
            <table className="w-full text-left text-body border-collapse whitespace-nowrap">
              <thead>
                <tr className="text-muted border-b border-[var(--glass-border)] bg-background">
                  <th className="p-2 sticky left-0 z-10 min-w-[72px] w-[72px] border-r border-[var(--glass-border)] bg-background">{t('tablas.instrumentos.cod', {defaultValue: 'Cód.'})}</th>
                  <th className="p-2 min-w-[210px] border-r border-[var(--glass-border)] bg-background">{t('common.tipo', {defaultValue: 'Tipo'})}</th>
                  <th className="p-2 md:sticky md:left-[72px] z-10 min-w-[260px] border-r border-[var(--glass-border)] bg-background">{t('tablas.instrumentos.instrumentoActividad', {defaultValue: 'Instrumento y actividad'})}</th>
                  <th className="p-2 border-r border-[var(--glass-border)] bg-background">{t('tablas.instrumentos.pctPond', {defaultValue: '% Pond.'})}</th>
                  <th className="p-2 border-r border-[var(--glass-border)] bg-background"><span className="inline-flex"><Check className="w-[1.2em] h-[1.2em] mr-1" /></span></th>
                  {lista_ce_ids.map((ce: string) => (
                    <th key={ce} className="p-2 text-center text-caption font-mono border-r border-[var(--glass-border)] text-info">
                      {ce}
                    </th>
                  ))}
                  <th className="p-2 text-center border-r border-[var(--glass-border)]">{t('tablas.instrumentos.config', {defaultValue: 'Config'})}</th>
                  <th className="p-2 text-center"></th>
                </tr>
              </thead>
              <tbody>
                {actTri.map((act: any) => {
                  const globalIdx = df_act.findIndex((gAct: any) => gAct === act);
                  return (
                    <tr key={globalIdx} className="border-b border-white/5 hover:bg-foreground/5">
                      <td className="p-2 font-mono sticky left-0 z-10 min-w-[72px] w-[72px] border-r border-[var(--glass-border)] bg-background group-hover:bg-[#111827]">{act.id_act}</td>
                      <td className="p-2 min-w-[210px] border-r border-[var(--glass-border)] bg-background group-hover:bg-[#111827]">
                        <select 
                          value={normalizeTipo(act.Tipo)}
                          onChange={(e) => handleUpdateAct(globalIdx, "Tipo", e.target.value)}
                          className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 text-foreground focus:border-info focus:outline-none appearance-none"
                        >
                          {instrumentosPct.map((instr: any) => (
                            <option key={instr.id} value={instr.nombre}>{instr.nombre}</option>
                          ))}
                          {!instrumentosPct.some((i: any) => i.nombre === normalizeTipo(act.Tipo)) && normalizeTipo(act.Tipo) !== "Recuperaciones" && (
                            <option value={normalizeTipo(act.Tipo)}>{normalizeTipo(act.Tipo)}</option>
                          )}
                          {!instrumentosPct.some((i: any) => i.nombre === "Recuperaciones") && <option value="Recuperaciones">{t('checks.instrumentos.tipoRecuperaciones', {defaultValue: 'Recuperaciones'})}</option>}
                        </select>
                      </td>
                      <td className="p-2 md:sticky md:left-[72px] z-10 min-w-[260px] border-r border-[var(--glass-border)] bg-background group-hover:bg-[#111827]">
                        <input 
                          type="text"
                          value={act.desc_act || ""}
                          onChange={(e) => handleUpdateAct(globalIdx, "desc_act", e.target.value)}
                          className="w-full min-w-[200px] bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 text-foreground focus:border-info focus:outline-none"
                        />
                      </td>
                      <td className="p-2 border-r border-[var(--glass-border)] bg-background group-hover:bg-[#111827]">
                        <div className="relative">
                          <CampoDecimal
                            max={100}
                            value={act.peso_act || 0}
                            onChange={(n) => handleUpdateAct(globalIdx, "peso_act", n)}
                            className="w-16 bg-foreground/15 border border-[var(--glass-border)] rounded pl-2 pr-4 py-1 text-foreground focus:border-info focus:outline-none"
                          />
                          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted text-caption pointer-events-none">%</span>
                        </div>
                      </td>
                      <td className="p-2 text-center border-r border-[var(--glass-border)] bg-background group-hover:bg-[#111827]">
                        <input 
                          type="checkbox"
                          checked={act.is_active !== false}
                          onChange={(e) => handleUpdateAct(globalIdx, "is_active", e.target.checked)}
                          className="accent-indigo-500"
                        />
                      </td>
                      {lista_ce_ids.map((ce: string) => {
                        const isSelected = selectedCells.has(cellKey(globalIdx, ce));
                        return (
                          <td
                            key={ce}
                            onMouseDown={(e) => { e.preventDefault(); handleCellMouseDown(globalIdx, ce); }}
                            onMouseEnter={() => handleCellMouseEnter(globalIdx, ce)}
                            className={`p-2 text-center border-r border-[var(--glass-border)] select-none cursor-pointer transition-colors ${isSelected ? 'bg-purple-500/30 ring-1 ring-inset ring-purple-400' : 'bg-foreground/5 hover:bg-purple-500/10'}`}
                          >
                            <input
                              type="checkbox"
                              checked={act[ce] === true}
                              readOnly
                              className="accent-indigo-500 pointer-events-none"
                            />
                          </td>
                        );
                      })}
                      <td className="p-2 text-center border-r border-[var(--glass-border)] bg-foreground/5">
                        <button
                          onClick={() => {
                            setActiveConfigActIdx(globalIdx);
                            setConfigModalOpen(true);
                          }}
                          className="p-1.5 rounded text-muted hover:text-indigo-400 hover:bg-white/10 transition-colors"
                          title={t('tooltips.instrumentos.configuracionAvanzada', {defaultValue: 'Configuración avanzada'})}
                        >
                          <Settings2 className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="p-2 text-center">
                        <button
                          onClick={() => {
                            const newAct = [...df_act];
                            newAct.splice(globalIdx, 1);
                            updateDataFrame("df_act", newAct);
                          }}
                          className="text-danger hover:text-danger font-bold px-2"
                          title={t('tooltips.instrumentos.eliminarActividad', {defaultValue: 'Eliminar actividad'})}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-4 flex flex-wrap gap-4">
              <Button 
                variant="ghost"
                onClick={() => handleAddAct(triKey)}
                className="text-info hover:text-info font-semibold flex items-center gap-1"
              >
                <span>+</span> {t('botones.instrumentos.anadirInstrumentoEn', {tri: triNombre, defaultValue: `Añadir instrumento/actividad en ${triNombre}`})}
              </Button>
              <Button 
                variant="ghost"
                onClick={() => {
                  setRecoveryTri(triKey);
                  setIsRecoveryModalOpen(true);
                  setRecoverySourceId("");
                }}
                className="text-danger hover:text-danger border border-danger/30 font-semibold flex items-center gap-1"
              >
                ⛑️ {t('botones.instrumentos.crearInstrumentoRecuperacion', {defaultValue: 'Crear instrumento de recuperación'})}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-background">
      <TabSync activeTab={activeTab} setActiveTab={setActiveTab} />
      <Sidebar />
      <div className="flex-1 flex flex-col relative z-10 min-w-0">
        <Header />

        <main className="flex-1 content-area overflow-y-auto scrollbar-hide">
          <StickyPageHeader
            icon={Wrench}
            title={t('nav.instrumentos', {defaultValue: 'Instrumentos'})}
            description={t('pages.instrumentos_desc')}
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1">
                <TabsList className="max-w-full">
                  {TABS.map(tab => (
                    <TabsTrigger key={tab.id} value={tab.id}>
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>

            {/* Descripción de la pestaña activa -- texto plano, sin cajón,
                mismo patrón que Inicio/Ayuda/MagIA/Normativa/Legal */}
            <p className="text-body text-muted mt-3">
              {TAB_DESCRIPTIONS[activeTab] || t('campos.comun.gestionDe', {activeTab, defaultValue: 'Gestión de {{activeTab}}'})}{" "}
              <Link href="/archivos?tab=verificacion" className="text-accent hover:underline whitespace-nowrap">
                {t('botones.verificacion.verificarTrabajo', {defaultValue: 'Verificar mi trabajo'})} →
              </Link>
            </p>

            {/* Índice de bloques de la pestaña activa -- dentro del header
                fijo (sticky top-0), así que no se pierde al hacer scroll. */}
            <SectionIndex items={SECTION_INDEX_ITEMS[activeTab] || []} bare />
          </StickyPageHeader>

          <MotionWrapper className="space-y-4 px-8 pt-4 pb-12">

          {activeTab === "resumen" && (
            <div className="space-y-3">
            <SectionHeading id="instrumentos-resumen" icon={BarChart} scrollMt="260px">
              {t('campos.instrumentos.resumenPorTrimestresTitulo', {defaultValue: 'Resumen de instrumentos de evaluación por trimestres'})}
            </SectionHeading>
            <Card className="p-6 animate-in fade-in duration-500">
              <div className="overflow-x-auto">
                <table className="w-full text-body border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--glass-border)]">
                      <th className="p-3 text-left text-muted font-semibold w-[14%]">{t('common.tipo', {defaultValue: 'Tipo'})}</th>
                      <th className="p-3 text-left text-muted font-semibold w-[30%]">{t('tablas.instrumentos.descripcionIE', {defaultValue: 'Descripción del instrumento de evaluación (IE)'})}</th>
                      {trimestres.map(tri => (
                        <th key={tri.key} className="p-3 text-center text-muted font-semibold border-l border-[var(--glass-border)] w-[14%]">{tri.nombre}</th>
                      ))}
                      <th className="p-3 text-center text-muted font-semibold border-l border-[var(--glass-border)] w-[14%]">{t('common.total', {defaultValue: 'Total'})}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...instrumentosPct.filter((instr: any) => instr.categoria !== "Recuperaciones").map((instr: any, i: number) => ({
                        id: instr.nombre,
                        categoria: instr.categoria || "Teoría",
                        label: instr.nombre,
                        pct_1t: instr.pct_1t,
                        pct_2t: instr.pct_2t,
                        pct_3t: instr.pct_3t,
                        bgClass: [
                          "bg-info/10 text-info",
                          "bg-success/10 text-success",
                          "bg-warning/10 text-warning",
                          "bg-purple-500/10 text-purple-500",
                          "bg-pink-500/10 text-pink-500",
                          "bg-indigo-500/10 text-indigo-500"
                        ][i % 6]
                      })),
                      (() => {
                        const recup = instrumentosPct.find((instr: any) => instr.categoria === "Recuperaciones");
                        return {
                          id: "Recuperaciones",
                          categoria: "Recuperaciones",
                          label: "Recuperaciones",
                          pct_1t: recup?.pct_1t ?? 0,
                          pct_2t: recup?.pct_2t ?? 0,
                          pct_3t: recup?.pct_3t ?? 0,
                          bgClass: "bg-danger/10 text-danger"
                        };
                      })()
                    ].map(tipo => {
                      const totalTipo = df_act.filter((a: any) => normalizeTipo(a.Tipo) === tipo.id).length;
                      return (
                        <tr key={tipo.id} className="border-b border-white/5 hover:bg-foreground/5 transition-colors">
                          <td className="p-3 font-semibold text-foreground">{tipo.categoria}</td>
                          <td className="p-3 font-semibold text-foreground">{tipo.label}</td>
                          {trimestres.map(tri => {
                            const count = df_act.filter((a: any) => String(a.tri_act).toUpperCase() === tri.key && normalizeTipo(a.Tipo) === tipo.id).length;
                            const pct = Number(tipo[tri.pctField]) || 0;
                            return (
                              <td key={tri.key} className="p-3 text-center border-l border-[var(--glass-border)]">
                                <span className={`${tipo.bgClass} font-bold text-subheading px-3 py-1 rounded-lg inline-flex items-center justify-center gap-2 min-w-[40px]`}>
                                  <span>{count}</span>
                                  <span>-</span>
                                  <span>{pct}%</span>
                                </span>
                              </td>
                            );
                          })}
                          <td className="p-3 text-center border-l border-[var(--glass-border)]">
                            <span className={`${tipo.bgClass} font-extrabold text-heading px-4 py-1.5 rounded-lg inline-block min-w-[50px]`}>{totalTipo}</span>
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-[var(--glass-border)] bg-foreground/5">
                      <td colSpan={2} className="p-4 font-extrabold text-foreground text-subheading">{t('common.total', {defaultValue: 'Total'})}</td>
                      {trimestres.map(tri => {
                        const countTri = df_act.filter((a: any) => String(a.tri_act).toUpperCase() === tri.key).length;
                        return (
                          <td key={tri.key} className="p-4 text-center border-l border-[var(--glass-border)]">
                            <span className="bg-foreground/10 text-foreground font-extrabold text-heading px-4 py-1.5 rounded-lg inline-block min-w-[50px]">{countTri}</span>
                          </td>
                        );
                      })}
                      <td className="p-4 text-center border-l border-[var(--glass-border)]">
                        <span className="bg-foreground/20 text-foreground font-extrabold text-heading px-4 py-1.5 rounded-lg inline-block min-w-[50px]">{df_act.length}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
            </div>
          )}

          {activeTab === "trimestres" && (
            <div className="animate-in fade-in duration-500">
              <AccordionBlock key="1T" title="1er trimestre" icon={<FileEdit className="w-4 h-4" />} defaultOpen={trimestreAbiertoPorDefecto === "1T"}>
                {renderTrimestreTab("1T", "1er trimestre")}
              </AccordionBlock>
              <AccordionBlock key="2T" title="2º trimestre" icon={<FileEdit className="w-4 h-4" />} defaultOpen={trimestreAbiertoPorDefecto === "2T"}>
                {renderTrimestreTab("2T", "2º trimestre")}
              </AccordionBlock>
              <AccordionBlock key="3T" title="3er trimestre" icon={<FileEdit className="w-4 h-4" />} defaultOpen={trimestreAbiertoPorDefecto === "3T"}>
                {renderTrimestreTab("3T", "3er trimestre")}
              </AccordionBlock>
            </div>
          )}
          {activeTab === "rubricas" && <GestionRubricasTab />}
          {activeTab === "jeg" && <JegModeloTab />}
          {activeTab === "evaluacion" && (
            <div className="space-y-8">
              <CatalogoInstrumentos />
              <DatosTab bloques={["datos-reglas-redondeo", "datos-instrumentos-evaluacion", "datos-escalas-evaluacion"]} />
            </div>
          )}
          {activeTab === "procedimientos" && (
            <div className="space-y-8">
              <ProcedimientosTab bloques={["procedimientos-evaluacion-inicial", "procedimientos-modelo-recuperacion", "procedimientos-informacion", "procedimientos-seguimiento", "procedimientos-criterios-calificacion"]} />
              <ContextoTab bloques={["contexto-modelo-simplificado"]} />
            </div>
          )}

        {activeConfigActIdx !== null && df_act[activeConfigActIdx] && (
          <InstrumentoConfigModal
            isOpen={configModalOpen}
            onClose={() => { setConfigModalOpen(false); setActiveConfigActIdx(null); }}
            instrumentoId={df_act[activeConfigActIdx].id_act}
            instrumentoDesc={df_act[activeConfigActIdx].desc_act}
            config={{
              escala: df_act[activeConfigActIdx].escala,
              agente: df_act[activeConfigActIdx].agente,
              recuperacion: df_act[activeConfigActIdx].recuperacion,
              rubrica_id: df_act[activeConfigActIdx].rubrica_id,
              id_ud: df_act[activeConfigActIdx].id_ud
            }}
            onChange={(field, value) => handleUpdateAct(activeConfigActIdx, field, value)}
            rubricas={moduleData?.df_rubricas || []}
            unidadesDidacticas={moduleData?.df_ud || []}
          />
        )}
          </MotionWrapper>
        </main>
      </div>

      {isRecoveryModalOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recovery-modal-title"
        >
          <Card className="max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
            <h3 id="recovery-modal-title" className="text-subheading font-bold mb-4 flex items-center gap-2">
              ⛑️ {t('botones.instrumentos.crearRecuperacionTri', {tri: recoveryTri, defaultValue: `Crear recuperación (${recoveryTri})`})}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-body font-semibold mb-1">{t('campos.instrumentos.actividadOriginalRecuperar', {defaultValue: 'Actividad original a recuperar'})}</label>
                <select
                  className="w-full bg-foreground/10 border border-[var(--glass-border)] rounded-lg p-2"
                  value={recoverySourceId}
                  onChange={e => setRecoverySourceId(e.target.value)}
                >
                  <option value="">{t('checks.instrumentos.seleccionaActividad', {defaultValue: '-- Selecciona actividad --'})}</option>
                  {df_act.filter((a: any) => String(a.tri_act).toUpperCase() === recoveryTri && a.Tipo !== "Recuperacion").map((a: any) => (
                    <option key={a.id_act} value={a.id_act}>{a.id_act} - {a.desc_act || t('campos.instrumentos.sinNombreActividad', {defaultValue: 'Sin nombre'})}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-body font-semibold mb-1">{t('campos.instrumentos.metodoCalculoLabel', {defaultValue: 'Método de cálculo'})}</label>
                <select
                  className="w-full bg-foreground/10 border border-[var(--glass-border)] rounded-lg p-2"
                  value={recoveryMethod}
                  onChange={e => setRecoveryMethod(e.target.value)}
                >
                  <option value="Sobrescribir">{t('checks.instrumentos.metodoSobrescribir', {defaultValue: 'Sobrescribir nota si es mayor'})}</option>
                  <option value="Media">{t('checks.instrumentos.metodoMedia', {defaultValue: 'Hacer media con la nota anterior'})}</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="ghost" onClick={() => setIsRecoveryModalOpen(false)}>{t('common.cancelar', {defaultValue: 'Cancelar'})}</Button>
                <Button 
                  disabled={!recoverySourceId}
                  onClick={() => {
                    const sourceAct = df_act.find((a: any) => a.id_act === recoverySourceId);
                    if (!sourceAct) return;
                    const newAct = [...df_act];
                    const newId = siguienteId("ACT", newAct, "id_act");
                    const newEntry = {
                      ...sourceAct,
                      id_act: newId,
                      desc_act: `Recup. ${sourceAct.desc_act || sourceAct.id_act} (${recoveryMethod})`,
                      Tipo: "Recuperacion",
                      peso_act: sourceAct.peso_act || 0
                    };
                    newAct.push(newEntry);
                    updateDataFrame("df_act", newAct);
                    setIsRecoveryModalOpen(false);
                  }}
                  className="bg-danger hover:bg-danger/80 text-white border-none"
                >
                  {t('botones.instrumentos.crearRecuperacion', {defaultValue: 'Crear recuperación'})}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {selectedCells.size > 1 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-[#1e293b] border border-purple-400/40 shadow-2xl rounded-xl px-5 py-3">
          <span className="text-body font-semibold text-foreground">{selectedCells.size} celdas seleccionadas</span>
          <Button variant="secondary" className="gap-1.5" onClick={() => applyBulkSelection(true)}>
            <CheckSquare className="w-4 h-4" /> {t('botones.instrumentos.marcarTodas', {defaultValue: 'Marcar todas'})}
          </Button>
          <Button variant="secondary" className="gap-1.5" onClick={() => applyBulkSelection(false)}>
            <Square className="w-4 h-4" /> {t('botones.instrumentos.desmarcarTodas', {defaultValue: 'Desmarcar todas'})}
          </Button>
          <button
            onClick={() => setSelectedCells(new Set())}
            className="p-1.5 rounded text-muted hover:text-foreground hover:bg-white/10 transition-colors"
            title={t('tooltips.instrumentos.cancelarSeleccion', {defaultValue: 'Cancelar selección'})}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
      );
}

