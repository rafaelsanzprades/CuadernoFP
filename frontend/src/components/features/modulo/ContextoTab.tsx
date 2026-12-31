"use client";
import { TextoLargo } from "@/components/ui/TextoLargo";
import { ContextoGrupoTab, DatosGrupoAutomaticos } from "@/components/features/alumnado/ContextoGrupoTab";
import { School, User, Users, FileText, BookOpen, Sparkles } from "lucide-react";
import { useState, useEffect } from "react";
import { NarrativeField } from "@/components/ui/NarrativeField";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useAppStore } from "@/store/useAppStore";
import { useTranslation } from "react-i18next";
import { loadCatalogForModule, resolveModuloNivel } from "@/services/catalogCache";
import { RASGOS_ENTORNO, RASGOS_SOCIOECONOMICO, RASGOS_CONTEXTO_ESCOLAR, RASGOS_INFRAESTRUCTURA } from "@/data/rasgosContexto";
import { RASGOS_ALUMNADO } from "@/data/rasgosAlumnado";
import { BotonTextoTipo, AvisosTextoTipo } from "@/components/features/modulo/TextoTipo";
import { PlanesTab } from "@/components/features/modulo/PlanesTab";
import { ActividadesComplementariasTab } from "@/components/features/modulo/ActividadesComplementariasTab";

interface SugerenciaGrupo { grupo: string; id: string; label: string; motivo: string }

interface RasgosRapidosProps {
  titulo?: string;
  grupos: { grupo: string; items: { id: string; label: string }[] }[];
  seleccionados: string[];
  onToggle: (id: string) => void;
  sugerencia?: SugerenciaGrupo;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

function RasgosRapidos({ titulo, grupos, seleccionados, onToggle, sugerencia }: RasgosRapidosProps) {
  const { t } = useTranslation();
  return (
    <div>
      {titulo && <label className="text-body font-semibold text-foreground mb-2 block">{titulo}</label>}
      <p className="text-caption text-muted mb-3">
        {t('checks.contexto.seleccionOrientativa', {defaultValue: 'Selección orientativa para apoyar la redacción del texto de abajo (primera versión, se irá ampliando).'})}
      </p>
      <div className="space-y-3">
        {grupos.map((grupo) => {
          const grupoTieneSeleccion = grupo.items.some((i) => seleccionados.includes(i.id));
          const mostrarSugerencia = !!sugerencia && sugerencia.grupo === grupo.grupo && !grupoTieneSeleccion;
          return (
            <div key={grupo.grupo}>
              <p className="text-caption font-semibold text-muted mb-1.5">{t(`checks.contexto.grupo_${slug(grupo.grupo)}`, {defaultValue: grupo.grupo})}</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {grupo.items.map((item) => {
                  const isSelected = seleccionados.includes(item.id);
                  return (
                    <label key={item.id} className={`flex items-center gap-2 p-2 rounded border cursor-pointer transition-colors ${isSelected ? 'bg-indigo-500/10 border-indigo-500/30' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggle(item.id)}
                        className="rounded border-white/20 bg-transparent text-indigo-500 focus:ring-indigo-500"
                      />
                      <span className="text-caption">{t(`checks.contexto.item_${item.id.toLowerCase().replace(/-/g, '_')}`, {defaultValue: item.label})}</span>
                    </label>
                  );
                })}
              </div>
              {mostrarSugerencia && (
                <button
                  type="button"
                  onClick={() => onToggle(sugerencia!.id)}
                  className="mt-2 flex items-center gap-1.5 text-caption text-accent hover:text-accent/80 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('checks.contexto.sugerenciaSegunGrado', {label: sugerencia!.label, motivo: sugerencia!.motivo, defaultValue: 'Sugerencia según el Grado ({{motivo}}): "{{label}}". Aplicar'})}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ContextoTab({ bloques }: { bloques?: string[] } = {}) {
  const { t } = useTranslation();
  const { moduleData, updateModuleData, cursoData, activeModuleId } = useAppStore();
  const [, setCatalogLoaded] = useState(0);
  useEffect(() => {
    if (activeModuleId) loadCatalogForModule(activeModuleId, moduleData?.info_modulo?.titulo_codigo).then(() => setCatalogLoaded(Date.now()));
  }, [activeModuleId]);

  const config_contexto = moduleData?.config_contexto || {};

  const handleContextoChange = (field: string, value: any) => {
    updateModuleData("config_contexto", { ...config_contexto, [field]: value });
  };

  const rasgos_entorno = config_contexto.rasgos_entorno || [];
  const rasgos_socioeconomico = config_contexto.rasgos_socioeconomico || [];
  const rasgos_escolar = config_contexto.rasgos_escolar || [];
  const rasgos_alumnado = config_contexto.rasgos_alumnado || [];
  const rasgos_infraestructura = config_contexto.rasgos_infraestructura || [];

  const toggleRasgo = (campo: string, actuales: string[], id: string) => {
    const updated = actuales.includes(id)
      ? actuales.filter((r: string) => r !== id)
      : [...actuales, id];
    handleContextoChange(campo, updated);
  };

  // Sugerencia (no forzada) de "Vía de acceso predominante" según el Grado
  // del módulo (moduleData.info_modulo.nivel, ya poblado por el catálogo al
  // elegir el título) — pedido por Rafael, 2026-09-10. Solo se sugiere donde
  // hay una base estructural/normativa clara (acceso a Grado Medio exige el
  // título de ESO; a Grado Superior predomina Bachillerato) — Grado Básico
  // se deja sin sugerencia a propósito: su vía de acceso real (recomendación
  // del equipo docente desde ESO, sin título) no encaja limpiamente en
  // ninguna de las opciones existentes, y forzar una encajaría peor que no
  // sugerir nada.
  const nivelModulo = resolveModuloNivel(activeModuleId, moduleData?.info_modulo?.nivel);
  const sugerenciaViaAcceso: SugerenciaGrupo | undefined =
    nivelModulo === "Grado Medio"
      ? { grupo: "Vía de acceso predominante", id: "AL-VIA-ESO", label: "ESO", motivo: nivelModulo }
      : nivelModulo === "Grado Superior"
      ? { grupo: "Vía de acceso predominante", id: "AL-VIA-BACHILLERATO", label: "Bachillerato", motivo: nivelModulo }
      : undefined;

  const show = (id: string) => !bloques || bloques.includes(id);

  return (
    <>
      <div className="space-y-6 animate-in fade-in duration-500">
      {show("contexto-escolar") && (
      <div className="space-y-3">
      <SectionHeading id="contexto-escolar" icon={School} scrollMt="260px">
        {t('campos.contexto.tituloContextoEscolar', {defaultValue: 'Contexto escolar'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-indigo-500">
        <div className="space-y-4">
          <RasgosRapidos
            titulo={t('checks.contexto.tituloEntorno', {defaultValue: 'Rasgos rápidos del entorno'})}
            grupos={RASGOS_ENTORNO}
            seleccionados={rasgos_entorno}
            onToggle={(id) => toggleRasgo("rasgos_entorno", rasgos_entorno, id)}
          />
          <div data-testid="texto-tipo-entorno_geografico">
            <div className="flex items-center justify-between mb-1">
              <label className="text-body font-semibold text-foreground block">{t('campos.contexto.entornoGeograficoLabel', {defaultValue: 'Entorno geográfico y sociocultural'})}</label>
              <BotonTextoTipo seccion="entorno" seleccionados={rasgos_entorno} valor={config_contexto.entorno_geografico || ""} onTexto={(texto) => handleContextoChange("entorno_geografico", texto)} />
            </div>
            <TextoLargo
              value={config_contexto.entorno_geografico || ""}
              onChange={e => handleContextoChange("entorno_geografico", e.target.value)}
              placeholder={t('placeholders.contexto.entornoGeografico', {defaultValue: 'Ej: El IES Andalán se sitúa en el barrio X de Zaragoza...'})}
              className="w-full h-64 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
            <AvisosTextoTipo seccion="entorno" seleccionados={rasgos_entorno} />
          </div>
          <RasgosRapidos
            titulo={t('checks.contexto.tituloSocioeconomico', {defaultValue: 'Rasgos rápidos del entorno socioeconómico'})}
            grupos={RASGOS_SOCIOECONOMICO}
            seleccionados={rasgos_socioeconomico}
            onToggle={(id) => toggleRasgo("rasgos_socioeconomico", rasgos_socioeconomico, id)}
          />
          <div data-testid="texto-tipo-entorno_socioeconomico">
            <div className="flex items-center justify-between mb-1">
              <label className="text-body font-semibold text-foreground block">{t('campos.contexto.entornoSocioeconomicoLabel', {defaultValue: 'Entorno socioeconómico y productivo'})}</label>
              <BotonTextoTipo seccion="socioeconomico" seleccionados={rasgos_socioeconomico} valor={config_contexto.entorno_socioeconomico || ""} onTexto={(texto) => handleContextoChange("entorno_socioeconomico", texto)} />
            </div>
            <TextoLargo
              value={config_contexto.entorno_socioeconomico || ""}
              onChange={e => handleContextoChange("entorno_socioeconomico", e.target.value)}
              placeholder={t('placeholders.contexto.entornoSocioeconomico', {defaultValue: 'Ej: El tejido empresarial de la zona destaca por...'})}
              className="w-full h-64 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
            <AvisosTextoTipo seccion="socioeconomico" seleccionados={rasgos_socioeconomico} />
          </div>
          <RasgosRapidos
            titulo={t('checks.contexto.tituloEscolar', {defaultValue: 'Rasgos rápidos del contexto escolar'})}
            grupos={RASGOS_CONTEXTO_ESCOLAR}
            seleccionados={rasgos_escolar}
            onToggle={(id) => toggleRasgo("rasgos_escolar", rasgos_escolar, id)}
          />
          <div data-testid="texto-tipo-contexto_escolar">
            <div className="flex items-center justify-between mb-1">
              <label className="text-body font-semibold text-foreground block">{t('campos.contexto.contextoEscolarLabel', {defaultValue: 'Contexto escolar'})}</label>
              <BotonTextoTipo seccion="escolar" seleccionados={rasgos_escolar} valor={config_contexto.contexto_escolar || ""} onTexto={(texto) => handleContextoChange("contexto_escolar", texto)} />
            </div>
            <TextoLargo
              value={config_contexto.contexto_escolar || ""}
              onChange={e => handleContextoChange("contexto_escolar", e.target.value)}
              placeholder={t('placeholders.contexto.contextoEscolar', {defaultValue: 'Ej: Centro de referencia en Formación Profesional...'})}
              className="w-full h-64 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
            <AvisosTextoTipo seccion="escolar" seleccionados={rasgos_escolar} />
          </div>
          <RasgosRapidos
            titulo={t('checks.contexto.tituloInfraestructura', {defaultValue: 'Rasgos rápidos de infraestructura'})}
            grupos={RASGOS_INFRAESTRUCTURA}
            seleccionados={rasgos_infraestructura}
            onToggle={(id) => toggleRasgo("rasgos_infraestructura", rasgos_infraestructura, id)}
          />
          <div data-testid="texto-tipo-infraestructura">
            <div className="flex items-center justify-between mb-1">
              <label className="text-body font-semibold text-foreground block">{t('campos.contexto.infraestructuraLabel', {defaultValue: 'Infraestructura y recursos educativos'})}</label>
              <BotonTextoTipo seccion="infraestructura" seleccionados={rasgos_infraestructura} valor={config_contexto.infraestructura || ""} onTexto={(texto) => handleContextoChange("infraestructura", texto)} />
            </div>
            <TextoLargo
              value={config_contexto.infraestructura || ""}
              onChange={e => handleContextoChange("infraestructura", e.target.value)}
              placeholder={t('placeholders.contexto.infraestructura', {defaultValue: 'Ej: Aula-taller informatizada con 30 puestos...'})}
              className="w-full h-64 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
            <AvisosTextoTipo seccion="infraestructura" seleccionados={rasgos_infraestructura} />
          </div>
        </div>
      </div>
      </div>
      )}

      {/* Actividades complementarias y extraescolares -- traídas de Calendario
          (2026-10-03, petición de Rafael), tras Contexto escolar. */}
      {show("contexto-actividades") && <ActividadesComplementariasTab />}

      {/* Plan FEOE -- traído aquí desde su propia pestaña "Plan FEOE"
          (eliminada, petición de Rafael, 2026-09-30), como bloque previo a
          Alumnado (ACNEAE). */}
      {show("planes-feoe") && <PlanesTab />}

      {show("contexto-alumnado-acneae") && (
      <div className="space-y-3">
      <SectionHeading id="contexto-alumnado-acneae" icon={User} scrollMt="260px">
        {t('campos.contexto.tituloAlumnadoAcneae', {defaultValue: 'Alumnado (ACNEAE)'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-purple-500">
        <div className="space-y-4">
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.contexto.datosContextualizacionGrupo', {defaultValue: 'Datos del grupo'})}</label>
            <p className="text-caption text-muted mb-3">{t('campos.alumnado.datosGrupoDesc', {defaultValue: 'Los datos de arriba se calculan solos a partir del alumnado de Matrícula; los de abajo se escriben a mano.'})}</p>
            <DatosGrupoAutomaticos />
            <div className="h-4" />
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="text-caption text-muted mb-1 block">{t('campos.contexto.ratioHombres', {defaultValue: 'Ratio — Hombres'})}</label>
                <input
                  type="number" min="0"
                  value={config_contexto.ratio_hombres ?? ""}
                  onChange={e => handleContextoChange("ratio_hombres", e.target.value)}
                  className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-2 text-foreground focus:border-info focus:outline-none"
                />
              </div>
              <div>
                <label className="text-caption text-muted mb-1 block">{t('campos.contexto.ratioMujeres', {defaultValue: 'Ratio — Mujeres'})}</label>
                <input
                  type="number" min="0"
                  value={config_contexto.ratio_mujeres ?? ""}
                  onChange={e => handleContextoChange("ratio_mujeres", e.target.value)}
                  className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-2 text-foreground focus:border-info focus:outline-none"
                />
              </div>
              <div>
                <label className="text-caption text-muted mb-1 block">{t('campos.contexto.pendientesModulo', {defaultValue: 'Pendientes del módulo'})}</label>
                <input
                  type="number" min="0"
                  value={config_contexto.num_pendientes ?? ""}
                  onChange={e => handleContextoChange("num_pendientes", e.target.value)}
                  className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-2 text-foreground focus:border-info focus:outline-none"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.contexto.elencoSituaciones', {defaultValue: 'Elenco de situaciones'})}</label>
            <TextoLargo
              value={config_contexto.elenco_situaciones || ""}
              onChange={e => handleContextoChange("elenco_situaciones", e.target.value)}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.contexto.circunstanciasOcultas', {defaultValue: 'Circunstancias ocultas'})}</label>
            <TextoLargo
              value={config_contexto.circunstancias_ocultas || ""}
              onChange={e => handleContextoChange("circunstancias_ocultas", e.target.value)}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
        </div>
      </div>
      </div>
      )}

      {/* Rasgos y datos del grupo -- traídos de Alumnado (pestaña Rasgos,
          eliminada el 2026-10-06), debajo de Alumnado (ACNEAE). */}
      {show("alumnado-rasgos-rapidos") && (
      <div className="space-y-3">
      <SectionHeading id="alumnado-rasgos-rapidos" icon={Users} scrollMt="260px">
        {t('campos.alumnado.rasgosRapidosTitulo', {defaultValue: 'Rasgos rápidos del alumnado'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-indigo-500">
        <div className="space-y-6">
          <RasgosRapidos
            grupos={RASGOS_ALUMNADO}
            seleccionados={rasgos_alumnado}
            onToggle={(id) => toggleRasgo("rasgos_alumnado", rasgos_alumnado, id)}
            sugerencia={sugerenciaViaAcceso}
          />
        </div>
      </div>
      </div>
      )}

      {show("alumnado-rasgos-grupo") && <ContextoGrupoTab />}

      {show("contexto-modelo-simplificado") && (
      <div className="space-y-3">
      <SectionHeading id="contexto-modelo-simplificado" icon={BookOpen} scrollMt="260px">
        {t('campos.contexto.tituloModeloSimplificado', {defaultValue: 'Textos del modelo simplificado (pd=)'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-teal-500">
        <p className="text-caption text-muted mb-4">
          {t('campos.contexto.avisoModeloSimplificado', {defaultValue: 'Estos 3 campos son específicos del documento "Programación suficiente" (modelo oficial Simplificado). Si se dejan vacíos, se autogenera un texto por defecto razonable a partir del resto de datos del módulo.'})}
        </p>
        <div className="space-y-4">
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.contexto.introduccion', {defaultValue: 'Introducción'})}</label>
            <TextoLargo
              value={config_contexto.texto_introduccion || ""}
              onChange={e => handleContextoChange("texto_introduccion", e.target.value)}
              placeholder={t('placeholders.contexto.textoIntroduccion', {defaultValue: 'Párrafo introductorio del documento. Si se deja vacío, se genera uno automáticamente con el nombre del módulo, ciclo, régimen y duración.'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.contexto.marcoNormativo', {defaultValue: 'Marco normativo'})}</label>
            <TextoLargo
              value={config_contexto.marco_normativo || ""}
              onChange={e => handleContextoChange("marco_normativo", e.target.value)}
              placeholder={t('placeholders.contexto.marcoNormativo', {defaultValue: 'Normas que se citan en la introducción. Si se deja vacío: en Aragón, su marco; en el resto, las normas estatales y un hueco para las de tu comunidad.'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.contexto.udsModulo', {defaultValue: 'Unidades del módulo'})}</label>
            <TextoLargo
              value={config_contexto.texto_uds_modulo || ""}
              onChange={e => handleContextoChange("texto_uds_modulo", e.target.value)}
              placeholder={t('placeholders.contexto.textoUdsModulo', {defaultValue: 'Descripción de cómo se organizan las unidades. Si se deja vacío, se genera automáticamente a partir de df_ud.'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
        </div>
      </div>
      </div>
      )}

      {show("contexto-autoria-publicidad") && (
      <div className="space-y-3">
      <SectionHeading id="contexto-autoria-publicidad" icon={FileText} scrollMt="260px">
        {t('campos.contexto.tituloAutoriaPublicidad', {defaultValue: 'Datos de autoría y publicidad'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-amber-500">
        <div className="space-y-6">
          <NarrativeField
            id="textos_pd_bibliografia"
            title={t('campos.modulo.bibliografiaTitulo', {defaultValue: 'Bibliografía y recursos'})}
            description={t('campos.modulo.bibliografiaDesc', {defaultValue: 'Bibliografía principal para el profesorado y alumnado.'})}
          />
          <NarrativeField
            id="textos_pd_publicidad"
            title={t('campos.modulo.publicidadTitulo', {defaultValue: 'Publicidad de la programación'})}
            description={t('campos.modulo.publicidadDesc', {defaultValue: 'Cómo y dónde se publicará o podrá consultar la programación.'})}
          />
        </div>
      </div>
      </div>
      )}
    </div>
    </>
  );
}

