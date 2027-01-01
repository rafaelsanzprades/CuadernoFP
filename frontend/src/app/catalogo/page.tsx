"use client";
import { hayTrabajoSinArchivo } from "@/services/proyecto";
import { Award, BookOpen, ChevronDown, ChevronUp, Clock, FolderTree, GraduationCap, Layers, ListChecks, AlertTriangle, MapPin } from "lucide-react";
import React, { useState, useEffect } from "react";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { MotionWrapper } from "@/components/ui/MotionWrapper";
import { StickyPageHeader } from "@/components/ui/StickyPageHeader";
import { SectionIndex } from "@/components/ui/SectionIndex";
import { TabIncual } from "@/components/features/catalogo/TabIncual";
import {
  type CurriculumTitulo,
  type CurriculumModulo,
  type CurriculumRA,
  type CurriculumCE,
} from "@/types/curriculum";
import { fileManager } from "@/services/fileManager";
import toast from "react-hot-toast";

import { useTranslation } from "react-i18next";
import { useAppStore } from "@/store/useAppStore";
import { getAcronym } from "@/utils/catalogFormat";
import { GENERACIONES_CURRICULO, getFuenteNormativa } from "@/utils/curriculumGeneraciones";
import { ExternalLink } from "lucide-react";
import { getApiBase } from "@/services/apiBase";
import { TabComunidades } from "@/components/features/catalogo/TabComunidades";
import { ProcedenciaDatos, CotejoBadge } from "@/components/features/catalogo/ProcedenciaDatos";

type Tab = "familias" | "ecp-incual" | "titulos" | "modulos" | "ra-ce" | "autonomias";


/** Hay módulos sin horas en el catálogo: las fija cada comunidad y no tenemos su dato.
 *  Los de los cursos de especialización (códigos 5xxx) llevan las horas mínimas del real decreto. */
function HorasModulo({ horas, codigo }: { horas: number | null; codigo?: string | null }) {
  const { t } = useTranslation();
  return <>{horas ? `${horas}h${/^5\d{3}$/.test(codigo || '') ? ' como mínimo' : ''}` : t('campos.catalogo.horasPorComunidad', {defaultValue: 'Horas: las fija cada comunidad'})}</>;
}

export default function CiclosPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <CiclosContent />
    </React.Suspense>
  );
}

function CiclosContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useTranslation();

  const tabParam = searchParams.get("tab") as Tab | null;
  const [activeTab, setActiveTab] = useState<Tab>(
    tabParam && ["familias", "ecp-incual", "titulos", "modulos", "ra-ce", "autonomias"].includes(tabParam) ? tabParam : "familias"
  );

  const [globalSelection, setGlobalSelection] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = sessionStorage.getItem("catalogoSelection");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error("Error parsing catalogoSelection", e);
        }
      }
    }
    return {
      familia: "Electricidad y Electrónica",
      tituloCodigo: "ELE203",
      moduloCodigo: "0237"
    };
  });

  const updateGlobalSelection = (updates: Partial<typeof globalSelection>) => {
    setGlobalSelection((prev: any) => {
      const next = { ...prev, ...updates };
      if (typeof window !== "undefined") {
        sessionStorage.setItem("catalogoSelection", JSON.stringify(next));
      }
      return next;
    });
  };

  const handleTabChange = (tab: Tab) => {
    setActiveTab(tab);
    router.replace(`/catalogo?tab=${tab}`, { scroll: false });
  };

  const handleSelectTitulo = (familiaName: string, tituloCodigo: string) => {
    updateGlobalSelection({ familia: familiaName, tituloCodigo });
    setActiveTab("ra-ce");
    router.replace(`/catalogo?tab=ra-ce`, { scroll: false });
  };

  const handleSelectFamiliaToTitulo = (familiaName: string, tituloCodigo: string) => {
    updateGlobalSelection({ familia: familiaName, tituloCodigo });
    setActiveTab("titulos");
    router.replace(`/catalogo?tab=titulos`, { scroll: false });
  };

  const handleSelectModulo = (familia: string, tituloCodigo: string, moduloCodigo: string) => {
    updateGlobalSelection({ familia, tituloCodigo, moduloCodigo });
    setActiveTab("ra-ce");
    router.replace(`/catalogo?tab=ra-ce`, { scroll: false });
  };

  const TAB_LABELS: Record<Tab, string> = {
    familias: t('tabs.familias', {defaultValue: 'Familias'}),
    'ecp-incual': t('tabs.normativa.ecp-incual.label', {defaultValue: 'ECP INCUAL'}),
    titulos: t('tabs.titulos', {defaultValue: 'Títulos'}),
    modulos: t('tabs.modulos', {defaultValue: 'Módulos'}),
    'ra-ce': t('tabs.catalogo.ra-ce.label', {defaultValue: 'RA → CE'}),
    autonomias: t('tabs.normativa.autonomias.label', {defaultValue: 'Autonomías'})
  };

  const activeTabCleanLabel = TAB_LABELS[activeTab];

  const TAB_DESCRIPTIONS: Record<string, string> = {
    familias: t('tabs.catalogo.familias.desc', {defaultValue: 'Familias profesionales y sus ciclos formativos asociados, organizados por grado.'}),
    'ecp-incual': t('tabs.normativa.ecp-incual.desc', {defaultValue: 'Estándares de competencia profesional (ECP) del Catálogo Nacional (INCUAL).'}),
    titulos: t('tabs.catalogo.titulos.desc', {defaultValue: 'Normativa estatal básica y currículo autonómico para ciclos formativos.'}),
    modulos: t('tabs.catalogo.modulos.desc', {defaultValue: 'Módulos de cada título organizados por curso académico, con sus horas.'}),
    'ra-ce': t('tabs.catalogo.ra-ce.desc', {defaultValue: 'Competencias específicas estructuradas en RA y CE (Art. 136, RD 659/2023).'}),
    autonomias: t('tabs.catalogo.autonomias.desc', {defaultValue: 'Mapa y tabla de comunidades y ciudades autónomas: dónde publica cada una su currículo de FP y su boletín oficial.'})
  };

  // Índice de bloques -- solo ECP INCUAL tiene 2+ bloques reales (el resto
  // de esta página son grids de tarjetas repetidas, sin índice).
  const SECTION_INDEX_ITEMS: Record<string, { id: string; label: string }[]> = {
    'ecp-incual': [
      { id: "incual-crn", label: t('campos.catalogo.tituloCrn', {defaultValue: 'Centros de referencia nacional (CRN)'}) },
      { id: "incual-ecp", label: t('campos.catalogo.tituloEcp', {defaultValue: 'Estándares de competencia profesional (ECP)'}) },
    ],
    autonomias: [
      { id: "ccaa-mapa", label: t('campos.catalogo.tituloMapaCcaa', {defaultValue: 'Mapa de CCAA con currículo FP'}) },
      { id: "ccaa-tabla", label: t('campos.catalogo.tituloTablaComunidades', {defaultValue: 'Tabla de comunidades y ciudades autónomas'}) },
    ],
  };

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col relative z-10 min-w-0">
        <Header breadcrumbSuffix={activeTabCleanLabel} />

        <div className="flex-1 overflow-y-auto scrollbar-hide">
          <StickyPageHeader
            icon={GraduationCap}
            title={t('nav.catalogo', {defaultValue: 'Catálogo'})}
            description={t('pages.catalogo_desc', {defaultValue: 'Catálogo oficial de familias profesionales, títulos, cursos → módulos.'})}
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <Tabs value={activeTab} onValueChange={(val: any) => handleTabChange(val as Tab)} className="flex-1">
                <TabsList className="max-w-full">
                  {(
                    [
                      { id: "familias" as Tab, label: <span className="flex items-center gap-2"><FolderTree className="w-4 h-4" /> {t('tabs.familias', {defaultValue: 'Familias'})}</span> },
                      { id: "ecp-incual" as Tab, label: <span className="flex items-center gap-2"><Award className="w-4 h-4 text-purple-500" /> {t('tabs.normativa.ecp-incual.label', {defaultValue: 'ECP INCUAL'})}</span> },
                      { id: "titulos" as Tab, label: <span className="flex items-center gap-2"><BookOpen className="w-4 h-4" /> {t('tabs.titulos', {defaultValue: 'Títulos'})}</span> },
                      { id: "modulos" as Tab, label: <span className="flex items-center gap-2"><GraduationCap className="w-4 h-4" /> {t('tabs.modulos', {defaultValue: 'Módulos'})}</span> },
                      { id: "ra-ce" as Tab, label: <span className="flex items-center gap-2"><Layers className="w-4 h-4" /> {t('tabs.catalogo.ra-ce.label', {defaultValue: 'RA → CE'})}</span> },
                      { id: "autonomias" as Tab, label: <span className="flex items-center gap-2"><MapPin className="w-4 h-4" /> {t('tabs.normativa.autonomias.label', {defaultValue: 'Autonomías'})}</span> }
                    ]
                  ).map((t) => (
                    <TabsTrigger key={t.id} value={t.id}>
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>

            {/* Descripción de la pestaña activa -- texto plano, sin cajón,
                mismo patrón que Inicio/Ayuda/MagIA/Normativa/Legal */}
            <p className="text-body text-muted mt-3">
              {TAB_DESCRIPTIONS[activeTab] || 'Catálogo Nacional Oficial.'}
            </p>

            {/* Índice de bloques de la pestaña activa -- dentro del header
                fijo (sticky top-0), así que no se pierde al hacer scroll. */}
            <SectionIndex items={SECTION_INDEX_ITEMS[activeTab] || []} bare />
          </StickyPageHeader>

          <MotionWrapper className="w-full space-y-6 px-8 pt-4 pb-12">

            {activeTab === "familias" && <TabFamilias onSelectTitulo={handleSelectFamiliaToTitulo} />}
            {activeTab === "ecp-incual" && <TabIncual globalSelection={globalSelection} updateGlobalSelection={updateGlobalSelection} />}
            {activeTab === "titulos" && <TabTitulo onSelectTitulo={handleSelectTitulo} globalSelection={globalSelection} updateGlobalSelection={updateGlobalSelection} />}
            {activeTab === "modulos" && <TabCursos globalSelection={globalSelection} updateGlobalSelection={updateGlobalSelection} onSelectModulo={handleSelectModulo} />}
            {activeTab === "ra-ce" && <TabModulos globalSelection={globalSelection} updateGlobalSelection={updateGlobalSelection} />}
            {activeTab === "autonomias" && <TabComunidades />}
          </MotionWrapper>
        </div>
      </main>
    </div>
  );
}

// ─── TAB 1: Familias profesionales ─────────────────────────────────────────────

// `boa_articles` mezcla texto plano por artículo (article_2..article_9, todo
// string) con una vista estructurada opcional para 5/6/9, poblada solo para
// un subconjunto de títulos -- de ahí el índice de string junto a las 3
// claves estructuradas (ver render en TabTitulo más abajo).
type BoaCpps = { id: number; desc: string };
type BoaCp = { id: number; code: string; ref: string; desc: string };
type BoaUc = { id: string; cp_id: number; desc: string };
type BoaOg = { id: number; desc: string };
type BoaArticles = Record<string, string> & {
  article_5_cpps?: BoaCpps[];
  article_6_cps?: BoaCp[];
  article_6_ucs?: BoaUc[];
  article_9_og?: BoaOg[];
};
type Degree = { id: number; name: string; code: string | null; level: string; boa_articles?: BoaArticles | null };
type Family = { id: number; code: string; name: string; icon_url: string; color_hex: string; degrees: Degree[] };


const formatModuleName = (code: string | null, name: string, skipCode: boolean = false) => {
  const acronym = getAcronym(name);
  if (skipCode) {
     return `${acronym} - ${name}`;
  }
  return `${code} - ${acronym} - ${name}`;
};

const formatDegreeName = (code: string | null, name: string) => {
  const acronym = getAcronym(name);
  if (!code) return `${acronym} - ${name}`;
  let cleanName = name.startsWith(`${code} - `) ? name.substring(code.length + 3) : name.startsWith(code) ? name.substring(code.length).trim() : name;
  if (cleanName.startsWith('- ')) cleanName = cleanName.substring(2);
  return `${code} - ${acronym} - ${cleanName}`;
};

function TabFamilias({ onSelectTitulo }: { onSelectTitulo: (familiaName: string, tituloCodigo: string) => void }) {
  const { t } = useTranslation();
  const [families, setFamilies] = useState<Family[]>([]);
  const [loading, setLoading] = useState(true);
  const globalData = useAppStore((state) => state.globalData);
  const regionId = globalData?.regionId || 1;

  // Nº de columnas según el ancho (mismos puntos de corte md/lg de Tailwind).
  const [numCols, setNumCols] = useState(3);
  useEffect(() => {
    const calc = () => setNumCols(window.innerWidth >= 1024 ? 3 : window.innerWidth >= 768 ? 2 : 1);
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);

  useEffect(() => {
    fetch(`${getApiBase()}/api/families?region_id=${regionId}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.status === "success") {
          const order: Record<string, number> = { BASICA: 1, MEDIO: 2, SUPERIOR: 3, ESPECIALIZACION: 4 };
          const sorted = json.data
            .filter((f: Family) => f.code !== "AAT")
            .sort((a: Family, b: Family) => a.name.localeCompare(b.name, "es"))
            .map((f: Family) => ({
            ...f,
            degrees: [...f.degrees].sort((a, b) => {
              const levelDiff = (order[a.level] || 99) - (order[b.level] || 99);
              if (levelDiff !== 0) return levelDiff;
              const aIsFPB = a.code?.startsWith("FPB") || false;
              const bIsFPB = b.code?.startsWith("FPB") || false;
              if (aIsFPB && !bIsFPB) return -1;
              if (!aIsFPB && bIsFPB) return 1;
              return (a.code || "").localeCompare(b.code || "");
            }),
          }));
          setFamilies(sorted);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Mampostería (petición de Rafael, 2026-10-03): las baldosas, de alturas
  // muy distintas, se encajan unas bajo otras con el mismo hueco (24px) en
  // horizontal y vertical, pero el orden alfabético se lee de izquierda a
  // derecha: cada familia, en orden, va a la columna que en ese momento es
  // más corta (altura estimada: cabecera + una fila por ciclo formativo).
  const columns: Family[][] = Array.from({ length: numCols }, () => []);
  const heights: number[] = Array.from({ length: numCols }, () => 0);
  families.forEach((family) => {
    const target = heights.indexOf(Math.min(...heights));
    columns[target].push(family);
    heights[target] += 280 + Math.max(family.degrees.length, 1) * 56;
  });

  return (
    <div className="animate-in fade-in duration-300">
      <div className="flex gap-6 items-start">
        {columns.map((colFamilies, colIdx) => (
        <div key={colIdx} className="flex-1 min-w-0 flex flex-col gap-6">
        {colFamilies.map((family) => (
          <div
            key={family.id}
            className="glass-card overflow-hidden hover:-translate-y-1 transition-transform duration-300"
          >
            <div
              className="p-6 flex flex-col items-center text-center relative border-b border-white/5"
              style={{ background: `linear-gradient(to bottom, ${family.color_hex}15, transparent)` }}
            >
              <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: family.color_hex }} />

              <div
                className="w-20 h-20 rounded-2xl flex items-center justify-center mb-4 shadow-lg p-3"
                style={{ backgroundColor: `${family.color_hex}20`, border: `1px solid ${family.color_hex}40` }}
              >
                {(family.icon_url && (family.icon_url.includes("fa-") || family.icon_url.startsWith("fas"))) ? (
                  <i className={`${family.icon_url} text-heading`} style={{ color: family.color_hex }} />
                ) : (
                  <img src={family.icon_url} alt={family.code} className="w-full h-full object-contain filter drop-shadow-md" />
                )}
              </div>

              <div
                className="text-caption font-medium px-2 py-1 rounded-md mb-2"
                style={{ backgroundColor: `${family.color_hex}30`, color: family.color_hex }}
              >
                {family.code}
              </div>
              <h2 className="text-subheading font-bold text-foreground leading-tight">{family.name}</h2>
            </div>

            <div className="p-5 bg-foreground/10">
              <h3 className="text-caption font-semibold text-muted tracking-wider mb-3">
                {t('campos.catalogo.ciclosFormativosCount', {count: family.degrees.length, defaultValue: 'Ciclos formativos ({{count}})'})}
              </h3>
              {family.degrees.length > 0 ? (
                <div className="space-y-2">
                  {family.degrees.map((degree) => {
                    const badgeMap: Record<string, string> = { BASICA: "GB", MEDIO: "GM", SUPERIOR: "GS", ESPECIALIZACION: "CE" };
                    const badge = badgeMap[degree.level] || degree.level.replace("Curso de ", "");

                    let styleClass = "border-[var(--glass-border)] hover:bg-foreground/10";
                    let badgeClass = "bg-foreground/20 border-[var(--glass-border)] text-foreground";

                    const lvl = (degree.level || "").toUpperCase();

                    if (lvl.includes("BÁSIC") || lvl.includes("BASIC")) {
                      styleClass = "border-[var(--glass-border)] bg-[#f43f5e]/5 hover:bg-[#f43f5e]/10";
                      badgeClass = "bg-[#f43f5e]/20 border-[#f43f5e]/30 text-[#f43f5e]";
                    } else if (lvl.includes("MEDIO")) {
                      styleClass = "border-[var(--glass-border)] bg-[#10b981]/5 hover:bg-[#10b981]/10";
                      badgeClass = "bg-[#10b981]/20 border-[#10b981]/30 text-[#10b981]";
                    } else if (lvl.includes("SUPERIOR")) {
                      styleClass = "border-[var(--glass-border)] bg-[#3b82f6]/5 hover:bg-[#3b82f6]/10";
                      badgeClass = "bg-[#3b82f6]/20 border-[#3b82f6]/30 text-[#3b82f6]";
                    } else if (lvl.includes("ESPECIALIZACI")) {
                      styleClass = "border-[var(--glass-border)] bg-[#f59e0b]/5 hover:bg-[#f59e0b]/10";
                      badgeClass = "bg-[#f59e0b]/20 border-[#f59e0b]/30 text-[#f59e0b]";
                    }

                    return (
                      <button
                        key={degree.id}
                        onClick={() => onSelectTitulo(family.name, degree.code ?? degree.name)}
                        className={`w-full text-left text-body bg-foreground/5 rounded-lg p-2.5 border transition-all flex items-center justify-between gap-3 group cursor-pointer ${styleClass}`}
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <div className="text-foreground/80 font-medium leading-tight flex-1 group-hover:text-foreground transition-colors">
                            {formatDegreeName(degree.code, degree.name)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-caption font-bold border px-2 py-1 rounded shadow-inner tracking-wider ${badgeClass}`}>
                            {badge}
                          </span>
                          <ChevronDown className="w-3 h-3 -rotate-90 text-muted group-hover:text-foreground transition-colors" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-body text-muted italic text-center py-4">{t('campos.catalogo.sinCiclosRegistrados', {defaultValue: 'No hay ciclos formativos registrados.'})}</div>
              )}
            </div>
          </div>
        ))}
        </div>
        ))}
      </div>
    </div>
  );
}

// ─── TAB 2: Título ─────────────────────────────────────────────────────────────

function TabTitulo({ onSelectTitulo, globalSelection, updateGlobalSelection }: { onSelectTitulo: (familiaName: string, tituloCodigo: string) => void; globalSelection: { familia: string; tituloCodigo: string; moduloCodigo: string }; updateGlobalSelection: (updates: Partial<{ familia: string; tituloCodigo: string; moduloCodigo: string }>) => void }) {
  const { t } = useTranslation();
  const [families, setFamilies] = useState<Family[]>([]);
  const [famLoading, setFamLoading] = useState(true);

  useEffect(() => {
    fetch(`${getApiBase()}/api/families`)
      .then((res) => res.json())
      .then((json) => {
        if (json.status === "success") setFamilies(json.data);
        setFamLoading(false);
      })
      .catch(() => setFamLoading(false));
  }, []);

  const selectedFamilia = globalSelection.familia;
  const selectedTituloCodigo = globalSelection.tituloCodigo;

  const familyNames = families.map((f) => f.name).sort();
  const selectedFamilyObj = families.find((f) => f.name === selectedFamilia);
  const degreesFromApi = selectedFamilyObj?.degrees ?? [];
  const selectedTituloObj = degreesFromApi.find((d) => (d.code ?? d.name) === selectedTituloCodigo);

  if (famLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Cada real decreto de un curso de especialización numera sus artículos a su manera: se titulan sin número
  const esCursoEspecializacion = getFuenteNormativa(selectedTituloObj?.boa_articles).generacion === "curso_especializacion";
  const articleTitles: Record<string, string> = esCursoEspecializacion ? {
    article_2: "Identificación del curso de especialización",
    article_3: "Perfil profesional",
    article_4: "Competencia general",
    article_5: "Competencias profesionales",
    article_6: "Cualificaciones o estándares de competencia del catálogo",
    article_7: "Entorno profesional",
    article_8: "Prospectiva del sector",
    article_9: "Objetivos generales"
  } : {
    article_2: "Artículo 2. Identificación del título.",
    article_3: "Artículo 3. Perfil profesional del título.",
    article_4: "Artículo 4. Competencia general.",
    article_5: "Artículo 5. Competencias profesionales, personales y sociales.",
    article_6: "Artículo 6. Relación de cualificaciones y unidades de competencia del Catálogo Nacional de Cualificaciones Profesionales incluidas en el título.",
    article_7: "Artículo 7. Entorno profesional en el que el profesional va a ejercer su actividad.",
    article_8: "Artículo 8. Prospectiva del título en el sector o sectores.",
    article_9: "Artículo 9. Objeto de las enseñanzas del título."
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Card className="p-5 flex flex-col md:flex-row gap-4">
        <div className="flex flex-col gap-1.5 flex-1">
          <label htmlFor="select-familia-0" className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.labelFamiliaProfesional', {defaultValue: 'Familia profesional'})}</label>
          <select
            id="select-familia-0"
            value={selectedFamilia}
            onChange={(e) => {
              updateGlobalSelection({ familia: e.target.value, tituloCodigo: "" });
            }}
            className="w-full bg-background border border-[var(--glass-border)] rounded-xl px-4 py-3 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all cursor-pointer"
          >
            <option value="">{t('checks.catalogo.seleccionaFamilia', {defaultValue: '-- Selecciona familia --'})}</option>
            {familyNames.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5 flex-1">
          <label htmlFor="select-titulo-0" className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.labelTitulo', {defaultValue: 'Título'})}</label>
          <select
            id="select-titulo-0"
            value={selectedTituloCodigo}
            disabled={!selectedFamilia}
            onChange={(e) => updateGlobalSelection({ tituloCodigo: e.target.value })}
            className="w-full bg-background border border-[var(--glass-border)] rounded-xl px-4 py-3 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <option value="">{t('checks.catalogo.seleccionaTitulo', {defaultValue: '-- Selecciona título --'})}</option>
            {degreesFromApi.map((d: any) => (
              <option key={d.id} value={d.code ?? d.name}>{formatDegreeName(d.code, d.name)}</option>
            ))}
          </select>
        </div>
      </Card>


      {selectedTituloObj && (
        <div className="space-y-6 mt-6">
          <div className="flex items-center justify-between bg-foreground/5 p-4 rounded-xl border border-[var(--glass-border)]">
            <div>
              <h2 className="text-subheading font-bold text-foreground flex items-center gap-3">
                {formatDegreeName(selectedTituloObj.code, selectedTituloObj.name)}
                {selectedTituloObj.code && !selectedTituloObj.name.startsWith(selectedTituloObj.code) && <Badge variant="default" className="font-mono">{selectedTituloObj.code}</Badge>}
              </h2>
              <p className="text-body text-muted mt-1">{esCursoEspecializacion ? 'Detalles del currículo del BOE' : t('campos.catalogo.detallesCurriculoBoa', {defaultValue: 'Detalles del currículo del BOA'})}</p>
            </div>
            <Button variant="primary" onClick={() => onSelectTitulo(selectedFamilia, selectedTituloObj.code ?? selectedTituloObj.name)}>
              <BookOpen className="w-4 h-4 mr-2" />
              {t('botones.catalogo.cursosAModulos', {defaultValue: 'Cursos → módulos'})}
            </Button>
          </div>

          {(() => {
            const fuente = getFuenteNormativa(selectedTituloObj.boa_articles);
            const info = GENERACIONES_CURRICULO[fuente.generacion];
            return (
              <Card className="p-4 border-l-4 border-l-purple-500">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.fuenteNormativaLabel', {defaultValue: 'Fuente normativa'})}</span>
                  <Badge variant="default" className="font-mono">{info.label}</Badge>
                  {fuente.rd_numero && <span className="text-caption text-foreground/80">{fuente.rd_numero}{fuente.rd_fecha ? ` (${fuente.rd_fecha})` : ""}</span>}
                  {fuente.boe_url && (
                    <a href={fuente.boe_url} target="_blank" rel="noopener noreferrer" className="text-caption text-info hover:text-info/80 inline-flex items-center gap-1">
                      <ExternalLink className="w-3 h-3" /> BOE
                    </a>
                  )}
                </div>
                <p className="text-caption text-muted leading-relaxed">{fuente.nota || info.leyenda}</p>
              </Card>
            );
          })()}

          {selectedTituloObj.boa_articles && Object.keys(selectedTituloObj.boa_articles).length > 0 ? (
            <div className="grid grid-cols-1 gap-6">
              {['article_2', 'article_3', 'article_4', 'article_5', 'article_6', 'article_7', 'article_8', 'article_9'].map((artKey) => {
                const content = selectedTituloObj.boa_articles?.[artKey];
                if (!content) return null;
                // Los artículos 5/6/9 tienen una vista estructurada (CPPS/CP+UC/OG)
                // que solo un subconjunto de títulos tiene poblada todavía (p.ej.
                // solo 2/141 para article_6_cps) -- si no existe o está vacía, cae
                // al texto plano de `content` en vez de dejar la tarjeta sin nada.
                const structuredKeyByArt: Record<string, string> = {
                  article_5: 'article_5_cpps',
                  article_6: 'article_6_cps',
                  article_9: 'article_9_og',
                };
                const structuredKey = structuredKeyByArt[artKey];
                const structuredArr = structuredKey ? selectedTituloObj.boa_articles?.[structuredKey] : null;
                const hasStructured = Array.isArray(structuredArr) && structuredArr.length > 0;
                return (
                  <Card key={artKey} className="overflow-hidden">
                    <div className="bg-foreground/5 px-6 py-4 border-b border-[var(--glass-border)]">
                      <h3 className="text-body font-bold text-foreground">{articleTitles[artKey] || artKey}</h3>
                    </div>
                    <div className="p-6 text-body text-foreground/80 whitespace-pre-wrap leading-relaxed">
                      {/* Texto plano: siempre para los artículos sin vista estructurada, y como fallback para 5/6/9 cuando no hay datos estructurados */}
                      {(!structuredKey || !hasStructured) && content}
                      {/* CPPS rows (Article 5) */}
                      {artKey === 'article_5' && hasStructured && (
                        <div className="mt-6 space-y-2">
                          {(selectedTituloObj.boa_articles?.article_5_cpps ?? []).map((cpp) => (
                            <div key={cpp.id} className="flex items-start gap-3 p-3 rounded-lg border border-[var(--glass-border)] bg-foreground/5">
                              <span className="font-mono font-bold text-[#14a085] shrink-0 mt-0.5">CPPS{cpp.id}.</span>
                              <span className="text-body text-foreground">{cpp.desc}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {/* CP rows (Article 6) */}
                      {artKey === 'article_6' && hasStructured && (
                        <div className="mt-6 space-y-4">
                          {(selectedTituloObj.boa_articles?.article_6_cps ?? []).map((cp) => (
                            <div key={cp.id} className="rounded-lg border border-[var(--glass-border)] bg-foreground/5 overflow-hidden">
                              <div className="flex items-start gap-3 p-3">
                                <span className="font-mono font-bold text-[#e67e22] shrink-0 mt-0.5">CP{cp.id}.</span>
                                <div className="flex-1">
                                  <span className="font-mono font-semibold text-body text-foreground">{cp.code}</span>
                                  <span className="text-caption text-muted ml-2">({cp.ref})</span>
                                  <p className="text-body text-foreground mt-1">{cp.desc}</p>
                                </div>
                              </div>
                              {Array.isArray(selectedTituloObj.boa_articles?.article_6_ucs) && (
                                <div className="border-t border-[var(--glass-border)] bg-foreground/3 px-4 py-2 space-y-1">
                                  {(selectedTituloObj.boa_articles?.article_6_ucs ?? [])
                                    .filter((uc) => uc.cp_id === cp.id)
                                    .map((uc) => (
                                      <div key={uc.id} className="flex items-start gap-2 py-1">
                                        <span className="font-mono font-bold text-caption text-[#2980b9] shrink-0 mt-0.5">{uc.id}:</span>
                                        <span className="text-caption text-foreground/80">{uc.desc}</span>
                                      </div>
                                    ))
                                  }
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {/* OG rows (Article 9) */}
                      {artKey === 'article_9' && hasStructured && (
                        <div className="mt-6 space-y-2">
                          {(selectedTituloObj.boa_articles?.article_9_og ?? []).map((og) => (
                            <div key={og.id} className="flex items-start gap-3 p-3 rounded-lg border border-[var(--glass-border)] bg-foreground/5">
                              <span className="font-mono font-bold text-info shrink-0 mt-0.5">OG{og.id}.</span>
                              <span className="text-body text-foreground">{og.desc}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4">
              <Layers className="w-12 h-12" />
              <p className="text-subheading">{t('campos.catalogo.sinArticulosCargados', {defaultValue: 'Este título aún no tiene los artículos del currículo cargados en la base de datos.'})}</p>
            </Card>
          )}
        </div>
      )}

      {selectedFamilia && selectedFamilyObj?.degrees.length === 0 && (
        <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4 mt-6">
          <Layers className="w-12 h-12" />
          <p className="text-subheading">{t('campos.catalogo.sinTitulosFamilia', {defaultValue: 'No hay títulos registrados para esta familia.'})}</p>
        </Card>
      )}

      {!selectedFamilia && (
        <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4 mt-6">
          <GraduationCap className="w-12 h-12" />
          <p className="text-subheading">{t('campos.catalogo.seleccionaFamiliaVerTitulos', {defaultValue: 'Selecciona una familia profesional para ver sus títulos.'})}</p>
        </Card>
      )}
    </div>
  );
}

// ─── TAB 3: Cursos ────────────────────────────────────────────────────────────

function TabCursos({ globalSelection, updateGlobalSelection, onSelectModulo }: { globalSelection: { familia: string; tituloCodigo: string; moduloCodigo: string }; updateGlobalSelection: (updates: Partial<{ familia: string; tituloCodigo: string; moduloCodigo: string }>) => void; onSelectModulo: (familia: string, tituloCodigo: string, moduloCodigo: string) => void }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [families, setFamilies] = useState<Family[]>([]);
  const [famLoading, setFamLoading] = useState(true);

  useEffect(() => {
    fetch(`${getApiBase()}/api/families`)
      .then((res) => res.json())
      .then((json) => {
        if (json.status === "success") setFamilies(json.data);
        setFamLoading(false);
      })
      .catch(() => setFamLoading(false));
  }, []);


  const selectedFamilia = globalSelection.familia;
  const selectedTitulo = globalSelection.tituloCodigo;
  const curriculoCodigo = selectedTitulo;

  const [titulo, setTitulo] = useState<any>(null);
  const [tituloLoading, setTituloLoading] = useState(false);

  useEffect(() => {
    if (selectedTitulo) {
      setTituloLoading(true);
      fetch(`${getApiBase()}/api/catalog/curriculum/${selectedTitulo}`)
        .then(res => res.json())
        .then(json => {
          if (json.status === 'success') setTitulo(json.data);
          else setTitulo(null);
          setTituloLoading(false);
        })
        .catch(() => { setTitulo(null); setTituloLoading(false); });
    } else {
      setTitulo(null);
    }
  }, [selectedTitulo]);

  const familyNames = families.map((f) => f.name).sort();
  const selectedFamilyObj = families.find((f) => f.name === selectedFamilia);
  const degreesFromApi = selectedFamilyObj?.degrees ?? [];

  const modulosPrimero = titulo ? titulo.modulos.filter((m: any) => m.curso === "1º" || m.curso === "Ambos") : [];
  const modulosSegundo = titulo ? titulo.modulos.filter((m: any) => m.curso === "2º" || m.curso === "Ambos") : [];


  const [cursosAbiertos, setCursosAbiertos] = useState<Set<string>>(new Set(["1º", "2º"]));

  const toggleCurso = (curso: string) => {
    setCursosAbiertos((prev) => {
      const next = new Set(prev);
      if (next.has(curso)) next.delete(curso);
      else next.add(curso);
      return next;
    });
  };

  const handleCreateNewProgramacion = async (code: string, name: string, extras: Record<string, any>) => {
    if (hayTrabajoSinArchivo() && !window.confirm(t('toasts.proyecto.confirmarSinGuardar', {defaultValue: 'Lo que tienes abierto no está guardado en ningún archivo y se perderá. ¿Seguir?'}))) return;
    try {
      const ok = await fileManager.createNewProgramacion(code, name, extras);
      if (ok) {
        toast.success(t('toasts.catalogo.programacionCreada', {name, defaultValue: 'Programación de {{name}} creada correctamente.'}));
        router.push("/archivos?tab=datos");
      } else {
        toast.error(t('toasts.catalogo.errorCrearProgramacion', {defaultValue: "Error al crear la programación."}));
      }
    } catch (err) {
      toast.error(t('toasts.catalogo.errorCrearProgramacion', {defaultValue: "Error al crear la programación."}));
    }
  };

  const renderCursoBlock = (mods: CurriculumModulo[], cursoLabel: string) => {
    if (mods.length === 0) return null;
    const abierto = cursosAbiertos.has(cursoLabel);
    const totalHoras = mods.reduce((s, m) => s + (m.horas || 0), 0);

    return (
      <Card key={cursoLabel} className="overflow-hidden">
        <button
          onClick={() => toggleCurso(cursoLabel)}
          className="w-full p-5 flex items-center justify-between gap-4 hover:bg-foreground/5 transition-colors text-left"
        >
          <div className="flex items-center gap-3">
            <GraduationCap className="w-5 h-5 text-accent" />
            <h2 className="text-subheading font-bold text-foreground">{t('campos.catalogo.cursoLabelSufijo', {curso: cursoLabel, defaultValue: '{{curso}} curso'})}</h2>
            <Badge variant="info">{t('campos.catalogo.numModulos', {count: mods.length, defaultValue: '{{count}} módulos'})}</Badge>
            <span className="text-caption text-muted flex items-center gap-1">
              <Clock className="w-3 h-3" />{totalHoras}h
            </span>
          </div>
          {abierto ? <ChevronUp className="w-5 h-5 text-muted" /> : <ChevronDown className="w-5 h-5 text-muted" />}
        </button>

        {abierto && (
          <div className="border-t border-[var(--glass-border)] animate-in slide-in-from-top-1 duration-200">
            {mods.map((mod) => (
              <div
                key={mod.codigo}
                onClick={() => onSelectModulo(titulo!.familia, curriculoCodigo, mod.codigo)}
                className="w-full p-5 border-b border-[var(--glass-border)] last:border-b-0 hover:bg-foreground/5 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="font-mono text-caption font-medium text-accent bg-accent/10 border border-accent/20 px-2 py-1 rounded shrink-0">
                      {mod.codigo}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-body font-semibold text-foreground">{mod.nombre}</h3>
                      <span className="flex items-center gap-2 flex-wrap text-caption text-muted mt-1">
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /><HorasModulo horas={mod.horas} codigo={mod.codigo} /></span>
                        <CotejoBadge cotejo={(mod as any).cotejo} ambito={(mod as any).ambito} />
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        const h_feoe = 0; // las pone la comunidad elegida, o el docente
                        const h_sem = 0;
                        const tituloNombre = selectedFamilyObj?.degrees.find(d => (d.code ?? d.name) === curriculoCodigo)?.name || curriculoCodigo;

                        const extras = {
                          familia: selectedFamilia,
                          titulo_fp: tituloNombre,
                          titulo_codigo: curriculoCodigo,
                          curso: mod.curso,
                          h_boa: 0, // sin comunidad elegida: se rellenan al elegirla en Datos del módulo
                          h_sem: h_sem,
                          p_ev: 15,
                          h_feoe: h_feoe,
                          carga_lectiva_anual: 1000
                        };
                        handleCreateNewProgramacion(mod.codigo, mod.nombre, extras);
                      }}
                      className="shrink-0"
                    >
                      <BookOpen className="w-4 h-4 mr-2" /> {t('botones.catalogo.nuevaProgramacion', {defaultValue: 'Nueva programación'})}
                    </Button>
                    <ChevronDown className="w-4 h-4 -rotate-90 text-muted shrink-0" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    );
  };

  if (famLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Card className="p-5 flex flex-col md:flex-row gap-4">
        <div className="flex flex-col gap-1.5 flex-1">
          <label htmlFor="select-familia-1" className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.labelFamiliaProfesional', {defaultValue: 'Familia profesional'})}</label>
          <select
            id="select-familia-1"
            value={selectedFamilia}
            onChange={(e) => { updateGlobalSelection({ familia: e.target.value, tituloCodigo: "", moduloCodigo: "" }); }}
            className="w-full bg-background border border-[var(--glass-border)] rounded-xl px-4 py-3 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all cursor-pointer"
          >
            <option value="">{t('checks.catalogo.seleccionaFamilia', {defaultValue: '-- Selecciona familia --'})}</option>
            {familyNames.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5 flex-1">
          <label htmlFor="select-titulo-1" className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.labelTitulo', {defaultValue: 'Título'})}</label>
          <select
            id="select-titulo-1"
            value={selectedTitulo}
            disabled={!selectedFamilia}
            onChange={(e) => {
              const val = e.target.value;
              updateGlobalSelection({ tituloCodigo: val, moduloCodigo: "" });
            }}
            className="w-full bg-background border border-[var(--glass-border)] rounded-xl px-4 py-3 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <option value="">{t('checks.catalogo.seleccionaTitulo', {defaultValue: '-- Selecciona título --'})}</option>
            {degreesFromApi.map((d: any) => (
              <option key={d.id} value={d.code ?? d.name}>
                {formatDegreeName(d.code, d.name)}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {!selectedTitulo && (
        <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4">
          <BookOpen className="w-12 h-12" />
          <p className="text-subheading">{t('campos.catalogo.seleccionaFamiliaTituloModulos', {defaultValue: 'Selecciona una familia y un título para ver los módulos organizados por curso.'})}</p>
        </Card>
      )}


      {tituloLoading && (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {selectedTitulo && !titulo && !tituloLoading && (
        <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4">
          <Layers className="w-12 h-12" />
          <p className="text-subheading">{t('campos.catalogo.sinDatosCurricularesCargados', {defaultValue: 'Este título aún no tiene datos curriculares cargados.'})}</p>
          <p className="text-body">{t('campos.catalogo.modulosDisponiblesCuandoOficial', {defaultValue: 'Los módulos se mostrarán cuando esté disponible el currículo oficial.'})}</p>
        </Card>
      )}

      {selectedTitulo && titulo && !tituloLoading && (
        <div className="space-y-10">
          <ProcedenciaDatos procedencia={titulo.procedencia} modulos={titulo.modulos} />
          {renderCursoBlock(modulosPrimero, "1º")}
          {renderCursoBlock(modulosSegundo, "2º")}
          {modulosPrimero.length === 0 && modulosSegundo.length === 0 && (
            <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4">
              <Layers className="w-12 h-12" />
              <p className="text-subheading">{t('campos.catalogo.sinModulosTitulo', {defaultValue: 'No hay módulos para este título.'})}</p>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

// ─── TAB 3: Módulos Módulo → RA → CE ────────────────────────────────────────────────────

function TabModulos({ globalSelection, updateGlobalSelection }: { globalSelection: { familia: string; tituloCodigo: string; moduloCodigo: string }; updateGlobalSelection: (updates: Partial<{ familia: string; tituloCodigo: string; moduloCodigo: string }>) => void }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [families, setFamilies] = useState<any[]>([]);
  const [famLoading, setFamLoading] = useState(true);
  const [expandedRAs, setExpandedRAs] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch(`${getApiBase()}/api/families`)
      .then((res) => res.json())
      .then((json) => {
        if (json.status === "success") setFamilies(json.data);
        setFamLoading(false);
      })
      .catch(() => setFamLoading(false));
  }, []);


  const selectedFamilia = globalSelection.familia;
  const selectedTitulo = globalSelection.tituloCodigo;
  const curriculoCodigo = selectedTitulo;
  const selectedModuloCodigo = globalSelection.moduloCodigo;

  const handleCreateNewProgramacion = async (code: string, name: string, extras: Record<string, any>) => {
    if (hayTrabajoSinArchivo() && !window.confirm(t('toasts.proyecto.confirmarSinGuardar', {defaultValue: 'Lo que tienes abierto no está guardado en ningún archivo y se perderá. ¿Seguir?'}))) return;
    try {
      const ok = await fileManager.createNewProgramacion(code, name, extras);
      if (ok) {
        toast.success(t('toasts.catalogo.programacionCreada', {name, defaultValue: 'Programación de {{name}} creada correctamente.'}));
        router.push("/archivos?tab=datos");
      } else {
        toast.error(t('toasts.catalogo.errorCrearProgramacion', {defaultValue: "Error al crear la programación."}));
      }
    } catch (err) {
      toast.error(t('toasts.catalogo.errorCrearProgramacion', {defaultValue: "Error al crear la programación."}));
    }
  };

  const [titulo, setTitulo] = useState<any>(null);
  const [tituloLoading, setTituloLoading] = useState(false);

  useEffect(() => {
    if (selectedTitulo) {
      setTituloLoading(true);
      fetch(`${getApiBase()}/api/catalog/curriculum/${selectedTitulo}`)
        .then(res => res.json())
        .then(json => {
          if (json.status === 'success') setTitulo(json.data);
          else setTitulo(null);
          setTituloLoading(false);
        })
        .catch(() => { setTitulo(null); setTituloLoading(false); });
    } else {
      setTitulo(null);
    }
  }, [selectedTitulo]);

  const familyNames = families.map((f) => f.name).sort();
  const selectedFamilyObj = families.find((f) => f.name === selectedFamilia);
  const degreesFromApi = selectedFamilyObj?.degrees ?? [];

  const modulo = titulo
    ? titulo.modulos.find((m: any) => m.codigo === selectedModuloCodigo)
    : undefined;


  const toggleRA = (id: string) => {
    setExpandedRAs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (famLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Card className="p-5 flex flex-col md:flex-row gap-4">
        <div className="flex flex-col gap-1.5 flex-1">
          <label htmlFor="select-familia-2" className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.labelFamiliaProfesional', {defaultValue: 'Familia profesional'})}</label>
          <select
            id="select-familia-2"
            value={selectedFamilia}
            onChange={(e) => { updateGlobalSelection({ familia: e.target.value, tituloCodigo: "", moduloCodigo: "" }); }}
            className="w-full bg-background border border-[var(--glass-border)] rounded-xl px-4 py-3 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all cursor-pointer"
          >
            <option value="">{t('checks.catalogo.seleccionaFamilia', {defaultValue: '-- Selecciona familia --'})}</option>
            {familyNames.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5 flex-1">
          <label htmlFor="select-titulo-2" className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.labelTitulo', {defaultValue: 'Título'})}</label>
          <select
            id="select-titulo-2"
            value={selectedTitulo}
            disabled={!selectedFamilia}
            onChange={(e) => {
              const val = e.target.value;
              updateGlobalSelection({ tituloCodigo: val, moduloCodigo: "" });
            }}
            className="w-full bg-background border border-[var(--glass-border)] rounded-xl px-4 py-3 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <option value="">{t('checks.catalogo.seleccionaTitulo', {defaultValue: '-- Selecciona título --'})}</option>
            {degreesFromApi.map((d: any) => (
              <option key={d.id} value={d.code ?? d.name}>
                {formatDegreeName(d.code, d.name)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5 flex-1">
          <label htmlFor="select-modulo-2" className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.labelModulo', {defaultValue: 'Módulo'})}</label>
          <select
            id="select-modulo-2"
            value={selectedModuloCodigo}
            disabled={!selectedTitulo || !titulo}
            onChange={(e) => updateGlobalSelection({ moduloCodigo: e.target.value })}
            className="w-full bg-background border border-[var(--glass-border)] rounded-xl px-4 py-3 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <option value="">{t('checks.catalogo.seleccionaModulo', {defaultValue: '-- Selecciona módulo --'})}</option>
            {titulo?.modulos.map((m: any) => (
              <option key={m.codigo} value={m.codigo}>{formatModuleName(m.codigo, m.nombre)} ({m.curso})</option>
            ))}
          </select>
        </div>
      </Card>


      {tituloLoading && (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {selectedTitulo && !titulo && !tituloLoading && (
        <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4">
          <Layers className="w-12 h-12" />
          <p className="text-subheading">{t('campos.catalogo.sinDatosCurricularesCargados', {defaultValue: 'Este título aún no tiene datos curriculares cargados.'})}</p>
          <p className="text-body">{t('campos.catalogo.modulosDisponiblesCuandoOficial', {defaultValue: 'Los módulos se mostrarán cuando esté disponible el currículo oficial.'})}</p>
        </Card>
      )}

      {!selectedModuloCodigo && titulo && (
        <Card className="p-12 text-center text-muted flex flex-col items-center justify-center gap-4">
          <ListChecks className="w-12 h-12" />
          <p className="text-subheading">{t('campos.catalogo.seleccionaModuloVerRA', {defaultValue: 'Selecciona un módulo para ver los resultados de aprendizaje.'})}</p>
        </Card>
      )}

      {modulo && (
        <>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-mono text-caption font-medium text-accent bg-accent/10 border border-accent/20 px-2 py-1 rounded">
                {modulo.codigo}
              </span>
              <h2 className="text-subheading font-bold text-foreground">{formatModuleName(modulo.codigo, modulo.nombre, true)}</h2>
              <Badge variant="info"><HorasModulo horas={modulo.horas} codigo={modulo.codigo} /></Badge>
              <Badge>{t('campos.catalogo.cursoLabelSufijo', {curso: modulo.curso, defaultValue: '{{curso}} curso'})}</Badge>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const h_feoe = 0; // las pone la comunidad elegida, o el docente
                  const h_sem = 0;
                  const tituloNombre = selectedFamilyObj?.degrees.find((d: any) => (d.code ?? d.name) === curriculoCodigo)?.name || curriculoCodigo;

                  const extras = {
                    familia: selectedFamilia,
                    titulo_fp: tituloNombre,
                    titulo_codigo: curriculoCodigo,
                    curso: modulo.curso || "1º",
                    h_boa: 0, // sin comunidad elegida: se rellenan al elegirla en Datos del módulo
                    h_sem: h_sem,
                    p_ev: 15,
                    h_feoe: h_feoe,
                    carga_lectiva_anual: 1000
                  };
                  handleCreateNewProgramacion(modulo.codigo, modulo.nombre, extras);
                }}
                className="flex items-center ml-2"
              >
                <BookOpen className="w-4 h-4 mr-2" />
                {t('botones.catalogo.nuevaProgramacion', {defaultValue: 'Nueva programación'})}
              </Button>
            </div>
          </div>

          {(modulo.fuente_url || modulo.nota_cotejo) && (
            <div className="mt-3 rounded-lg border border-[var(--glass-border)] bg-foreground/5 p-3 space-y-1 text-caption text-muted">
              {modulo.fuente_url && (
                <p>
                  {t('campos.catalogo.procedencia.fuenteModulo', {defaultValue: 'Texto de los RA y CE tomado del BOE'})}:{' '}
                  <a href={modulo.fuente_url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline inline-flex items-center gap-1">
                    {t('campos.catalogo.procedencia.verEnBoe', {defaultValue: 'ver en el BOE'})} <ExternalLink className="w-3 h-3" />
                  </a>
                  {modulo.verificado_el && <> · {t('campos.catalogo.procedencia.cotejado', {fecha: modulo.verificado_el, defaultValue: 'Cotejado con el BOE el {{fecha}}.'})}</>}
                </p>
              )}
              {modulo.nota_cotejo && <p>{modulo.nota_cotejo}</p>}
            </div>
          )}

          <Tabs defaultValue="curriculo" className="w-full mt-4">
            <TabsList className="mb-4">
              <TabsTrigger value="curriculo">{t('campos.catalogo.tabResultadosAprendizaje', {defaultValue: 'Resultados de aprendizaje'})}</TabsTrigger>
              <TabsTrigger value="competencias">{t('campos.catalogo.tabCompetenciasAcreditables', {defaultValue: 'Competencias acreditables'})}</TabsTrigger>
            </TabsList>

            <TabsContent value="curriculo">
              <div className="space-y-3">
                {modulo.ra?.map((raItem: any) => {
                  const isExpanded = expandedRAs.has(raItem.id);
                  return (
                    <Card key={raItem.id} className="overflow-hidden">
                      <button
                        onClick={() => toggleRA(raItem.id)}
                        className="w-full p-4 flex items-center justify-between gap-4 hover:bg-foreground/5 transition-colors text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="text-caption font-medium text-accent bg-accent/10 border border-accent/20 px-2 py-0.5 rounded shrink-0">
                            {raItem.id}
                          </span>
                          <p className="text-body text-foreground leading-snug">{raItem.descripcion}</p>
                          {raItem.nota && <span title={raItem.nota} className="shrink-0 text-warning"><AlertTriangle className="w-4 h-4" /></span>}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-caption text-muted">{raItem.ce?.length || 0} CE</span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-muted" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-muted" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="border-t border-[var(--glass-border)] p-4 space-y-2 animate-in slide-in-from-top-1 duration-200">
                          <p className="text-caption font-semibold text-muted tracking-wider">{t('campos.catalogo.criteriosEvaluacionLabel', {defaultValue: 'Criterios de evaluación'})}</p>
                          {raItem.ce?.map((ceItem: any) => (
                            <div key={ceItem.id} className="flex items-start gap-2 text-body bg-foreground/5 rounded-lg p-3 border border-[var(--glass-border)]">
                              <span className="text-caption font-medium text-accent shrink-0 mt-0.5">{ceItem.id}</span>
                              <span className="text-foreground/80">{ceItem.descripcion}{ceItem.nota && <span className="block text-caption text-muted mt-1">{ceItem.nota}</span>}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </TabsContent>

            <TabsContent value="competencias">
              {(!modulo.competencias || modulo.competencias.length === 0) ? (
                <Card className="p-8 text-center text-muted border-dashed border-[var(--glass-border)]">
                  <AlertTriangle className="w-8 h-8 mx-auto mb-3 opacity-50" />
                  <p>{t('campos.catalogo.sinCompetenciasConvalidacion', {defaultValue: 'Este módulo no tiene competencias directas asociadas para convalidación en el registro oficial.'})}</p>
                  <p className="text-caption mt-2 opacity-70">{t('campos.catalogo.comunModulosTransversales', {defaultValue: 'Es común en módulos transversales, proyecto, FEOE o idiomas.'})}</p>
                </Card>
              ) : (
                <div className="space-y-4">
                  <div className="bg-blue-500/10 text-blue-500 border border-blue-500/20 rounded-lg p-3 text-body flex items-start gap-2">
                    <ListChecks className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold">{t('campos.catalogo.opcionesConvalidacionTitulo', {defaultValue: 'Opciones de convalidación'})}</p>
                      <p>{t('campos.catalogo.convalidarPrefijo', {defaultValue: 'Para convalidar este módulo, debes cumplir con '})}<strong>{t('campos.catalogo.convalidarAlguna', {defaultValue: 'alguna'})}</strong>{t('campos.catalogo.convalidarSufijo', {defaultValue: ' de las siguientes opciones (no todas).'})}</p>
                    </div>
                  </div>

                  {modulo.competencias.map((grupo: any, i: number) => (
                    // key=i deliberado: la posición ES el dato ("Opción 1", "Opción 2"...), no hay id propio.
                    <Card key={i} className="border border-[var(--glass-border)] overflow-hidden">
                      <div className="bg-foreground/5 border-b border-[var(--glass-border)] p-3 px-4 flex items-center justify-between">
                        <div>
                          <h4 className="font-semibold text-body">{t('campos.catalogo.opcionNumero', {numero: i + 1, defaultValue: 'Opción {{numero}}'})}</h4>
                          <span className="text-caption text-muted">
                            {grupo.es_conjunto ? t('campos.catalogo.debeAcreditarTodas', {defaultValue: 'Debes acreditar todas estas competencias:'}) : t('campos.catalogo.debeAcreditarUna', {defaultValue: 'Debes acreditar esta competencia:'})}
                          </span>
                        </div>
                        {grupo.es_conjunto && <Badge variant="default" className="text-caption">{t('campos.catalogo.conjuntoRequerido', {defaultValue: 'Conjunto requerido'})}</Badge>}
                      </div>
                      <div className="p-0">
                        {grupo.competencias?.map((comp: any, j: number) => (
                          <div key={j} className="p-3 px-4 border-b border-[var(--glass-border)] last:border-0 flex items-start gap-3 hover:bg-foreground/5 transition-colors">
                            <span className="text-caption font-mono font-bold text-accent bg-accent/10 px-2 py-0.5 rounded mt-0.5 whitespace-nowrap">
                              {comp.codigo}
                            </span>
                            <div>
                              <p className="text-body font-medium">{comp.nombre}</p>
                              {comp.info_suprimida && (
                                <p className="text-caption text-muted mt-1 italic border-l-2 border-warning/50 pl-2 py-0.5">
                                  {comp.info_suprimida}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {(grupo.otros_modulos_convalidables_codigos && grupo.otros_modulos_convalidables_codigos.length > 0) && (
                        <div className="bg-success/10 p-3 px-4 text-caption text-success-foreground border-t border-[var(--glass-border)] flex items-start gap-2">
                          <BookOpen className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <p>
                            {t('campos.catalogo.tambienConvalidarias', {defaultValue: 'Con esta opción también convalidarías: '})}<strong>{grupo.otros_modulos_convalidables_codigos.join(", ")}</strong>
                          </p>
                        </div>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>

        </>
      )}
    </div>
  );
}

