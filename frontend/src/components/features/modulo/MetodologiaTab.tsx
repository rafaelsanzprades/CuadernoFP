"use client";
import { TextoLargo } from "@/components/ui/TextoLargo";
import { Target } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { useTranslation } from "react-i18next";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function MetodologiaTab() {
  const { t } = useTranslation();
  const { moduleData, updateModuleData } = useAppStore();
  const config_contexto = moduleData?.config_contexto || {};
  const config_aula = moduleData?.config_aula || {};

  const handleChange = (field: string, value: string) => {
    updateModuleData("config_contexto", { ...config_contexto, [field]: value });
  };

  const handleAulaChange = (field: string, value: string) => {
    updateModuleData("config_aula", { ...config_aula, [field]: value });
  };

  const METODOLOGIAS = [
    { id: "ABP", label: t('checks.modulo.metABP', {defaultValue: 'Aprendizaje basado en proyectos'}) },
    { id: "ABR", label: t('checks.modulo.metABR', {defaultValue: 'Aprendizaje basado en retos'}) },
    { id: "FLIP", label: t('checks.modulo.metFLIP', {defaultValue: 'Flipped classroom (aula invertida)'}) },
    { id: "COLAB", label: t('checks.modulo.metCOLAB', {defaultValue: 'Aprendizaje cooperativo / colaborativo'}) },
    { id: "SIM", label: t('checks.modulo.metSIM', {defaultValue: 'Simulación de entornos profesionales'}) },
    { id: "CASOS", label: t('checks.modulo.metCASOS', {defaultValue: 'Método del caso'}) },
    { id: "GAMIF", label: t('checks.modulo.metGAMIF', {defaultValue: 'Gamificación / Aprendizaje basado en juegos'}) },
    { id: "ApS", label: t('checks.modulo.metApS', {defaultValue: 'Aprendizaje-Servicio'}) },
    { id: "DEMO", label: t('checks.modulo.metDEMO', {defaultValue: 'Demostración práctica'}) },
    { id: "MAGIS", label: t('checks.modulo.metMAGIS', {defaultValue: 'Exposición didáctica interactiva apoyada en TIC'}) },
    { id: "ETHAZI", label: t('checks.modulo.metETHAZI', {defaultValue: 'Ethazi / Aprendizaje colaborativo basado en retos (ACbR)'}) },
    { id: "AGIL", label: t('checks.modulo.metAGIL', {defaultValue: 'Metodologías ágiles (Design thinking, Lean startup, Scrum)'}) },
    { id: "CONTR", label: t('checks.modulo.metCONTR', {defaultValue: 'Contrato de aprendizaje (Learning contract)'}) },
    { id: "DEBATE", label: t('checks.modulo.metDEBATE', {defaultValue: 'Debates y diálogo educativo'}) },
    { id: "PARES", label: t('checks.modulo.metPARES', {defaultValue: 'Aprendizaje entre pares (Peer teaching)'}) },
    { id: "ESTAC", label: t('checks.modulo.metESTAC', {defaultValue: 'Estaciones de aprendizaje'}) }
  ];

  const metodologias_seleccionadas = moduleData?.metodologias_seleccionadas || [];
  
  const toggleMetodologia = (id: string) => {
    const updated = metodologias_seleccionadas.includes(id)
      ? metodologias_seleccionadas.filter((m: string) => m !== id)
      : [...metodologias_seleccionadas, id];
    updateModuleData("metodologias_seleccionadas", updated);
  };

  return (
    <>
      <div className="space-y-6 animate-in fade-in duration-500">
      <div className="space-y-3">
      <SectionHeading id="metodologia-metodologia" icon={Target} scrollMt="260px">
        {t('campos.modulo.metodologiaTitulo', {defaultValue: 'Metodología'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-green-500">
        <div className="space-y-6">

          <div>
            <label className="text-body font-semibold text-foreground mb-2 block">{t('campos.modulo.metodologiasActivasTitulo', {defaultValue: 'Metodologías activas (selección múltiple)'})}</label>
            <p className="text-caption text-muted mb-3">{t('campos.modulo.metodologiasActivasDesc', {defaultValue: 'Elige las metodologías que sustentan el desarrollo del módulo. Se redactarán automáticamente en tu Programación Didáctica.'})}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {METODOLOGIAS.map((met) => {
                const isSelected = metodologias_seleccionadas.includes(met.id);
                return (
                  <label key={met.id} className={`flex items-center gap-3 p-2 rounded border cursor-pointer transition-colors ${isSelected ? 'bg-green-500/10 border-green-500/30' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
                    <input 
                      type="checkbox" 
                      checked={isSelected}
                      onChange={() => toggleMetodologia(met.id)}
                      className="rounded border-white/20 bg-transparent text-green-500 focus:ring-green-500"
                    />
                    <span className="text-body"><strong>{met.id}</strong> - {met.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.principiosMetodologicosTitulo', {defaultValue: 'Principios metodológicos'})}</label>
            <p className="text-caption text-muted mb-2">{t('campos.modulo.principiosMetodologicosDesc', {defaultValue: 'Principios pedagógicos generales que guiarán el módulo.'})}</p>
            <TextoLargo
              value={config_contexto["principios_metodologicos"] || ""}
              onChange={e => handleChange("principios_metodologicos", e.target.value)}
              placeholder={t('placeholders.modulo.metodologiaPrincipios', {defaultValue: 'Ej: Aprendizaje significativo, funcionalidad de los aprendizajes...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.estrategiasMetodologicasTitulo', {defaultValue: 'Estrategias metodológicas'})}</label>
            <p className="text-caption text-muted mb-2">{t('campos.modulo.estrategiasMetodologicasDesc', {defaultValue: 'Estrategias y actividades de enseñanza-aprendizaje a emplear en el aula y taller.'})}</p>
            <TextoLargo
              value={config_contexto["estrategias_metodologicas"] || config_contexto["D2_actividades_ea"] || ""}
              onChange={e => handleChange("estrategias_metodologicas", e.target.value)}
              placeholder={t('placeholders.modulo.metodologiaTipo', {defaultValue: 'Relación de metodologías tipo como teoría, taller, prácticas simuladas...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-body text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.estrategiasMetodologicasEspaciosTitulo', {defaultValue: 'Estrategias metodológicas. Espacios'})} <span className="text-caption font-normal text-muted">{t('campos.modulo.campoHistoricoFusionAviso', {defaultValue: '(campo histórico, próximo a fusionarse con el de arriba)'})}</span></label>
            <TextoLargo
              value={config_contexto.metodologia || ""}
              onChange={e => handleChange("metodologia", e.target.value)}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-body text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.metodologiaGeneralTitulo', {defaultValue: 'Metodología general (ej. ABR / ABP)'})} <span className="text-caption font-normal text-muted">{t('campos.modulo.campoHistoricoAviso', {defaultValue: '(campo histórico)'})}</span></label>
            <TextoLargo
              value={config_aula.Metodología || ""}
              onChange={e => handleAulaChange("Metodología", e.target.value)}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-body text-foreground focus:border-info focus:outline-none"
            />
          </div>

          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.anotacionesMetodologiaTitulo', {defaultValue: 'Anotaciones libres de metodología'})}</label>
            <p className="text-caption text-muted mb-2">{t('campos.modulo.anotacionesMetodologiaDesc', {defaultValue: 'Párrafo personalizado que se añadirá al final del apartado de metodologías generadas automáticamente.'})}</p>
            <TextoLargo
              value={moduleData?.texto_metodologia_libre || ""}
              onChange={e => updateModuleData("texto_metodologia_libre", e.target.value)}
              placeholder={t('placeholders.modulo.metodologiaEspecificidad', {defaultValue: 'Escribe aquí cualquier especificidad sobre tu forma de impartir clases que no esté cubierta en la selección anterior...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-body text-foreground focus:border-info focus:outline-none"
            />
          </div>

          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.planDesdoblesTitulo', {defaultValue: 'Plan de aplicación de los desdobles'})}</label>
            <p className="text-caption text-muted mb-2">{t('campos.modulo.planDesdoblesDesc', {defaultValue: 'Justificación y organización si el módulo tiene desdobles.'})}</p>
            <TextoLargo
              value={config_contexto["plan_desdobles"] || config_contexto["D3_agrupamientos"] || ""}
              onChange={e => handleChange("plan_desdobles", e.target.value)}
              placeholder={t('placeholders.modulo.metodologiaOrganizacionGrupo', {defaultValue: 'Organización del grupo, desdobles por prevención de riesgos o ratios...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.aprendizajeColaborativoTitulo', {defaultValue: 'Aprendizaje colaborativo basado en proyectos y/o retos (ABP/ABR)'})}</label>
            <p className="text-caption text-muted mb-2">{t('campos.modulo.aprendizajeColaborativoDesc', {defaultValue: 'Descripción de la aplicación de metodologías activas.'})}</p>
            <TextoLargo
              value={config_contexto["aprendizaje_colaborativo"] || ""}
              onChange={e => handleChange("aprendizaje_colaborativo", e.target.value)}
              placeholder={t('placeholders.modulo.metodologiaAplicada', {defaultValue: 'Se aplicará la metodología basada en retos para...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div>
            <label className="text-body font-semibold text-foreground mb-1 block">{t('campos.modulo.coordinacionModulosTitulo', {defaultValue: 'Coordinación con otros módulos y su profesorado'})}</label>
            <p className="text-caption text-muted mb-2">{t('campos.modulo.coordinacionModulosDesc', {defaultValue: 'Cómo se coordina este módulo con otros módulos/profesorado del ciclo (reuniones de equipo docente, dependencias entre módulos, sustitución de tareas en caso de ausencia, etc.).'})}</p>
            <TextoLargo
              value={moduleData?.textos_pd_metodologia_labor_coordinada || ""}
              onChange={e => updateModuleData("textos_pd_metodologia_labor_coordinada", e.target.value)}
              placeholder={t('placeholders.modulo.metodologiaCoordinacion', {defaultValue: 'Escribe aquí sobre coordinación con otros módulos y su profesorado...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-body text-foreground focus:border-info focus:outline-none"
            />
          </div>
        </div>
      </div>
      </div>
    </div>
    </>
  );
}

