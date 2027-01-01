"""
Generador PD Detallada / JEG (V+) -- usa plantilla DOCX con docxtpl.

Plantilla: backend/templates/modelo_pd_fp+_tpl.docx
Estructura: 21 secciones (modelo JEG/CIFPA, grado D/E)

Uso:
    from generador_pd_jeg import generate
    generate(data, out_docx, out_pdf)
"""

import os
import re
from docxtpl import DocxTemplate
from helpers_pd_tablas import (
    adaptar_plantilla_unidades, con_nombre_unidad, criterios_compactos, insertar_anexo_rubricas, insertar_anexos_libres,
    insertar_desarrollo_unidades, lineas_de, lineas_y_tablas,
    insertar_tabla_instrumentos, tabla_de_texto,
    nombre_ccaa, contenidos_por_ud, filas_instrumentos_ce, insertar_tabla_instrumentos_ce, letra_ce, proyectos_retos, regimen_dual_texto,
)
from helpers_catalogo import (
    build_ra_desc_map, build_ud_desc_map, build_ce_desc_map,
    resolve_ra_desc, resolve_ud_desc, resolve_ce_desc, resolve_recursos,
    resolve_feoe_dual, INSTRUMENTOS_LABELS, enunciados_citados, letra_objetivo, lineas_estandares, orden_objetivo,
)
from generador_pd_suficiente_tpl import METODOLOGIAS_LABELS, INCLUSION_LABELS

TEMPLATE_PATH = os.path.join(os.path.dirname(__file__), 'templates', 'modelo_pd_jeg_tpl_final.docx')

# Textos genericos de respaldo: se usan solo si el campo correspondiente no
# tiene contenido en config_contexto (todavia sin UI propia en la app), para
# que la plantilla nunca muestre un hueco en blanco.
DEFAULT_EQUIPAMIENTO_TECNICO = "equipos informáticos, proyector y conexión a red del centro"
DEFAULT_RECURSOS_TECNOLOGICOS = "ordenadores con conexión a internet y acceso a la plataforma educativa del centro"
DEFAULT_SOFTWARE_HERRAMIENTAS = "el software específico del módulo, disponible en los equipos del aula/taller"
DEFAULT_MATERIAL_DIDACTICO = "apuntes, manuales de referencia y documentación técnica del sector"
DEFAULT_ESPACIOS_COMPLEMENTARIOS = "biblioteca y salón de actos del centro"
DEFAULT_TEXTO_CRITERIOS_CALIFICACION = (
    "el grado de consecución observado en las actividades de evaluación vinculadas a dicho CE, "
    "valorado mediante los instrumentos de evaluación establecidos"
)
DEFAULT_RECURSOS_PERSONALES_CONTINGENCIA = "el profesorado del departamento didáctico correspondiente"
DEFAULT_RECURSOS_MATERIALES_CONTINGENCIA = "los mismos recursos materiales habituales del módulo"
DEFAULT_RECURSOS_DOCUMENTALES_CONTINGENCIA = "los apuntes y la documentación técnica ya facilitados al alumnado"
DEFAULT_RECURSOS_DIGITALES_CONTINGENCIA = "la plataforma educativa y el aula virtual del centro"


def _marca(etiqueta: str) -> str:
    """Dato que la app todavía no tiene: se deja la marca [[ ... ]] de la plantilla para completarlo a mano en el .docx."""
    return f"[[ {etiqueta} ]]"


def _ra_id_full(ra: dict) -> str:
    id_str = str(ra.get('id_ra', '')).strip().rstrip('.')
    prefix = "" if id_str.upper().startswith("RA") else "RA"
    return f"{prefix}{id_str}"


def _enlazar(nexo: str, texto: str) -> str:
    """La plantilla deja la frase a medias («no realice la FEOE …»). Si el docente ha escrito un texto completo (empieza en
    mayúscula), se une con un nexo para que la frase no quede rota."""
    texto = (texto or "").strip()
    return f"{nexo} {texto}" if texto[:1].isupper() else texto


def _build_context(data: dict) -> dict:
    """
    Construye el contexto Jinja2 para la PD+ (Detallada/JEG).
    
    data: {
        "modulo": "Maquinas Electricas",
        "ciclo": "Tecnico IEA",
        "departamento": "Electricidad",
        "curso_academico": "2025/2026",
        "horas_totales": 167,
        "horas_semanales": 5,
        "regimen": "diurno",
        "grado": "D",
        "nivel": "2",
        "curso_ciclo": "primero",
        "df_ra": [...],
        "df_ud": [...],
        "config_contexto": {...},
        "info_fechas": {...}
    }
    """
    modulo = data.get("modulo", "el modulo profesional")
    ciclo = data.get("ciclo", "el ciclo formativo")
    departamento = data.get("departamento", "")
    curso = data.get("curso_academico", "2025/2026")
    horas_totales = data.get("horas_totales", "")
    horas_semanales = data.get("horas_semanales", "")
    regimen = data.get("regimen", "diurno")
    grado = data.get("grado", "D")
    nivel = data.get("nivel", "2")
    curso_ciclo = data.get("curso_ciclo", "primero")
    df_ra = data.get("df_ra", [])
    df_ud = data.get("df_ud", [])
    df_ce = data.get("df_ce", [])
    df_sgmt = data.get("df_sgmt", [])
    config = data.get("config_contexto", {})
    fechas = data.get("info_fechas", {})

    # Construir mapas de descripciones desde catálogo
    ra_desc_map = build_ra_desc_map(data)
    ud_desc_map = build_ud_desc_map(data)
    ce_desc_map = build_ce_desc_map(data)

    # Nombre del tipo de elemento: "módulo profesional" o "proyecto"
    tipo_elemento = "módulo profesional"
    if config.get("es_proyecto", False):
        tipo_elemento = "proyecto"

    # Curso como ordinal
    curso_ordinals = {"primero": "1.o", "segundo": "2.o", "tercero": "3.o"}
    curso_numero = curso_ordinals.get(curso_ciclo, "1.o")

    # --- Contexto base (variables de portada e identificacion) ---
    context = {
        # Portada
        "nombre_centro": config.get("nombre_centro", "Nombre del Centro"),
        "curso_academico": curso,
        "tipo_elemento": tipo_elemento,
        "modulo": modulo,
        "familia_profesional": config.get("familia_profesional", "Denominacion de la Familia Profesional"),
        # "Tipo de enseñanza" (tabla Identificación): sin fuente propia en la
        # app (no es un dato de catálogo ni tiene campo de UI) -- por defecto
        # se deriva de la modalidad (presencial/distancia/semipresencial),
        # que sí existe y ya se muestra correctamente en portada e
        # Identificación. Antes caía siempre en el texto de ejemplo de la
        # plantilla ("Tipo de ensenanza") porque config.tipo_ensenanza no lo
        # escribe ninguna pantalla.
        "tipo_ensennanza": config.get("tipo_ensenanza") or config.get("modalidad", "presencial").capitalize(),
        "denominacion_grado": config.get("denominacion_grado", ciclo),
        "titulacion": config.get("titulacion", ""),
        "grado": grado,
        "nivel": nivel,
        "curso_numero": curso_numero,
        "modalidad": config.get("modalidad", "presencial"),
        "codigo_grado": config.get("codigo_grado", ""),
        "modulo_codigo": data.get("info_modulo", {}).get("codigo", ""),
        "profesorado": data.get("profesorado", ""),

        # Datos comunes
        "ciclo": ciclo,
        "departamento": departamento,
        "horas": str(horas_totales),
        "horas_semanales": str(horas_semanales),
    }

    # --- Contextualizacion ---
    context.update({
        "nombre_centro": config.get("nombre_centro", data.get("centro", "")),
        # Identificación: localidad, provincia y comunidad (Contexto › Identificación); si faltan, marca [[ ... ]]
        "municipio": data.get("municipio") or _marca("localidad"),
        "provincia": data.get("provincia") or _marca("provincia"),
        "comunidad_autonoma": nombre_ccaa((data.get("info_modulo") or {}).get("ccaa")) or config.get("comunidad_autonoma") or _marca("comunidad autónoma"),
        # Portada y «Características del alumnado»: datos reales de la app (Identificación y Contexto › Alumnado); si faltan, marca [[ ... ]]
        "tipo_centro": data.get("tipo_centro") or _marca("tipo de centro"),
        "procedencia_alumnado": config.get("procedencia_alumnado") or _marca("procedencia geográfica principal"),
        "nivel_competencial": config.get("nivel_competencial", ""),
        "grado_implicacion": config.get("grado_implicacion") or _marca("alto, medio o bajo"),
        "expectativas": config.get("expectativas") or _marca("expectativas del grupo"),
        "grado_autonomia": config.get("grado_autonomia", ""),
        "habitos_estudio": config.get("habitos_estudio", ""),
        "capacidad_trabajo_equipo": config.get("capacidad_trabajo_equipo", ""),
        # Contexto cultural y entorno (de config_contexto o defaults)
        "contexto_cultural": config.get("contexto_cultural",
            config.get("A2_contextualizacion", "")),
        "entorno_empresarial": config.get("entorno_empresarial",
            config.get("B3_vinculacion_empresa", "")),
        "sectores_productivos": config.get("sectores_productivos",
            data.get("familia", "")),
        "perfiles_profesionales": config.get("perfiles_profesionales", ""),
        # «Características del alumnado»: campo único de Contexto › Alumnado (textos_pd_caracteristicas_alumnado)
        "caracteristicas_alumnado_extra": (data.get("textos_pd_caracteristicas_alumnado") or "").strip()
        or _marca("otros rasgos del grupo a destacar"),
    })

    # --- Espacios y equipamiento (contextualizacion) ---
    espacios_list = data.get("recursos_espacios", [])
    if isinstance(espacios_list, list):
        context["espacios_recursos"] = ", ".join(resolve_recursos([r for r in espacios_list if r in GRUPOS_RECURSOS["Espacios:"]] or espacios_list))
    else:
        context["espacios_recursos"] = str(espacios_list)

    context.update({
        "equipamiento_tecnico": config.get("equipamiento_tecnico") or DEFAULT_EQUIPAMIENTO_TECNICO,
        "recursos_tecnologicos": config.get("recursos_tecnologicos") or DEFAULT_RECURSOS_TECNOLOGICOS,
        "software_herramientas": config.get("software_herramientas") or DEFAULT_SOFTWARE_HERRAMIENTAS,
        "material_didactico": config.get("material_didactico") or DEFAULT_MATERIAL_DIDACTICO,
        "espacios_complementarios": config.get("espacios_complementarios") or DEFAULT_ESPACIOS_COMPLEMENTARIOS,
    })

    # --- Duracion y distribucion horaria ---
    context.update({
        "horas_fct": str(config.get("horas_fct", "")),
        "horas_empresa": str(config.get("horas_empresa", "")),
        "curso_escolar": curso,
    })

    # --- ECP, CPE, OG (textos libres) ---
    context.update({
        "texto_ecp": config.get("texto_ecp", "Este modulo profesional no esta asociado a ningun estandar de competencia profesional."),
        "texto_cpe": config.get("texto_cpe", ""),
        "texto_og": config.get("texto_og", ""),
        # Estos 3 leen de config_contexto (ContextoTab, /contexto?tab=entorno) y no del "textos_pd_*"
        # homónimo: ese vive en un componente que nunca se monta en ninguna página (MetodologiaContextoTab,
        # eliminado), así que en la app real esos campos nunca se rellenan. config_contexto sí es
        # alcanzable y ya tiene UI funcionando con contenido real.
        "textos_pd_contexto_geografico": config.get("entorno_geografico", ""),
        "textos_pd_contexto_socioeconomico": config.get("entorno_socioeconomico", ""),
        # La plantilla titula esta sección "Contexto escolar" -> config_contexto.contexto_escolar
        "textos_pd_contexto_academico": config.get("contexto_escolar", ""),
        # Sin campo de origen real (no hay ninguna pestaña que recoja "marco normativo"); queda vacío a propósito.
        "textos_pd_procedimientos_normativos": data.get("textos_pd_procedimientos_normativos") or config.get("marco_normativo") or "",
        # La plantilla solo tiene un placeholder para todo "Plan de contingencia" -> combina profesorado +
        # alumnado + interrupción generalizada desde config_contexto (ContingenciaTab,
        # /metodologias?tab=contingencia), mismo motivo que arriba.
        "textos_pd_plan_contingencia": "\n\n".join(filter(None, [
            config.get("contingencia_profesor", ""),
            config.get("contingencia_alumnado", ""),
            config.get("contingencia_general", config.get("J3_contingencia", "")),
        ])),
        "textos_pd_bibliografia": data.get("textos_pd_bibliografia", ""),
        "textos_pd_publicidad": data.get("textos_pd_publicidad", ""),
    })

    # --- RA y CE (seccion "Resultados de aprendizaje (RA) y criterios de
    # evaluacion (CE)") -- mismo patron que list_c2 en generador_pd_suficiente_tpl.py
    # (PD=): se aplana en una unica lista de lineas, cada una su propio
    # parrafo via {%p for %}, en vez de fijar un maximo de 7 RA como hacia
    # el codigo anterior (que ademas nunca llegaba a la plantilla real: los
    # tags ra{i}_titulo/ra{i}_texto no existian en ningun sitio del docx).
    ce_by_ra: dict = {}
    for ce in df_ce:
        ce_by_ra.setdefault(str(ce.get("id_ra", "")), []).append(ce)

    # Catalogo oficial agrupado por RA (curriculo_data), respaldo posicional
    # cuando el df_ce local no trae descripcion -- igual que en PD=.
    catalog_ce_by_ra: dict = {}
    for ra_cat in (data.get("curriculo_data") or {}).get("ra") or []:
        rid_cat = str(ra_cat.get("id", "")).strip().rstrip(".")
        catalog_ce_by_ra[rid_cat] = ra_cat.get("ce") or []

    list_ra_ce = []
    for ra in df_ra:
        rid = str(ra.get("id_ra", ""))
        list_ra_ce.append(f"{_ra_id_full(ra)}. {resolve_ra_desc(ra, ra_desc_map)}")
        list_ra_ce.append("Criterios de evaluación:")

        ces_locales = ce_by_ra.get(rid, [])
        ces_catalogo = catalog_ce_by_ra.get(rid, [])
        mismo_recuento = len(ces_locales) == len(ces_catalogo) and len(ces_catalogo) > 0

        for i, ce in enumerate(ces_locales):
            desc = resolve_ce_desc(ce, ce_desc_map)
            if not desc and mismo_recuento:
                desc = ces_catalogo[i].get("descripcion", "")
            if desc:
                peso = ce.get("peso_ce")
                prefijo = f"({int(peso)}%) " if peso else ""
                list_ra_ce.append(f"{prefijo}{desc}")
    context["list_ra_ce"] = list_ra_ce

    # --- Contenidos (C) -- reutiliza la misma simplificacion que ya hace
    # PD= en su seccion C1 (Contenidos): cada UD representa su propio bloque
    # de contenido, no hay ningun desglose "BC1/BC2..." mas fino en ningun
    # sitio de la app.
    contenidos_ud = contenidos_por_ud(data.get("df_sesiones"))
    list_contenidos = []
    for i, ud in enumerate(df_ud, 1):
        list_contenidos.append(f"UD {i}. {resolve_ud_desc(ud, ud_desc_map)}")
        if contenidos_ud.get(str(ud.get("id_ud", ""))):
            list_contenidos.append("Contenidos: " + " ".join(contenidos_ud[str(ud.get("id_ud", ""))]))
    context["list_contenidos"] = list_contenidos
    # Actividades de evaluación (Instrumentos › Trimestres), una línea por trimestre, para el apartado «Actividades, técnicas e instrumentos»
    # (letra f del art. 100.2: su vinculación con los criterios). La tabla se pone en generate().
    context["list_actividades_eval"] = ["[[TABLA_INSTRUMENTOS_CE]]"] if filas_instrumentos_ce(data.get("df_act")) else []
    context["proyectos_retos"] = proyectos_retos(data.get("df_tareas"))

    # --- Tabla "Organizacion y distribucion temporal" (N | Titulo | RA | CE |
    # C | CPE | OG | Duracion (horas) | Temporizacion) -- se reconstruye con
    # filas dinamicas en generate() (mismo patron que _insertar_tabla_secuenciacion
    # de PD=), en vez de los 10 huecos fijos ud1_titulo..ud10_titulo que
    # traia la plantilla (nunca escalaban a mas ni a menos de 10 UD). CE/C/CPE/OG
    # quedan en blanco: no hay ningun dato de la app que los alimente.
    ev_map = {str(row.get("id_ud", "")): row.get("ev") for row in df_sgmt}
    # df_ud guarda el porcentaje de cada RA en la clave con el id del RA ("RA1"), igual que lee PD=.
    ra_pairs = [(_ra_id_full(ra), _ra_id_full(ra)) for ra in df_ra]
    # Objetivos generales a los que contribuye cada RA (Currículo › Contribución OG <- RA)
    og_por_ra: dict = {}
    for idx, ras in ((data.get("info_modulo") or {}).get("ra_og_mapping") or {}).items():
        for ra_id in ras or []:
            og_por_ra.setdefault(str(ra_id).strip().rstrip("."), []).append(letra_objetivo(idx, data))
    context["tabla_organizacion_ud"] = {
        "filas": [
            {
                "num": str(i),
                "titulo": resolve_ud_desc(ud, ud_desc_map),
                "ra_cubiertos": ", ".join(rid for rid, pct_key in ra_pairs if ud.get(pct_key, 0)),
                "horas": str(ud.get('horas_ud', '')),
                "ce": criterios_compactos(", ".join(str(s.get("RA_CE") or "") for s in data.get("df_sesiones") or []
                                                    if str(s.get("id_ud", "")) == str(ud.get("id_ud", "")) and s.get("RA_CE"))),
                "bloque": str(ud.get("bloque_contenido") or ""),
                "og": ", ".join(f"{o})" for o in sorted({o for rid, k in ra_pairs if ud.get(k, 0) for o in og_por_ra.get(rid, [])}, key=orden_objetivo)),
                "pesos": ", ".join(f"{rid} {str(ud.get(k)).replace('.', ',')} %" for rid, k in ra_pairs if ud.get(k, 0)),
                "id": str(ud.get("id_ud", "")),
                "ud": ud,
                "temporizacion": (
                    f"{ev_map.get(str(ud.get('id_ud', '')))}ª evaluación"
                    if ev_map.get(str(ud.get('id_ud', ''))) else ""
                ),
            }
            for i, ud in enumerate(df_ud, 1)
        ],
    }

    # --- Tabla "Relacion entre los elementos curriculares" (RA | CE | C |
    # CPE | OG): filas dinamicas, una por RA -- CPE/OG quedan en blanco (sin
    # fuente de datos real); C muestra las UD que cubren ese RA, reutilizando
    # el mismo mapa de la tabla de organizacion, invertido.
    pct_key_by_ra = dict(ra_pairs)
    context["tabla_relacion_curricular"] = [
        {
            "ra": f"{_ra_id_full(ra)}. {resolve_ra_desc(ra, ra_desc_map)}",
            "ce": ", ".join(
                str(ce.get("id_ce", "")).replace("CE", "")
                for ce in ce_by_ra.get(str(ra.get("id_ra", "")), [])
            ),
            "c": ", ".join(
                f"UD{i}" for i, ud in enumerate(df_ud, 1)
                if ud.get(pct_key_by_ra.get(_ra_id_full(ra), ""), 0)
            ),
        }
        for ra in df_ra
    ]

    # --- Tabla "Ponderacion de los resultados de aprendizaje y de los
    # criterios de evaluacion": una columna CE+% por cada RA real (no las 10
    # fijas de la plantilla) y tantas filas como el RA con mas CE tenga (no
    # las 11 letras a-k fijas). peso_ce/peso_ra son datos reales de df_ce/df_ra.
    context["tabla_ponderacion_ce"] = [
        {
            "id": _ra_id_full(ra),
            "peso_ra": ra.get("peso_ra"),
            "ces": [
                {
                    "letra": letra_ce(ce.get("id_ce")),
                    "pct": f"{int(ce.get('peso_ce'))}%" if ce.get("peso_ce") else "",
                }
                for ce in ce_by_ra.get(str(ra.get("id_ra", "")), [])
            ],
        }
        for ra in df_ra
    ]

    # --- Organizacion secuencial ---
    context["organizacion_secuencial"] = config.get("organizacion_secuencial", "secuencial")

    # --- FEOE ---
    # Ítem 47 (00 IDEAS.md, decisión Rafael 2026-09-22): estos 3 tags ya
    # existían en la plantilla pero leían de campos que ninguna pantalla de
    # la app llega a escribir nunca (config.regimen_feoe/num_ra_feoe/
    # organizacion_no_feoe, e is_dual a nivel de módulo -- resto de un
    # campo de BD eliminado, ver alembic 0222ab355bfd) -- siempre caían en
    # su valor por defecto. Se conectan aquí a datos reales: régimen desde
    # Calendario->Periodo FEOE (info_fechas.tipo_dual), nº de RA dualizados
    # desde is_dual del CE (resolve_feoe_dual, misma fuente de verdad que
    # usa generador_pd_suficiente_tpl.py), y el texto para el alumnado no
    # dualizado desde Plan FEOE (textos_pd_feoe_organizacion, con
    # texto_feoe_trabajos_alternativos como respaldo si ese está vacío).
    feoe = resolve_feoe_dual(data)
    context["regimen_feoe"] = (regimen_dual_texto(data.get("dual_regimen"))
                               or {"intensiva": "intensivo"}.get(fechas.get("tipo_dual"), fechas.get("tipo_dual"))
                               or config.get("regimen_feoe", "general"))
    context["fecha_inicio_feoe"] = fechas.get("ini_feoe", "")
    context["fecha_fin_feoe"] = fechas.get("fin_feoe", "")
    context["num_ra_feoe"] = str(len(feoe["ra_ids_dual"]))
    context["num_total_ra"] = str(len(df_ra))
    context["organizacion_no_feoe"] = _enlazar("seguirá esta organización:", 
        data.get("textos_pd_feoe_organizacion")
        or config.get("texto_feoe_trabajos_alternativos", "")
        or config.get("organizacion_no_feoe", "")
    )

    # --- Metodologia ---
    met_list = data.get("metodologias_seleccionadas", [])
    if isinstance(met_list, list):
        met_list = [METODOLOGIAS_LABELS.get(m, m) for m in met_list]
        context["metodologias_seleccionadas"] = ". ".join(met_list)
    else:
        context["metodologias_seleccionadas"] = str(met_list)
    context["texto_metodologia_libre"] = data.get("texto_metodologia_libre", "")
    context["tamanno_equipo"] = str(config.get("tamano_equipo") or _marca("número de"))
    # Tipo de agrupamiento colaborativo
    context["tipo_colaborativo"] = config.get("tipo_colaborativo") or "proyecto o reto"

    # --- Recursos didacticos (usados en los 3 escenarios de Plan de contingencia) ---
    context["recursos_personales"] = config.get("recursos_personales") or DEFAULT_RECURSOS_PERSONALES_CONTINGENCIA
    context["recursos_materiales"] = config.get("recursos_materiales") or DEFAULT_RECURSOS_MATERIALES_CONTINGENCIA
    context["recursos_digitales"] = config.get("recursos_digitales") or DEFAULT_RECURSOS_DIGITALES_CONTINGENCIA
    context["recursos_documentales"] = config.get("recursos_documentales") or DEFAULT_RECURSOS_DOCUMENTALES_CONTINGENCIA
    # textos_pd_bibliografia (mismo campo que ya usaba la plantilla más abajo,
    # ahora con input real en PlanesTab.tsx) es la fuente preferente frente al
    # huérfano G3_bibliografia, que ninguna pestaña ha escrito nunca.
    context["bibliografia"] = (
        config.get("bibliografia")
        or data.get("textos_pd_bibliografia")
        or config.get("G3_bibliografia", "")
    )
    # Recursos adicionales de la plantilla — recursos_espacios resuelto a
    # etiquetas legibles (antes se mostraban los ids codificados en crudo,
    # p.ej. "REC-EPI" en vez de "Equipos de protección individual (EPI)").
    context["otros_recursos"] = config.get("otros_recursos",
        ", ".join(resolve_recursos(data.get("recursos_espacios"))))
    context["recursos_multimedia"] = config.get("recursos_multimedia",
        config.get("G2_herramientas", ""))
    context["software_nombre"] = config.get("software_nombre",
        config.get("G2_herramientas", ""))
    context["plataforma_educativa"] = config.get("plataforma_educativa", "Moodle")
    context["ubicacion_recursos"] = config.get("ubicacion_recursos") or _marca(
        "un repositorio del departamento | el curso de la plataforma educativa | una carpeta compartida")

    # --- Agrupamientos ---
    context["agrupamiento_individual"] = config.get("agrupamiento_individual", "")
    context["agrupamiento_gran_grupo"] = config.get("agrupamiento_gran_grupo", "")
    context["agrupamiento_parejas"] = config.get("agrupamiento_parejas", "")
    context["agrupamiento_equipo"] = config.get("agrupamiento_equipo", "")
    # Tipo de aula y equipos
    context["tipo_aula"] = config.get("tipo_aula",
        config.get("D3_agrupamientos", ""))
    context["tipo_equipos"] = config.get("tipo_equipos",
        config.get("infraestructura", ""))

    # --- Evaluacion ---
    inst_list = data.get("instrumentos_seleccionados", [])
    if isinstance(inst_list, list):
        inst_list = [INSTRUMENTOS_LABELS.get(i, i) for i in inst_list]
        context["instrumentos_seleccionados"] = ". ".join(inst_list)
    else:
        context["instrumentos_seleccionados"] = str(inst_list)
    context["tecnicas_evaluacion"] = config.get("tecnicas_evaluacion", "")
    context["actividades_evaluacion_inicial"] = config.get("actividades_evaluacion_inicial", "")
    context["medidas_evaluacion_inicial"] = config.get("medidas_evaluacion_inicial", "")
    context["num_evaluaciones_parciales"] = config.get("num_evaluaciones_parciales", "tres evaluaciones parciales, una al finalizar cada trimestre")
    # Variables de evaluacion adicionales
    context["medio_evaluacion"] = config.get("medio_evaluacion",
        ", ".join(inst_list) if isinstance(inst_list, list) else "")
    context["tipo_actividad"] = config.get("tipo_actividad",
        ", ".join(dict.fromkeys(a.get("Tipo", "") for a in data.get("df_act", []) if a.get("Tipo"))) if data.get("df_act") else "")
    context["actividad_evaluacion"] = config.get("actividad_evaluacion",
        config.get("D2_actividades_ea", ""))
    context["actividad_temporizacion"] = config.get("actividad_temporizacion",
        "tres evaluaciones parciales, una al finalizar cada trimestre")

    # --- Calificacion ---
    context["ponderacion_ra"] = config.get("ponderacion_ra", "")
    context["calificacion_minima"] = config.get("calificacion_minima", "5")
    context["texto_criterios_calificacion"] = _enlazar("los criterios siguientes.", config.get("texto_criterios_calificacion")) or DEFAULT_TEXTO_CRITERIOS_CALIFICACION

    # --- Recuperacion ---
    context["momentos_recuperacion"] = config.get("momentos_recuperacion", "")
    context["actividades_recuperacion"] = config.get("actividades_recuperacion", "")
    context["instrumentos_recuperacion"] = config.get("instrumentos_recuperacion", "")
    context["ambito_recuperacion"] = config.get("ambito_recuperacion") or config.get("E5_recuperacion") or _marca(
        "resultados de aprendizaje | unidades | semanas")

    # --- Plan de recuperacion de pendientes ---
    context["fecha_inicio_plan_recuperacion"] = config.get("fecha_inicio_plan_recuperacion", "")
    context["fecha_fin_plan_recuperacion"] = config.get("fecha_fin_plan_recuperacion", "")
    context["fases_plan_recuperacion"] = config.get("fases_plan_recuperacion", "")
    context["actividades_eval_inicial_recuperacion"] = config.get("actividades_eval_inicial_recuperacion", "")
    context["actividades_plan_recuperacion"] = config.get("actividades_plan_recuperacion", "")
    context["desarrollo_plan_recuperacion"] = config.get("desarrollo_plan_recuperacion", "")
    context["recursos_plan_recuperacion"] = config.get("recursos_plan_recuperacion", "")
    context["entrega_actividades"] = config.get("entrega_actividades",
        "Plataforma digital del centro")
    context["evaluacion_formativa_sumativa"] = config.get("evaluacion_formativa_sumativa", "")
    context["resolucion_dudas"] = config.get("resolucion_dudas",
        "Tutorias presenciales y telemáticas")
    context["estado_desarrollo_plan"] = config.get("estado_desarrollo_plan", "")
    context["comunicacion_inicial_plan"] = config.get("comunicacion_inicial_plan",
        config.get("formato_comunicacion_inicial", "Presentacion del plan al inicio del curso"))
    context["comunicacion_desarrollo_plan"] = config.get("comunicacion_desarrollo_plan",
        config.get("formato_comunicacion_desarrollo", "Seguimiento trimestral"))
    context["comunicacion_final_plan"] = config.get("comunicacion_final_plan",
        "Comunicacion final de resultados al cierre del curso")
    context["medio_entrega"] = config.get("medio_entrega",
        "Plataforma digital del centro")

    # --- Inclusion ---
    inc_list = data.get("medidas_inclusion", [])
    if isinstance(inc_list, list):
        context["medidas_inclusion"] = ". ".join(INCLUSION_LABELS.get(i, i) for i in inc_list)
    else:
        context["medidas_inclusion"] = str(inc_list)
    context["texto_inclusion_libre"] = data.get("texto_inclusion_libre", "")

    # --- Actividades complementarias y extraescolares (df_ace, Contexto -> Entorno) ---
    # Cada fila de df_ace: Tipo, Actividad, RA_Vinculados, Trimestre, Entidad, Evaluacion.
    act_list = [
        {
            "titulo": r.get("Actividad", ""),
            "tipo": (r.get("Tipo") or "Complementaria").lower(),
            "ra": r.get("RA_Vinculados", ""),
            "temporizacion": r.get("Trimestre", ""),
            "entidad": r.get("Entidad", ""),
            "descripcion": r.get("Actividad", ""),
            "evaluacion": r.get("Evaluacion", ""),
        }
        for r in (data.get("df_ace") or []) if isinstance(r, dict) and r.get("Actividad")
    ]
    for n in (1, 2):
        act = act_list[n - 1] if len(act_list) >= n else {}
        context[f"actividad{n}_titulo"] = act.get("titulo", "")
        context[f"actividad{n}_tipo"] = act.get("tipo", "")
        context[f"actividad{n}_ra"] = act.get("ra", "")
        context[f"actividad{n}_temporizacion"] = act.get("temporizacion", "")
        context[f"actividad{n}_entidad"] = act.get("entidad", "")
        context[f"actividad{n}_descripcion"] = act.get("descripcion", "")
        context[f"actividad{n}_evaluacion"] = act.get("evaluacion", "")

    # --- Plan de contingencia ---
    cont_list = data.get("medidas_contingencia", [])
    if isinstance(cont_list, list):
        context["medidas_contingencia"] = ". ".join(cont_list)
    else:
        context["medidas_contingencia"] = str(cont_list)
    context["texto_contingencia_libre"] = data.get("texto_contingencia_libre", "")
    context["actuaciones_contingencia"] = config.get("actuaciones_contingencia",
        config.get("J3_contingencia", data.get("texto_contingencia_libre", "")))

    # --- Aprendizaje colaborativo ---
    context["texto_aprendizaje_colaborativo"] = config.get("texto_aprendizaje_colaborativo", "")

    # --- Evaluacion informacion al alumnado ---
    context["texto_info_evaluacion"] = config.get("texto_info_evaluacion", "")

    # --- Comunicacion con familias ---
    context["formato_comunicacion"] = config.get("formato_comunicacion",
        "Correo electronico institucional, plataforma digital del centro")
    context["formato_comunicacion_inicial"] = config.get("formato_comunicacion_inicial",
        "Presentacion del plan de evaluacion al inicio del curso")
    context["formato_comunicacion_desarrollo"] = config.get("formato_comunicacion_desarrollo",
        "Comunicacion trimestral de resultados y seguimiento continuo")

    # --- Campo libre (para campos no mapeados) ---
    context["campo_libre"] = config.get("campo_libre", "")

    # --- Elementos transversales ---
    et_list = data.get("elementos_transversales", [])
    if isinstance(et_list, list):
        context["elementos_transversales"] = ". ".join(et_list)
    else:
        context["elementos_transversales"] = str(et_list)

    # --- Evaluacion de la programacion y propuestas de mejora (EQAVET/PDCA) ---
    # Item 37: moduleData.eqavet_evaluacion (rellenado en Inicio > Mejora, por
    # EqavetTab.tsx y PropuestasTab.tsx) no llegaba nunca a la plantilla porque
    # esta no tenia seccion para ello -- añadida como nueva seccion final tras
    # "Publicidad de la programacion didactica" en modelo_pd_jeg_tpl_final.docx.
    eqavet = data.get("eqavet_evaluacion") or {}
    for ind_id in ("ind1", "ind2", "ind3", "ind4", "ind5", "ind6", "ind7", "ind8"):
        context[f"eqavet_{ind_id}"] = str(eqavet.get(ind_id, ""))
    for categoria in ("planificacion", "desarrollo", "resultados"):
        context[f"eqavet_puntos_fuertes_{categoria}"] = eqavet.get(f"puntos_fuertes_{categoria}", "")
        context[f"eqavet_areas_mejora_{categoria}"] = eqavet.get(f"areas_mejora_{categoria}", "")

    return context


def _rellenar_fichas_proyectos_retos(doc, proyectos: list, modulo: str):
    """Rellena la ficha «Tipo / Título / Descripción…» del apartado «Aprendizaje colaborativo basado en proyectos y/o retos»
    con los proyectos y retos de Currículo › Proyectos y retos: una ficha por proyecto (se copia la tabla de la plantilla).
    Si no hay ninguno, la ficha se deja en blanco para completar a mano."""
    import copy
    if not proyectos:
        return
    modelo = None
    for t in doc.tables:
        if len(t.rows) > 3 and [r.cells[0].text.strip() for r in t.rows[:3]] == ["Tipo", "Título", "Módulos profesionales implicados"]:
            modelo = t
            break
    if modelo is None:
        return
    from docx.table import Table

    def poner(tabla, etiqueta, valor):
        for fila in tabla.rows:
            if fila.cells[0].text.strip() == etiqueta:
                celda = fila.cells[1]
                celda.text = valor
                return

    copias = [modelo] + [Table(copy.deepcopy(modelo._tbl), modelo._parent) for _ in proyectos[1:]]
    for k, (tabla, pr) in enumerate(zip(copias, proyectos)):
        if k > 0:
            copias[k - 1]._tbl.addnext(tabla._tbl)
            # un párrafo en blanco entre fichas para que no se fundan en una sola tabla
            sep = copy.deepcopy(doc.paragraphs[0]._p)
            for hijo in list(sep):
                if not hijo.tag.endswith("}pPr"):
                    sep.remove(hijo)
            copias[k - 1]._tbl.addnext(sep)
        descripcion = " ".join(x for x in (pr["reto"] and f"Reto: {pr['reto']}.", pr["descripcion"], pr["instrumento"] and f"Instrumento de evaluación: {pr['instrumento']}.") if x)
        poner(tabla, "Tipo", pr["tipo"])
        poner(tabla, "Título", pr["titulo"])
        poner(tabla, "Módulos profesionales implicados", modulo)
        poner(tabla, "Descripción", descripcion)
        poner(tabla, "Resultados de aprendizaje y criterios de evaluación", pr["ra"])


def _rellenar_tabla_organizacion_ud(doc, tabla_data: dict):
    """
    Ajusta a mano la tabla "N | Título | RA | CE | C | CPE | OG | Duración
    (horas) | Temporización" (sección "Organización y distribución temporal")
    para que tenga tantas filas como unidades didácticas tenga el módulo real,
    en vez del maximo fijo de 10 filas que trae la plantilla -- mismo motivo
    que _insertar_tabla_secuenciacion en PD=. Se localiza por su cabecera (no
    por posición: la plantilla tiene otras 11 tablas) y se conserva la fila 0
    (cabecera), sustituyendo por completo las filas de datos.
    """
    from docx.shared import Pt

    target = None
    for t in doc.tables:
        header = [c.text.strip() for c in t.rows[0].cells]
        if header[:2] == ["N", "Título"]:
            target = t
            break
    if target is None:
        return

    for row in list(target.rows[1:]):
        row._tr.getparent().remove(row._tr)

    for fila in tabla_data["filas"]:
        row_cells = target.add_row().cells
        row_cells[0].text = fila["num"]
        row_cells[1].text = fila["titulo"]
        row_cells[2].text = fila["ra_cubiertos"]
        row_cells[3].text = fila["ce"]
        row_cells[4].text = fila["bloque"]
        row_cells[6].text = fila["og"]
        row_cells[7].text = fila["horas"]
        row_cells[8].text = fila["temporizacion"]
        for cell in row_cells:
            for p in cell.paragraphs:
                for r in p.runs:
                    r.font.name = 'Arial'
                    r.font.size = Pt(9)


def _rellenar_tabla_relacion_curricular(doc, filas_data: list):
    """
    Igual que _rellenar_tabla_organizacion_ud pero para la tabla "RA | CE | C
    | CPE | OG" de la sección "Relación entre los elementos curriculares":
    misma columna (5) siempre, solo cambia el número de filas (una por RA
    real, no las 10 fijas de la plantilla). CPE/OG quedan en blanco.
    """
    from docx.shared import Pt

    target = None
    for t in doc.tables:
        header = [c.text.strip() for c in t.rows[0].cells]
        if header == ["RA", "CE", "C", "CPE", "OG"]:
            target = t
            break
    if target is None:
        return

    for row in list(target.rows[1:]):
        row._tr.getparent().remove(row._tr)

    for fila in filas_data:
        row_cells = target.add_row().cells
        row_cells[0].text = fila["ra"]
        row_cells[1].text = fila["ce"]
        row_cells[2].text = fila["c"]
        for cell in row_cells:
            for p in cell.paragraphs:
                for r in p.runs:
                    r.font.name = 'Arial'
                    r.font.size = Pt(9)


def _reconstruir_tabla_ponderacion_ce(doc, ra_list: list):
    """
    Reconstruye por completo la tabla "Ponderación de los resultados de
    aprendizaje y de los criterios de evaluación" (fila 0: "RA 1"/"RA 1"...
    fila 2: "CE"/"%" por cada RA, filas siguientes: letra de CE + peso_ce) --
    a diferencia de las otras dos tablas de esta sección, aquí también varía
    el número de COLUMNAS (un par CE/% por cada RA real, no las 10 fijas de
    la plantilla), así que no basta con añadir/quitar filas: se construye una
    tabla nueva desde cero y se sustituye la vieja en el mismo sitio del
    documento (mismo patrón que _insertar_tabla_secuenciacion en PD=).
    """
    from docx.shared import Pt, RGBColor
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from helpers_pd_tablas import aplicar_bordes_rejilla

    old = None
    for t in doc.tables:
        c0 = t.rows[0].cells[0].text.strip() if t.rows and t.rows[0].cells else ""
        c2 = t.rows[2].cells[0].text.strip() if len(t.rows) > 2 and t.rows[2].cells else ""
        if c0.startswith("RA ") and c2 == "CE":
            old = t
            break
    if old is None:
        return

    n_ra = len(ra_list)
    if n_ra == 0:
        old._tbl.getparent().remove(old._tbl)
        return
    max_ce = max((len(ra["ces"]) for ra in ra_list), default=0)
    n_cols = n_ra * 2
    n_rows = 3 + max_ce  # fila RA + fila en blanco (igual que la plantilla original) + cabecera CE/% + filas de CE

    new_table = doc.add_table(rows=n_rows, cols=n_cols)
    aplicar_bordes_rejilla(new_table)

    def _fmt(cell, text, bold=False):
        cell.text = str(text)
        for p in cell.paragraphs:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for r in p.runs:
                r.bold = bold
                r.font.name = 'Arial'
                r.font.size = Pt(8)
                r.font.color.rgb = RGBColor(0, 0, 0)

    for j, ra in enumerate(ra_list):
        col0, col1 = 2 * j, 2 * j + 1
        _fmt(new_table.rows[0].cells[col0], ra["id"], bold=True)
        _fmt(new_table.rows[0].cells[col1], ra["id"], bold=True)
        # Fila 1 (en blanco en la plantilla original) se aprovecha para el
        # peso total del RA, único dato real disponible en ese nivel.
        _fmt(new_table.rows[1].cells[col1], f"{int(ra['peso_ra'])}%" if ra.get("peso_ra") else "", bold=True)
        _fmt(new_table.rows[2].cells[col0], "CE", bold=True)
        _fmt(new_table.rows[2].cells[col1], "%", bold=True)
        for i, ce in enumerate(ra["ces"]):
            _fmt(new_table.rows[3 + i].cells[col0], ce["letra"])
            _fmt(new_table.rows[3 + i].cells[col1], ce["pct"])
        for i in range(len(ra["ces"]), max_ce):
            _fmt(new_table.rows[3 + i].cells[col0], "")
            _fmt(new_table.rows[3 + i].cells[col1], "")

    old._tbl.addprevious(new_table._tbl)
    old._tbl.getparent().remove(old._tbl)


# ── Lo que ha escrito el docente, en su apartado ────────────────────────────
# La plantilla (de Javier Edo, CC BY-NC-SA) trae en muchos apartados listas de opciones «[[ … ]]» para elegir a mano, y no tenía
# sitio para los textos de Metodologías, Procedimientos y Contingencia: se perdían. Aquí cada texto va bajo su título y quita las
# opciones de ese apartado. Si el docente no ha escrito nada, el apartado se queda como lo trae la plantilla.

MODELO_RECUPERACION_LABELS = {
    "R1": "recuperación tras la 1ª evaluación", "R2": "recuperación tras la 2ª evaluación",
    "R3": "recuperación tras la 3ª evaluación", "RF": "recuperación final, tras impartir todas las unidades",
    "EvFE": "segunda evaluación final",
}


# Grupos de «Infraestructura y recursos educativos» de la plantilla, con los recursos de Metodologías › Recursos y espacios
GRUPOS_RECURSOS = {
    "Espacios:": ("REC-AULA", "REC-TALLER", "REC-LAB", "REC-INFO", "REC-ALMACEN", "REC-EXTERIOR", "REC-MOBILIARIO"),
    "Equipamiento técnico y específico:": ("REC-HERR-MANUALES", "REC-HERR-ELECTRICAS", "REC-INSTR-MEDIDA", "REC-MAQUINARIA", "REC-CONSUMIBLES",
                                           "REC-MAQUETAS", "REC-EPI", "REC-EPC", "REC-SENALIZACION", "REC-BOTIQUIN"),
    "Recursos tecnológicos:": ("REC-PIZARRA", "REC-PDI", "REC-ORDENADORES", "REC-TABLETS"),
    "Software, herramientas digitales y plataformas virtuales:": ("REC-SOFT-OFIMATICA", "REC-SOFT-ESPECIFICO", "REC-EVA", "REC-CLASSROOM", "REC-TEAMS",
                                                                 "REC-FORMS", "REC-CAD", "REC-SIMULADOR", "REC-GESTION-TALLER", "REC-REPOSITORIO",
                                                                 "REC-EMAIL", "REC-APP-COMUNICACION"),
    "Material didáctico y documental:": ("REC-MANUALES", "REC-NORMATIVA", "REC-FICHAS-TECNICAS", "REC-APUNTES", "REC-VIDEOTECA"),
    "Espacios complementarios:": (),
}


def _agrupar_recursos(doc, data: dict):
    """Con recursos marcados, cada uno va en su grupo; un grupo sin nada marcado se quita, en vez de poner un texto genérico."""
    marcados = data.get("recursos_espacios") or []
    config = data.get("config_contexto") or {}
    if not marcados:
        return
    conocidos = {r for g in GRUPOS_RECURSOS.values() for r in g}
    propios = {"Equipamiento técnico y específico:": "equipamiento_tecnico", "Recursos tecnológicos:": "recursos_tecnologicos",
               "Software, herramientas digitales y plataformas virtuales:": "software_herramientas",
               "Material didáctico y documental:": "material_didactico", "Espacios complementarios:": "espacios_complementarios"}
    cab = next((e for e in doc.element.body.iterchildren() if _titulo(e, doc) == "Infraestructura y recursos educativos"), None)
    if cab is None:
        return
    from docx.text.paragraph import Paragraph
    cuerpo = [e for e in _cuerpo(cab, doc) if e.tag.endswith("}p")]
    libres = [r for r in marcados if r not in conocidos]
    for i, e in enumerate(cuerpo[:-1]):
        rotulo = Paragraph(e, doc).text.strip()
        if rotulo not in GRUPOS_RECURSOS or config.get(propios.get(rotulo, "")):
            continue
        nombres = resolve_recursos([r for r in marcados if r in GRUPOS_RECURSOS[rotulo]])
        if rotulo.startswith("Software"):
            nombres += [r for r in libres if "software" in r.lower()]
        elif rotulo.startswith("Equipamiento"):
            nombres += [r for r in libres if "software" not in r.lower()]
        if nombres:
            Paragraph(cuerpo[i + 1], doc).text = "; ".join(nombres) + "."
        else:
            for x in (e, cuerpo[i + 1]):
                x.getparent().remove(x)


def _quitar_frases_sin_acabar(doc):
    """Frases de la plantilla que anuncian una lista que cfp no tiene: se quitan, en lugar de dejarlas a medias."""
    pars = list(doc.paragraphs)
    for p, sig in zip(pars, pars[1:] + [None]):
        x = p.text.strip()
        if re.search(r"(con las siguientes estrategias metodológicas|se derivan las siguientes implicaciones para la programación):$", x):
            if sig is not None and not sig.text.strip():
                sig._p.getparent().remove(sig._p)
                p._p.getparent().remove(p._p)
        elif x.startswith("La calificación final") and x.endswith("aplicando los siguientes criterios de calificación:"):
            if sig is not None and not sig.text.strip():
                sig.text = _marca("los mismos que en la primera evaluación final, del apartado 4.7 | otros")
        elif x.startswith("En el curso  la carga"):
            p.text = p.text.replace("En el curso  la", "En el curso, la")


def _del_titulo(texto: str, oficiales: list, que: str, marcados: set, config: dict) -> list:
    """Objetivos o competencias. Manda lo que ha escrito el docente: si solo cita letras, se añade su enunciado oficial.
    Sin texto, los marcados en Currículo › Contribución OG <- RA; y si tampoco hay, todos los del título, para dejar los del módulo."""
    enunciados = lambda lista: [f"{o['id']}) {str(o.get('desc') or '').strip()}" for o in lista]  # noqa: E731
    oficiales = [o for o in oficiales or [] if o.get("id") and o.get("desc")]
    citados = enunciados_citados(texto, oficiales)
    if texto:
        return [texto] + ([f"Enunciado de {'los objetivos citados' if que == 'objetivos' else 'las competencias citadas'}, según el título:"] + enunciados(citados) if citados else [])
    elemento = "proyecto" if config.get("es_proyecto") else "módulo profesional"
    elegidos = [o for o in oficiales if o["id"] in marcados]
    if elegidos:
        return [f"De los objetivos generales (OG) del título, la formación de este {elemento} contribuye a alcanzar los siguientes:"] + enunciados(elegidos)
    if not oficiales:
        return []
    return [f"{'Objetivos generales' if que == 'objetivos' else 'Competencias'} del título. "
            + _marca(f"deja solo {'los objetivos' if que == 'objetivos' else 'las competencias'} a {'los' if que == 'objetivos' else 'las'} que contribuye este {elemento}")
            ] + enunciados(oficiales)


def _textos_docente(data: dict) -> list:
    """[(título del apartado, textos, modo)]. Modo «sustituye»: el texto ocupa el apartado; «antes»: se añade al principio."""
    c = data.get("config_contexto") or {}
    t = lambda k: str(data.get(k) or c.get(k) or "").strip(" \r\n")  # noqa: E731
    con = lambda rotulo, texto: f"{rotulo}: {texto}" if texto else ""  # noqa: E731
    nombres = lambda claves, etiquetas: ", ".join(etiquetas.get(x, x) for x in claves or [])  # noqa: E731

    recursos = resolve_recursos(data.get("recursos_espacios") or [])
    metodologias = nombres(data.get("metodologias_seleccionadas"), METODOLOGIAS_LABELS)
    medidas = nombres(data.get("medidas_inclusion"), INCLUSION_LABELS)
    modelo = nombres(c.get("modelo_recuperacion"), MODELO_RECUPERACION_LABELS)
    complementarias = []
    for r in data.get("df_ace") or []:
        if isinstance(r, dict) and (r.get("Actividad") or "").strip():
            partes = [f"{r.get('Tipo') or 'Complementaria'}: {r['Actividad'].strip()}"]
            partes += [f"{rot}: {r[k]}" for k, rot in (("RA_Vinculados", "RA vinculados"), ("Trimestre", "trimestre"),
                                                      ("Entidad", "entidad"), ("Evaluacion", "incidencia en la evaluación")) if r.get(k)]
            complementarias.append("; ".join(partes) + ".")
    escenarios = [
        "; ".join(x for x in (con("Situación", str(r.get("Organizacion") or "").strip().rstrip(".")),
                              con("actividades", str(r.get("Actividades") or "").strip().rstrip(".")),
                              con("seguimiento", str(r.get("Seguimiento") or "").strip().rstrip("."))) if x) + "."
        for r in data.get("df_contingencia") or [] if isinstance(r, dict) and (r.get("Organizacion") or r.get("Actividades"))
        and "alumnado" not in str(r.get("Escenario", "")).lower()
    ]
    curriculo = data.get("curriculo_data") or {}
    og_marcados = {letra_objetivo(i, data) for i, ras in ((data.get("info_modulo") or {}).get("ra_og_mapping") or {}).items() if ras}
    estandares = lineas_estandares(curriculo.get("competencias"))
    if estandares:
        estandares.insert(0, "Estándares de competencias profesionales asociados a este módulo profesional:")
    inclusion = [t("F1_diversidad"), t("textos_pd_inclusion"), t("texto_inclusion_libre"), t("elenco_situaciones"), t("circunstancias_ocultas")]
    return [
        ("Introducción", [t("texto_introduccion")], "antes"),
        ("Características del alumnado", [t("textos_pd_caracteristicas_alumnado")], "sustituye"),
        ("Infraestructura y recursos educativos", [t("infraestructura")], "antes"),
        ("Competencias profesionales y para la empleabilidad (CPE)", _del_titulo(t("cpe"), curriculo.get("cpps"), "competencias", set(), c), "sustituye"),
        ("Objetivos generales (OG)", _del_titulo(t("og"), curriculo.get("og"), "objetivos", og_marcados, c), "sustituye"),
        ("Estándares de competencias profesionales (ECP)", [t("ecp")] if t("ecp") else estandares, "sustituye"),
        ("Principios metodológicos", [t("principios_metodologicos")], "sustituye"),
        ("Estrategias metodológicas", [t("estrategias_metodologicas"), con("Metodologías activas empleadas en el módulo", metodologias),
                                       t("texto_metodologia_libre"), con("Elementos transversales", t("I1_transversales")),
                                       con("Coordinación con otros módulos", t("textos_pd_metodologia_labor_coordinada")),
                                       con("Proyectos o itinerarios bilingües", t("texto_medidas_bilingue"))], "sustituye"),
        ("Materiales y recursos didácticos", (["En el desarrollo del módulo se utilizarán los siguientes recursos:"] + [f"– {r}" for r in recursos]
                                              + ([con("Bibliografía", t("textos_pd_bibliografia"))])) if recursos else [], "sustituye"),
        ("Plan de aplicación de los desdobles", [t("plan_desdobles")], "sustituye"),
        ("Aprendizaje colaborativo basado en proyectos y/o retos", [t("aprendizaje_colaborativo")], "antes"),
        ("Evaluación inicial", [t("texto_evaluacion_inicial")], "sustituye"),
        ("Información al alumnado o, en su caso, a las familias del procedimiento de evaluación y calificación",
         [t("textos_pd_eval_informacion")], "sustituye"),
        ("Pérdida del derecho a la evaluación continua", [t("textos_pd_eval_perdida_continua")], "sustituye"),
        ("Procedimiento de recuperación", [t("textos_pd_eval_recuperacion"), con("Modelo de recuperación", modelo) if t("texto_modelo_recuperacion") or t("textos_pd_eval_recuperacion") else "",
                                           t("texto_modelo_recuperacion")], "sustituye"),
        ("Plan de recuperación de módulos profesionales pendientes", [t("textos_pd_eval_pendientes")], "sustituye"),
        ("Medidas de respuesta educativa para la inclusión", ([con("Medidas de inclusión aplicadas", medidas)] + inclusion) if any(inclusion) else [], "sustituye"),
        # La ficha de la plantilla solo tiene sitio para dos actividades: si hay más, van todas en lista
        ("Actividades complementarias y extraescolares", complementarias if len(complementarias) > 2 else [], "sustituye"),
        ("Plan de contingencia", [t("texto_contingencia_libre")], "antes"),
        ("Ausencia prolongada del profesorado titular", [t("textos_pd_contingencia_profesor") or t("contingencia_profesor")] + escenarios, "sustituye"),
        ("Ausencia prolongada del alumnado por causas justificadas", [t("textos_pd_contingencia_alumnado") or t("contingencia_alumnado")], "sustituye"),
        ("Interrupción generalizada", [t("contingencia_general")], "sustituye"),
        ("Evaluación de la programación y propuestas de mejora", [t("textos_pd_seguimiento_programacion")], "antes"),
    ]


def _titulo(e, doc):
    """Texto del título si el elemento es un encabezado; si no, None."""
    from docx.text.paragraph import Paragraph
    if not e.tag.endswith("}p"):
        return None
    p = Paragraph(e, doc)
    return p.text.strip() if p.style is not None and p.style.name.startswith("Heading") else None


def _cuerpo(cab, doc):
    """Elementos entre un encabezado y el siguiente, sin tocar los saltos de sección."""
    r, e = [], cab.getnext()
    while e is not None and _titulo(e, doc) is None and e.tag.endswith(("}p", "}tbl")):
        if not e.xpath("./w:pPr/w:sectPr"):
            r.append(e)
        e = e.getnext()
    return r


def _escribir_convivencia(doc, data: dict):
    """Convivencia, igualdad e inclusión: la plantilla no trae apartado. Va al final de las medidas de inclusión, y solo si hay texto."""
    lineas = lineas_de(data.get("textos_pd_convivencia"))
    cab = next((e for e in doc.element.body.iterchildren() if _titulo(e, doc) == "Medidas de respuesta educativa para la inclusión"), None)
    if not lineas or cab is None:
        return
    ultimo = (_cuerpo(cab, doc) or [cab])[-1]
    nuevos = [doc.add_heading("Convivencia, igualdad e inclusión", level=2)._p]
    for bloque in lineas_y_tablas(lineas):
        if isinstance(bloque, str):
            nuevos.append(doc.add_paragraph(bloque, style="Normal")._p)
        else:
            nuevos += [tabla_de_texto(doc, bloque)._tbl, doc.add_paragraph("", style="Normal")._p]
    for e in nuevos:
        ultimo.addnext(e)
        ultimo = e


def _escribir_textos_docente(doc, data: dict):
    import copy
    from docx.text.paragraph import Paragraph
    cabs = [(e, _titulo(e, doc)) for e in doc.element.body.iterchildren()]
    cabs = [(e, x) for e, x in cabs if x]
    for titulo, textos, modo in _textos_docente(data):
        lineas = [ln for x in textos if x for ln in lineas_de(x)]
        cab = next((e for e, x in cabs if x == titulo or (titulo == "Interrupción generalizada" and x.startswith(titulo))), None)
        if not lineas or cab is None:
            continue
        if modo == "sustituye":
            for e in _cuerpo(cab, doc):
                e.getparent().remove(e)
        for bloque in reversed(lineas_y_tablas(lineas)):
            if isinstance(bloque, str):
                cab.addnext(doc.add_paragraph(bloque, style="Normal")._p)
            else:
                cab.addnext(doc.add_paragraph("", style="Normal")._p)
                cab.addnext(tabla_de_texto(doc, bloque)._tbl)

    # Unidades en paralelo o transversales: son opciones para quien no las imparte en orden
    if (data.get("config_contexto") or {}).get("organizacion_secuencial", "secuencial") == "secuencial":
        for p in list(doc.paragraphs):
            if re.match(r"\[\[ Las? unidad(es)? .*(se desarrollan? )", p.text):
                p._p.getparent().remove(p._p)

    # Instrumentos marcados en Instrumentos > Evaluación, en lugar de la lista de ejemplo
    marcados = [INSTRUMENTOS_LABELS.get(i, i) for i in data.get("instrumentos_seleccionados") or []]
    cab = next((e for e, x in cabs if x == "Actividades, técnicas e instrumentos"), None)
    if marcados and cab is not None:
        cuerpo = _cuerpo(cab, doc)
        k = next((i for i, e in enumerate(cuerpo) if "los siguientes instrumentos:" in "".join(e.itertext())), None)
        if k is not None:
            modelo = next((e for e in cuerpo[k + 1:] if "[[" not in "".join(e.itertext())), None)
            for x in reversed(marcados):
                if modelo is None:
                    nuevo = doc.add_paragraph(f"– {x}", style="Normal")._p
                else:
                    nuevo = copy.deepcopy(modelo)
                    p = Paragraph(nuevo, doc)
                    p.text = f"{x}."
                cuerpo[k].addnext(nuevo)
            for e in cuerpo[k + 1:]:
                e.getparent().remove(e)

    _elegir_opcion_feoe(doc, data)

    # Un párrafo justificado con saltos de línea dentro sale con las palabras separadas: esos van a la izquierda
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    for p in doc.paragraphs:
        if p._p.xpath("./w:r/w:br[not(@w:type)]"):
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    # El índice viene hecho en la plantilla: que Word lo rehaga al abrir, con los apartados y páginas de verdad
    ajustes = doc.settings.element
    if not ajustes.xpath("./w:updateFields"):
        campo = OxmlElement("w:updateFields")
        campo.set(qn("w:val"), "true")
        ajustes.insert_element_before(campo, "w:hdrShapeDefaults", "w:footnotePr", "w:endnotePr", "w:compat", "w:docVars", "w:rsids", "m:mathPr",
                                      "w:themeFontLang", "w:clrSchemeMapping", "w:shapeDefaults", "w:decimalSymbol", "w:listSeparator")


def _escribir_pesos(doc, data: dict, filas: list):
    """Al final de «Ponderación…»: el peso de cada unidad en cada RA y el de cada instrumento por evaluación. PD= ya los daba; PD+, no."""
    cabs = [e for e in doc.element.body.iterchildren() if _titulo(e, doc)]
    cab = next((e for e in cabs if _titulo(e, doc).startswith("Ponderación de los resultados de aprendizaje")), None)
    if cab is None:
        return
    ultimo = (_cuerpo(cab, doc) or [cab])[-1]

    def despues(elemento):
        nonlocal ultimo
        ultimo.addnext(elemento)
        ultimo = elemento

    ccaa = (data.get("info_modulo") or {}).get("ccaa")
    if any(f["pesos"] for f in filas):
        despues(doc.add_paragraph(con_nombre_unidad("Peso de cada unidad didáctica en los resultados de aprendizaje, sobre el total del módulo:", ccaa), style="Normal")._p)
        for f in filas:
            if f["pesos"]:
                despues(doc.add_paragraph(f"– UD {f['num']}. {f['titulo']}: {f['pesos']}.", style="Normal")._p)
    info = data.get("info_modulo") or {}
    instrumentos = [
        {"nombre": r.get("nombre", ""), **{k: f"{str(r.get(k) or 0).replace('.', ',')}%" for k in ("pct_1t", "pct_2t", "pct_3t")}}
        for r in data.get("instrumentos_pct_trimestre") or [] if any(r.get(k) for k in ("pct_1t", "pct_2t", "pct_3t"))
    ]
    if instrumentos:
        despues(doc.add_paragraph("Peso de cada instrumento en cada evaluación y, entre paréntesis, el de cada evaluación en la nota final:", style="Normal")._p)
        hueco = doc.add_paragraph("", style="Normal")
        despues(hueco._p)
        ultimo = ultimo.getprevious()
        tabla = insertar_tabla_instrumentos(doc, hueco, instrumentos, info.get("pond_1t") or 0, info.get("pond_2t") or 0, info.get("pond_3t") or 0)
        ultimo = tabla._tbl
        despues(doc.add_paragraph("", style="Normal")._p)


def _elegir_opcion_feoe(doc, data: dict):
    """La plantilla trae dos opciones de FEOE y pide borrar la que no proceda. Se elige si el docente ya lo ha dejado claro."""
    con_ra = bool(resolve_feoe_dual(data)["ra_ids_dual"])
    explicacion = str(data.get("textos_pd_feoe_organizacion") or "").strip()
    if not con_ra and not explicacion:
        return
    cabs = [e for e in doc.element.body.iterchildren() if _titulo(e, doc)]
    inicios = [e for e in cabs if _titulo(e, doc) == "Modalidad de la FEOE"]
    padre = next((e for e in cabs if (_titulo(e, doc) or "").startswith("Formación en empresa u organismo equiparado")), None)
    if len(inicios) != 2 or padre is None:
        return
    for e in _cuerpo(padre, doc):  # «Este texto es explicativo y debe eliminarse»
        e.getparent().remove(e)
    fin = next((e for e in cabs[cabs.index(inicios[1]):] if _titulo(e, doc) == "Metodología didáctica"), None)
    desde, hasta = (inicios[1], fin) if con_ra else (inicios[0], inicios[1])
    e = desde
    while e is not None and e is not hasta:
        sig = e.getnext()
        if e.tag.endswith(("}p", "}tbl")) and not e.xpath("./w:pPr/w:sectPr"):
            e.getparent().remove(e)
        e = sig
    if not con_ra:
        # Sin resultados de aprendizaje en la empresa, no hay evaluación compartida que explicar
        ev = next((x for x in doc.element.body.iterchildren() if (_titulo(x, doc) or "").startswith("Evaluación de la fase de formación en empresa")), None)
        if ev is not None:
            for x in _cuerpo(ev, doc):
                x.getparent().remove(x)
            ev.addnext(doc.add_paragraph("Este módulo no desarrolla resultados de aprendizaje en la FEOE, así que no hay evaluación compartida con la empresa.",
                                         style="Normal")._p)
        cab = next((x for x in doc.element.body.iterchildren() if _titulo(x, doc) == "Resultados de aprendizaje desarrollados en la FEOE"), None)
        if cab is not None:
            for ln in reversed([x.strip() for x in explicacion.split("\n") if x.strip()]):
                cab.addnext(doc.add_paragraph(ln, style="Normal")._p)


def generate(data: dict, out_docx: str, out_pdf: str = None):
    """
    Genera la PD+ (Detallada/JEG) usando la plantilla DOCX Jinja2.
    """
    if not os.path.exists(TEMPLATE_PATH):
        raise FileNotFoundError(
            f"No se encontro la plantilla en: {TEMPLATE_PATH}. "
            f"Ejecuta 'python scripts/preparar_plantilla_pd_detallada.py' para generarla."
        )

    tpl = DocxTemplate(TEMPLATE_PATH)
    adaptar_plantilla_unidades(tpl.get_docx(), (data.get("info_modulo") or {}).get("ccaa"))
    context = _build_context(data)
    # autoescape=True: docxtpl renderiza el propio XML del docx como plantilla
    # Jinja2 -- sin esto, un '<' o '&' suelto en texto libre del profesor
    # (desc_ra, textos narrativos...) se inserta tal cual en el XML y puede
    # dejar el documento mal formado (Word pide "reparar" el archivo al
    # abrirlo, o se pierde contenido en silencio). Con autoescape, Jinja2
    # escapa esos caracteres antes de insertarlos, sin tocar el dato guardado.
    tpl.render(context, autoescape=True)

    doc = tpl.docx
    _rellenar_fichas_proyectos_retos(doc, context["proyectos_retos"], context.get("modulo", ""))
    _rellenar_tabla_organizacion_ud(doc, context["tabla_organizacion_ud"])
    _rellenar_tabla_relacion_curricular(doc, context["tabla_relacion_curricular"])
    _reconstruir_tabla_ponderacion_ce(doc, context["tabla_ponderacion_ce"])
    _agrupar_recursos(doc, data)
    _quitar_frases_sin_acabar(doc)
    for p in list(doc.paragraphs):
        if p.text.strip() == "[[TABLA_INSTRUMENTOS_CE]]":
            insertar_tabla_instrumentos_ce(p, data.get("df_act"), data.get("df_ce"))
    _escribir_textos_docente(doc, data)
    _escribir_convivencia(doc, data)
    _escribir_pesos(doc, data, context["tabla_organizacion_ud"]["filas"])
    insertar_desarrollo_unidades(doc, [
        {"num": f["num"], "id": f["id"], "titulo": f["titulo"], "horas": f["horas"], "evaluacion": f["temporizacion"], "ra": f["pesos"], "ud": f["ud"]}
        for f in context["tabla_organizacion_ud"]["filas"]
    ], data.get("df_sesiones"), (data.get("info_modulo") or {}).get("ccaa"))
    insertar_anexo_rubricas(doc, data.get("df_rubricas"), data.get("df_act"))
    insertar_anexos_libres(doc, data.get("df_anexos"))

    tpl.save(out_docx)
