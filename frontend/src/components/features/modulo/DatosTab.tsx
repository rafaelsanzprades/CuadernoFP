"use client";
import { repartoIgualitario } from '@/utils/calificaciones';
import { Calendar, FileEdit, Receipt, School, UserCircle, Settings, Info, ListChecks, Plus, Trash2, ChevronDown } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { useAppStore } from "@/store/useAppStore";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { InfoTip } from "@/components/ui/InfoTip";
import { Family } from "@/types";
import { DEFAULT_INSTRUMENTOS_PCT } from "@/data/defaultInstrumentosPct";
import { horasDeComunidad } from "@/utils/horasComunidad";
import { PERFILES_COMUNIDAD, horasFeoePorDefecto, FEOE_BASICO_GENERAL } from "@/utils/calificaciones";
import { resolveModuloNivel } from "@/services/catalogCache";
import { maxConvocatorias } from "@/utils/estadosActa";
import { useTranslation } from "react-i18next";
import { getApiBase } from "@/services/apiBase";
import { ProcedenciaDatos } from "@/components/features/catalogo/ProcedenciaDatos";
import type { ProcedenciaTitulo } from "@/types/procedencia";

// Semilla por defecto de "% Instrumentos de evaluación" por trimestre — se
// usa solo mientras el módulo no tenga ninguna fila guardada todavía.
// Estilo en línea (no clase Tailwind) para el grid de instrumentos — evita
// depender de que grid-cols-12 se genere correctamente en el build.
const INSTR_GRID_STYLE: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 2fr 1fr 1fr 1fr 1fr 2.5rem",
  gap: "0.75rem",
};

// Semilla por defecto de "Escalas de evaluación cualitativas" — la escala
// oficial española de siempre (Insuficiente/Suficiente/Bien/Notable/
// Sobresaliente, IN/SU/BI/NT/SB), con el valor numérico central de cada
// tramo como coeficiente de conversión a la nota 0-10.
const DEFAULT_ESCALAS_EVALUACION = [
  { id: "eev_in", nombre: "Insuficiente (IN)", coeficiente: 3 },
  { id: "eev_su", nombre: "Suficiente (SU)", coeficiente: 5 },
  { id: "eev_bi", nombre: "Bien (BI)", coeficiente: 6 },
  { id: "eev_nt", nombre: "Notable (NT)", coeficiente: 7.5 },
  { id: "eev_sb", nombre: "Sobresaliente (SB)", coeficiente: 9.5 },
];

export function DatosTab({ bloques }: { bloques?: string[] } = {}) {
  const { t } = useTranslation();
  const {
    moduleData,
    setModuleData,
    updateInfoModulo,
    updateModuleData,
    activeModuleId
  } = useAppStore();

  // --- States for Módulo didáctico ---
  const [families, setFamilies] = useState<Family[]>([]);
  const [viewFamilyId, setViewFamilyId] = useState("");
  const [viewDegreeId, setViewDegreeId] = useState("");
  const [selectedModuleCode, setSelectedModuleCode] = useState("");
  const [degreeModules, setDegreeModules] = useState<any[]>([]);
  const [procedencia, setProcedencia] = useState<ProcedenciaTitulo | null>(null);

  useEffect(() => {
    setViewFamilyId("");
    setViewDegreeId("");
    setSelectedModuleCode("");
  }, [activeModuleId]);

  useEffect(() => {
    fetch(`${getApiBase()}/api/families`)
      .then(r => r.json())
      .then(json => { if (json.status === "success") setFamilies(json.data); });
  }, []);

  useEffect(() => {
    if (families.length > 0 && moduleData?.info_modulo) {
      const { familia, titulo_fp, codigo } = moduleData.info_modulo;
      
      const cleanStr = (s: string) => s ? s.toLowerCase().replace(/^[a-z0-9]+\s*-\s*/i, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() : "";

      if (familia && !viewFamilyId) {
        const fam = families.find(f => cleanStr(f.name) === cleanStr(familia));
        if (fam) {
          setViewFamilyId(fam.id.toString());
          if (titulo_fp) {
            const deg = fam.degrees.find(d => {
              const dn = cleanStr(d.name);
              const cn = cleanStr(titulo_fp);
              return dn === cn || dn.includes(cn) || cn.includes(dn);
            });
            if (deg) {
              setViewDegreeId(deg.id.toString());
            }
          }
        }
      }
      
      if (codigo && !selectedModuleCode) {
        setSelectedModuleCode(codigo);
      }
    }
  }, [families, moduleData, viewFamilyId, selectedModuleCode]);

  const viewFamily = families.find(f => f.id.toString() === viewFamilyId);
  const viewDegree = viewFamily?.degrees.find(d => d.id.toString() === viewDegreeId);

  // Real módulos (con RA/CE) del título seleccionado, desde el catálogo oficial --
  // reemplaza el antiguo fixture hardcodeado initialGroups (solo cubría 2 títulos).
  useEffect(() => {
    if (!viewDegree?.code) {
      setDegreeModules([]);
      setProcedencia(null);
      return;
    }
    fetch(`${getApiBase()}/api/catalog/curriculum/${viewDegree.code}`)
      .then(r => r.json())
      .then(json => {
        setDegreeModules(json.status === "success" ? json.data.modulos : []);
        setProcedencia(json.status === "success" ? json.data.procedencia ?? null : null);
      })
      .catch(() => { setDegreeModules([]); setProcedencia(null); });
  }, [viewDegree?.code]);

  const handleSelectModule = (code: string) => {
    setSelectedModuleCode(code);
    if (!code) return;

    const mod = degreeModules.find(m => m.codigo === code);
    if (!mod) return;

    const propias = horasDeComunidad(mod, moduleData?.info_modulo?.ccaa);
    const curso = propias?.curso ?? mod.curso;
    const horas = propias?.horas ?? 0;
    const h_feoe = horasFeoePorDefecto(moduleData?.config_redondeo?.perfil_comunidad, curso, resolveModuloNivel(activeModuleId, moduleData?.info_modulo?.nivel), moduleData?.info_modulo?.ccaa);
    const h_sem = horas ? Math.round(horas / 30) : 0;

    updateInfoModulo("codigo", mod.codigo);
    updateInfoModulo("nombre", mod.nombre);
    updateInfoModulo("h_boa", horas);
    updateInfoModulo("h_sem", h_sem);
    updateInfoModulo("p_ev", 15);
    updateInfoModulo("h_feoe", h_feoe);
    updateInfoModulo("curso", curso);
    if (!moduleData?.info_modulo?.carga_lectiva_anual) {
      updateInfoModulo("carga_lectiva_anual", 1000);
    }

    if (Array.isArray(mod.ra) && mod.ra.length > 0) {
      const pesosRa = repartoIgualitario(mod.ra.length);
      const df_ra = mod.ra.map((ra: any, i: number) => ({
        id_ra: String(ra.id).replace(/\.$/, ''),
        desc_ra: ra.descripcion,
        peso_ra: pesosRa[i],
      }));
      const df_ce = mod.ra.flatMap((ra: any) => {
        const ces = Array.isArray(ra.ce) ? ra.ce : [];
        const pesosCe = repartoIgualitario(ces.length);
        return ces.map((ce: any, i: number) => ({
          id_ra: String(ra.id).replace(/\.$/, ''),
          id_ce: ce.id,
          desc_ce: ce.descripcion,
          peso_ce: pesosCe[i],
        }));
      });
      updateModuleData("df_ra", df_ra);
      updateModuleData("df_ce", df_ce);
    }
  };

  // ¿Las horas FEOE guardadas son las que puso la app (o ninguna)? Si no, son del docente y no se tocan.
  const esFeoePorDefecto = (ccaa: string | undefined) => {
    const info = moduleData?.info_modulo;
    const actuales = Number(info?.h_feoe) || 0;
    return actuales === 0 || actuales === horasFeoePorDefecto(moduleData?.config_redondeo?.perfil_comunidad, info?.curso, resolveModuloNivel(activeModuleId, info?.nivel), ccaa);
  };

  // Al cambiar de comunidad se traen sus horas, sin pisar las que haya escrito el docente.
  const handleCcaaChange = (ccaa: string) => {
    const anterior = moduleData?.info_modulo?.ccaa;
    const actuales = Number(moduleData?.info_modulo?.h_boa) || 0;
    updateInfoModulo('ccaa', ccaa);
    const feoeSinTocar = esFeoePorDefecto(anterior);
    let curso = moduleData?.info_modulo?.curso;
    const mod = degreeModules.find(m => m.codigo === moduleData?.info_modulo?.codigo);
    if (mod && (actuales === 0 || actuales === horasDeComunidad(mod, anterior)?.horas)) {
      const propias = horasDeComunidad(mod, ccaa);
      updateInfoModulo('h_boa', propias?.horas ?? 0);
      updateInfoModulo('h_sem', propias ? Math.round(propias.horas / 30) : 0);
      if (propias?.curso) {
        curso = propias.curso;
        updateInfoModulo('curso', curso);
      }
    }
    // Las horas en empresa dependen del curso, que puede cambiar con la comunidad.
    if (feoeSinTocar) {
      updateInfoModulo('h_feoe', horasFeoePorDefecto(moduleData?.config_redondeo?.perfil_comunidad, curso, resolveModuloNivel(activeModuleId, moduleData?.info_modulo?.nivel), ccaa));
    }
  };

  // Cambiar el desplegable de Curso resincroniza h_feoe con las de la comunidad -- salvo que el docente ya lo haya personalizado (0, 500, o
  // cualquier valor fuera de esos dos por defecto), para no pisarle un
  // ajuste ya hecho a propósito (Ítem 2, 00 IDEAS.md, 2026-09-21).
  const handleCursoChange = (nuevoCurso: string) => {
    const siguePorDefecto = esFeoePorDefecto(moduleData?.info_modulo?.ccaa);
    updateInfoModulo('curso', nuevoCurso);
    if (siguePorDefecto) {
      updateInfoModulo('h_feoe', horasFeoePorDefecto(moduleData?.config_redondeo?.perfil_comunidad, nuevoCurso, resolveModuloNivel(activeModuleId, moduleData?.info_modulo?.nivel), moduleData?.info_modulo?.ccaa));
    }
  };

  // --- Data Extraction ---
  const data = moduleData?.info_modulo || {};
  const nivelModulo = resolveModuloNivel(activeModuleId, data.nivel);
  const horasPropias = horasDeComunidad(degreeModules.find(m => m.codigo === data.codigo), data.ccaa);
  const esBasico = nivelModulo === 'Grado Básico';
  const hFeoePorDefecto = horasFeoePorDefecto(moduleData?.config_redondeo?.perfil_comunidad, data.curso, nivelModulo, data.ccaa);

  const h_sem = Number(data.h_sem) || 0;
  const h_boa = Number(data.h_boa) || 0;
  const p_ev = Number(data.p_ev) || 15;
  const h_p_ev = Math.round((p_ev / 100) * h_boa);

  // --- Evaluación ---
  const sumaTrimestres = (data.pond_1t || 0) + (data.pond_2t || 0) + (data.pond_3t || 0);

  const instrumentosPct = (moduleData?.instrumentos_pct_trimestre && moduleData.instrumentos_pct_trimestre.length > 0)
    ? moduleData.instrumentos_pct_trimestre
    : DEFAULT_INSTRUMENTOS_PCT;
  const sum1t = instrumentosPct.reduce((a, r) => a + (Number(r.pct_1t) || 0), 0);
  const sum2t = instrumentosPct.reduce((a, r) => a + (Number(r.pct_2t) || 0), 0);
  const sum3t = instrumentosPct.reduce((a, r) => a + (Number(r.pct_3t) || 0), 0);

  // Peso real de cada instrumento sobre la nota final del módulo: lo que vale
  // en cada trimestre por lo que pesa ese trimestre (las recuperaciones no suman).
  const pondTri = [Number(data.pond_1t) || 0, Number(data.pond_2t) || 0, Number(data.pond_3t) || 0];
  const pctNotaFinal = (r: any) => r.categoria === "Recuperaciones"
    ? null
    : Math.round(((pondTri[0] * (Number(r.pct_1t) || 0) + pondTri[1] * (Number(r.pct_2t) || 0) + pondTri[2] * (Number(r.pct_3t) || 0)) / 100) * 10) / 10;
  const sumaNotaFinal = Math.round(instrumentosPct.reduce((a, r) => a + (pctNotaFinal(r) || 0), 0) * 10) / 10;

  const updateInstrumentoPctField = (id: string, field: "categoria" | "nombre" | "pct_1t" | "pct_2t" | "pct_3t", value: string) => {
    const next = instrumentosPct.map(r => r.id === id
      ? { ...r, [field]: (field === "nombre" || field === "categoria") ? value : (Number(value) || 0) }
      : r);
    updateModuleData("instrumentos_pct_trimestre", next);
  };
  const addInstrumentoPct = () => {
    updateModuleData("instrumentos_pct_trimestre", [
      ...instrumentosPct,
      { id: `instr_${Date.now()}`, categoria: "Teoría", nombre: "", pct_1t: 0, pct_2t: 0, pct_3t: 0 },
    ]);
  };
  const removeInstrumentoPct = (id: string) => {
    updateModuleData("instrumentos_pct_trimestre", instrumentosPct.filter(r => r.id !== id));
  };

  const show = (id: string) => !bloques || bloques.includes(id);

  return (
    <>
      <div className="space-y-8 animate-in fade-in duration-500">
      
      {/* 1. Centro y docente */}
      {show("datos-centro-docente") && (
      <div className="space-y-3">
      <SectionHeading id="datos-centro-docente" icon={School} scrollMt="260px">
        {t('campos.modulo.tituloCentroDocente', {defaultValue: 'Centro y docente'})}
      </SectionHeading>
      <Card className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Input
            label={t('campos.modulo.centroEducativo', {defaultValue: 'Centro educativo'})}
            type="text"
            value={data.centro || ""}
            onChange={e => updateInfoModulo('centro', e.target.value)}
          />
          <Input
            label={t('campos.modulo.tipoCentro', {defaultValue: 'Tipo de centro'})}
            type="text"
            value={data.tipo_centro || ""}
            onChange={e => updateInfoModulo('tipo_centro', e.target.value)}
          />
          <Input
            label={t('campos.modulo.profesorado', {defaultValue: 'Profesorado'})}
            type="text"
            value={data.profesorado || data.profesor || ""}
            onChange={e => updateInfoModulo('profesorado', e.target.value)}
          />
          <Input
            label={t('campos.modulo.localidad', {defaultValue: 'Localidad'})}
            type="text"
            value={data.municipio || ""}
            onChange={e => updateInfoModulo('municipio', e.target.value)}
          />
          <Input
            label={t('campos.modulo.provincia', {defaultValue: 'Provincia'})}
            type="text"
            value={data.provincia || ""}
            onChange={e => updateInfoModulo('provincia', e.target.value)}
          />
          <Select
            label={t('campos.modulo.comunidadTerritorio', {defaultValue: 'Comunidad / Territorio'})}
            value={data.ccaa || ""}
            onChange={e => handleCcaaChange(e.target.value)}
          >
            <option value="">{t('campos.modulo.placeholderSelecciona', {defaultValue: '-- Selecciona --'})}</option>
            <option value="andalucia">{t('checks.modulo.ccaaAndalucia', {defaultValue: 'Andalucía'})}</option>
            <option value="aragon">{t('checks.modulo.ccaaAragon', {defaultValue: 'Aragón'})}</option>
            <option value="asturias">{t('checks.modulo.ccaaAsturias', {defaultValue: 'Principado de Asturias'})}</option>
            <option value="baleares">{t('checks.modulo.ccaaBaleares', {defaultValue: 'Islas Baleares'})}</option>
            <option value="canarias">{t('checks.modulo.ccaaCanarias', {defaultValue: 'Canarias'})}</option>
            <option value="cantabria">{t('checks.modulo.ccaaCantabria', {defaultValue: 'Cantabria'})}</option>
            <option value="castilla-mancha">{t('checks.modulo.ccaaCastillaMancha', {defaultValue: 'Castilla-La Mancha'})}</option>
            <option value="castilla-leon">{t('checks.modulo.ccaaCastillaLeon', {defaultValue: 'Castilla y León'})}</option>
            <option value="cataluna">{t('checks.modulo.ccaaCataluna', {defaultValue: 'Cataluña'})}</option>
            <option value="extremadura">{t('checks.modulo.ccaaExtremadura', {defaultValue: 'Extremadura'})}</option>
            <option value="galicia">{t('checks.modulo.ccaaGalicia', {defaultValue: 'Galicia'})}</option>
            <option value="la-rioja">{t('checks.modulo.ccaaLaRioja', {defaultValue: 'La Rioja'})}</option>
            <option value="madrid">{t('checks.modulo.ccaaMadrid', {defaultValue: 'Comunidad de Madrid'})}</option>
            <option value="murcia">{t('checks.modulo.ccaaMurcia', {defaultValue: 'Región de Murcia'})}</option>
            <option value="navarra">{t('checks.modulo.ccaaNavarra', {defaultValue: 'Comunidad Foral de Navarra'})}</option>
            <option value="pais-vasco">{t('checks.modulo.ccaaPaisVasco', {defaultValue: 'País Vasco'})}</option>
            <option value="valencia">{t('checks.modulo.ccaaValencia', {defaultValue: 'Comunidad Valenciana'})}</option>
            <option value="ceuta">{t('checks.modulo.ccaaCeuta', {defaultValue: 'Ceuta (Ministerio)'})}</option>
            <option value="melilla">{t('checks.modulo.ccaaMelilla', {defaultValue: 'Melilla (Ministerio)'})}</option>
          </Select>
        </div>
      </Card>
      </div>
      )}

      {/* 2. Módulo didáctico */}
      {show("datos-modulo-didactico") && (
      <div className="space-y-3">
      <SectionHeading id="datos-modulo-didactico" icon={FileEdit} scrollMt="260px">
        {t('campos.modulo.tituloModuloDidactico', {defaultValue: 'Módulo didáctico'})}
      </SectionHeading>
      <Card className="p-6">
        <div className="grid grid-cols-2 gap-4 mb-4">
          <Select
            label={t('campos.modulo.familiaProfesional', {defaultValue: 'Familia profesional'})}
            value={viewFamilyId}
            onChange={e => { setViewFamilyId(e.target.value); setViewDegreeId(""); setSelectedModuleCode(""); }}
          >
            <option value="">{t('campos.modulo.placeholderSeleccionaFamilia', {defaultValue: '-- Selecciona familia --'})}</option>
            {families.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </Select>
          <Select
            label={t('campos.modulo.tituloFpGradoD', {defaultValue: 'Título de FP (grado D)'})}
            value={viewDegreeId}
            onChange={e => { setViewDegreeId(e.target.value); setSelectedModuleCode(""); }}
            disabled={!viewFamilyId}
          >
            <option value="">{t('campos.modulo.placeholderSeleccionaTitulo', {defaultValue: '-- Selecciona Título --'})}</option>
            {viewFamily?.degrees.map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </Select>
        </div>

        {procedencia && viewDegreeId && (
          <div className="mb-5">
            <ProcedenciaDatos procedencia={procedencia} modulos={selectedModuleCode ? degreeModules.filter(m => m.codigo === selectedModuleCode) : degreeModules} />
          </div>
        )}

        <div className="grid grid-cols-6 gap-4 mb-5">
          <div className="col-span-3">
            <Select
              label={t('campos.modulo.labelModuloDidactico', {defaultValue: 'Módulo didáctico'})}
              value={selectedModuleCode}
              onChange={e => handleSelectModule(e.target.value)}
              disabled={!viewDegreeId}
            >
              <option value="">{t('campos.modulo.placeholderSeleccionaModulo', {defaultValue: '-- Selecciona Módulo --'})}</option>
              {degreeModules.map(mod => (
                <option key={mod.codigo} value={mod.codigo}>
                  {mod.codigo} · {mod.nombre}
                </option>
              ))}
            </Select>
          </div>
          <div className="col-span-2">
            <Select
              label={t('campos.modulo.regimenDualLabel', {defaultValue: 'Régimen dual LO 3/2022'})}
              value={moduleData?.dual_regimen || "ninguno"}
              onChange={e => updateModuleData('dual_regimen', e.target.value)}
            >
              <option value="ninguno">{t('checks.modulo.dualRegimenNinguno', {defaultValue: 'Ninguno / Tradicional'})}</option>
              <option value="general">{t('checks.modulo.dualRegimenGeneral', {defaultValue: 'Dual general (25% - 35%)'})}</option>
              <option value="intensivo">{t('checks.modulo.dualRegimenIntensivo', {defaultValue: 'Dual intensivo (35% - 50%)'})}</option>
            </Select>
          </div>
          <div className="col-span-1">
            <Select
              label={t('campos.modulo.cursoLabel', {defaultValue: 'Curso'})}
              value={data.curso || "1º"}
              onChange={e => handleCursoChange(e.target.value)}
            >
              <option value="1º">1º</option>
              <option value="2º">2º</option>
              <option value="Ambos">{t('checks.modulo.cursoAmbos', {defaultValue: 'Ambos'})}</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
          <Input
            label={t('campos.modulo.horasFeoeCursoLabel', {defaultValue: 'Horas FEOE del curso'})}
            type="number"
            value={data.h_feoe ?? hFeoePorDefecto}
            onChange={e => updateInfoModulo('h_feoe', Number(e.target.value))}
          />
          <Input
            label={t('campos.modulo.cargaLectivaAnualLabel', {defaultValue: 'Carga lectiva anual'})}
            type="number"
            value={data.carga_lectiva_anual ?? 1000}
            onChange={e => updateInfoModulo('carga_lectiva_anual', Number(e.target.value))}
          />
          <Input
            label={t('campos.modulo.techoFeoeLabel', {defaultValue: 'Techo FEOE (máximo)'})}
            type="text"
            className="text-warning cursor-not-allowed text-center font-bold"
            disabled
            value={`${(((Number(data.h_feoe ?? hFeoePorDefecto)) / (Number(data.carga_lectiva_anual) || 1000)) * 100).toFixed(0)}%`}
          />
        </div>
        {(() => {
          const pf = PERFILES_COMUNIDAD.find((p) => p.id === moduleData?.config_redondeo?.perfil_comunidad);
          return (
            <div className="mb-5 space-y-1">
              <p className="text-caption text-muted">
                {pf?.feoe
                  ? t('campos.modulo.feoeExplica', {defaultValue: '{{texto}} Fuente: {{fuente}}. La casilla guarda siempre un número exacto: es el que se usa en los cálculos y lo puedes cambiar.', texto: esBasico ? (pf.feoe.basico?.texto ?? FEOE_BASICO_GENERAL.texto) : (nivelModulo === 'Grado Superior' && pf.feoe.superior ? pf.feoe.superior.texto : pf.feoe.texto), fuente: pf.feoe.fuente})
                  : t('campos.modulo.feoeSinPerfil', {defaultValue: 'Las horas las pone el docente. Elige la comunidad o un perfil de comunidad más abajo para ver qué dice su norma.'})}
              </p>
              <p className="text-caption text-muted">
                {esBasico
                  ? t('campos.modulo.feoeHabitualBasico', {defaultValue: 'Módulo de grado básico: lo habitual es hacerlas en 2.º, pero hay comunidades que las reparten entre los dos cursos.'})
                  : t('campos.modulo.feoeHabitual', {defaultValue: 'Lo habitual: menos horas en 1.º que en 2.º. A veces se agrupan todas en 2.º, más en grado medio y menos en grado superior.'})}
              </p>
            </div>
          );
        })()}

        <div className="grid grid-cols-5 gap-4">
          <Input
            label={t('campos.modulo.numTrimestres', {defaultValue: 'Nº de trimestres'})}
            type="text"
            className="text-muted cursor-not-allowed"
            disabled
            value="3"
          />
          <Input
            label={t('campos.modulo.horasSemanaClase', {defaultValue: 'Horas/semana clase'})}
            type="number"
            value={data.h_sem || 0}
            onChange={e => updateInfoModulo('h_sem', Number(e.target.value))}
          />
          <Input
            label={t('campos.modulo.horasBoa', {defaultValue: 'Horas del módulo'})}
            type="number"
            value={data.h_boa || 0}
            onChange={e => updateInfoModulo('h_boa', Number(e.target.value))}
          />
          <p className="col-span-full text-caption text-muted">
            {!data.ccaa
              ? t('campos.modulo.horasSinComunidad', {defaultValue: 'Horas: elige la comunidad para traer las suyas, si las tenemos. Si no, las pone el docente desde su norma de currículo.'})
              : horasPropias && horasPropias.horas === Number(data.h_boa)
                ? t('campos.modulo.horasDeComunidad', {defaultValue: 'Horas de {{comunidad}}. Fuente: {{fuente}}.', comunidad: horasPropias.comunidad, fuente: horasPropias.fuente})
                : t('campos.modulo.horasLasPoneElDocente', {defaultValue: 'Horas: las pone el docente desde la norma de currículo de su comunidad.'})}
          </p>
          <Input
            label={t('campos.modulo.pctPEvContinua', {defaultValue: '% P.Ev. continua'})}
            type="number"
            value={data.p_ev || 15}
            onChange={e => updateInfoModulo('p_ev', Number(e.target.value))}
          />
          <Input
            label={t('campos.modulo.horasPEvLabel', {pev: p_ev, defaultValue: `Horas P.Ev. (${p_ev}%)`})}
            type="text"
            className="text-warning cursor-not-allowed text-center font-bold"
            disabled
            value={`${h_p_ev} h`}
          />
        </div>
      </Card>
      </div>
      )}

      {/* Reglas de redondeo y compensación */}
      {show("datos-reglas-redondeo") && (
      <div className="space-y-3">
      <SectionHeading id="datos-reglas-redondeo" icon={Settings} scrollMt="260px">
        {t('campos.modulo.tituloReglasRedondeo', {defaultValue: 'Reglas de redondeo y compensación'})}
      </SectionHeading>
      <Card className="p-6 border-l-4 border-l-orange-500">
        {(() => {
          const config = moduleData?.config_redondeo || {
            nota_aprobado: 5.0,
            umbral_redondeo: 5.0,
            max_compensables: 0
          };
          const cambia = (parcial: Record<string, unknown>) => updateModuleData("config_redondeo", { ...config, ...parcial });
          const perfil = PERFILES_COMUNIDAD.find((p) => p.id === config.perfil_comunidad);
          const decimalesActa = config.decimales_acta === 1 ? 1 : 0;
          return (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
              <div className="space-y-2">
                <label className="text-body font-semibold text-foreground flex items-center gap-1.5">
                  {t('campos.modulo.notaMinimaAprobar', {defaultValue: 'Nota mínima para aprobar'})}
                  <InfoTip>{t('campos.modulo.notaMinimaAprobarDesc', {defaultValue: 'Nota a partir de la cual un RA o módulo se considera superado (típicamente 5.0).'})}</InfoTip>
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={config.nota_aprobado ?? 5.0}
                  onChange={(e) => updateModuleData("config_redondeo", { ...config, nota_aprobado: parseFloat(e.target.value) })}
                  className="w-full bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground text-center"
                />
              </div>

              <div className="space-y-2">
                <label className="text-body font-semibold text-foreground flex items-center gap-1.5">
                  {t('campos.modulo.umbralRedondeoAlza', {defaultValue: 'Umbral de redondeo al alza'})}
                  <InfoTip>{t('campos.modulo.umbralRedondeoAlzaDesc', {defaultValue: 'Si el alumnado obtiene esta nota o superior (ej. 4.8), se redondeará automáticamente a la nota de aprobado.'})}</InfoTip>
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={config.umbral_redondeo ?? 5.0}
                  onChange={(e) => updateModuleData("config_redondeo", { ...config, umbral_redondeo: parseFloat(e.target.value) })}
                  className="w-full bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground text-center"
                />
              </div>

              <div className="space-y-2">
                <label className="text-body font-semibold text-foreground flex items-center gap-1.5">
                  {t('campos.modulo.criteriosCompensablesRA', {defaultValue: 'Criterios compensables por RA'})}
                  <InfoTip align="right">{t('campos.modulo.criteriosCompensablesDescPre', {defaultValue: 'Número máximo de criterios suspensos que se permiten para aprobar un RA. '})}<strong>0</strong>{t('campos.modulo.criteriosCompensablesDescPost', {defaultValue: ' = cualquier CE suspenso del RA topa su nota justo por debajo del aprobado (comportamiento estricto); sube este número para permitir compensar N criterios suspensos dentro del mismo RA. Cuando el tope está activo para un alumno, aparece marcado en Alumnado → Notas. Ejemplo con 0: CE1.a=9.0 y CE1.b=4.9 al 50% dan una media de 6.95, pero al estar CE1.b suspenso el RA se topa en 4.9, no en 6.95.'})}</InfoTip>
                </label>
                <input
                  type="number"
                  step="1"
                  value={config.max_compensables ?? 0}
                  onChange={(e) => updateModuleData("config_redondeo", { ...config, max_compensables: parseInt(e.target.value) })}
                  className="w-full bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground text-center"
                />
              </div>

              <div className="space-y-2">
                <label className="text-body font-semibold text-foreground flex items-center gap-1.5">
                  {t('campos.modulo.notaMinimaRa', {defaultValue: 'Calificación mínima por RA para compensar'})}
                  <InfoTip align="right">{t('campos.modulo.notaMinimaRaDesc', {defaultValue: 'Si la fijas, un RA con nota por debajo de este valor no puede compensarse con los demás y el módulo queda suspenso (se aplica al calcular la nota y se recoge en la programación). En Aragón la fija el proyecto curricular, entre 3 y 5. Déjala vacía si tu comunidad no la exige.'})}</InfoTip>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={10}
                  value={config.nota_minima_ra ?? ""}
                  onChange={(e) => updateModuleData("config_redondeo", { ...config, nota_minima_ra: e.target.value === "" ? null : parseFloat(e.target.value) })}
                  className="w-full bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground text-center"
                />
              </div>
            </div>

            {/* Nota del acta y perfil de comunidad */}
            <div className="mt-6 pt-6 border-t border-[var(--glass-border)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
              <div className="space-y-2">
                <Select
                  label={t('campos.modulo.perfilComunidad', {defaultValue: 'Perfil de comunidad (opcional)'})}
                  value={config.perfil_comunidad || ""}
                  onChange={(e) => {
                    const sel = PERFILES_COMUNIDAD.find((p) => p.id === e.target.value);
                    cambia({ asistencia_perdida_pct: null, asistencia_aviso_pct: null, ...(sel ? sel.config : {}), perfil_comunidad: e.target.value });
                    // el umbral de la norma también manda en «Horas P.Ev.», en el semáforo de Sesiones y en PD= (una sola cifra para la pérdida de evaluación continua)
                    if (sel?.asistencia) updateInfoModulo('p_ev', sel.asistencia.perdida_pct);
                  }}
                >
                  <option value="">{t('campos.modulo.perfilNinguno', {defaultValue: 'Sin perfil (configuración manual)'})}</option>
                  {PERFILES_COMUNIDAD.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </Select>
                <p className="text-caption text-muted">
                  {perfil
                    ? (perfil.config.nota_aprobado != null
                        ? t('campos.modulo.perfilFuente', {defaultValue: 'Nota del módulo: numérica, de 1 a 10, sin decimales, positiva desde 5. Fuente: {{fuente}}. Puedes cambiar cualquier valor.', fuente: perfil.fuente})
                        : t('campos.modulo.perfilFuenteAsistencia', {defaultValue: 'Este perfil solo recoge las horas de formación en empresa y la asistencia (si su norma las fija); la nota y el tutor de empresa los configuras tú. Fuente: {{fuente}}.', fuente: perfil.fuente}))
                    : t('campos.modulo.perfilDesc', {defaultValue: 'Rellena las reglas con lo que fija la norma de tu comunidad. Es solo una ayuda: puedes dejarlo sin perfil y configurarlo todo a mano.'})}
                </p>
                {perfil?.asistencia && (
                  <p className="text-caption text-muted">
                    {t('campos.modulo.perfilAsistencia', {defaultValue: 'Asistencia: {{nota}} ({{fuente}}). Es un dato exacto de la norma, no un intervalo. La alerta de abandono (Sesiones) usa estos porcentajes sobre las horas del módulo y cuenta todas las faltas registradas.', nota: perfil.asistencia.nota || '', fuente: perfil.asistencia.fuente})}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-body font-semibold text-foreground block">{t('campos.modulo.asistenciaPerdida', {defaultValue: 'Faltas que hacen perder la evaluación continua (%)'})}</label>
                <input
                  type="number" min={0} max={100} step="1"
                  value={config.asistencia_perdida_pct ?? ""}
                  placeholder="—"
                  onChange={(e) => { cambia({ asistencia_perdida_pct: e.target.value === "" ? null : Number(e.target.value) }); if (e.target.value !== "") updateInfoModulo('p_ev', Number(e.target.value)); }}
                  className="w-full bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground text-center"
                />
                <label className="text-body font-semibold text-foreground block">{t('campos.modulo.asistenciaAviso', {defaultValue: 'Aviso al tutor desde (%)'})}</label>
                <input
                  type="number" min={0} max={100} step="1"
                  value={config.asistencia_aviso_pct ?? ""}
                  placeholder="—"
                  onChange={(e) => cambia({ asistencia_aviso_pct: e.target.value === "" ? null : Number(e.target.value) })}
                  className="w-full bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground text-center"
                />
                <p className="text-caption text-muted">
                  {perfil?.asistencia
                    ? t('campos.modulo.asistenciaExplicaPerfil', {defaultValue: 'Dato exacto de la norma ({{fuente}}), no un intervalo.', fuente: perfil.asistencia.fuente})
                    : t('campos.modulo.asistenciaExplica', {defaultValue: 'Vacío = sin umbral normativo. Cargado desde un perfil de comunidad con un porcentaje exacto; si tu comunidad no lo fija en porcentaje (cuenta días o no da cifra), déjalo vacío o pon el de tu centro.'})}
                </p>
              </div>

              <div className="space-y-2">
                <Select
                  label={t('campos.modulo.redondeoActa', {defaultValue: 'Redondeo a nota entera del acta'})}
                  value={config.redondeo_acta || "conservador"}
                  disabled={decimalesActa === 1}
                  onChange={(e) => cambia({ redondeo_acta: e.target.value })}
                >
                  <option value="conservador">{t('campos.modulo.redondeoConservador', {defaultValue: 'Conservador: por debajo de 5 se trunca; desde 5, al entero más próximo'})}</option>
                  <option value="cercano">{t('campos.modulo.redondeoCercano', {defaultValue: 'Al entero más próximo (la mitad sube)'})}</option>
                  <option value="abajo">{t('campos.modulo.redondeoAbajo', {defaultValue: 'Siempre hacia abajo'})}</option>
                  <option value="arriba">{t('campos.modulo.redondeoArriba', {defaultValue: 'Siempre hacia arriba'})}</option>
                </Select>
                <p className="text-caption text-muted">{t('campos.modulo.redondeoActaDesc', {defaultValue: 'Cómo se pasa a nota entera, de 1 a 10, el resultado del cálculo al trasladarlo al acta. «Conservador» nunca aprueba por redondeo.'})}</p>
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={decimalesActa === 1}
                    onChange={(e) => cambia({ decimales_acta: e.target.checked ? 1 : 0 })}
                    className="mt-1 rounded border-white/20 bg-transparent text-indigo-500 focus:ring-indigo-500"
                  />
                  <span className="text-body font-semibold text-foreground">{t('campos.modulo.notaActaDecimales', {defaultValue: 'Guardar la nota del acta con 1 decimal'})}</span>
                </label>
                <p className="text-caption text-muted">{t('campos.modulo.notaActaDecimalesDesc', {defaultValue: 'Por defecto la nota del acta es un número entero, como fija la norma en casi todas las comunidades. Marca la casilla solo si tu centro admite un decimal; el cálculo interno conserva siempre toda su precisión.'})}</p>
              </div>

              <div className="space-y-2">
                <label className="text-body font-semibold text-foreground" htmlFor="max-convocatorias">{t('campos.modulo.maxConvocatorias', {defaultValue: 'Convocatorias máximas por módulo'})}</label>
                <input
                  id="max-convocatorias"
                  type="number"
                  min={1}
                  step={1}
                  value={config.max_convocatorias ?? ""}
                  placeholder={String(maxConvocatorias(config))}
                  onChange={(e) => cambia({ max_convocatorias: e.target.value === "" ? null : Math.max(1, parseInt(e.target.value) || 1) })}
                  className="w-full bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground text-center"
                />
                <p className="text-caption text-muted">{t('campos.modulo.maxConvocatoriasDesc', {defaultValue: 'En la ficha de acta de cada alumno/a se cuenta cuántas convocatorias lleva consumidas y se avisa al llegar a este número. Vacío = el del grado de la oferta (4 en el Grado D, 2 en el E); comprueba el límite de tu comunidad.'})}</p>
                <Select
                  label={t('campos.modulo.gradoOferta', {defaultValue: 'Grado de la oferta'})}
                  value={config.grado_oferta === "E" ? "E" : "D"}
                  onChange={(e) => cambia({ grado_oferta: e.target.value })}
                >
                  <option value="D">{t('campos.modulo.gradoD', {defaultValue: 'Grado D (ciclo formativo): hasta 4 convocatorias'})}</option>
                  <option value="E">{t('campos.modulo.gradoE', {defaultValue: 'Grado E (curso de especialización): 2 convocatorias'})}</option>
                </Select>
              </div>

              <div className="space-y-2">
                <Select
                  label={t('campos.modulo.reglaSuperacion', {defaultValue: 'Regla para superar el módulo'})}
                  value={config.regla_superacion || "media"}
                  onChange={(e) => cambia({ regla_superacion: e.target.value })}
                >
                  <option value="media">{t('campos.modulo.reglaMedia', {defaultValue: 'Basta la nota ponderada (media de los RA)'})}</option>
                  <option value="todos_ra">{t('campos.modulo.reglaTodosRa', {defaultValue: 'Hay que superar todos los RA'})}</option>
                  <option value="imprescindibles">{t('campos.modulo.reglaImprescindibles', {defaultValue: 'Hay que superar los RA imprescindibles'})}</option>
                </Select>
                <p className="text-caption text-muted">{t('campos.modulo.reglaSuperacionDesc', {defaultValue: 'Con las dos últimas, un RA exigido por debajo del aprobado deja el módulo suspenso aunque la media llegue. Los RA imprescindibles se marcan en Currículo › Relación RA ← CE. Un RA sin evaluar todavía no bloquea.'})}</p>
                {(config.perfil_comunidad === "andalucia" || config.perfil_comunidad === "asturias") && (config.regla_superacion || "media") === "media" && (
                  <p className="text-caption text-danger" role="alert">
                    {config.perfil_comunidad === "andalucia"
                      ? t('campos.modulo.reglaAvisoAndalucia', {defaultValue: 'En Andalucía hay que superar todos los resultados de aprendizaje o los que fije la programación (Orden de evaluación, art. 18.1): con «basta la media» podrías estar aprobando a quien la norma no deja aprobar.'})
                      : t('campos.modulo.reglaAvisoAsturias', {defaultValue: 'En Asturias, en los módulos con formación en empresa solo se aprueba si se superan todos los resultados de aprendizaje vinculados a ella (circular, apartados 1.12.4 y 2.4.2). Revisa esta regla y la valoración del tutor.'})}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Select
                  label={t('campos.modulo.tutorModo', {defaultValue: 'Valoración del tutor de empresa'})}
                  value={config.tutor_empresa_modo === "superado" ? "superado" : "escala_1_4"}
                  onChange={(e) => cambia({ tutor_empresa_modo: e.target.value })}
                >
                  <option value="escala_1_4">{t('campos.modulo.tutorModoEscala', {defaultValue: 'Escala de 1 a 4 por criterio (Aragón)'})}</option>
                  <option value="superado">{t('campos.modulo.tutorModoSuperado', {defaultValue: '«Superado» / «No superado» por RA'})}</option>
                </Select>
                <p className="text-caption text-muted">{t('campos.modulo.tutorModoDesc', {defaultValue: 'Cómo registras la valoración del tutor de empresa. Las normas estudiadas piden «Superado» o «No superado» por RA, con el motivo si no se supera.'})}</p>
              </div>
            </div>
            </>
          );
        })()}
      </Card>
      </div>
      )}

      {/* 5. Evaluación */}
      {show("datos-instrumentos-evaluacion") && (
      <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <SectionHeading id="datos-instrumentos-evaluacion" icon={Receipt} scrollMt="260px" className="flex-1">
          {t('campos.modulo.tituloPonderacionInstrumentos', {defaultValue: '% Ponderación e instrumentos de evaluación'})}
        </SectionHeading>
        <div className="flex flex-wrap gap-2 shrink-0">
          {[
            [t('campos.modulo.chipPesoTrimestres', {defaultValue: 'Trimestres'}), sumaTrimestres],
            [t('campos.modulo.chipTrim1', {defaultValue: '1er Trim.'}), sum1t],
            [t('campos.modulo.chipTrim2', {defaultValue: '2º Trim.'}), sum2t],
            [t('campos.modulo.chipTrim3', {defaultValue: '3er Trim.'}), sum3t],
          ].map(([label, sum]) => (
            <span key={label as string} className={`text-caption font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${sum === 100 ? 'bg-success/10 text-success border border-success/30' : 'bg-danger/10 text-danger border border-danger/30'}`}>
              {label}: {sum}%
            </span>
          ))}
        </div>
      </div>
      <Card className="p-6 border-l-4 border-l-purple-500">
        <div className="space-y-2">
          <div style={INSTR_GRID_STYLE} className="items-end text-caption font-bold text-muted px-1">
            <span>{t('campos.modulo.colSeleccionTipo', {defaultValue: 'Selección del tipo'})}</span>
            <span>{t('campos.modulo.colDescripcionInstrumento', {defaultValue: 'Descripción del instrumento de evaluación (IE)'})}</span>
            {([
              ['pond_1t', t('campos.modulo.colTrimestre1', {defaultValue: '1er Trimestre'})],
              ['pond_2t', t('campos.modulo.colTrimestre2', {defaultValue: '2º Trimestre'})],
              ['pond_3t', t('campos.modulo.colTrimestre3', {defaultValue: '3er Trimestre'})],
            ] as const).map(([k, label]) => (
              <div key={k} className="flex flex-col items-center gap-1">
                <span>{label}</span>
                <div className="relative w-full" title={t('campos.modulo.pesoTrimestreTitulo', {defaultValue: 'Peso del trimestre en la nota final del módulo'})}>
                  <input
                    type="number"
                    value={data[k] || 0}
                    onChange={(e) => updateInfoModulo(k, Number(e.target.value))}
                    className="bg-accent/10 border border-accent/40 rounded pl-2 pr-5 py-2 text-foreground text-center font-bold w-full"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-muted text-caption pointer-events-none">%</span>
                </div>
              </div>
            ))}
            <span className="text-center" title={t('campos.modulo.pctNotaFinalTitulo', {defaultValue: 'Lo que vale el instrumento sobre la nota final del módulo (su % en cada trimestre por el peso de ese trimestre)'})}>{t('campos.modulo.colNotaFinal', {defaultValue: '% nota final'})}</span>
            <span></span>
          </div>
          {instrumentosPct.map((row) => (
            <div key={row.id} style={INSTR_GRID_STYLE} className="items-center">
              <div className="relative">
                <select
                  value={row.categoria || "Teoría"}
                  onChange={(e) => updateInstrumentoPctField(row.id, "categoria", e.target.value)}
                  className="bg-background border border-[var(--glass-border)] rounded pl-2 pr-7 py-2 text-foreground w-full appearance-none"
                >
                  <option value="Teoría">{t('checks.modulo.instrCategoriaTeoria', {defaultValue: 'Teoría'})}</option>
                  <option value="Práctica">{t('checks.modulo.instrCategoriaPractica', {defaultValue: 'Práctica'})}</option>
                  <option value="Proyecto">{t('checks.modulo.instrCategoriaProyecto', {defaultValue: 'Proyecto'})}</option>
                  <option value="Ejercicios">{t('checks.modulo.instrCategoriaEjercicios', {defaultValue: 'Ejercicios'})}</option>
                  <option value="Tareas">{t('checks.modulo.instrCategoriaTareas', {defaultValue: 'Tareas'})}</option>
                  <option value="Recuperaciones">{t('checks.modulo.instrCategoriaRecuperaciones', {defaultValue: 'Recuperaciones'})}</option>
                </select>
                <ChevronDown className="w-4 h-4 text-muted absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <input
                type="text"
                value={row.nombre}
                onChange={(e) => updateInstrumentoPctField(row.id, "nombre", e.target.value)}
                placeholder={t('placeholders.modulo.nombreInstrumento', {defaultValue: 'Nombre del instrumento'})}
                className="bg-background border border-[var(--glass-border)] rounded px-3 py-2 text-foreground w-full"
              />
              {(["pct_1t", "pct_2t", "pct_3t"] as const).map((field) => (
                row.categoria === "Recuperaciones" ? (
                  <div key={field} className="text-center text-muted">-</div>
                ) : (
                  <div key={field} className="relative">
                    <input
                      type="number"
                      value={row[field]}
                      onChange={(e) => updateInstrumentoPctField(row.id, field, e.target.value)}
                      className="bg-background border border-[var(--glass-border)] rounded pl-2 pr-5 py-2 text-foreground text-center w-full"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-muted text-caption pointer-events-none">%</span>
                  </div>
                )
              ))}
              <div className="text-center font-semibold text-foreground/80">
                {pctNotaFinal(row) === null ? "-" : `${pctNotaFinal(row)}%`}
              </div>
              <button
                type="button"
                onClick={() => removeInstrumentoPct(row.id)}
                className="p-2 text-danger hover:bg-danger/10 rounded-lg transition-colors justify-self-center"
                aria-label={t('aria.modulo.eliminarInstrumento', {defaultValue: 'Eliminar instrumento'})}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          <div style={INSTR_GRID_STYLE} className="items-center px-1 pt-2 border-t border-[var(--glass-border)] text-caption font-bold text-muted">
            <span></span>
            <span className="text-right">{t('common.total', {defaultValue: 'Total'})}</span>
            {[sum1t, sum2t, sum3t].map((v, idx) => (
              <span key={idx} className={`text-center ${v === 100 ? 'text-success' : 'text-danger'}`}>{v}%</span>
            ))}
            <span className={`text-center ${Math.round(sumaNotaFinal) === 100 ? 'text-success' : 'text-danger'}`}>{sumaNotaFinal}%</span>
            <span></span>
          </div>
          <button
            type="button"
            onClick={addInstrumentoPct}
            className="flex items-center gap-2 text-body font-semibold text-accent hover:underline mt-2"
          >
            <Plus className="w-4 h-4" /> {t('botones.modulo.anadirTipoInstrumento', {defaultValue: 'Añadir tipo de instrumento de evaluación'})}
          </button>
        </div>
      </Card>
      </div>
      )}

      {/* 7. Escalas de evaluación cualitativas (EEv) */}
      {show("datos-escalas-evaluacion") && (
      <div className="space-y-3">
      <SectionHeading id="datos-escalas-evaluacion" icon={ListChecks} scrollMt="260px">
        {t('campos.modulo.tituloEscalasEvaluacion', {defaultValue: 'Escalas de evaluación cualitativas'})}
      </SectionHeading>
      <Card className="p-6 border-l-4 border-l-teal-500">
        <p className="text-caption text-muted mb-4">
          {t('campos.modulo.escalasEvaluacionDesc', {defaultValue: 'Niveles nombrados con un coeficiente de conversión a la nota 0-10, independientes de la nota numérica directa. Precargada con la escala oficial española (Insuficiente/Suficiente/Bien/Notable/Sobresaliente) — edítala o bórrala si usas otra.'})}
        </p>
        {(() => {
          const escalas = (moduleData?.escalas_evaluacion && moduleData.escalas_evaluacion.length > 0)
            ? moduleData.escalas_evaluacion
            : DEFAULT_ESCALAS_EVALUACION;
          const updateEscala = (id: string, field: "nombre" | "coeficiente", value: string) => {
            const next = escalas.map(e => e.id === id
              ? { ...e, [field]: field === "coeficiente" ? parseFloat(value) || 0 : value }
              : e);
            updateModuleData("escalas_evaluacion", next);
          };
          const addEscala = () => {
            const next = [...escalas, { id: `eev_${Date.now()}`, nombre: "", coeficiente: 5 }];
            updateModuleData("escalas_evaluacion", next);
          };
          const removeEscala = (id: string) => {
            updateModuleData("escalas_evaluacion", escalas.filter(e => e.id !== id));
          };
          const sortedEscalas = [...escalas].sort((a, b) => (Number(a.coeficiente) || 0) - (Number(b.coeficiente) || 0));

          return (
            <div className="flex flex-wrap md:flex-nowrap items-stretch gap-3 overflow-x-auto pb-2">
              {sortedEscalas.map((escala) => (
                <div key={escala.id} className="flex flex-col gap-2 min-w-[160px] p-3 border border-[var(--glass-border)] rounded-lg bg-background/50 relative group shadow-sm transition-all hover:border-white/20 hover:bg-background/80">
                  <button
                    type="button"
                    onClick={() => removeEscala(escala.id)}
                    className="absolute top-2 right-2 p-1.5 text-danger/60 hover:text-danger hover:bg-danger/10 rounded-md opacity-0 group-hover:opacity-100 transition-all"
                    aria-label={t('aria.modulo.eliminarNivel', {defaultValue: 'Eliminar nivel'})}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="text"
                    placeholder={t('placeholders.modulo.nombreNivel', {defaultValue: 'Nombre (ej. Suficiente)'})}
                    value={escala.nombre}
                    onChange={(e) => updateEscala(escala.id, "nombre", e.target.value)}
                    className="w-full bg-background border border-[var(--glass-border)] rounded px-2.5 py-1.5 text-foreground text-sm font-semibold pr-8"
                  />
                  <div className="flex items-center justify-between gap-2 mt-auto">
                    <span className="text-caption text-muted font-medium">{t('campos.modulo.notaLabel', {defaultValue: 'Nota:'})}</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      placeholder="0.0"
                      value={escala.coeficiente}
                      onChange={(e) => updateEscala(escala.id, "coeficiente", e.target.value)}
                      className="w-16 bg-background border border-[var(--glass-border)] rounded px-2 py-1 text-foreground text-center text-sm font-bold"
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={addEscala}
                className="flex flex-col items-center justify-center min-w-[120px] min-h-full p-3 border border-dashed border-[var(--glass-border)] rounded-lg text-muted hover:text-accent hover:border-accent/50 hover:bg-accent/5 transition-colors gap-2"
              >
                <Plus className="w-5 h-5" />
                <span className="text-caption font-semibold">{t('common.anadir', {defaultValue: 'Añadir'})}</span>
              </button>
              {escalas.length === 0 && (
                <p className="text-caption text-muted italic">{t('campos.modulo.sinEscalasConfiguradas', {defaultValue: 'Sin escalas configuradas — la app sigue usando la nota 0-10 directamente.'})}</p>
              )}
            </div>
          );
        })()}
      </Card>
      </div>
      )}

    </div>
    </>
  );
}

