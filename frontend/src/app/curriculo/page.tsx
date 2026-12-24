"use client";
import { TabSync } from "@/components/ui/TabSync";
import { Award, Link2, BookOpen, Calculator, Check, ClipboardList, GraduationCap, Puzzle, Target, Settings , Info, FolderOpen, Grid, Wand2, Layers } from "lucide-react";
import { useEffect, useState } from "react";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import { useAppStore } from "@/store/useAppStore";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { motion, AnimatePresence } from "framer-motion";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { RaOgMatrix } from "@/components/features/resultados/RaOgMatrix";
import { SessionTable } from "@/components/features/secuenciacion/SessionTable";
import { TaskTable } from "@/components/features/secuenciacion/TaskTable";
import { CompetenciaCPP } from "@/types/curriculum";
import type { Tarea, Sesion } from "@/types";
import { repartoIgualitario, repartoPonderado, PESO_RELEVANCIA_CE } from "@/utils/calificaciones";
import toast from "react-hot-toast";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { AccordionBlock } from "@/components/ui/AccordionBlock";
import { StickyPageHeader } from "@/components/ui/StickyPageHeader";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { SectionIndex } from "@/components/ui/SectionIndex";
import Link from "next/link";
import { MotionWrapper } from "@/components/ui/MotionWrapper";
import { getOgList, loadCatalogForModule, resolveDescRa, resolveDescCe } from "@/services/catalogCache";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { useTranslation } from "react-i18next";
import { AIWizardModal } from "@/components/features/ai/AIWizardModal";
import { mezclarCurriculo } from "@/utils/importarCurriculo";

export default function MatricesPage() {
  const { activeModuleId, moduleData, setModuleData, updateDataFrame, updateModuleData, saveModuleData, cursoData, updateCursoData, updateInfoModulo } = useAppStore();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [allCeOpen, setAllCeOpen] = useState(false);
  const [allUdsOpen, setAllUdsOpen] = useState(false);
  const [openCEs, setOpenCEs] = useState<Set<string>>(new Set());
  // "contribucion-ra-og" es el id antiguo de "contribucion-og-ra" (volvió a ser
  // pestaña propia el 2026-10-07). Normaliza
  // el id antiguo para que los enlaces/marcadores con ?tab=contribucion-ra-og
  // sigan funcionando, mismo patrón que instrumentos/page.tsx con tri1/2/3.
  const [activeTabRaw, setActiveTab] = useState("relacion-ra-ce");
  const activeTab = activeTabRaw === "contribucion-ra-og" ? "contribucion-og-ra" : activeTabRaw;
  const [catalogLoaded, setCatalogLoaded] = useState(0);
  const [importarPdfAbierto, setImportarPdfAbierto] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const [selectionValue, setSelectionValue] = useState<string>("");

  useEffect(() => {
    const handleMouseUp = () => setIsDragging(false);
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  const TABS = [
    { id: "relacion-ra-ce", label: t('tabs.curriculo.ponderacion-ra-ce.label', {defaultValue: 'Relación RA <- CE'}), cleanLabel: t('tabs.curriculo.ponderacion-ra-ce.label', {defaultValue: 'Relación RA <- CE'}), icon: <><span className="inline-flex"><GraduationCap className="w-[1.2em] h-[1.2em] mr-1" /></span></> },
    { id: "contribucion-og-ra", label: t('tabs.curriculo.contribucionOgRa.label', {defaultValue: 'Contribución OG <- RA'}), cleanLabel: t('tabs.curriculo.contribucionOgRa.label', {defaultValue: 'Contribución OG <- RA'}), icon: <><span className="inline-flex"><Target className="w-[1.2em] h-[1.2em] mr-1" /></span></> },
    { id: "unidades-didacticas", label: t('tabs.curriculo.unidades.label', {defaultValue: 'Unidades didácticas'}), cleanLabel: t('tabs.curriculo.unidades.label', {defaultValue: 'Unidades didácticas'}), icon: <><span className="inline-flex"><BookOpen className="w-[1.2em] h-[1.2em] mr-1" /></span></> },
    { id: "secuenciacion-ud", label: t('tabs.curriculo.secuenciacionUd.label', {defaultValue: 'Secuenciación de UD'}), cleanLabel: t('tabs.curriculo.secuenciacionUd.label', {defaultValue: 'Secuenciación de UD'}), icon: <><span className="inline-flex"><ClipboardList className="w-[1.2em] h-[1.2em] mr-1" /></span></> },
    { id: "proyectos-retos", label: t('tabs.curriculo.tareasContenidos.label', {defaultValue: 'Proyectos y retos'}), cleanLabel: t('tabs.curriculo.tareasContenidos.label', {defaultValue: 'Proyectos y retos'}), icon: <><span className="inline-flex"><Target className="w-[1.2em] h-[1.2em] mr-1" /></span></> },
  ];

  const TAB_DESCRIPTIONS: Record<string, string> = {
    'relacion-ra-ce': t('tabs.curriculo.ponderacion-ra-ce.desc', {defaultValue: 'Matriz de resultados de aprendizaje y criterios de evaluación con su ponderación.'}),
    'contribucion-og-ra': t('tabs.curriculo.contribucionOgRa.desc', {defaultValue: 'Contribución de los resultados de aprendizaje a los objetivos generales del título.'}),
    'unidades-didacticas': t('tabs.curriculo.unidades.desc', {defaultValue: 'Definición de unidades didácticas o unidades de trabajo y su relación con los RA.'}),
    'secuenciacion-ud': t('tabs.curriculo.secuenciacionUd.desc', {defaultValue: 'Secuenciación de las sesiones de cada unidad didáctica.'}),
    'proyectos-retos': t('tabs.curriculo.tareasContenidos.desc', {defaultValue: 'Proyectos y retos del módulo (opcional; art. 109 del Decreto 91/2024).'}),
  };

  // Índice de bloques -- solo en las pestañas con 2+ bloques reales.
  const SECTION_INDEX_ITEMS: Record<string, { id: string; label: string }[]> = {
    'relacion-ra-ce': [
      { id: "curriculo-ra", label: "RA. Resultados de aprendizaje" },
      { id: "curriculo-ce", label: "CE. Criterios de evaluación" },
    ],
  };

  // Load catalog descriptions when module changes (for fallback resolution)
  useEffect(() => {
    if (activeModuleId) {
      loadCatalogForModule(activeModuleId, moduleData?.info_modulo?.titulo_codigo).then(() => setCatalogLoaded(Date.now()));
    }
  }, [activeModuleId]);

  useEffect(() => {
    setLoading(false);
  }, [activeModuleId, moduleData]);

  const handleSave = async () => {
    setSaving(true);
    const ok = await saveModuleData();
    if (ok) {
      toast.success(t('toasts.curriculo.programacionGuardada', {defaultValue: "Programación guardada correctamente."}));
    } else {
      toast.error(t('toasts.curriculo.errorGuardar', {defaultValue: "Error al guardar los datos."}));
    }
    setSaving(false);
  };

  if (!activeModuleId) {
    return (
      <div className="flex min-h-screen bg-background">
      <TabSync activeTab={activeTab} setActiveTab={setActiveTab} />
        <Sidebar />
        <div className="flex-1 flex flex-col relative z-10 min-w-0">
          <Header />
          <main id="main-content" tabIndex={-1} className="flex-1 p-8 content-area">
            <MotionWrapper>
              <Card className="p-12 text-center flex flex-col items-center justify-center gap-4 bg-[var(--glass-bg)] border border-[var(--glass-border)] rounded-xl">
                <Calculator className="w-16 h-16 text-muted-foreground opacity-50" />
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

  if (loading) {
    return <LoadingSpinner text={t('campos.curriculo.cargandoMatrices', {defaultValue: 'Cargando matrices...'})} />;
  }

  const df_ra = moduleData?.df_ra || [];
  const df_ud = moduleData?.df_ud || [];
  // OG de cada UD (los de los RA marcados en su fila, vía la matriz OG <- RA) e
  // instrumentos que la evalúan -- columnas de solo lectura de la tabla de UD
  // (antes pestaña "Contenidos -> UD", integrada el 2026-10-08).
  const df_act_ud = moduleData?.df_act || [];
  const ogList_ud = getOgList(activeModuleId || "");
  const ogs_ud = ogList_ud.length > 0 ? ogList_ud : (moduleData?.info_modulo?.objetivos_generales || []).map((desc: string, i: number) => ({ id: String.fromCharCode(97 + i), desc }));
  const ogMapping_ud = moduleData?.info_modulo?.ra_og_mapping || {};
  const raToOg_ud: Record<string, string[]> = {};
  ogs_ud.forEach((og: { id: string; desc: string }, idx: number) => {
    (ogMapping_ud[idx] || []).forEach((raId: string) => {
      if (!raToOg_ud[raId]) raToOg_ud[raId] = [];
      raToOg_ud[raId].push(og.id);
    });
  });
  const df_ce = moduleData?.df_ce || [];
  const df_sesiones = moduleData?.df_sesiones || [];
  const df_tareas = moduleData?.df_tareas || [];

  /** Alterna el FEOE (is_dual) de un RA. Usado tanto desde la tabla de RA
   * como desde la cabecera del acordeón de CE — mismo campo, dos sitios. */
  const toggleRaDual = (raIdx: number) => {
    const newRa = [...df_ra];
    newRa[raIdx].is_dual = !newRa[raIdx].is_dual;
    updateDataFrame("df_ra", newRa);
  };

  /** Alterna el FEOE (is_dual) de un CE. Si queda marcado, fuerza el FEOE
   * del RA al que pertenece (un CE en FEOE implica que su RA está en FEOE) —
   * pero desmarcar un CE nunca desmarca el RA, que puede seguir en FEOE por
   * otros CE o de forma independiente. */
  const toggleCeDual = (globalIdx: number, idRa: string) => {
    const newCe = [...df_ce];
    const nowDual = !newCe[globalIdx].is_dual;
    newCe[globalIdx].is_dual = nowDual;
    updateDataFrame("df_ce", newCe);

    if (nowDual) {
      const raIdx = df_ra.findIndex((r: any) => r.id_ra === idRa);
      if (raIdx !== -1 && !df_ra[raIdx].is_dual) {
        const newRa = [...df_ra];
        newRa[raIdx].is_dual = true;
        updateDataFrame("df_ra", newRa);
      }
    }
  };

  const generateAutoSessions = () => {
    if (!window.confirm(t('campos.curriculo.confirmarAutocompletarPlanSesiones', {defaultValue: '¿Seguro que quieres autocompletar el plan de sesiones? Esto reemplazará las sesiones actuales de todas las UDs.'}))) return;

    const newSessions: any[] = [];

    df_ud.forEach((ud: any) => {
      const horas = Number(ud.horas_ud) || 0;
      if (horas <= 0) return;

      const raStr = ud.ra_mappings ? Object.keys(ud.ra_mappings).join(" / ") : "";
      let sessionId = 1;

      const addSession = (h: number, tipo: string, contenido: string, clave: string, recursos: string) => {
        if (h <= 0) return;
        newSessions.push({
          id_sesion: `${ud.id_ud}-S${sessionId.toString().padStart(2, '0')}`,
          id_ud: ud.id_ud,
          Num_Orden: sessionId,
          Horas: h,
          Tipo_Actividad: tipo,
          RA_CE: raStr,
          Contenidos: contenido,
          Aspectos_Clave: clave,
          Recursos: recursos
        });
        sessionId++;
      };

      if (horas >= 9) {
        const remaining = horas - 9;
        const hTeoria = Math.round(remaining * 0.4);
        const hPractica = remaining - hTeoria;

        addSession(1, "Teoría", "Presentación de la Unidad", "AC-PRO-01", "REC-DID-01");
        if (hTeoria > 0) addSession(hTeoria, "Teoría", "Exposición teórica", "AC-PRO-01, AC-PRO-03", "REC-DID-01, REC-DID-02");
        if (hPractica > 0) addSession(hPractica, "Práctica", "Trabajos prácticos", "AC-TEC-01, AC-TEC-02", "REC-TAL-01, REC-TAL-02, REC-TAL-05");
        addSession(2, "Teoría", "Examen escrito", "AC-ACT-02", "REC-DOC-04");
        addSession(2, "Práctica", "Examen práctico", "AC-TEC-04, AC-NOR-01", "REC-TAL-03, REC-TAL-04");
        addSession(4, "Proyecto", "Presentaciones", "AC-ACT-01", "REC-DID-04, REC-DOC-04");
      } else {
        // UDs con < 9 horas (Reparto mínimo/escalado)
        let hLeft = horas;
        
        const p1 = Math.min(1, hLeft); hLeft -= p1;
        addSession(p1, "Teoría", "Presentación de la Unidad", "AC-PRO-01", "REC-DID-01");
        
        const p2 = Math.min(Math.floor(hLeft * 0.4), hLeft); hLeft -= p2;
        if (p2 > 0) addSession(p2, "Teoría", "Exposición teórica", "AC-PRO-01", "REC-DID-01");

        const p3 = Math.min(Math.floor(hLeft * 0.6), hLeft); hLeft -= p3;
        if (p3 > 0) addSession(p3, "Práctica", "Trabajos prácticos", "AC-TEC-01", "REC-TAL-01");
        
        const p4 = Math.min(1, hLeft); hLeft -= p4;
        if (p4 > 0) addSession(p4, "Teoría", "Examen escrito", "AC-ACT-02", "REC-DOC-04");
        
        const p5 = Math.min(1, hLeft); hLeft -= p5;
        if (p5 > 0) addSession(p5, "Práctica", "Examen práctico", "AC-TEC-04", "REC-TAL-03");

        const p6 = hLeft; hLeft -= p6;
        if (p6 > 0) addSession(p6, "Proyecto", "Presentaciones", "AC-ACT-01", "REC-DID-04");
      }
    });

    updateDataFrame("df_sesiones", newSessions);
    toast.success(t('toasts.curriculo.planAutocompletado', {defaultValue: "Plan de sesiones autocompletado."}));
  };

  const handleAddTarea = () => {
    const newTareas = [...df_tareas];
    const newId = `TC${(newTareas.length + 1).toString().padStart(2, '0')}`;
    newTareas.push({
      ID: newId,
      Nombre_Tarea: "",
      Reto: "",
      RA_Asociados: "",
      Instrumento: ""
    });
    updateDataFrame("df_tareas", newTareas);
  };

  const handleUpdateTarea = (globalIdx: number, field: keyof Tarea, value: any) => {
    const newTareas = [...df_tareas];
    newTareas[globalIdx] = { ...newTareas[globalIdx], [field]: value };
    updateDataFrame("df_tareas", newTareas);
  };

  const handleDeleteTarea = (globalIdx: number) => {
    const newTareas = [...df_tareas];
    newTareas.splice(globalIdx, 1);
    updateDataFrame("df_tareas", newTareas);
  };

  const onDragEndSesion = (result: any) => {
    if (!result.destination) return;

    const { source, destination } = result;
    if (source.droppableId !== destination.droppableId) return;

    const udId = source.droppableId;
    const newSesiones = [...df_sesiones];

    const udSesiones = newSesiones.filter(s => s.id_ud === udId).sort((a, b) => (Number(a.Num_Orden) || 0) - (Number(b.Num_Orden) || 0));

    const [moved] = udSesiones.splice(source.index, 1);
    udSesiones.splice(destination.index, 0, moved);

    udSesiones.forEach((ses, idx) => {
      ses.Num_Orden = idx + 1;
    });

    updateDataFrame("df_sesiones", newSesiones);
  };

  const handleAddSesion = (ud_id: string) => {
    const newSesiones = [...df_sesiones];
    const newId = `SES${(newSesiones.length + 1).toString().padStart(3, '0')}`;
    const udSesiones = newSesiones.filter(s => s.id_ud === ud_id);
    const numOrden = udSesiones.length > 0 ? Math.max(...udSesiones.map(s => Number(s.Num_Orden) || 0)) + 1 : 1;

    newSesiones.push({
      ID: newId,
      id_ud: ud_id,
      Num_Orden: numOrden,
      Horas: 1,
      Tipo_Actividad: "Tª (Teoria)",
      RA_CE: "",
      Contenidos: "",
      Aspectos_Clave: "",
      Recursos: ""
    });
    updateDataFrame("df_sesiones", newSesiones);
  };

  const handleUpdateSesion = (globalIdx: number, field: keyof Sesion, value: any) => {
    const newSesiones = [...df_sesiones];
    newSesiones[globalIdx] = { ...newSesiones[globalIdx], [field]: value };
    updateDataFrame("df_sesiones", newSesiones);
  };

  const handleDeleteSesion = (globalIdx: number) => {
    const newSesiones = [...df_sesiones];
    newSesiones.splice(globalIdx, 1);
    updateDataFrame("df_sesiones", newSesiones);
  };

  return (
    <div className="flex min-h-screen bg-background">
      <TabSync activeTab={activeTab} setActiveTab={setActiveTab} />
      <Sidebar />
      <AIWizardModal
        isOpen={importarPdfAbierto}
        onClose={() => setImportarPdfAbierto(false)}
        onSuccess={(data) => {
          const { df_ra: ra, df_ce: ce, df_ud: ud, resumen } = mezclarCurriculo(data, df_ra, df_ce, df_ud);
          updateDataFrame("df_ra", ra);
          updateDataFrame("df_ce", ce);
          updateDataFrame("df_ud", ud);
          toast.success(t('toasts.curriculo.importadoPdf', {defaultValue: 'Añadidos {{ra}} RA, {{ce}} criterios y {{ud}} unidades didácticas ({{omitidos}} omitidos por existir ya o estar incompletos). Revisa los pesos.', ...resumen}), { duration: 8000 });
        }}
      />
      <div className="flex-1 flex flex-col relative z-10 min-w-0">
        <Header />

        <main className="flex-1 content-area overflow-y-auto scrollbar-hide">
          <StickyPageHeader icon={Grid} title={t('nav.curriculo', { defaultValue: 'Currículo' })} description={t('pages.matrices_desc')}>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1">
              <TabsList className="max-w-full">
                {TABS.map(tab => (
                  <TabsTrigger key={tab.id} value={tab.id}>
                    <span className="mr-2">{tab.icon}</span>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {/* Descripción de la pestaña activa -- texto plano, sin cajón,
                mismo patrón que Inicio/Ayuda/MagIA/Normativa/Legal */}
            <p className="text-body text-muted mt-3">
              {TAB_DESCRIPTIONS[activeTab] || 'Gestión de ' + activeTab}{" "}
              <Link href="/archivos?tab=verificacion" className="text-accent hover:underline whitespace-nowrap">
                {t('botones.verificacion.verificarTrabajo', {defaultValue: 'Verificar mi trabajo'})} →
              </Link>
            </p>

            {/* Índice de bloques de la pestaña activa -- dentro del header
                fijo (sticky top-0), así que no se pierde al hacer scroll. */}
            <SectionIndex items={SECTION_INDEX_ITEMS[activeTab] || []} bare onItemClick={(id) => { const el = document.getElementById(id); if (el instanceof HTMLDetailsElement) el.open = true; }} />
          </StickyPageHeader>

          <MotionWrapper className="space-y-4 px-8 pt-4 pb-12">

            {/* Resultados de aprendizaje y CE */}
            {activeTab === "relacion-ra-ce" && (
              <div className="space-y-4 animate-in fade-in duration-500">
                <div className="space-y-3">
                <SectionHeading id="curriculo-ra" icon={GraduationCap} scrollMt="260px">
                  RA. Resultados de aprendizaje
                </SectionHeading>
                <Card className="p-6 border-t-4 border-t-accent">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-body">
                      <thead>
                        <tr className="text-muted border-b border-[var(--glass-border)]">
                          <th className="pb-2 w-24">RA</th>
                          <th className="pb-2 w-24">% RA</th>
                          <th className="pb-2 w-16 text-center">FEOE</th>
                          <th className="pb-2 w-24 text-center">{t('tablas.curriculo.imprescindible', {defaultValue: 'Imprescindible'})}</th>
                          <th className="pb-2">{t('tablas.curriculo.resultadosAprendizaje', {defaultValue: 'Resultados de aprendizaje'})}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {df_ra.map((ra: any, idx: number) => (
                          <tr key={ra.id_ra || idx} className="border-b border-white/5 hover:bg-foreground/5 transition-colors">
                            <td className="py-2 pr-2">
                              <input
                                type="text"
                                value={ra.id_ra || ""}
                                onChange={(e) => {
                                  const newRa = [...df_ra];
                                  newRa[idx].id_ra = e.target.value;
                                  updateDataFrame("df_ra", newRa);
                                }}
                                className="w-16 bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 text-foreground focus:border-[#14a085] focus:outline-none font-mono text-body"
                              />
                            </td>
                            <td className="py-2 pr-2">
                              <input
                                type="number"
                                step="1"
                                value={ra.peso_ra || 0}
                                onChange={(e) => {
                                  const newRa = [...df_ra];
                                  newRa[idx].peso_ra = Math.round(parseFloat(e.target.value)) || 0;
                                  updateDataFrame("df_ra", newRa);
                                }}
                                className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 text-foreground text-body focus:border-[#14a085] focus:outline-none"
                              />
                            </td>
                            <td className="py-2 text-center">
                              <button
                                onClick={() => toggleRaDual(idx)}
                                className={`w-6 h-6 rounded flex items-center justify-center transition-all mx-auto ${ra.is_dual
                                  ? 'bg-[#14a085]/20 text-[#14a085] border border-[#14a085]/50 shadow-[0_0_10px_rgba(20,160,133,0.2)]'
                                  : 'bg-background border border-[var(--glass-border)] text-transparent hover:border-[#14a085]/30 hover:bg-[#14a085]/10'
                                  }`}
                              >
                                {ra.is_dual && <span className="text-caption font-medium"><span className="inline-flex"><Check className="w-[1.2em] h-[1.2em] mr-1" /></span></span>}
                              </button>
                            </td>
                            <td className="py-2 text-center">
                              <input
                                type="checkbox"
                                checked={ra.imprescindible === true}
                                aria-label={t('tablas.curriculo.imprescindibleRa', {defaultValue: 'RA imprescindible: {{ra}}', ra: ra.id_ra})}
                                onChange={(e) => {
                                  const newRa = [...df_ra];
                                  newRa[idx] = { ...newRa[idx], imprescindible: e.target.checked };
                                  updateDataFrame("df_ra", newRa);
                                }}
                                className="rounded border-white/20 bg-transparent text-indigo-500 focus:ring-indigo-500"
                              />
                            </td>
                            <td className="py-2 pr-2">
                              <input
                                type="text"
                                value={ra.desc_ra || ""}
                                placeholder={resolveDescRa(activeModuleId, ra)}
                                onChange={(e) => {
                                  const newRa = [...df_ra];
                                  newRa[idx].desc_ra = e.target.value;
                                  updateDataFrame("df_ra", newRa);
                                }}
                                className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-3 py-1 text-foreground text-body focus:border-[#14a085] focus:outline-none"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 flex justify-between items-center text-body">
                    <div className="flex flex-wrap gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        const newRa = [...df_ra];
                        const newId = `RA${(newRa.length + 1).toString().padStart(2, '0')}`;
                        newRa.push({ id_ra: newId, peso_ra: 0, is_dual: false, desc_ra: "" });
                        updateDataFrame("df_ra", newRa);
                      }}
                      className="text-accent hover:text-[#1abc9c]"
                    >
                      <span>+</span> {t('botones.curriculo.anadirNuevoRa', {defaultValue: 'Añadir nuevo RA'})}
                    </Button>
                    <Button variant="ghost" onClick={() => setImportarPdfAbierto(true)} className="text-accent hover:text-[#1abc9c]">
                      <span className="inline-flex"><Wand2 className="w-[1.2em] h-[1.2em] mr-1" /></span> {t('botones.curriculo.importarPdfIa', {defaultValue: 'Importar desde PDF con IA'})}
                    </Button>
                    </div>

                    <Card className="px-4 py-2 inline-flex items-center gap-2 border-l-4 border-l-blue-500">
                      <span className="text-muted">{t('campos.curriculo.totalSumaPctRa', {defaultValue: 'Total suma % RA:'})}</span>
                      <span className={`font-bold ${df_ra.reduce((sum: number, ra: any) => sum + (Number(ra.peso_ra) || 0), 0) === 100 ? 'text-success' : 'text-danger'}`}>
                        {df_ra.reduce((sum: number, ra: any) => sum + (Number(ra.peso_ra) || 0), 0).toFixed(0)}%
                      </span>
                    </Card>
                  </div>
                </Card>
                </div>

                {/* Criterios de evaluación */}
                <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <SectionHeading id="curriculo-ce" icon={Puzzle} scrollMt="260px" className="flex-1">
                    CE. Criterios de evaluación
                  </SectionHeading>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      if (allCeOpen) {
                        setOpenCEs(new Set());
                      } else {
                        setOpenCEs(new Set(df_ra.map((ra: any) => ra.id_ra)));
                      }
                      setAllCeOpen(!allCeOpen);
                    }}
                    className="shrink-0"
                  >
                    <span>{allCeOpen ? '▲' : '▼'}</span>
                    {allCeOpen ? t('common.colapsar_todas', {defaultValue: 'Colapsar todas'}) : t('common.expandir_todas', {defaultValue: 'Expandir todas'})}
                  </Button>
                </div>
                <Card className="p-6 border-t-4 border-t-yellow-500">
                  <div className="space-y-4">
                    {df_ra.map((ra: any, raIdx: number) => {
                      const ceForRa = df_ce.filter((ce: any) => ce.id_ra === ra.id_ra);
                      const totalPeso = ceForRa.reduce((sum: number, ce: any) => sum + (Number(ce.peso_ce) || 0), 0);

                      return (
                        <div key={ra.id_ra} className="group bg-foreground/5 rounded-lg border border-[var(--glass-border)] overflow-hidden transition-colors">
                          <div
                            onClick={() => {
                              const newSet = new Set(openCEs);
                              if (newSet.has(ra.id_ra)) newSet.delete(ra.id_ra);
                              else newSet.add(ra.id_ra);
                              setOpenCEs(newSet);
                            }}
                            className="p-4 cursor-pointer flex items-center justify-between font-semibold text-subheading select-none hover:bg-foreground/10 transition-colors"
                          >
                            <div className="flex items-center gap-4">
                              <span className="text-warning">{ra.id_ra}</span>
                              <span className="text-body text-muted font-normal truncate max-w-xl">{resolveDescRa(activeModuleId, ra)}</span>
                            </div>
                            <div className="flex items-center gap-6 text-body">
                              <button
                                onClick={(e) => { e.stopPropagation(); toggleRaDual(raIdx); }}
                                title="FEOE"
                                className={`flex items-center gap-1.5 px-2 py-1 rounded text-caption font-semibold transition-all ${ra.is_dual
                                  ? 'bg-[#14a085]/20 text-[#14a085] border border-[#14a085]/50 shadow-[0_0_10px_rgba(20,160,133,0.2)]'
                                  : 'bg-background border border-[var(--glass-border)] text-muted hover:border-[#14a085]/30 hover:bg-[#14a085]/10'
                                  }`}
                              >
                                <span className={`w-4 h-4 rounded flex items-center justify-center ${ra.is_dual ? 'text-[#14a085]' : 'text-transparent'}`}>
                                  <Check className="w-[1em] h-[1em]" />
                                </span>
                                FEOE
                              </button>
                              <span className="text-muted">{ceForRa.length} CE</span>
                              <span className={`px-2 py-1 rounded ${totalPeso === 100 ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>
                                Σ {totalPeso.toFixed(0)}%
                              </span>
                              <span className={`transition-transform duration-300 text-muted ${openCEs.has(ra.id_ra) ? 'rotate-180' : ''}`}>▼</span>
                            </div>
                          </div>

                          <AnimatePresence initial={false}>
                            {openCEs.has(ra.id_ra) && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.3, ease: "easeInOut" }}
                                className="overflow-hidden"
                              >
                                <div className="p-4 border-t border-[var(--glass-border)] bg-foreground/10">
                                  <table className="w-full text-left text-body">
                                    <thead>
                                      <tr className="text-muted border-b border-[var(--glass-border)]">
                                        <th className="pb-2 w-24">CE</th>
                                        <th className="pb-2 w-24">% CE</th>
                                        <th className="pb-2 w-32">{t('tablas.curriculo.relevanciaCe', {defaultValue: 'Relevancia'})}</th>
                                        <th className="pb-2 w-16 text-center">FEOE</th>
                                        <th className="pb-2">{t('tablas.curriculo.criterioEvaluacion', {defaultValue: 'Criterio de evaluación'})}</th>
                                        <th className="pb-2 w-10"></th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {ceForRa.map((ce: any, ceIdx: number) => {
                                        const globalIdx = df_ce.findIndex((gCe: any) => gCe === ce);
                                        return (
                                          <tr key={ceIdx} className="border-b border-white/5 hover:bg-foreground/5">
                                            <td className="py-2 pr-2">
                                              <input
                                                type="text"
                                                value={ce.id_ce || ""}
                                                onChange={(e) => {
                                                  const newCe = [...df_ce];
                                                  newCe[globalIdx].id_ce = e.target.value;
                                                  updateDataFrame("df_ce", newCe);
                                                }}
                                                className="w-16 bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 text-foreground focus:border-warning focus:outline-none"
                                              />
                                            </td>
                                            <td className="py-2 pr-2">
                                              <input
                                                type="number"
                                                value={ce.peso_ce || 0}
                                                onChange={(e) => {
                                                  const newCe = [...df_ce];
                                                  const newVal = e.target.value === "" ? 0 : Math.round(parseFloat(e.target.value)) || 0;
                                                  newCe[globalIdx].peso_ce = newVal;

                                                  const raCeIndexes = df_ce.map((c: any, i: number) => c.id_ra === ra.id_ra ? i : -1).filter((i: number) => i !== -1);
                                                  const currentLocalIdx = raCeIndexes.indexOf(globalIdx);

                                                  if (currentLocalIdx < raCeIndexes.length - 1) {
                                                    let sumSoFar = 0;
                                                    for (let i = 0; i <= currentLocalIdx; i++) {
                                                      sumSoFar += Number(newCe[raCeIndexes[i]].peso_ce) || 0;
                                                    }

                                                    const targetTotal = 100;
                                                    let remaining = Math.max(0, targetTotal - sumSoFar);
                                                    const remainingCount = raCeIndexes.length - 1 - currentLocalIdx;

                                                    const baseShare = Math.floor(remaining / remainingCount);
                                                    let rem = Math.round(remaining - (baseShare * remainingCount));

                                                    for (let i = currentLocalIdx + 1; i < raCeIndexes.length; i++) {
                                                      newCe[raCeIndexes[i]].peso_ce = baseShare + (rem > 0 ? 1 : 0);
                                                      if (rem > 0) rem--;
                                                    }
                                                  }
                                                  updateDataFrame("df_ce", newCe);
                                                }}
                                                className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 text-foreground focus:border-warning focus:outline-none"
                                              />
                                            </td>
                                            <td className="py-2 pr-2">
                                              <div className="flex gap-1">
                                                {(["menos", "normal", "mas"] as const).map((rel) => {
                                                  // Sin relevancia asignada se muestra "=" activo por defecto -- todo CE
                                                  // parte de "normal", solo se marca lo que se desvía.
                                                  const activo = (ce.relevancia_ce || "normal") === rel;
                                                  const simbolo = rel === "menos" ? "−" : rel === "normal" ? "=" : "+";
                                                  const titulo = rel === "menos" ? "Menos relevante (mitad de peso)" : rel === "normal" ? "Relevancia normal" : "Más relevante (doble peso)";
                                                  return (
                                                    <button
                                                      key={rel}
                                                      type="button"
                                                      title={titulo}
                                                      onClick={() => {
                                                        const newCe = [...df_ce];
                                                        newCe[globalIdx] = { ...newCe[globalIdx], relevancia_ce: rel };
                                                        updateDataFrame("df_ce", newCe);
                                                      }}
                                                      className={`w-6 h-6 rounded text-body font-semibold border transition-colors ${
                                                        activo
                                                          ? 'bg-warning/20 border-warning text-warning'
                                                          : 'bg-background border-[var(--glass-border)] text-muted hover:border-warning/40'
                                                      }`}
                                                    >
                                                      {simbolo}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                            </td>
                                            <td className="py-2 text-center">
                                              <button
                                                onClick={() => toggleCeDual(globalIdx, ra.id_ra)}
                                                title="FEOE"
                                                className={`w-6 h-6 rounded flex items-center justify-center transition-all mx-auto ${ce.is_dual
                                                  ? 'bg-[#14a085]/20 text-[#14a085] border border-[#14a085]/50 shadow-[0_0_10px_rgba(20,160,133,0.2)]'
                                                  : 'bg-background border border-[var(--glass-border)] text-transparent hover:border-[#14a085]/30 hover:bg-[#14a085]/10'
                                                  }`}
                                              >
                                                {ce.is_dual && <span className="text-caption font-medium"><span className="inline-flex"><Check className="w-[1.2em] h-[1.2em] mr-1" /></span></span>}
                                              </button>
                                            </td>
                                            <td className="py-2 pr-2">
                                              <input
                                                type="text"
                                                value={ce.desc_ce || ""}
                                                placeholder={resolveDescCe(activeModuleId, ce)}
                                                onChange={(e) => {
                                                  const newCe = [...df_ce];
                                                  newCe[globalIdx].desc_ce = e.target.value;
                                                  updateDataFrame("df_ce", newCe);
                                                }}
                                                className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-3 py-1 text-foreground focus:border-warning focus:outline-none"
                                              />
                                            </td>
                                            <td className="py-2 text-center">
                                              <button
                                                onClick={() => {
                                                  const newCe = [...df_ce];
                                                  newCe.splice(globalIdx, 1);
                                                  const raCeIndexes = newCe.map((c: any, i: number) => c.id_ra === ra.id_ra ? i : -1).filter((i: number) => i !== -1);
                                                  repartoIgualitario(raCeIndexes.length).forEach((share, i) => {
                                                    newCe[raCeIndexes[i]].peso_ce = share;
                                                  });
                                                  updateDataFrame("df_ce", newCe);
                                                }}
                                                className="text-danger hover:text-danger font-bold"
                                                title={t('tooltips.curriculo.eliminarCe', {defaultValue: 'Eliminar CE'})}
                                              >
                                                ×
                                              </button>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                  <div className="mt-3 flex items-center gap-4">
                                    <button
                                      onClick={() => {
                                        const newCe = [...df_ce];
                                        newCe.push({
                                          id_ra: ra.id_ra,
                                          id_ce: `${ra.id_ra.replace('RA', 'CE')}.`,
                                          peso_ce: 0,
                                          desc_ce: "",
                                          is_dual: false
                                        });
                                        const raCeIndexes = newCe.map((c: any, i: number) => c.id_ra === ra.id_ra ? i : -1).filter((i: number) => i !== -1);
                                        repartoIgualitario(raCeIndexes.length).forEach((share, i) => {
                                          newCe[raCeIndexes[i]].peso_ce = share;
                                        });
                                        updateDataFrame("df_ce", newCe);
                                      }}
                                      className="text-caption text-warning hover:text-warning font-semibold flex items-center gap-1"
                                    >
                                      <span>+</span> {t('botones.curriculo.anadirCeA', {id: ra.id_ra, defaultValue: `Añadir CE a ${ra.id_ra}`})}
                                    </button>
                                    <button
                                      title={t('tooltips.curriculo.recalcularPctRelevancia', {defaultValue: 'Recalcula el % de cada CE del RA a partir de su Relevancia (−=mitad, ==normal, +=doble) — un CE sin relevancia marcada cuenta como ='})}
                                      onClick={() => {
                                        const newCe = [...df_ce];
                                        const raCeIndexes = newCe.map((c: any, i: number) => c.id_ra === ra.id_ra ? i : -1).filter((i: number) => i !== -1);
                                        if (raCeIndexes.length === 0) return;
                                        const pesos = raCeIndexes.map((i) => PESO_RELEVANCIA_CE[newCe[i].relevancia_ce || "normal"]);
                                        repartoPonderado(pesos, 100).forEach((share, i) => {
                                          newCe[raCeIndexes[i]].peso_ce = share;
                                        });
                                        updateDataFrame("df_ce", newCe);
                                        toast.success(t('toasts.curriculo.repartidoPorRelevancia', {defaultValue: 'Pesos recalculados a partir de la relevancia de cada CE.'}));
                                      }}
                                      className="text-caption text-info hover:text-info font-semibold flex items-center gap-1"
                                    >
                                      <span>⟳</span> {t('botones.curriculo.repartirPorRelevancia', {defaultValue: 'Repartir por relevancia'})}
                                    </button>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </Card>
                </div>

              </div>
            )}

            {/* Contribución OG <- RA */}
            {activeTab === "contribucion-og-ra" && (
              <div className="animate-in fade-in duration-500 w-full space-y-3">
                <SectionHeading id="curriculo-contribucion-og-ra" icon={Link2} scrollMt="260px">
                  {t('campos.curriculo.contribucionRaOgTitulo', {defaultValue: 'Contribución de los RA a los OG del título'})}
                </SectionHeading>
                <RaOgMatrix />
              </div>
            )}

            {/* Tareas competenciales */}
            {activeTab === "proyectos-retos" && (
              <div className="animate-in fade-in duration-500 flex flex-col gap-8">
                <div className="space-y-3">
                <SectionHeading id="curriculo-tareas-competenciales" icon={Target} scrollMt="260px">
                  {t('campos.curriculo.proyectosRetosTitulo', {defaultValue: 'Proyectos y retos'})}
                </SectionHeading>
                <p className="text-caption text-muted">
                  {t('campos.curriculo.proyectosRetosNota', {defaultValue: 'Opcional: rellénalo si el módulo participa en un proyecto o reto (art. 109 del Decreto 91/2024).'})}
                </p>
                <Card className="p-6 border-t-4 border-t-blue-500">
                  <TaskTable
                    df_ud={df_ud}
                    df_tareas={df_tareas}
                    handleUpdateTarea={handleUpdateTarea}
                    handleAddTarea={handleAddTarea}
                    handleDeleteTarea={handleDeleteTarea}
                  />
                </Card>
                </div>
              </div>
            )}

            {/* Unidades didácticas */}
            {activeTab === "unidades-didacticas" && (
              <div className="animate-in fade-in duration-500 flex flex-col gap-8">
                <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <SectionHeading id="curriculo-ud" icon={BookOpen} scrollMt="260px" className="flex-1">
                    UD/T. Unidades didácticas o de trabajo
                  </SectionHeading>
                  <div className="flex items-center gap-3 text-[11px] font-semibold shrink-0">
                    <Link href="/magia?tab=programacion" className="inline-flex items-center gap-1.5 text-body font-semibold text-info hover:text-info/80 transition-colors whitespace-nowrap">
                      {t('botones.curriculo.descargarPdfMagia', {defaultValue: 'Descargar PDF/DOCX en MagIA'})}
                    </Link>
                    <div className="bg-info/10 text-info px-3 py-1.5 rounded-full border border-info/20 shadow-sm" title={t('tooltips.curriculo.sumaHorasUd', {defaultValue: 'Suma de las horas asignadas a cada UD'})}>
                      Horas UDs: {df_ud.reduce((sum: number, ud: any) => sum + (Number(ud.horas_ud) || 0), 0)} h
                    </div>
                    <div className="bg-accent/10 text-accent px-3 py-1.5 rounded-full border border-accent/20 shadow-sm" title={t('tooltips.curriculo.sumaHorasSesiones', {defaultValue: 'Suma de las horas de todas las sesiones'})}>
                      Horas Secuenciadas: {df_sesiones?.reduce((sum: number, s: any) => sum + (Number(s.Horas) || 0), 0) || 0} h
                    </div>
                    <div className="bg-foreground/10 text-foreground px-3 py-1.5 rounded-full border border-foreground/20 shadow-sm" title={t('tooltips.curriculo.horasTotalesModulo', {defaultValue: 'Horas totales del módulo según el currículo'})}>
                      {t('campos.curriculo.totalModulo', {defaultValue: 'Total del módulo: {{h}} h', h: moduleData?.info_modulo?.h_boa || 0})}
                    </div>
                  </div>
                </div>
                <Card className="p-6 border-t-4 border-t-purple-500">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--glass-border)] text-body text-muted">
                          <th className="py-2 pr-0 sticky left-0 bg-background z-10 min-w-[44px] max-w-[44px]">UD/T</th>
                          <th className="py-2 px-0 sticky left-[44px] bg-background z-10 min-w-[80px] max-w-[80px] text-center">{t('tablas.curriculo.horas', {defaultValue: 'Horas'})}</th>
                          <th className="py-2 pl-1 sticky left-[124px] bg-background z-10 min-w-[800px] w-[800px]">{t('tablas.curriculo.unidadDidacticaTrabajo', {defaultValue: 'Unidad didáctica o de trabajo'})}</th>
                          {df_ra.map((ra: any, i: number) => (
                            <th key={ra.id_ra || i} className="p-3 text-center min-w-[80px]">
                              <div className="text-caption">{ra.id_ra}</div>
                              <div className="text-caption text-info">({ra.peso_ra || 0}%)</div>
                            </th>
                          ))}
                          <th className="p-3 min-w-[200px]">{t('campos.curriculo.bloqueContenido', {defaultValue: 'Bloque de contenidos'})}</th>
                          <th className="p-3 text-center min-w-[90px]">{t('tablas.curriculo.objAbrev', {defaultValue: 'Obj'})}</th>
                          <th className="p-3 min-w-[160px]">{t('tablas.curriculo.evalAbrev', {defaultValue: 'Eval.'})}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {df_ud.map((ud: any, idx: number) => (
                          <tr key={ud.id_ud || idx} className="border-b border-white/5 hover:bg-foreground/5 transition-colors">
                            <td className="py-2 pr-0 font-mono text-body sticky left-0 bg-background group-hover:bg-[#111827] min-w-[44px] max-w-[44px]">{ud.id_ud}</td>
                            <td className="py-2 px-0 sticky left-[44px] bg-background group-hover:bg-[#111827] min-w-[80px] max-w-[80px] text-center">
                              <input
                                type="number"
                                value={ud.horas_ud || 0}
                                onChange={(e) => {
                                  const newUd = [...df_ud];
                                  newUd[idx].horas_ud = parseFloat(e.target.value) || 0;
                                  updateDataFrame("df_ud", newUd);
                                }}
                                className="w-16 text-center bg-foreground/15 border border-[var(--glass-border)] rounded px-0 py-1 text-foreground text-body focus:border-info focus:outline-none"
                              />
                            </td>
                            <td className="py-2 pl-1 sticky left-[124px] bg-background group-hover:bg-[#111827] min-w-[800px] w-[800px]">
                              <input
                                type="text"
                                value={ud.desc_ud || ""}
                                onChange={(e) => {
                                  const newUd = [...df_ud];
                                  newUd[idx].desc_ud = e.target.value;
                                  updateDataFrame("df_ud", newUd);
                                }}
                                className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-3 py-1 text-foreground text-body focus:border-info focus:outline-none"
                              />
                            </td>
                            {df_ra.map((ra: any, raIdx: number) => {
                              const cellId = `${ud.id_ud}-${ra.id_ra}`;
                              const isSelected = selectedCells.has(cellId);
                              return (
                                <td
                                  key={raIdx}
                                  className={`p-3 text-center border transition-colors select-none ${isSelected ? 'bg-info/20 border-info' : 'border-transparent'}`}
                                  onMouseDown={() => {
                                    setIsDragging(true);
                                    setSelectedCells(new Set([cellId]));
                                  }}
                                  onMouseEnter={() => {
                                    if (isDragging) {
                                      const newSet = new Set(selectedCells);
                                      newSet.add(cellId);
                                      setSelectedCells(newSet);
                                    }
                                  }}
                                >
                                  <input
                                    type="number"
                                    value={ud[ra.id_ra] || ""}
                                    onChange={(e) => {
                                      const newUd = [...df_ud];
                                      // Celda de matriz UD×RA: clave dinámica por id de RA, no un
                                      // campo fijo del esquema -- ver ra_mappings en UnidadDidacticaSchema.
                                      (newUd[idx] as unknown as Record<string, number>)[ra.id_ra] = parseFloat(e.target.value) || 0;
                                      updateDataFrame("df_ud", newUd);
                                    }}
                                    onFocus={() => {
                                      if (!isDragging) setSelectedCells(new Set());
                                    }}
                                    className={`w-14 text-center border rounded px-1 py-1 text-body focus:outline-none ${isSelected ? 'bg-info/10 border-info text-info font-bold' : 'bg-foreground/15 border-[var(--glass-border)] text-foreground focus:border-info'}`}
                                    readOnly={selectedCells.size > 1 && isSelected}
                                  />
                                </td>
                              );
                            })}
                            <td className="p-2">
                              <input
                                type="text"
                                value={ud.bloque_contenido || ""}
                                onChange={(e) => {
                                  const newUd = [...df_ud];
                                  newUd[idx] = { ...newUd[idx], bloque_contenido: e.target.value };
                                  updateDataFrame("df_ud", newUd);
                                }}
                                placeholder={t('placeholders.curriculo.bloqueContenido', {defaultValue: 'Sin asignar...'})}
                                className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 text-foreground text-body focus:border-info focus:outline-none"
                              />
                            </td>
                            <td className="p-2 text-center">
                              {(() => {
                                const ogIds = Array.from(new Set(df_ra.filter((ra: any) => Number(ud[ra.id_ra]) > 0).flatMap((ra: any) => raToOg_ud[ra.id_ra] || [])));
                                return ogIds.length > 0
                                  ? ogIds.map((id) => (
                                      <span key={id} className="inline-block bg-purple-500/10 text-purple-400 border border-purple-500/30 rounded px-1.5 py-0.5 text-caption font-semibold mr-1">{id}</span>
                                    ))
                                  : <span className="text-muted">—</span>;
                              })()}
                            </td>
                            <td className="p-2">
                              {(() => {
                                const acts = df_act_ud.filter((act: any) => act.id_ud === ud.id_ud);
                                return acts.length > 0
                                  ? acts.map((act: any) => (
                                      <span key={act.id_act} className="inline-block bg-success/10 text-success border border-success/30 rounded px-1.5 py-0.5 text-caption font-semibold mr-1">{act.id_act}</span>
                                    ))
                                  : <span className="text-muted">—</span>;
                              })()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 flex justify-between items-center text-body">
                    <div className="flex items-center gap-4">
                      <Button
                        variant="ghost"
                        onClick={() => {
                          const newUd = [...df_ud];
                          const newId = `UD${(newUd.length + 1).toString().padStart(2, '0')}`;
                          newUd.push({ id_ud: newId, horas_ud: 0, desc_ud: "" });
                          updateDataFrame("df_ud", newUd);
                        }}
                        className="text-info hover:text-info"
                      >
                        <span>+</span> {t('botones.curriculo.anadirNuevaUd', {defaultValue: 'Añadir nueva UD'})}
                      </Button>
                    </div>
                  </div>

                  {selectedCells.size > 1 && (
                    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-background border border-info shadow-2xl shadow-info/20 p-4 rounded-xl flex items-center gap-4 z-50 animate-in slide-in-from-bottom-4">
                      <span className="font-bold text-info">{selectedCells.size} celdas seleccionadas</span>
                      <input
                        type="number"
                        placeholder={t('placeholders.curriculo.peso', {defaultValue: 'Peso...'})}
                        value={selectionValue}
                        onChange={e => setSelectionValue(e.target.value)}
                        className="w-24 bg-foreground/10 border border-[var(--glass-border)] rounded px-3 py-2 focus:border-info focus:outline-none font-bold"
                        autoFocus
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            const val = parseFloat(selectionValue) || 0;
                            const newUd = [...df_ud];
                            selectedCells.forEach(cellId => {
                              const [udId, raId] = cellId.split('-');
                              const udToUpdate = newUd.find(u => u.id_ud === udId);
                              if (udToUpdate) {
                                if (!udToUpdate.ra_mappings) udToUpdate.ra_mappings = {};
                                udToUpdate.ra_mappings[raId] = val;
                              }
                            });
                            updateDataFrame("df_ud", newUd);
                            setSelectedCells(new Set());
                            setSelectionValue("");
                          }
                        }}
                      />
                      <Button
                        onClick={() => {
                          const val = parseFloat(selectionValue) || 0;
                          const newUd = [...df_ud];
                          selectedCells.forEach(cellId => {
                            const [udId, raId] = cellId.split('-');
                            const udToUpdate = newUd.find(u => u.id_ud === udId);
                            if (udToUpdate) {
                              if (!udToUpdate.ra_mappings) udToUpdate.ra_mappings = {};
                              udToUpdate.ra_mappings[raId] = val;
                            }
                          });
                          updateDataFrame("df_ud", newUd);
                          setSelectedCells(new Set());
                          setSelectionValue("");
                        }}
                        className="px-6"
                      >
                        {t('botones.curriculo.aplicarACeldas', {count: selectedCells.size, defaultValue: `Aplicar a ${selectedCells.size} celdas`})}
                      </Button>
                      <Button variant="ghost" onClick={() => setSelectedCells(new Set())} className="text-muted hover:text-foreground">
                        {t('common.cancelar', {defaultValue: 'Cancelar'})}
                      </Button>
                    </div>
                  )}
                </Card>
                </div>

                <details className="glass-card p-4 group">
                  <summary className="cursor-pointer text-body font-semibold flex items-center gap-2">
                    {t('campos.curriculo.contenidosPorUdTitulo', {defaultValue: 'Contenidos por UD (según la secuenciación)'})}
                  </summary>
                  <div className="mt-3 space-y-3">
                    {df_ud.map((ud: any) => {
                      const conts = df_sesiones
                        .filter((ses: any) => ses.id_ud === ud.id_ud && (ses.Contenidos || "").trim())
                        .map((ses: any) => String(ses.Contenidos).trim());
                      const unicos = Array.from(new Set(conts));
                      return (
                        <div key={ud.id_ud}>
                          <p className="text-body font-semibold"><span className="text-accent">{ud.id_ud}</span> {ud.desc_ud}</p>
                          {unicos.length > 0 ? (
                            <ul className="list-disc pl-6 text-body text-muted">
                              {unicos.map((c, i) => <li key={i}>{c}</li>)}
                            </ul>
                          ) : (
                            <p className="text-caption text-muted pl-1">{t('campos.curriculo.contenidosPorUdVacio', {defaultValue: 'Sin contenidos escritos en la secuenciación.'})}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>

              </div>
            )}

            {/* Secuenciación de UD */}
            {activeTab === "secuenciacion-ud" && (
              <div className="animate-in fade-in duration-500 flex flex-col gap-8">
                <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <SectionHeading id="curriculo-secuenciacion" icon={ClipboardList} scrollMt="260px" className="flex-1">
                    Secuenciación de UD
                  </SectionHeading>
                  <div className="flex gap-4 shrink-0">
                    <Button
                      variant="ghost"
                      onClick={generateAutoSessions}
                      className="text-purple-400 hover:text-purple-300 border border-purple-500/30 hover:border-purple-400/50 bg-purple-500/10"
                    >
                      <Wand2 className="w-4 h-4 mr-2" /> {t('botones.curriculo.autocompletarPlan', {defaultValue: 'Autocompletar plan'})}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setAllUdsOpen(prev => !prev)}
                      className="text-body border border-[var(--glass-border)]"
                    >
                      <span>{allUdsOpen ? '▲' : '▼'}</span>
                      {allUdsOpen ? t('common.colapsar_todas', {defaultValue: 'Colapsar todas'}) : t('common.expandir_todas', {defaultValue: 'Expandir todas'})}
                    </Button>
                  </div>
                </div>
                <Card className="p-6 border-t-4 border-t-accent">

                  {df_ud.length === 0 ? (
                    <div className="text-center py-12">
                      <ClipboardList className="w-16 h-16 text-muted-foreground opacity-50 mx-auto mb-4" />
                      <h3 className="text-subheading font-bold mb-2">{t('campos.curriculo.sinUnidadesDidacticasTitulo', {defaultValue: 'No hay unidades didácticas'})}</h3>
                      <p className="text-muted">{t('campos.curriculo.sinUnidadesDidacticasDesc1', {defaultValue: 'Aún no has creado ninguna unidad didáctica (UD).'})}</p>
                      <p className="text-muted mt-1">{t('campos.curriculo.sinUnidadesDidacticasDesc2', {defaultValue: 'Para secuenciar sesiones, primero debes crear las UDs más arriba.'})}</p>
                    </div>
                  ) : (
                    <SessionTable
                      df_ud={df_ud}
                      df_sesiones={df_sesiones}
                      onDragEnd={onDragEndSesion}
                      handleUpdateSesion={handleUpdateSesion}
                      handleAddSesion={handleAddSesion}
                      handleDeleteSesion={handleDeleteSesion}
                      allUdsOpen={allUdsOpen}
                    />
                  )}
                </Card>
                </div>
              </div>
            )}





          </MotionWrapper>
        </main>
      </div>
    </div>
      );
}

