"use client";
import { TextoLargo } from "@/components/ui/TextoLargo";
import React from "react";
import { MotionWrapper } from "@/components/ui/MotionWrapper";
import { NarrativeField } from "@/components/ui/NarrativeField";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useAppStore } from "@/store/useAppStore";
import { Scale, RefreshCcw, MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

const MODELO_RECUPERACION = [
  { id: "R1", label: "R1 — Recuperación tras 1ª evaluación" },
  { id: "R2", label: "R2 — Recuperación tras 2ª evaluación" },
  { id: "R3", label: "R3 — Recuperación tras 3ª evaluación / final ordinaria" },
  { id: "RF", label: "RF — Recuperación final (tras impartir todas las UD)" },
  { id: "EvFE", label: "EvFE — Evaluación final extraordinaria (segunda convocatoria)" },
];

export function ProcedimientosTab({ bloques }: { bloques?: string[] } = {}) {
  const { t } = useTranslation();
  const { moduleData, updateModuleData } = useAppStore();
  const config_contexto = moduleData?.config_contexto || {};

  const handleChange = (field: string, value: any) => {
    updateModuleData("config_contexto", { ...config_contexto, [field]: value });
  };

  const modelo_recuperacion = config_contexto.modelo_recuperacion || [];

  const toggleModelo = (id: string) => {
    const updated = modelo_recuperacion.includes(id)
      ? modelo_recuperacion.filter((m: string) => m !== id)
      : [...modelo_recuperacion, id];
    handleChange("modelo_recuperacion", updated);
  };

  const show = (id: string) => !bloques || bloques.includes(id);

  return (
    <MotionWrapper>
      <div className="space-y-6">
        {show("procedimientos-modelo-recuperacion") && (
        <div className="space-y-3">
        <SectionHeading id="procedimientos-modelo-recuperacion" scrollMt="260px">
          {t('campos.evaluacion.tituloModeloRecuperacion', {defaultValue: 'Modelo de recuperación'})}
        </SectionHeading>
        <div className="glass-card p-6 border-t-4 border-t-rose-500">
          <p className="text-caption text-muted mb-3">
            {t('campos.evaluacion.modeloRecuperacionDescPre', {defaultValue: 'Marca los tipos de recuperación/convocatoria extraordinaria que aplicas en este módulo, según el modelo R1/R2/R3/RF/EvFE del autor de PD+. '})}<strong>{t('campos.evaluacion.modeloRecuperacionDescStrong', {defaultValue: 'Primera versión'})}</strong>{t('campos.evaluacion.modeloRecuperacionDescPost', {defaultValue: ': esto documenta tu modelo en la programación, pero el cálculo automático de notas siguiendo este esquema (indicador → directo a RA, saltando CE) todavía no está implementado en Calificaciones.'})}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
            {MODELO_RECUPERACION.map((m) => {
              const isSelected = modelo_recuperacion.includes(m.id);
              return (
                <label key={m.id} className={`flex items-center gap-2 p-2 rounded border cursor-pointer transition-colors ${isSelected ? 'bg-rose-500/10 border-rose-500/30' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleModelo(m.id)}
                    className="rounded border-white/20 bg-transparent text-rose-500 focus:ring-rose-500"
                  />
                  <span className="text-caption">{t(`checks.evaluacion.modeloRecup_${m.id}`, {defaultValue: m.label})}</span>
                </label>
              );
            })}
          </div>
          <TextoLargo
            value={config_contexto.texto_modelo_recuperacion || ""}
            onChange={e => handleChange("texto_modelo_recuperacion", e.target.value)}
            placeholder={t('placeholders.evaluacion.textoModeloRecuperacion', {defaultValue: 'Describe cómo aplicas estas recuperaciones: qué cubren, cómo se pondera cada una...'})}
            className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-body text-foreground focus:border-info focus:outline-none"
          />
        </div>
        </div>
        )}

        {show("procedimientos-informacion") && (
        <div className="space-y-3">
        <SectionHeading id="procedimientos-informacion" icon={MessageCircle} scrollMt="260px">
          {t('campos.evaluacion.tituloInformacionProcedimientos', {defaultValue: 'Información y procedimientos'})}
        </SectionHeading>
        <div className="glass-card p-6 border-t-4 border-t-sky-500">
          <div className="space-y-6">
            <NarrativeField
              id="textos_pd_eval_informacion"
              title={t('campos.evaluacion.informacionTitulo', {defaultValue: 'Información al alumnado y familias'})}
              description={t('campos.evaluacion.informacionDesc', {defaultValue: 'Cómo se dan a conocer los criterios de evaluación y calificación.'})}
            />
            <NarrativeField
              id="textos_pd_eval_perdida_continua"
              title={t('campos.evaluacion.perdidaContinuaTitulo', {defaultValue: 'Pérdida de evaluación continua'})}
              description={t('campos.evaluacion.perdidaContinuaDesc', {defaultValue: 'Criterios de asistencia y procedimiento cuando se pierde el derecho.'})}
            />
            <NarrativeField
              id="textos_pd_eval_recuperacion"
              title={t('campos.evaluacion.recuperacionTitulo', {defaultValue: 'Procedimiento de recuperación'})}
              description={t('campos.evaluacion.recuperacionDesc', {defaultValue: 'Cómo se recuperan las partes no superadas y formato de las pruebas extraordinarias.'})}
            />
            <NarrativeField
              id="textos_pd_eval_pendientes"
              title={t('campos.evaluacion.pendientesTitulo', {defaultValue: 'Plan de recuperación de módulos pendientes'})}
              description={t('campos.evaluacion.pendientesDesc', {defaultValue: 'Organización para alumnado de 2º curso con este módulo pendiente.'})}
            />
          </div>
        </div>
        </div>
        )}

        {show("procedimientos-seguimiento") && (
        <div className="space-y-3">
        <SectionHeading id="procedimientos-seguimiento" icon={RefreshCcw} scrollMt="260px">
          {t('campos.evaluacion.seguimientoTitulo', {defaultValue: 'Seguimiento y valoración de la programación'})}
        </SectionHeading>
        <div className="glass-card p-6 border-t-4 border-t-emerald-500">
          <NarrativeField
            id="textos_pd_seguimiento_programacion"
            title={t('campos.evaluacion.seguimientoCampo', {defaultValue: 'Cómo se sigue y se valora esta programación'})}
            description={t('campos.evaluacion.seguimientoDesc', {defaultValue: 'Cuándo se revisa, quién lo hace, qué se mira y cómo se recogen los cambios. Sale en PD= y en PD+, delante de los indicadores de calidad.'})}
          />
        </div>
        </div>
        )}

        {show("procedimientos-criterios-calificacion") && (
        <div className="space-y-3">
        <SectionHeading id="procedimientos-criterios-calificacion" scrollMt="260px">
          {t('campos.evaluacion.tituloCriteriosCalificacionSimplificado', {defaultValue: 'Criterios de calificación (texto específico modelo simplificado, pd=)'})}
        </SectionHeading>
        <div className="glass-card p-6 border-t-4 border-t-teal-500">
          <p className="text-caption text-muted mb-3">{t('campos.evaluacion.criteriosCalificacionDesc', {defaultValue: 'Si se deja vacío, se genera automáticamente. Criterios de calificación y redondeo del módulo.'})}</p>
          <TextoLargo
            value={config_contexto.texto_criterios_calificacion || ""}
            onChange={e => handleChange("texto_criterios_calificacion", e.target.value)}
            placeholder={t('placeholders.evaluacion.textoCriteriosCalificacion', {defaultValue: 'Criterios de calificación y redondeo del módulo.'})}
            className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
          />
        </div>
        </div>
        )}

        {show("procedimientos-evaluacion-inicial") && (
        <div className="space-y-3">
        <SectionHeading id="procedimientos-evaluacion-inicial" scrollMt="260px">
          {t('campos.evaluacion.tituloEvaluacionInicial', {defaultValue: 'Evaluación inicial'})}
        </SectionHeading>
        <div className="glass-card p-6 border-t-4 border-t-cyan-500">
          <p className="text-caption text-muted mb-3">{t('campos.evaluacion.evaluacionInicialDesc', {defaultValue: 'Instrumento diagnóstico, contenidos evaluados y consecuencias de sus resultados en la programación. Si se deja vacío, se genera un texto genérico.'})}</p>
          <TextoLargo
            value={config_contexto.texto_evaluacion_inicial || ""}
            onChange={e => handleChange("texto_evaluacion_inicial", e.target.value)}
            placeholder={t('placeholders.evaluacion.textoEvaluacionInicial', {defaultValue: 'Ej: Se realiza un cuestionario inicial sobre conocimientos previos del módulo...'})}
            className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
          />
        </div>
        </div>
        )}
      </div>
    </MotionWrapper>
  );
}
