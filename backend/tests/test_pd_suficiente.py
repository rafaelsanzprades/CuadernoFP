"""PD= (programación suficiente): campos que exige el art. 100.2 del Decreto 91/2024 de Aragón tras el Decreto 107/2025,
y la calificación mínima por RA para compensar (art. 99.4.g), que también aplica el motor de notas."""
import copy
import io
import json
import os
import re
import zipfile

from helpers_catalogo import calcular_notas_jeg
from pdf_dispatch import generar_documento

DEMO = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "demo")


def _cargar(nombre):
    with open(os.path.join(DEMO, nombre), encoding="utf-8") as f:
        d = json.load(f)
    return d[0] if isinstance(d, list) else d


def _texto(contenido: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(contenido)) as z:
        xml = z.read("word/document.xml").decode("utf-8")
    return re.sub(r"<[^>]+>", "", xml.replace("</w:p>", "\n"))


def _generar(cambios=None, tipo="programacion_suficiente_tpl"):
    modulo = copy.deepcopy(_cargar("202526 P 0237-ICTVE.fpp"))
    curso = _cargar("202526 C 1A-GM 0237-ICTVE.fpc")
    for ruta, valor in (cambios or {}).items():
        obj = modulo
        *camino, ultimo = ruta.split(".")
        for k in camino:
            obj = obj.setdefault(k, {})
        obj[ultimo] = valor
    contenido, _, _ = generar_documento(tipo, modulo, curso, file_format="docx")
    return _texto(contenido)


def test_las_cifras_ya_no_estan_escritas_a_fuego():
    t = _generar({"info_modulo.p_ev": 20})
    assert "superior al 85%" not in t
    assert "superior al 80 %" in t


def test_calificacion_minima_por_ra_se_imprime_en_el_apartado_h():
    t = _generar({"config_redondeo": {"nota_aprobado": 5.0, "umbral_redondeo": 5.0, "max_compensables": 0, "nota_minima_ra": 4}})
    assert "Calificación mínima fijada en el Proyecto curricular: 4 sobre 10" in t
    assert "(se media a partir de un 4)" in t
    assert "[[ Indica aquí la calificación mínima" not in t


def test_sin_calificacion_minima_queda_una_marca_visible():
    t = _generar({"config_redondeo": {"nota_aprobado": 5.0, "umbral_redondeo": 5.0, "max_compensables": 0}})
    assert "[[ Indica aquí la calificación mínima" in t
    assert "se media a partir de" not in t


def test_introduccion_con_marco_normativo_y_entorno():
    t = _generar({"info_modulo.nivel": "Grado Superior", "config_contexto.entorno_geografico": "Zona industrial del Bajo Aragón.",
                  "config_contexto.entorno_socioeconomico": "Tejido de pymes del sector eléctrico."})
    assert "Marco normativo. Esta programación se ajusta a la Ley Orgánica 3/2022" in t
    assert "Decreto 107/2025" in t and "ECD/843/2024" in t and "ECD/842/2024" not in t
    assert "Entorno geográfico y sociocultural. Zona industrial del Bajo Aragón." in t
    assert "Entorno socioeconómico y productivo. Tejido de pymes del sector eléctrico." in t
    assert "ciclo formativo de grado superior" in t


def test_marco_normativo_propio_sustituye_al_de_aragon():
    t = _generar({"config_contexto.marco_normativo": "Solo estas normas de mi comunidad."})
    assert "Marco normativo. Solo estas normas de mi comunidad." in t
    assert "Decreto 107/2025" not in t.split("Marco normativo.")[1]  # la nota del índice sí lo cita: explica de dónde salen las letras


# ---- motor de notas: calificación mínima por RA para compensar
def _datos_motor():
    ras = [{"id_ra": "RA1", "peso_ra": 50}, {"id_ra": "RA2", "peso_ra": 50}, {"id_ra": "RA3", "peso_ra": 0}]
    ces = [{"id_ce": f"CE{i}", "id_ra": f"RA{i}", "peso_ce": 100} for i in (1, 2, 3)]
    inds = [{"id_indicador": f"I{i}", "id_ce": f"CE{i}", "peso": 1} for i in (1, 2, 3)]
    instr = [{"id_instrumento": "X", "peso_global": 1, "procedimiento": "ordinario"}]
    cals = [{"id_alumno": "A", "id_instrumento": "X", "id_indicador": "I1", "valor": 9},
            {"id_alumno": "A", "id_instrumento": "X", "id_indicador": "I2", "valor": 3.5}]
    return cals, inds, instr, ces, ras


def _nota(config):
    cals, inds, instr, ces, ras = _datos_motor()
    return calcular_notas_jeg("A", cals, inds, instr, ces, ras, config)["nota_final"]


def test_sin_minimo_por_ra_la_media_compensa():
    assert _nota({}) == 6.25
    assert _nota({"nota_minima_ra": None}) == 6.25


def test_un_ra_por_debajo_del_minimo_no_se_compensa():
    assert _nota({"nota_minima_ra": 4}) < 5          # RA2 = 3,5 < 4: el módulo queda suspenso
    assert _nota({"nota_minima_ra": 3}) == 6.25      # RA2 = 3,5 >= 3: se compensa con RA1


def test_dualizacion_sin_justificar_deja_una_marca_visible():
    t = _generar()
    assert "[[ Indica aquí los motivos por los que se dualizan" in t


def test_dualizacion_justificada_se_imprime():
    t = _generar({"config_contexto.texto_feoe_justificacion": "El sector exige práctica con equipos reales."})
    assert "Motivos por los que se dualizan: El sector exige práctica con equipos reales." in t
    assert "[[ Indica aquí los motivos por los que se dualizan" not in t


def test_cada_ud_lleva_sus_objetivos_generales_y_las_competencias():
    t = _generar()
    assert "UD 1. Objetivos generales: a), f)." in t
    assert "[[ Indica aquí las competencias profesionales" in t
    t = _generar({"config_contexto.cpe": "Competencia digital y trabajo en equipo."})
    assert "contribuye el módulo: Competencia digital y trabajo en equipo." in t


def test_la_infraestructura_de_contexto_llega_a_herramientas():
    t = _generar({"config_contexto.infraestructura": "Aula con 20 puestos y servidor propio."})
    assert "Aula con 20 puestos y servidor propio." in t


def test_pd_plus_cubre_los_ra_en_la_tabla_de_ud():
    modulo = _cargar("202526 P 0237-ICTVE.fpp")
    curso = _cargar("202526 C 1A-GM 0237-ICTVE.fpc")
    contenido, _, _ = generar_documento("programacion_jeg", modulo, curso, file_format="docx")
    t = _texto(contenido)
    assert re.search(r"Introducción a las ICT y normativa\nRA1\n[^\n]*(\n[^\n]*){0,4}\n22", t)  # entre medias, criterios y bloque, si los hay


# ── Datos que antes no llegaban a ningún documento: se comprueban en los tres (PD-, PD=, PD+) ──
TRES = ("programacion_minima_tpl", "programacion_suficiente_tpl", "programacion_jeg")


def test_localidad_provincia_y_comunidad_salen_en_los_tres():
    cambios = {"info_modulo.centro": "IES Prueba", "info_modulo.municipio": "ZZLocalidadZZ", "info_modulo.provincia": "ZZProvinciaZZ", "info_modulo.ccaa": "aragon"}
    pm = _generar(cambios, TRES[0])
    assert "ZZLocalidadZZ" in pm and "ZZProvinciaZZ" in pm and "Aragón" in pm
    pe = _generar(cambios, TRES[1])
    assert "Centro educativo. IES Prueba, ZZLocalidadZZ (ZZProvinciaZZ), Aragón." in pe
    pp = _generar(cambios, TRES[2])
    assert "ZZLocalidadZZ" in pp and "ZZProvinciaZZ" in pp and "Aragón" in pp


def test_regimen_dual_sale_en_pd_igual_y_pd_mas():
    pe = _generar({"dual_regimen": "intensivo"}, TRES[1])
    assert "formación profesional dual intensivo" in pe
    pp = _generar({"dual_regimen": "intensivo"}, TRES[2])
    assert "régimen intensivo" in pp
    assert "formación profesional dual" not in _generar({"dual_regimen": "ninguno"}, TRES[1])


def test_contenidos_de_las_sesiones_salen_en_c1_y_en_2_6():
    marca = "ZZContenidoSesionZZ."
    mod = copy.deepcopy(_cargar("202526 P 0237-ICTVE.fpp"))
    id_ud = mod["df_ud"][0]["id_ud"]
    sesion = next(x for x in mod["df_sesiones"] if x["id_ud"] == id_ud)
    cambio = {"df_sesiones": [dict(sesion, Contenidos=marca)] + [x for x in mod["df_sesiones"] if x is not sesion]}
    for tipo in (TRES[1], TRES[2]):
        assert "Contenidos: " + marca in _generar(cambio, tipo)


def test_proyectos_y_retos_salen_en_pd_igual_y_pd_mas():
    tarea = {"ID": "T9", "id_ud": "UD01", "Nombre_Tarea": "ZZProyectoZZ", "Reto": "ZZRetoZZ", "RA_Asociados": "RA1", "Instrumento": "Rúbrica", "desc_act": "ZZDescZZ"}
    pe = _generar({"df_tareas": [tarea]}, TRES[1])
    assert "ZZProyectoZZ: ZZRetoZZ" in pe
    pp = _generar({"df_tareas": [tarea, dict(tarea, Nombre_Tarea="ZZSegundoZZ")]}, TRES[2])
    assert "ZZProyectoZZ" in pp and "ZZSegundoZZ" in pp and "ZZRetoZZ" in pp


def test_actividades_de_evaluacion_salen_en_pd_igual_y_pd_mas():
    act = {"id_act": "A9", "tri_act": "2T", "Tipo": "Practica", "desc_act": "ZZActividadZZ", "peso_act": 33, "is_active": True}
    for tipo in (TRES[1], TRES[2]):
        t = _generar({"df_act": [act]}, tipo)
        assert re.search(r"2ª\nZZActividadZZ \(práctica\)\n33 %\n\[\[ Indica aquí los criterios que evalúa", t)
        t = _generar({"df_act": [dict(act, **{"CE1a.": True, "CE1c.": True, "CE2b.": True, "CE2a.": False})]}, tipo)
        assert re.search(r"33 %\nCE1 \(a, c\); CE2 \(b\)", t)


LETRAS = ["1 a) Introducción", "2 b) ", "3 c) ", "4 d) ", "5 e) ", "6 f) ", "7 g) ", "8 h) ", "9 i) ", "10 j) ", "11 k) ", "12 l) ", "13 m) ", "14 n) "]


def test_pd_igual_lleva_las_letras_de_la_norma_en_orden_y_sin_unidades_en_el_indice():
    from docx import Document
    modulo, curso = _cargar("202526 P 0237-ICTVE.fpp"), _cargar("202526 C 1A-GM 0237-ICTVE.fpc")
    doc = Document(io.BytesIO(generar_documento(TRES[1], modulo, curso, file_format="docx")[0]))
    titulos = [p.text for p in doc.paragraphs if p.style.name == "Heading 1"][:14]
    assert all(t.startswith(x) for t, x in zip(titulos, LETRAS)) and len(titulos) == 14
    w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    indice = ["".join(t.text or "" for t in p.iter(w + "t")) for p in doc.element.body.find(w + "sdt").iter(w + "p")]
    assert [x for x in indice if x[0] != " " and ") " in x[:6]] == titulos
    assert not any("UD" in x for x in indice)
    assert doc.settings.element.find(w + "updateFields") is not None


def test_pd_igual_no_inventa_la_calificacion():
    t = _generar({"instrumentos_pct_trimestre": [], "df_act": [], "config_contexto.texto_criterios_calificacion": "",
                  "textos_pd_eval_perdida_continua": ""})
    assert "Actitudinales" not in t and "Exámenes teóricos" not in t and "único examen" not in t
    for marca in ("los criterios de calificación del módulo", "el peso de cada instrumento", "con qué instrumentos se evalúa a quien pierde", "los instrumentos de evaluación, su peso"):
        assert "[[ Indica aquí " + marca in t


def test_pd_igual_objetivos_criterios_y_contingencia():
    t = _generar({"info_modulo.ra_og_mapping": {}, "df_ce": [{"id_ce": "CE1.a", "id_ra": "RA1", "peso_ce": 13, "desc_ce": "ZZCriterioZZ"}], "df_contingencia": [
        {"Escenario": "Ausencia de Profesorado", "Organizacion": "ZZCasoZZ", "Actividades": "ZZTareaZZ.", "Seguimiento": "ZZSigueZZ"}]})
    assert "sin asignar" not in t and t.count("[[ Indica aquí qué objetivos generales y competencias trabaja cada unidad") == 1
    assert "\na) (13 %) ZZCriterioZZ" in t
    assert "ZZCasoZZ. ZZTareaZZ. Seguimiento: ZZSigueZZ." in t


def test_caracteristicas_del_alumnado_salen_en_pd_igual_y_pd_mas():
    cambios = {"textos_pd_caracteristicas_alumnado": "ZZCaractAlumnadoZZ"}
    assert "Características del alumnado. ZZCaractAlumnadoZZ" in _generar(cambios, TRES[1])
    assert "ZZCaractAlumnadoZZ" in _generar(cambios, TRES[2])


def test_el_apunte_sobre_el_proyecto_intermodular_llega_a_los_criterios_de_calificacion():
    t = _generar({"config_contexto.proyecto_defensa": "Defensa oral individual ante tres docentes, con rúbrica."})
    assert "Evaluación y defensa del proyecto intermodular: Defensa oral individual ante tres docentes, con rúbrica." in t
    assert "Evaluación y defensa del proyecto intermodular" not in _generar()


def test_marco_de_aragon_solo_con_aragon_elegido():
    t = _generar({"info_modulo.ccaa": "aragon"})
    assert "Decreto 91/2024, de 5 de junio, del Gobierno de Aragón" in t
    assert "[[ Completa con el decreto" not in t


def test_otra_comunidad_o_ninguna_no_cita_aragon_y_deja_marca():
    for ccaa, nombre in (("asturias", "Principado de Asturias"), ("", "tu comunidad")):
        t = _generar({"info_modulo.ccaa": ccaa})
        assert "del Gobierno de Aragón" not in t
        assert f"norma de currículo de {nombre} ]]" in t
