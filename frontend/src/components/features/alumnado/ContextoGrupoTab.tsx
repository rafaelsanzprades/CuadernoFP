"use client";
import React from "react";
import { MotionWrapper } from "@/components/ui/MotionWrapper";
import { NarrativeField } from "@/components/ui/NarrativeField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Users, Activity } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { useTranslation } from "react-i18next";
import { RASGOS_GRUPO } from "@/data/rasgosContexto";
import { BotonTextoTipo, AvisosTextoTipo } from "@/components/features/modulo/TextoTipo";

const EDAD_TRAMOS = [
  { id: "<18", i18nKey: "menores18", label: "Menores de 18", test: (e: number) => e < 18 },
  { id: "18-20", i18nKey: "edad18a20", label: "18 a 20", test: (e: number) => e >= 18 && e <= 20 },
  { id: "21-25", i18nKey: "edad21a25", label: "21 a 25", test: (e: number) => e >= 21 && e <= 25 },
  { id: "26+", i18nKey: "edad26mas", label: "26 o más", test: (e: number) => e >= 26 },
];

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-white/5 border border-white/10 rounded-lg p-3 text-center">
      <p className="text-heading font-bold text-foreground leading-none">{value}</p>
      <p className="text-caption text-muted mt-1">{label}</p>
      {sub && <p className="text-caption text-muted/70">{sub}</p>}
    </div>
  );
}

// Datos del grupo calculados a partir del alumnado registrado (total, menores,
// edad media, repetidores y franjas de edad). Se muestra dentro de
// Contexto -> Alumnado (ACNEAE), junto a los datos que se escriben a mano.
export function DatosGrupoAutomaticos() {
  const { cursoData, moduleData } = useAppStore();
  const { t } = useTranslation();
  const df_al = cursoData?.df_al || [];
  const total = df_al.length;
  const conEdad = df_al.filter((a: any) => typeof a.Edad === "number");
  const menores = conEdad.filter((a: any) => a.Edad < 18).length;
  const edadMedia = conEdad.length > 0
    ? (conEdad.reduce((sum: number, a: any) => sum + a.Edad, 0) / conEdad.length).toFixed(1)
    : "-";
  const repetidores = df_al.filter((a: any) => a.Repite === true).length;
  // ACNEAE: el número de alumnos registrados en Metodología -> Atención a la diversidad.
  const nAcneae = (moduleData?.config_contexto?.acneae || []).length;
  return (
    <div>
      {total === 0 ? (
            <p className="text-body text-muted">{t('campos.alumnado.sinAlumnadoRegistrado', {defaultValue: 'Todavía no hay alumnado registrado en este curso.'})}</p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <StatCard label={t('campos.alumnado.statTotal', {defaultValue: 'Alumnado total'})} value={total} />
                <StatCard label={t('campos.alumnado.statMenoresEdad', {defaultValue: 'Menores de edad'})} value={menores} sub={`${Math.round((menores / total) * 100)}%`} />
                <StatCard label={t('campos.alumnado.statEdadMedia', {defaultValue: 'Edad media'})} value={edadMedia} />
                <StatCard label={t('campos.alumnado.statRepetidores', {defaultValue: 'Repetidores'})} value={repetidores} sub={`${Math.round((repetidores / total) * 100)}%`} />
                <StatCard label={t('campos.contexto.acneae', {defaultValue: 'ACNEAE'})} value={nAcneae} sub={t('campos.contexto.acneaeSegunPanel', {defaultValue: 'Según el panel de Metodología'})} />
              </div>
              <div>
                <p className="text-caption font-semibold text-muted mb-1.5">{t('campos.alumnado.franjasEdadTitulo', {defaultValue: 'Franjas de edad'})}</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {EDAD_TRAMOS.map((tramo) => (
                    <StatCard key={tramo.id} label={t(`campos.alumnado.tramoEdad_${tramo.i18nKey}`, {defaultValue: tramo.label})} value={conEdad.filter((a: any) => tramo.test(a.Edad)).length} />
                  ))}
                </div>
              </div>
            </div>
          )}
    </div>
  );
}

export function ContextoGrupoTab() {
  const { cursoData, updateCursoData, moduleData, updateModuleData } = useAppStore();
  const { t } = useTranslation();
  const df_al = cursoData?.df_al || [];

  const rasgos_grupo = cursoData?.rasgos_grupo || [];
    const config_contexto = moduleData?.config_contexto || {};
  const setConfig = (campo: string, valor: string) => updateModuleData("config_contexto", { ...config_contexto, [campo]: valor });

  const toggleRasgo = (id: string) => {
    const updated = rasgos_grupo.includes(id)
      ? rasgos_grupo.filter((r: string) => r !== id)
      : [...rasgos_grupo, id];
    updateCursoData("rasgos_grupo", updated);
  };

  const total = df_al.length;
  const conEdad = df_al.filter((a: any) => typeof a.Edad === "number");
  const repetidores = df_al.filter((a: any) => a.Repite === true).length;
  const datosGrupo = { total, edades: conEdad.map((a: any) => a.Edad as number), repetidores };
  const rasgosMarcados = [...(config_contexto.rasgos_alumnado || []), ...rasgos_grupo];

  return (
    <MotionWrapper>
      <div className="space-y-6">
        <div className="space-y-3">
        <SectionHeading id="alumnado-rasgos-grupo" icon={Activity} scrollMt="260px">
          {t('campos.alumnado.rasgosGrupoTitulo', {defaultValue: 'Rasgos característicos del grupo'})}
        </SectionHeading>
        <div className="glass-card p-6 border-t-4 border-t-cyan-500">
          <p className="text-caption text-muted mb-3">{t('checks.contexto.seleccionOrientativa', {defaultValue: 'Selección orientativa para apoyar la redacción del texto de abajo (primera versión, se irá ampliando).'})}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {RASGOS_GRUPO.map((r) => {
              const isSelected = rasgos_grupo.includes(r.id);
              return (
                <label key={r.id} className={`flex items-center gap-2 p-2 rounded border cursor-pointer transition-colors ${isSelected ? 'bg-cyan-500/10 border-cyan-500/30' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleRasgo(r.id)}
                    className="rounded border-white/20 bg-transparent text-cyan-500 focus:ring-cyan-500"
                  />
                  <span className="text-caption">{t(`checks.alumnado.rasgoGrupo_${r.id.toLowerCase().replace(/-/g, '_')}`, {defaultValue: r.label})}</span>
                </label>
              );
            })}
          </div>
        </div>
        </div>

        <div className="space-y-3">
        <SectionHeading id="alumnado-perfil-pd" icon={Users} scrollMt="260px">
          {t('campos.alumnado.perfilPdTitulo', {defaultValue: 'Procedencia, implicación y expectativas'})}
        </SectionHeading>
        <div className="glass-card p-6 border-t-4 border-t-cyan-500">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Input
              label={t('campos.alumnado.procedenciaLabel', {defaultValue: 'Procedencia geográfica principal'})}
              type="text"
              value={config_contexto.procedencia_alumnado || ""}
              onChange={e => setConfig("procedencia_alumnado", e.target.value)}
            />
            <Select
              label={t('campos.alumnado.implicacionLabel', {defaultValue: 'Grado de implicación'})}
              value={config_contexto.grado_implicacion || ""}
              onChange={e => setConfig("grado_implicacion", e.target.value)}
            >
              <option value="">{t('campos.modulo.placeholderSelecciona', {defaultValue: '-- Selecciona --'})}</option>
              <option value="alto">{t('checks.alumnado.implicacionAlto', {defaultValue: 'Alto'})}</option>
              <option value="medio">{t('checks.alumnado.implicacionMedio', {defaultValue: 'Medio'})}</option>
              <option value="bajo">{t('checks.alumnado.implicacionBajo', {defaultValue: 'Bajo'})}</option>
            </Select>
            <Input
              label={t('campos.alumnado.expectativasLabel', {defaultValue: 'Expectativas del grupo'})}
              type="text"
              value={config_contexto.expectativas || ""}
              onChange={e => setConfig("expectativas", e.target.value)}
            />
          </div>
        </div>
        </div>

        <div className="relative" data-testid="texto-tipo-alumnado">
          <NarrativeField
            id="textos_pd_caracteristicas_alumnado"
            title={t('campos.alumnado.caracteristicasTitulo', {defaultValue: 'Características del alumnado'})}
            description={t('campos.alumnado.caracteristicasDesc', {defaultValue: 'Texto del apartado «Características del alumnado» (PD= y PD+). «Redactar texto» usa los rasgos marcados arriba, los del grupo y los datos de Matrícula, sin nombres.'})}
          />
          <div className="absolute top-0 right-0">
            <BotonTextoTipo
              seccion="alumnado"
              seleccionados={rasgosMarcados}
              datos={datosGrupo}
              valor={moduleData?.textos_pd_caracteristicas_alumnado || ""}
              onTexto={(texto) => updateModuleData("textos_pd_caracteristicas_alumnado", texto)}
            />
          </div>
          <AvisosTextoTipo seccion="alumnado" seleccionados={rasgosMarcados} datos={datosGrupo} />
        </div>
      </div>
    </MotionWrapper>
  );
}
