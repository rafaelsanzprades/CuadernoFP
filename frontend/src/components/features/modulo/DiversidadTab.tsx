"use client";
import { siguienteId } from "@/utils/siguienteId";
import { TextoLargo } from "@/components/ui/TextoLargo";
import { Users, Plus, Trash2, ShieldAlert, Puzzle, HeartHandshake } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { Button } from "@/components/ui/Button";
import { useTranslation } from "react-i18next";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { NarrativeField } from "@/components/ui/NarrativeField";

export function DiversidadTab() {
  const { t } = useTranslation();
  const { moduleData, updateModuleData, updateDataFrame } = useAppStore();
  const config_contexto = moduleData?.config_contexto || {};
  const config_aula = moduleData?.config_aula || {};

  // Default structure if not exists
  const acneae = config_contexto.acneae || [];

  const handleChange = (field: string, value: any) => {
    updateModuleData("config_contexto", { ...config_contexto, [field]: value });
  };

  const handleAulaChange = (field: string, value: any) => {
    updateModuleData("config_aula", { ...config_aula, [field]: value });
  };

  const df_dua = moduleData?.df_dua || [];

  const addDuaRow = () => {
    const newDf = [...df_dua];
    const newId = siguienteId("DUA", newDf, "ID");
    newDf.push({ ID: newId, Alumnado_Aula: "", Barrera: "", Medida_Metodologica: "", Medida_Acceso: "", Medida_Evaluacion: "" });
    updateDataFrame("df_dua", newDf);
  };

  const updateDuaRow = (idx: number, field: string, value: any) => {
    const newDf = [...df_dua];
    newDf[idx][field] = value;
    updateDataFrame("df_dua", newDf);
  };

  const removeDuaRow = (idx: number) => {
    const newDf = [...df_dua];
    newDf.splice(idx, 1);
    updateDataFrame("df_dua", newDf);
  };

  const INCLUSION = [
    { id: "NIVEL", label: t('checks.modulo.inclusionNivel', {defaultValue: 'Actividades multinivel'}) },
    { id: "AGRUP", label: t('checks.modulo.inclusionAgrup', {defaultValue: 'Agrupamientos flexibles y tutoría'}) },
    { id: "TIEMPO", label: t('checks.modulo.inclusionTiempo', {defaultValue: 'Flexibilización en tiempos'}) },
    { id: "MATERIAL", label: t('checks.modulo.inclusionMaterial', {defaultValue: 'Adaptación de materiales'}) },
    { id: "ACNS", label: t('checks.modulo.inclusionAcns', {defaultValue: 'ACNS (no significativas)'}) },
    { id: "AMPLIA", label: t('checks.modulo.inclusionAmplia', {defaultValue: 'Ampliación (altas capacidades)'}) }
  ];

  const medidas_inclusion = moduleData?.medidas_inclusion || [];

  const toggleInclusion = (id: string) => {
    const updated = medidas_inclusion.includes(id) ? medidas_inclusion.filter((i: string) => i !== id) : [...medidas_inclusion, id];
    updateModuleData("medidas_inclusion", updated);
  };

  const addAcneae = () => {
    const newStudent = { id: Date.now().toString(), nombre: "", tipoNecesidad: "", adaptaciones: [] };
    handleChange("acneae", [...acneae, newStudent]);
  };

  const updateAcneae = (id: string, field: string, value: any) => {
    const updated = acneae.map((s: any) => s.id === id ? { ...s, [field]: value } : s);
    handleChange("acneae", updated);
  };

  const removeAcneae = (id: string) => {
    handleChange("acneae", acneae.filter((s: any) => s.id !== id));
  };

  const toggleAdaptacion = (studentId: string, adaptacion: string) => {
    const student = acneae.find((s: any) => s.id === studentId);
    if (!student) return;
    const current = student.adaptaciones || [];
    const updated = current.includes(adaptacion) 
      ? current.filter((a: string) => a !== adaptacion)
      : [...current, adaptacion];
    updateAcneae(studentId, "adaptaciones", updated);
  };

  const adaptacionesList = [
    { id: "TIEMPO_EXTRA", label: t('checks.modulo.adaptTiempoExtra', {defaultValue: 'Tiempo extra en pruebas'}) },
    { id: "COMUNICACION", label: t('checks.modulo.adaptComunicacion', {defaultValue: 'Sistemas de comunicación alternativos'}) },
    { id: "MEDIOS", label: t('checks.modulo.adaptMedios', {defaultValue: 'Medios apropiados y apoyos técnicos'}) },
    { id: "FORMATO_EXAMEN", label: t('checks.modulo.adaptFormatoExamen', {defaultValue: 'Adaptación de formato de examen'}) },
    { id: "UBICACION", label: t('checks.modulo.adaptUbicacion', {defaultValue: 'Ubicación preferente en el aula'}) },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* F1. Atención a la diversidad */}
      <div className="space-y-3">
      <SectionHeading id="metodologia-f1-diversidad" icon={ShieldAlert} scrollMt="260px">
        {t('campos.modulo.f1AtencionDiversidadTitulo', {defaultValue: 'Atención a la diversidad. Adaptaciones no significativas'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-violet-500">
        <div className="space-y-4">
          <div>
            <p className="text-caption text-muted mb-2">{t('campos.modulo.f1AtencionDiversidadDesc', {defaultValue: 'Estrategias para adaptar la enseñanza a las características del alumnado.'})}</p>
            <TextoLargo
              value={config_contexto["F1_diversidad"] || ""}
              onChange={e => handleChange("F1_diversidad", e.target.value)}
              placeholder={t('placeholders.modulo.medidasInclusion', {defaultValue: 'Medidas de inclusión y atención a las diferencias individuales...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-foreground focus:border-info focus:outline-none"
            />
          </div>
          <div className="space-y-4">
            <label className="flex items-start gap-3 p-3 rounded-lg border border-white/5 bg-white/5 hover:bg-white/10 transition-colors cursor-pointer">
              <input 
              type="checkbox" 
              className="mt-1"
              checked={config_contexto.adaptaciones_no_significativas || false}
              onChange={(e) => handleChange("adaptaciones_no_significativas", e.target.checked)}
            />
            <div>
              <p className="font-semibold text-body">{t('campos.modulo.adaptacionesNoSignificativasTitulo', {defaultValue: 'Adaptaciones curriculares no significativas'})}</p>
              <p className="text-caption text-muted">{t('campos.modulo.adaptacionesNoSignificativasDesc', {defaultValue: 'Ajustes metodológicos, organizativos o de acceso que no alteran los RA ni CE esenciales.'})}</p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3 rounded-lg border border-white/5 bg-white/5 hover:bg-white/10 transition-colors cursor-pointer">
            <input
              type="checkbox"
              className="mt-1"
              checked={config_contexto.medidas_flexibilizacion || false}
              onChange={(e) => handleChange("medidas_flexibilizacion", e.target.checked)}
            />
            <div>
              <p className="font-semibold text-body">{t('campos.modulo.medidasFlexibilizacionTitulo', {defaultValue: 'Medidas de flexibilización'})}</p>
              <p className="text-caption text-muted">{t('campos.modulo.medidasFlexibilizacionDesc', {defaultValue: 'Alternativas metodológicas en enseñanza y evaluación que no minorarán las calificaciones.'})}</p>
            </div>
          </label>
          </div>
        </div>
      </div>
      </div>

      {/* Marco de Inclusión */}
      <div className="space-y-3">
      <SectionHeading id="metodologia-marco-inclusion" icon={ShieldAlert} scrollMt="260px">
        {t('campos.modulo.marcoInclusionTitulo', {defaultValue: 'Inclusión. Medidas y anotaciones libres (D 91/2024, art. 29)'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-purple-500">
        <div className="space-y-6">

          <div>
            <label className="text-body font-semibold text-foreground mb-2 block">{t('campos.modulo.medidasInclusionTitulo', {defaultValue: 'Medidas de inclusión (selección múltiple)'})}</label>
            <p className="text-caption text-muted mb-3">{t('campos.modulo.medidasInclusionDesc', {defaultValue: 'Selecciona las medidas de respuesta educativa que aplicarás de forma general en este módulo.'})}</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {INCLUSION.map((inc) => {
                const isSelected = medidas_inclusion.includes(inc.id);
                return (
                  <label key={inc.id} className={`flex items-center gap-2 p-2 rounded border cursor-pointer transition-colors ${isSelected ? 'bg-purple-500/10 border-purple-500/30' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
                    <input 
                      type="checkbox" 
                      checked={isSelected}
                      onChange={() => toggleInclusion(inc.id)}
                      className="rounded border-white/20 bg-transparent text-purple-500 focus:ring-purple-500"
                    />
                    <span className="text-caption"><strong>{inc.id}</strong> - {inc.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-body font-semibold text-foreground mb-2 block">{t('campos.modulo.anotacionesInclusionTitulo', {defaultValue: 'Anotaciones libres sobre inclusión'})}</label>
            <TextoLargo
              value={moduleData?.texto_inclusion_libre || ""}
              onChange={e => updateModuleData("texto_inclusion_libre", e.target.value)}
              placeholder={t('placeholders.modulo.medidasDiversidadExtra', {defaultValue: 'Añade aquí medidas específicas, adaptaciones de acceso al aula o justificaciones normativas extra...'})}
              className="w-full h-32 bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-3 text-body text-foreground focus:border-info focus:outline-none"
            />
          </div>
        </div>
      </div>
      </div>

      <div className="space-y-3">
      <SectionHeading id="metodologia-convivencia" icon={HeartHandshake} scrollMt="260px">
        {t('campos.modulo.convivenciaTitulo', {defaultValue: 'Convivencia, igualdad e inclusión'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-sky-500">
        <NarrativeField
          id="textos_pd_convivencia"
          title={t('campos.modulo.convivenciaCampo', {defaultValue: 'Normas de convivencia e igualdad en el aula y el taller'})}
          description={t('campos.modulo.convivenciaDesc', {defaultValue: 'Normas, igualdad de trato, identidad de género, acoso y diversidad cultural. Sin nombres de alumnado. Sale en PD= y en PD+, con las medidas de inclusión.'})}
        />
      </div>
      </div>

      {/* Plan de atención a la diversidad (DUA) */}
      <div className="space-y-3">
      <SectionHeading id="metodologia-plan-dua" icon={Puzzle} scrollMt="260px">
        {t('campos.modulo.planDuaTitulo', {defaultValue: 'Plan de atención a la diversidad (DUA)'})}
      </SectionHeading>
      <div className="glass-card p-6 border-t-4 border-t-emerald-500">
        <div className="overflow-x-auto mb-4">
          <table className="w-full text-left text-body border-collapse whitespace-nowrap">
            <thead>
              <tr className="border-b border-[var(--glass-border)] text-muted">
                <th className="p-2 w-16">{t('tablas.modulo.id', {defaultValue: 'Id'})}</th>
                <th className="p-2 w-48">{t('tablas.modulo.alumnadoAula', {defaultValue: 'Alumnado y aula'})}</th>
                <th className="p-2 w-48">{t('tablas.modulo.barreraDetectada', {defaultValue: 'Barrera detectada'})}</th>
                <th className="p-2 min-w-[200px]">{t('tablas.modulo.medidaMetodologica', {defaultValue: 'Medida metodológica'})}</th>
                <th className="p-2 w-48">{t('tablas.modulo.medidaAcceso', {defaultValue: 'Medida de acceso'})}</th>
                <th className="p-2 w-48">{t('tablas.modulo.medidaEvaluacion', {defaultValue: 'Medida de evaluación'})}</th>
                <th className="p-2 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {df_dua.map((row: any, idx: number) => (
                <tr key={row.ID || idx} className="border-b border-white/5 hover:bg-foreground/5">
                  <td className="p-2 font-mono text-caption">{row.ID}</td>
                  <td className="p-2 pr-2">
                    <input type="text" value={row.Alumnado_Aula || ""} onChange={e => updateDuaRow(idx, "Alumnado_Aula", e.target.value)} className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 focus:border-success focus:outline-none" />
                  </td>
                  <td className="p-2 pr-2">
                    <input type="text" value={row.Barrera || ""} onChange={e => updateDuaRow(idx, "Barrera", e.target.value)} className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 focus:border-success focus:outline-none" />
                  </td>
                  <td className="p-2 pr-2">
                    <input type="text" value={row.Medida_Metodologica || ""} onChange={e => updateDuaRow(idx, "Medida_Metodologica", e.target.value)} className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 focus:border-success focus:outline-none" />
                  </td>
                  <td className="p-2 pr-2">
                    <input type="text" value={row.Medida_Acceso || ""} onChange={e => updateDuaRow(idx, "Medida_Acceso", e.target.value)} className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 focus:border-success focus:outline-none" />
                  </td>
                  <td className="p-2 pr-2">
                    <input type="text" value={row.Medida_Evaluacion || ""} onChange={e => updateDuaRow(idx, "Medida_Evaluacion", e.target.value)} className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded px-2 py-1 focus:border-success focus:outline-none" />
                  </td>
                  <td className="p-2 text-center">
                    <button onClick={() => removeDuaRow(idx)} className="text-danger hover:text-danger font-bold">×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button onClick={addDuaRow} className="text-body text-success hover:text-success font-semibold flex items-center gap-1">
          <span>+</span> {t('botones.modulo.anadirMedidaDiversidad', {defaultValue: 'Añadir medida de diversidad'})}
        </button>
      </div>
      </div>

      {/* Panel ACNEAE */}
      <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <SectionHeading id="metodologia-acneae" icon={Users} scrollMt="260px" className="flex-1">
          {t('campos.modulo.panelAcneaeTitulo', {defaultValue: 'Panel de ACNEAE'})}
        </SectionHeading>
        <Button size="sm" variant="secondary" onClick={addAcneae} className="gap-2 shrink-0">
          <Plus className="w-4 h-4" /> {t('botones.modulo.anadirAlumno', {defaultValue: 'Añadir alumno'})}
        </Button>
      </div>
      <div className="glass-card p-6 border-t-4 border-t-pink-500">
        <p className="text-caption text-muted mb-4">
          {t('campos.modulo.panelAcneaeDesc', {defaultValue: 'Registro de alumnado con necesidad específica de apoyo educativo y sus adaptaciones asociadas.'})}
        </p>

        <p className="text-caption text-muted mb-4">
          {t('campos.modulo.panelAcneaeAviso', {defaultValue: 'Este panel se guarda en la programación, que puedes compartir: evita escribir nombres. Las adaptaciones de cada alumno/a van en Calificaciones › Notas y se guardan en el curso.'})}
        </p>

        {acneae.length === 0 ? (
          <div className="text-center py-8 bg-white/5 rounded-lg border border-white/10">
            <p className="text-muted text-body">{t('campos.modulo.acneaeVacio', {defaultValue: 'No hay alumnos ACNEAE registrados en este módulo.'})}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {acneae.map((student: any, index: number) => (
              <div key={student.id} className="p-4 bg-white/5 border border-white/10 rounded-lg relative group">
                <button 
                  onClick={() => removeAcneae(student.id)}
                  className="absolute top-4 right-4 text-muted hover:text-danger opacity-0 group-hover:opacity-100 transition-opacity"
                  title={t('tooltips.modulo.eliminarRegistro', {defaultValue: 'Eliminar registro'})}
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 pr-8">
                  <div>
                    <label className="text-caption font-semibold text-muted block mb-1">{t('campos.modulo.acneaeNombreTitulo', {defaultValue: 'Nombre / Identificador'})}</label>
                    <input 
                      type="text" 
                      value={student.nombre}
                      onChange={(e) => updateAcneae(student.id, "nombre", e.target.value)}
                      placeholder={t('placeholders.modulo.ejAlumno', {defaultValue: 'Ej. Alumno A'})}
                      className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-2 text-body text-foreground focus:border-info focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-caption font-semibold text-muted block mb-1">{t('campos.modulo.acneaeTipoNecesidadTitulo', {defaultValue: 'Tipo de necesidad'})}</label>
                    <input 
                      type="text" 
                      value={student.tipoNecesidad}
                      onChange={(e) => updateAcneae(student.id, "tipoNecesidad", e.target.value)}
                      placeholder={t('placeholders.modulo.ejDificultad', {defaultValue: 'Ej. Dislexia, TEA, altas capacidades...'})}
                      className="w-full bg-foreground/15 border border-[var(--glass-border)] rounded-lg p-2 text-body text-foreground focus:border-info focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-caption font-semibold text-muted block mb-2">{t('campos.modulo.acneaeAdaptacionesTitulo', {defaultValue: 'Adaptaciones de evaluación y acceso'})}</label>
                  <div className="flex flex-wrap gap-2">
                    {adaptacionesList.map(adapt => {
                      const isSelected = (student.adaptaciones || []).includes(adapt.id);
                      return (
                        <button
                          key={adapt.id}
                          onClick={() => toggleAdaptacion(student.id, adapt.id)}
                          className={`text-caption px-3 py-1.5 rounded-full border transition-colors ${
                            isSelected
                              ? 'bg-pink-500/20 border-pink-500/50 text-pink-200'
                              : 'bg-white/5 border-white/10 text-muted hover:bg-white/10'
                          }`}
                        >
                          {adapt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>

    </div>
  );
}
