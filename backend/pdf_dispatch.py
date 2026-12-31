"""Generación de documentos (PDF y .docx) sin FastAPI ni base de datos.

Es el único sitio donde vive la lógica de qué generador se usa para cada tipo
de documento. La llaman:
  - routers/pdf.py (backend / sidecar de escritorio), que resuelve el catálogo
    contra la base de datos y traduce DocError a HTTPException;
  - el navegador, con Pyodide (frontend/src/generadores/), de modo que los datos
    del alumnado nunca salen del equipo del docente.

Por eso este módulo no puede importar fastapi, sqlalchemy ni models, y recibe el
catálogo ya resuelto (curriculo_data, grado_info) en vez de consultarlo.
"""
import logging
from datetime import date
from typing import Any, Dict, Optional, Tuple

import pandas as pd

logger = logging.getLogger("cdd-pro.pdf")

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


class DocError(Exception):
    """Error de petición (tipo desconocido, falta un parámetro, elemento no encontrado)."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _compute_attendance_summary(curso_data: Dict[str, Any], al_id: str):
    """Resumen best-effort de asistencia para la Ficha individual. La
    asistencia vive en curso_data["attendance_ledger"] (local, como el resto
    del curso). Estructura del ledger:
    { fecha: { alumno_id: "presente"|"falta"|"retraso"|"" } }. Las horas de cada
    falta están en curso_data["attendance_hours"]; sin dato, cuenta el día completo
    según el horario (igual que frontend/src/utils/attendance.ts)."""
    ledger = curso_data.get("attendance_ledger") or {}
    if not ledger:
        return None
    registros = {f: dia[al_id] for f, dia in ledger.items() if isinstance(dia, dict) and dia.get(al_id)}
    estados = list(registros.values())
    if not estados:
        return None
    faltas = sum(1 for s in estados if s == "falta")
    retrasos = sum(1 for s in estados if s == "retraso")
    horario = curso_data.get("horario") or {}
    horas = curso_data.get("attendance_hours") or {}

    def horas_dia(fecha: str) -> float:
        try:
            dia = ("Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom")[date.fromisoformat(fecha[:10]).weekday()]
            return float(horario.get(dia) or 0) or 1.0
        except (TypeError, ValueError):
            return 1.0

    total = sum(horas_dia(f) for f in registros)
    horas_falta = sum(float((horas.get(f) or {}).get(al_id) or 0) or horas_dia(f) for f, s in registros.items() if s == "falta")
    pct_faltas = (horas_falta / total * 100) if total else 0.0
    return {"faltas": faltas, "horas_falta": horas_falta, "retrasos": retrasos, "pct_faltas": pct_faltas}


def generar_documento(
    type: str,
    module_data: Dict[str, Any],
    curso_data: Dict[str, Any],
    fecha_corte: Optional[str] = None,
    extra: Optional[Dict[str, Any]] = None,
    al_id: Optional[str] = None,
    item_id: Optional[str] = None,
    file_format: Optional[str] = "pdf",
    curriculo_data: Optional[Dict[str, Any]] = None,
    grado_info: Optional[Dict[str, Any]] = None,
    db: Any = None,
) -> Tuple[bytes, str, Dict[str, str]]:
    """Devuelve (contenido, tipo MIME, cabeceras). Lanza DocError si la petición no es válida.

    curriculo_data / grado_info: catálogo oficial ya resuelto por quien llama (solo
    lo usan las programaciones). Si no vienen y se pasa `db`, se consultan ahí.
    """
    # Import PDF modules
    from pdf_calendario_academico import generar_pdf_calendario
    from pdf_seguimiento_diario import generar_pdf_seguimiento
    from pdf_planificacion import generar_pdf_planificacion
    from pdf_matrices import generar_pdf_matrices
    from pdf_cobertura_ce import generar_pdf_cobertura_ce
    from pdf_boletin_grupal import generar_pdf_boletin_grupal, generar_pdf_boletin_grupal_final
    from pdf_boletin_individual import generar_pdf_boletin_individual
    from pdf_clases_ud import generar_pdf_clases_ud
    from pdf_alumnado_ubicacion import generar_pdf_alumnado_ubicacion
    from pdf_ficha_alumnado import generar_pdf_ficha_alumnado

    extra = extra or {}

    # Helper to get df
    def get_df(data_dict, key):
        d = data_dict.get(key, [])
        return pd.DataFrame(d) if isinstance(d, list) else pd.DataFrame()

    info_modulo = module_data.get("info_modulo") or {}
    from datetime import datetime
    info_fechas_raw = curso_data.get("info_fechas") or {}
    info_fechas = {}
    for k, v in info_fechas_raw.items():
        if isinstance(v, str) and v.strip():
            try:
                # Strip time parts if needed, fromisoformat handles standard ISO strings
                info_fechas[k] = datetime.fromisoformat(v.replace("Z", "+00:00")[:10]).date()
            except Exception:
                info_fechas[k] = v
        else:
            info_fechas[k] = v
    horario_raw = curso_data.get("horario") or {}
    horario = {k: int(v) if str(v).isdigit() else 0 for k, v in horario_raw.items()}
    planning_ledger = curso_data.get("planning_ledger") or {}
    calendar_notes = curso_data.get("calendar_notes") or {}
    df_sesiones = get_df(module_data, "df_sesiones")

    df_al = get_df(curso_data, "df_al")
    df_eval = get_df(curso_data, "df_eval")
    df_act = get_df(module_data, "df_act")
    df_ce = get_df(module_data, "df_ce")
    df_ra = get_df(module_data, "df_ra")
    df_feoe = get_df(curso_data, "df_feoe")
    df_ud = get_df(module_data, "df_ud")
    df_pr = get_df(module_data, "df_pr")
    # Motor JEG, modo automático (Ítem 42 punto 6) -- ver
    # helpers_catalogo.calcular_notas_jeg() / DetalleAlumnadoTab.tsx.
    df_indicadores = get_df(module_data, "df_indicadores")
    df_instr = get_df(module_data, "df_instr")
    df_calificaciones = get_df(curso_data, "df_calificaciones")
    plano_clase = curso_data.get("plano_clase") or {}
    escalas_evaluacion = module_data.get("escalas_evaluacion") or []
    config_redondeo = module_data.get("config_redondeo") or {}

    # ── Alternativa .docx para los generadores que hoy son solo PDF ────
    # (docx nativo con python-docx, no conversión docx2pdf: falla en
    # Linux/Cloud Run y ya se descartó como estrategia)
    if file_format == "docx":
        docx_bytes = None
        if type == "calendario":
            from pdf_calendario_academico import generar_docx_calendario
            docx_bytes = generar_docx_calendario(info_modulo, info_fechas, planning_ledger, calendar_notes)
        elif type == "seguimiento":
            from pdf_seguimiento_diario import generar_docx_seguimiento
            docx_bytes = generar_docx_seguimiento(info_modulo, info_fechas, horario, planning_ledger, calendar_notes, df_sesiones)
        elif type == "clases_ud":
            from pdf_clases_ud import generar_docx_clases_ud
            docx_bytes = generar_docx_clases_ud(info_modulo, df_ud, df_sesiones)
        elif type == "planificacion":
            from pdf_planificacion import generar_docx_planificacion
            df_sgmt = get_df(curso_data, "df_sgmt")
            daily_ledger = curso_data.get("daily_ledger", {})
            docx_bytes = generar_docx_planificacion(info_modulo, df_ud, df_sgmt, daily_ledger, horario, info_fechas, calendar_notes)
        elif type == "matrices":
            from pdf_matrices import generar_docx_matrices
            docx_bytes = generar_docx_matrices(info_modulo, df_ra, df_ud, df_act)
        elif type == "cobertura_ce":
            from pdf_cobertura_ce import generar_docx_cobertura_ce
            docx_bytes = generar_docx_cobertura_ce(info_modulo, df_ce, df_indicadores, df_instr)
        elif type in ("grupal_1t", "grupal_2t", "grupal_3t"):
            from pdf_boletin_grupal import generar_docx_boletin_grupal
            tri = type.split("_")[1].upper()
            docx_bytes = generar_docx_boletin_grupal(tri, info_modulo, df_al, df_eval, df_act, fecha_corte, escalas_evaluacion, config_redondeo)
        elif type == "grupal_final":
            from pdf_boletin_grupal import generar_docx_boletin_grupal_final
            docx_bytes = generar_docx_boletin_grupal_final(info_modulo, df_al, df_eval, df_act, fecha_corte, escalas_evaluacion, config_redondeo,
                                                           df_feoe, df_ce, df_ra, df_calificaciones)
        elif type == "individual":
            if not al_id: raise DocError(400, "al_id is required for individual document")
            from pdf_boletin_individual import generar_docx_boletin_individual
            docx_bytes = generar_docx_boletin_individual(info_modulo, al_id, df_al, df_eval, df_act, df_ce, df_ra,
                                                           df_feoe, info_fechas, planning_ledger, df_ud, df_pr,
                                                           escalas_evaluacion, config_redondeo,
                                                           df_indicadores, df_instr, df_calificaciones)
        elif type == "alumnado_ubicacion":
            from pdf_alumnado_ubicacion import generar_docx_alumnado_ubicacion
            docx_bytes = generar_docx_alumnado_ubicacion(info_modulo, plano_clase, df_al)
        elif type == "ficha_alumnado":
            if not al_id: raise DocError(400, "al_id is required for ficha_alumnado")
            from pdf_ficha_alumnado import generar_docx_ficha_alumnado
            attendance_summary = _compute_attendance_summary(curso_data, al_id)
            docx_bytes = generar_docx_ficha_alumnado(info_modulo, al_id, df_al, attendance_summary)
        elif type == "reclamacion_notas":
            if not al_id or not item_id:
                raise DocError(400, "al_id and item_id are required for reclamacion_notas")
            from pdf_reclamacion_notas import generar_docx_reclamacion
            reclamacion = next((r for r in (curso_data.get("df_reclamaciones") or []) if r.get("id") == item_id), None)
            if not reclamacion:
                raise DocError(404, "Reclamación no encontrada")
            evidencia = [h for h in (curso_data.get("historial_calificaciones") or [])
                         if h.get("alumno_id") == al_id and h.get("campo") == reclamacion.get("referencia")]
            docx_bytes = generar_docx_reclamacion(info_modulo, al_id, df_al, reclamacion, evidencia)
        elif type == "plan_formacion":
            if not al_id:
                raise DocError(400, "al_id is required for plan_formacion")
            from pdf_plan_formacion import generar_docx_plan_formacion
            docx_bytes = generar_docx_plan_formacion(info_modulo, al_id, df_al, df_feoe, df_ra, df_ce)
        elif type == "refuerzo_alumno":
            if not al_id:
                raise DocError(400, "al_id is required for refuerzo_alumno")
            from pdf_refuerzo_alumno import generar_docx_refuerzo
            docx_bytes = generar_docx_refuerzo(
                info_modulo, al_id, df_al, df_eval.to_dict("records"), df_ra.to_dict("records"),
                df_ce.to_dict("records"), df_act.to_dict("records"), config_redondeo,
                df_calificaciones.to_dict("records"), df_indicadores.to_dict("records"), df_instr.to_dict("records")
            )

        if docx_bytes is not None:
            return docx_bytes, DOCX_MIME, {"Content-Disposition": f'attachment; filename="{type}.docx"'}
        # Si el tipo no tiene alternativa .docx (p.ej. "programacion_jeg", que
        # ya es .docx por defecto), seguimos hacia el despacho normal de abajo.

    buffer = None

    if type == "calendario":
        buffer = generar_pdf_calendario(info_modulo, info_fechas, planning_ledger, calendar_notes)
    elif type == "seguimiento":
        buffer = generar_pdf_seguimiento(info_modulo, info_fechas, horario, planning_ledger, calendar_notes, df_sesiones)
    elif type == "clases_ud":
        buffer = generar_pdf_clases_ud(info_modulo, df_ud, df_sesiones)
    elif type == "planificacion":
        df_sgmt = get_df(curso_data, "df_sgmt")
        daily_ledger = curso_data.get("daily_ledger", {})
        buffer = generar_pdf_planificacion(info_modulo, df_ud, df_sgmt, daily_ledger, horario, info_fechas, calendar_notes)
    elif type == "matrices":
        buffer = generar_pdf_matrices(info_modulo, df_ra, df_ud, df_act)
    elif type == "cobertura_ce":
        buffer = generar_pdf_cobertura_ce(info_modulo, df_ce, df_indicadores, df_instr)
    elif type == "grupal_1t":
        buffer = generar_pdf_boletin_grupal("1T", info_modulo, df_al, df_eval, df_act, fecha_corte, escalas_evaluacion, config_redondeo)
    elif type == "grupal_2t":
        buffer = generar_pdf_boletin_grupal("2T", info_modulo, df_al, df_eval, df_act, fecha_corte, escalas_evaluacion, config_redondeo)
    elif type == "grupal_3t":
        buffer = generar_pdf_boletin_grupal("3T", info_modulo, df_al, df_eval, df_act, fecha_corte, escalas_evaluacion, config_redondeo)
    elif type == "grupal_final":
        buffer = generar_pdf_boletin_grupal_final(info_modulo, df_al, df_eval, df_act, fecha_corte, escalas_evaluacion, config_redondeo,
                                                  df_feoe, df_ce, df_ra, df_calificaciones)
    elif type == "individual":
        if not al_id: raise DocError(400, "al_id is required for individual PDF")
        buffer = generar_pdf_boletin_individual(
            info_modulo=info_modulo, al_id=al_id, df_al=df_al, df_eval=df_eval,
            df_act=df_act, df_ce=df_ce, df_ra=df_ra, df_feoe=df_feoe,
            info_fechas=info_fechas, planning_ledger=planning_ledger,
            df_ud=df_ud, df_pr=df_pr, escalas_evaluacion=escalas_evaluacion,
            config_redondeo=config_redondeo,
            df_indicadores=df_indicadores, df_instr=df_instr, df_calificaciones=df_calificaciones
        )
    elif type == "alumnado_ubicacion":
        buffer = generar_pdf_alumnado_ubicacion(info_modulo, plano_clase, df_al)
    elif type == "ficha_alumnado":
        if not al_id: raise DocError(400, "al_id is required for ficha_alumnado")
        attendance_summary = _compute_attendance_summary(curso_data, al_id)
        buffer = generar_pdf_ficha_alumnado(info_modulo, al_id, df_al, attendance_summary)
    elif type == "reclamacion_notas":
        if not al_id or not item_id:
            raise DocError(400, "al_id and item_id are required for reclamacion_notas")
        from pdf_reclamacion_notas import generar_pdf_reclamacion
        reclamacion = next((r for r in (curso_data.get("df_reclamaciones") or []) if r.get("id") == item_id), None)
        if not reclamacion:
            raise DocError(404, "Reclamación no encontrada")
        evidencia = [h for h in (curso_data.get("historial_calificaciones") or [])
                     if h.get("alumno_id") == al_id and h.get("campo") == reclamacion.get("referencia")]
        buffer = generar_pdf_reclamacion(info_modulo, al_id, df_al, reclamacion, evidencia)
    elif type == "plan_formacion":
        if not al_id:
            raise DocError(400, "al_id is required for plan_formacion")
        from pdf_plan_formacion import generar_pdf_plan_formacion
        buffer = generar_pdf_plan_formacion(info_modulo, al_id, df_al, df_feoe, df_ra, df_ce)
    elif type == "refuerzo_alumno":
        if not al_id:
            raise DocError(400, "al_id is required for refuerzo_alumno")
        from pdf_refuerzo_alumno import generar_pdf_refuerzo
        buffer = generar_pdf_refuerzo(
            info_modulo, al_id, df_al, df_eval.to_dict("records"), df_ra.to_dict("records"),
            df_ce.to_dict("records"), df_act.to_dict("records"), config_redondeo,
            df_calificaciones.to_dict("records"), df_indicadores.to_dict("records"), df_instr.to_dict("records")
        )
    elif type in ["programacion_suficiente_tpl", "programacion_minima_tpl", "programacion_jeg"]:
        if type == "programacion_minima_tpl":
            import generador_pd_minima_tpl as generador_pd
        elif type == "programacion_suficiente_tpl":
            import generador_pd_suficiente_tpl as generador_pd
        else:
            import generador_pd_jeg as generador_pd
        import tempfile
        import os
        import zipfile
        from io import BytesIO

        info_mod = module_data.get("info_modulo") or {}
        info_cur = curso_data.get("info_curso") or {}
        # Derivar campos que los generadores necesitan y que pueden no estar
        # explícitos en info_modulo (el DEMO usa nombres distintos)
        departamento = info_mod.get("departamento") or info_mod.get("familia", "Departamento")
        horas_semanales = info_mod.get("horas_semanales") or info_mod.get("h_sem", 5)
        regimen = info_mod.get("regimen", "diurno")
        # "Grado" del PD+ (JEG) es el rango LO 3/2022 (A-E), ya seleccionable
        # en /normativa?tab=legislacion (TabGrados.tsx, grado_formativo) —
        # distinto del "GM"/"GS" que se usa en otras partes de la app.
        grado = module_data.get("grado_formativo") or "D"
        nivel = info_mod.get("nivel", "Grado Medio")
        curso_ciclo = info_mod.get("curso_ciclo") or info_mod.get("curso", "1º")
        # Nombre del módulo: puede venir como "modulo" o "nombre"
        modulo_nombre = info_mod.get("modulo") or info_mod.get("nombre", "Módulo Profesional")
        # Curso académico: de info_curso o derivado de info_fechas
        curso_academico = info_cur.get("curso_academico", "")
        if not curso_academico:
            fechas = curso_data.get("info_fechas") or {}
            ini = fechas.get("ini_curso", "")
            if ini and len(ini) >= 4:
                y1 = ini[:4]
                y2 = str(int(y1) + 1)
                curso_academico = f"{y1}/{y2}"
            else:
                import datetime
                hoy = datetime.date.today()
                y1 = hoy.year if hoy.month >= 9 else hoy.year - 1  # sin fechas de curso: el curso en marcha
                curso_academico = f"{y1}/{y1 + 1}"

        # curriculo_data (texto oficial de RA/CE) casi nunca viaja en el .fpc
        # local — se resuelve aquí contra el catálogo BOA/BOE por código de
        # módulo, como último recurso, para que RA/UD/CE que no traigan
        # desc_ra/desc_ud/desc_ce en los dataframes locales igualmente
        # aparezcan en las PD (helpers_catalogo.build_ra_desc_map / _ce_desc_map).
        curriculo_local = curso_data.get("curriculo_data") or {}
        if curriculo_local.get("ra"):
            curriculo_pd = curriculo_local
        elif curriculo_data:
            curriculo_pd = curriculo_data
        elif db is not None:
            from helpers_catalogo import fetch_curriculo_from_db
            curriculo_pd = fetch_curriculo_from_db(info_mod.get("codigo", ""), db, info_mod.get("titulo_codigo") or "") or curriculo_local
        else:
            curriculo_pd = curriculo_local

        # Bloque "Grado" del PD+ (familia profesional, código,
        # denominación y titulación del título): resuelto 100% desde el
        # catálogo oficial (Degree/ProfessionalFamily) por código de
        # módulo — sin input manual, no hay ningún campo de UI hoy para
        # esto y el catálogo ya tiene el dato. Si el módulo no está en el
        # catálogo (título no oficial), se mantiene el placeholder de
        # siempre.
        if grado_info is None:
            if db is not None:
                from helpers_catalogo import resolve_grado_info
                grado_info = resolve_grado_info(info_mod.get("codigo", ""), db, info_mod.get("titulo_codigo") or "")
            else:
                grado_info = {}
        # config_contexto vive en moduleData (ALLOWED_PROGRAMACION_KEYS en
        # fileManager.ts, no en ALLOWED_CURSO_KEYS) -- leerlo de curso_data
        # devolvía siempre {} y anulaba en silencio todo texto personalizado
        # (texto_introduccion, texto_feoe, texto_criterios_calificacion...).
        config_contexto_pd = dict(module_data.get("config_contexto") or {})
        config_contexto_pd.update({k: v for k, v in grado_info.items() if v})

        # cfp guarda el % de cada RA en la unidad con el id del catálogo («RA1.», con punto) y los generadores lo leen sin él («RA1»).
        df_ud_pd = [
            {**ud, **{k.rstrip("."): v for k, v in ud.items() if isinstance(k, str) and k.startswith("RA") and k.endswith(".")}}
            for ud in (module_data.get("df_ud") or [])
        ]
        # Evaluación de cada UD: sin fechas ni horario en el Calendario, el df_sgmt que llega pone «1ª» en todas y no vale.
        df_sgmt_pd = curso_data.get("df_sgmt") or []
        if not any(horario.values()) or not any(info_fechas.values()):
            from planning_generator import evaluacion_en_temporizacion
            df_sgmt_pd = [{"id_ud": ud.get("id_ud"), "ev": evaluacion_en_temporizacion(ud)} for ud in df_ud_pd]
        elif not df_sgmt_pd:
            from planning_generator import generate_planning
            df_sgmt_pd = generate_planning(df_ud_pd, curso_data.get("info_fechas") or {}, curso_data.get("horario") or {}, calendar_notes)

        data_pd = {
            "departamento": departamento,
            "ciclo": info_mod.get("titulo_fp") or info_mod.get("ciclo", "Ciclo Formativo"),
            "modulo": modulo_nombre,
            "curso_academico": curso_academico,
            "horas_totales": info_mod.get("horas") or info_mod.get("horas_totales") or info_mod.get("h_boa") or 0,
            "horas_semanales": horas_semanales,
            "regimen": regimen,
            "grado": grado,
            "nivel": nivel,
            "curso_ciclo": curso_ciclo,
            "centro": info_mod.get("centro", ""),
            "municipio": info_mod.get("municipio", ""),
            "provincia": info_mod.get("provincia", ""),
            "tipo_centro": info_mod.get("tipo_centro", ""),
            "profesorado": info_mod.get("profesorado", ""),
            "familia": info_mod.get("familia", ""),
            "df_ra": module_data.get("df_ra") or [],
            "df_ud": df_ud_pd,
            "df_act": module_data.get("df_act") or [],
            "df_rubricas": module_data.get("df_rubricas") or [],
            "df_ce": module_data.get("df_ce") or [],
            "df_sgmt": df_sgmt_pd,
            "df_sesiones": module_data.get("df_sesiones") or [],
            "df_tareas": module_data.get("df_tareas") or [],
            "dual_regimen": module_data.get("dual_regimen") or "",
            "df_dua": module_data.get("df_dua") or [],
            "df_contingencia": module_data.get("df_contingencia") or [],
            "df_ace": module_data.get("df_ace") or [],
            "config_contexto": config_contexto_pd,
            "config_aula": module_data.get("config_aula") or curso_data.get("config_aula") or {},
            # config_redondeo vive en moduleData (ALLOWED_PROGRAMACION_KEYS), no en cursoData
            "config_redondeo": module_data.get("config_redondeo") or {"nota_aprobado": 5.0, "umbral_redondeo": 5.0},
            "info_modulo": info_mod,
            "curriculo_data": curriculo_pd,
            "is_dual": module_data.get("is_dual", False),
            "metodologias_seleccionadas": module_data.get("metodologias_seleccionadas", []),
            "instrumentos_seleccionados": module_data.get("instrumentos_seleccionados", []),
            "medidas_inclusion": module_data.get("medidas_inclusion", []),
            "medidas_contingencia": module_data.get("medidas_contingencia", []),
            "recursos_espacios": module_data.get("recursos_espacios", []),
            "elementos_transversales": module_data.get("elementos_transversales", []),
            "texto_contextualizacion_libre": module_data.get("texto_contextualizacion_libre", ""),
            "texto_metodologia_libre": module_data.get("texto_metodologia_libre", ""),
            "texto_inclusion_libre": module_data.get("texto_inclusion_libre", ""),
            "texto_contingencia_libre": module_data.get("texto_contingencia_libre", ""),
            "info_fechas": curso_data.get("info_fechas") or {},
            # Solo curso_data: generatePlanning() en planningGenerator.ts (la
            # previsión de /sesiones?tab=avance-ud que esta tabla replica)
            # lee únicamente cursoData.horario, sin fallback a moduleData —
            # cualquier fallback aquí desincroniza la tabla del PD respecto a
            # lo que ve el profesorado en la app.
            "horario": curso_data.get("horario") or {},
            "calendar_notes": curso_data.get("calendar_notes") or {},
            "planning_ledger": curso_data.get("planning_ledger") or {},
            # Textos narrativos PD (16 campos, ver ALLOWED_PROGRAMACION_KEYS en fileManager.ts)
            "textos_pd_contexto_geografico": module_data.get("textos_pd_contexto_geografico", ""),
            "textos_pd_contexto_socioeconomico": module_data.get("textos_pd_contexto_socioeconomico", ""),
            "textos_pd_contexto_escolar": module_data.get("textos_pd_contexto_escolar", ""),
            "textos_pd_caracteristicas_alumnado": module_data.get("textos_pd_caracteristicas_alumnado", ""),
            "textos_pd_feoe_organizacion": module_data.get("textos_pd_feoe_organizacion", ""),
            "textos_pd_feoe_seguimiento": module_data.get("textos_pd_feoe_seguimiento", ""),
            "textos_pd_eval_informacion": module_data.get("textos_pd_eval_informacion", ""),
            "textos_pd_eval_perdida_continua": module_data.get("textos_pd_eval_perdida_continua", ""),
            "textos_pd_eval_recuperacion": module_data.get("textos_pd_eval_recuperacion", ""),
            "textos_pd_eval_pendientes": module_data.get("textos_pd_eval_pendientes", ""),
            "textos_pd_metodologia_labor_coordinada": module_data.get("textos_pd_metodologia_labor_coordinada", ""),
            "textos_pd_inclusion": module_data.get("textos_pd_inclusion", ""),
            "textos_pd_contingencia_profesor": module_data.get("textos_pd_contingencia_profesor", ""),
            "textos_pd_contingencia_alumnado": module_data.get("textos_pd_contingencia_alumnado", ""),
            "textos_pd_bibliografia": module_data.get("textos_pd_bibliografia", ""),
            "textos_pd_publicidad": module_data.get("textos_pd_publicidad", ""),
            "textos_pd_seguimiento_programacion": module_data.get("textos_pd_seguimiento_programacion", ""),
            "textos_pd_convivencia": module_data.get("textos_pd_convivencia", ""),
            "df_anexos": module_data.get("df_anexos") or [],
            "instrumentos_pct_trimestre": module_data.get("instrumentos_pct_trimestre") or [],
            "eqavet_evaluacion": module_data.get("eqavet_evaluacion") or {},
        }

        with tempfile.TemporaryDirectory() as tmpdir:
            if type == "programacion_jeg":
                import datetime
                now_str = datetime.datetime.now().strftime("%Y%m%d-%H%M")
                fname = f"{now_str} PD JEG"
            else:
                fname = f"PD_{data_pd['modulo'][:30].replace(' ', '_').replace('/', '-')}"

            out_docx = os.path.join(tmpdir, fname + ".docx")
            out_pdf = os.path.join(tmpdir, fname + ".pdf")

            # El resumen para el alumnado (PD-) también se ofrece en PDF, para verlo en la app sin Word.
            if type == "programacion_minima_tpl" and file_format == "pdf":
                from pdf_pd_minima import generar_pdf
                return generar_pdf(data_pd), "application/pdf", {"Content-Disposition": f"inline; filename=\"{fname}.pdf\""}

            # Generate DOCX
            generador_pd.generate(data_pd, out_docx, out_pdf)
            # Siempre devolvemos DOCX para programación, independientemente del formato solicitado
            with open(out_docx, "rb") as f:
                docx_bytes = f.read()

            return docx_bytes, DOCX_MIME, {"Content-Disposition": f"attachment; filename=\"{fname}.docx\""}
    elif type in ["ud", "tarea"]:
        import generador_ud_tarea
        import tempfile
        import os
        import zipfile
        from io import BytesIO

        if not item_id:
            raise DocError(400, "item_id is required for ud or tarea PDF")

        info_modulo = module_data.get("info_modulo") or {}
        with tempfile.TemporaryDirectory() as tmpdir:
            if type == "ud":
                df_ud_list = module_data.get("df_ud") or []
                target = next((u for u in df_ud_list if u.get("id_ud") == item_id), None)
                if not target:
                    raise DocError(404, "UD not found")
                fname = f"UD_{item_id}"
                out_docx = os.path.join(tmpdir, fname + ".docx")
                out_pdf = os.path.join(tmpdir, fname + ".pdf")
                generador_ud_tarea.generate_ud(target, info_modulo, out_docx, out_pdf)
            else:
                df_act_list = module_data.get("df_act") or []
                target = next((t for t in df_act_list if t.get("ID") == item_id or t.get("id_act") == item_id), None)
                if not target:
                    raise DocError(404, "Tarea not found")
                fname = f"Tarea_{item_id}"
                out_docx = os.path.join(tmpdir, fname + ".docx")
                out_pdf = os.path.join(tmpdir, fname + ".pdf")
                generador_ud_tarea.generate_tarea(target, info_modulo, out_docx, out_pdf)

            # Siempre devolvemos DOCX para ud y tarea, independientemente del formato solicitado
            with open(out_docx, "rb") as f:
                docx_bytes = f.read()

            return docx_bytes, DOCX_MIME, {}
    else:
        raise DocError(400, f"Unknown PDF type: {type}")

    if not buffer:
        raise DocError(500, "Failed to generate PDF buffer")

    return buffer.getvalue(), "application/pdf", {}

