"""Regresión de pdf_dispatch.generar_documento con los datos de demo (frontend/public/demo).

pdf_dispatch es el módulo que también se ejecuta en el navegador (Pyodide), así que estos tests
protegen a la vez el backend y la generación local.
"""
import io
import json
import os
import zipfile

import pytest

from pdf_dispatch import DocError, _compute_attendance_summary, generar_documento

DEMO = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "demo")
FPC = "202526 C 1A-GM 0237-ICTVE.fpc"
FPP = "202526 P 0237-ICTVE.fpp"


def _cargar(nombre):
    with open(os.path.join(DEMO, nombre), encoding="utf-8") as f:
        datos = json.load(f)
    return datos[0] if isinstance(datos, list) else datos


@pytest.fixture(scope="module")
def datos():
    curso, modulo = _cargar(FPC), _cargar(FPP)
    alumnos = curso.get("df_al") or []
    assert alumnos, "el curso de demo debería tener alumnado"
    return modulo, curso, alumnos[0]["id_alumno"] if "id_alumno" in alumnos[0] else next(iter(alumnos[0].values()))


def _al_id(curso):
    al = curso["df_al"][0]
    for k in ("ID", "id", "id_alumno", "al_id"):
        if k in al:
            return al[k]
    return next(iter(al.values()))


TIPOS_PDF = ["calendario", "seguimiento", "clases_ud", "planificacion", "matrices", "cobertura_ce",
             "grupal_1t", "grupal_2t", "grupal_3t", "grupal_final", "alumnado_ubicacion"]
TIPOS_ALUMNO = ["individual", "ficha_alumnado", "refuerzo_alumno", "plan_formacion"]


@pytest.mark.parametrize("tipo", TIPOS_PDF)
def test_pdf_sin_alumno(tipo):
    modulo, curso = _cargar(FPP), _cargar(FPC)
    contenido, mime, _ = generar_documento(tipo, modulo, curso, fecha_corte="2026-01-31")
    assert mime == "application/pdf" and contenido[:5] == b"%PDF-"


@pytest.mark.parametrize("tipo", TIPOS_ALUMNO)
def test_pdf_de_un_alumno(tipo):
    modulo, curso = _cargar(FPP), _cargar(FPC)
    contenido, mime, _ = generar_documento(tipo, modulo, curso, al_id=_al_id(curso))
    assert contenido[:5] == b"%PDF-"


@pytest.mark.parametrize("tipo", TIPOS_PDF + TIPOS_ALUMNO)
def test_docx_alternativo(tipo):
    modulo, curso = _cargar(FPP), _cargar(FPC)
    contenido, mime, cab = generar_documento(tipo, modulo, curso, fecha_corte="2026-01-31", al_id=_al_id(curso), file_format="docx")
    assert zipfile.is_zipfile(io.BytesIO(contenido))
    assert "docx" in cab["Content-Disposition"]


@pytest.mark.parametrize("tipo", ["programacion_minima_tpl", "programacion_suficiente_tpl", "programacion_jeg"])
def test_programaciones_sin_base_de_datos(tipo):
    modulo, curso = _cargar(FPP), _cargar(FPC)
    contenido, mime, cab = generar_documento(tipo, modulo, curso, file_format="docx")
    assert zipfile.is_zipfile(io.BytesIO(contenido))
    with zipfile.ZipFile(io.BytesIO(contenido)) as z:
        texto = z.read("word/document.xml").decode("utf-8")
    assert "{{" not in texto and "{%" not in texto


def test_ud_y_tarea():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    ud = (modulo.get("df_ud") or [None])[0]
    if ud:
        contenido, mime, _ = generar_documento("ud", modulo, curso, item_id=ud["id_ud"])
        assert zipfile.is_zipfile(io.BytesIO(contenido))


def test_errores_de_peticion():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    with pytest.raises(DocError) as e:
        generar_documento("no_existe", modulo, curso)
    assert e.value.status_code == 400
    with pytest.raises(DocError) as e:
        generar_documento("individual", modulo, curso)
    assert e.value.status_code == 400


def test_endpoint_http_sigue_funcionando(client):
    """El sidecar de escritorio sigue sirviendo /api/pdf igual que antes."""
    modulo, curso = _cargar(FPP), _cargar(FPC)
    r = client.post("/api/pdf?type=matrices", json={"module_data": modulo, "curso_data": curso})
    assert r.status_code == 200 and r.content[:5] == b"%PDF-"
    r = client.post("/api/pdf?type=no_existe", json={"module_data": modulo, "curso_data": curso})
    assert r.status_code == 400


def test_contexto_del_catalogo_para_programaciones(client):
    r = client.get("/api/catalog/pd-context/0237")
    assert r.status_code == 200
    datos = r.json()["data"]
    assert set(datos) == {"curriculo_data", "grado_info"}


def test_endpoint_cerrado_fuera_del_servidor_interno(client, monkeypatch):
    """En un servidor público /api/pdf no acepta datos: la web genera los documentos en el navegador."""
    monkeypatch.delenv("CUADERNOFP_PDF_LOCAL", raising=False)
    modulo, curso = _cargar(FPP), _cargar(FPC)
    r = client.post("/api/pdf?type=matrices", json={"module_data": modulo, "curso_data": curso})
    assert r.status_code == 410
    assert "%PDF" not in r.text


def test_pd_minima_en_pdf():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    contenido, mime, _ = generar_documento("programacion_minima_tpl", modulo, curso, file_format="pdf")
    assert mime == "application/pdf" and contenido.startswith(b"%PDF")


def test_plan_formacion_recoge_los_datos_del_plan():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    al = _al_id(curso)
    for ce in modulo["df_ce"][:1]:
        ce["is_dual"] = True
    ra_id = modulo["df_ce"][0]["id_ra"]
    curso["df_feoe"] = [{"ID": al, "plan": {"empresa": "Empresa Prueba SL", "tutor_empresa": "Ana Tutora", "horas": 360,
                                              "actividades": {ra_id: "Montaje de equipos de red"}}}]
    contenido, _, _ = generar_documento("plan_formacion", modulo, curso, al_id=al, file_format="docx")
    with zipfile.ZipFile(io.BytesIO(contenido)) as z:
        texto = z.read("word/document.xml").decode("utf-8")
    assert "Empresa Prueba SL" in texto and "Ana Tutora" in texto and "Montaje de equipos de red" in texto


def test_sigla_estado_segun_perfil():
    from pdf_boletin_grupal import sigla_estado
    assert sigla_estado("NP", None) == "NP"
    assert sigla_estado("NP", {"perfil_comunidad": "aragon"}) == "NE"
    assert sigla_estado("FEP", {"perfil_comunidad": "andalucia"}) == "PFEOE"
    assert sigla_estado("FEP", {"perfil_comunidad": "asturias"}) == "PFE"
    assert sigla_estado("RC", {"perfil_comunidad": "aragon"}) == "RC"
    assert sigla_estado("FEP", {}) == "FE pend."


@pytest.mark.parametrize("perfil,estado,sigla", [("andalucia", "FEP", "PFEOE"), ("asturias", "FEP", "PFE"), ("aragon", "NP", "NE"), ("", "FEP", "FE pend.")])
def test_boletin_grupal_final_usa_la_sigla_del_perfil(perfil, estado, sigla):
    import re
    modulo, curso = _cargar(FPP), _cargar(FPC)
    modulo.setdefault("config_redondeo", {})["perfil_comunidad"] = perfil
    ev = curso["df_eval"]
    al = _al_id(curso)
    fila = next(r for r in ev if r.get("ID") == al)
    fila["Estado_Acta"] = estado
    contenido, _, _ = generar_documento("grupal_final", modulo, curso, fecha_corte="2026-01-31", file_format="docx")
    xml = zipfile.ZipFile(io.BytesIO(contenido)).read("word/document.xml").decode("utf-8")
    texto = re.sub(r"<[^>]+>", "|", xml)
    assert f"|{sigla}|" in texto


def _texto_docx(contenido):
    import re
    xml = zipfile.ZipFile(io.BytesIO(contenido)).read("word/document.xml").decode("utf-8")
    return re.sub(r"<[^>]+>", "|", xml)


def test_boletin_individual_muestra_estado_convocatorias_e_informe_del_tutor():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    al = _al_id(curso)
    modulo.setdefault("config_redondeo", {}).update({"perfil_comunidad": "andalucia", "tutor_empresa_modo": "superado"})
    for ce in modulo["df_ce"][:1]:
        ce["is_dual"] = True
    ra_id = modulo["df_ce"][0]["id_ra"]
    fila = next(r for r in curso["df_eval"] if r.get("ID") == al)
    fila["Estado_Acta"] = "NP"
    fila["Convocatorias_Previas"] = 2
    curso["df_feoe"] = [{"ID": al, "informe": "Muy buena adaptación a la empresa",
                         "ra": {ra_id: {"resultado": "no_superado", "motivacion": "No llegó a las prácticas de red"}}}]
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    texto = _texto_docx(contenido)
    assert "NE (No presentado)" in texto            # Andalucía llama NE al no presentado
    assert "3 de 4" in texto                        # 2 previas + la de este curso, máximo del grado D
    assert "No superado" in texto and "No llegó a las prácticas de red" in texto
    assert "Muy buena adaptación a la empresa" in texto
    pdf, mime, _ = generar_documento("individual", modulo, curso, al_id=al)
    assert mime == "application/pdf" and pdf.startswith(b"%PDF")


def test_boletin_individual_deduce_el_resultado_del_tutor_de_la_escala():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    al = _al_id(curso)
    modulo.setdefault("config_redondeo", {}).update({"tutor_empresa_modo": "escala_1_4"})
    ce = modulo["df_ce"][0]
    ce["is_dual"] = True
    curso["df_calificaciones"] = [{"id_alumno": al, "id_instrumento": "FEOE-EMPRESA", "id_indicador": f"FEOE-{ce['id_ce']}", "valor": 10.0}]
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    assert "Superado" in _texto_docx(contenido)


def test_convocatorias_no_cuentan_si_esta_exento():
    import pandas as pd
    from pdf_boletin_individual import situacion_acta
    df = pd.DataFrame([{"ID": "1", "Estado_Acta": "EX", "Convocatorias_Previas": 3}])
    assert situacion_acta(df, 0, {})["usadas"] == 0
    df2 = pd.DataFrame([{"ID": "1", "Convocatorias_Previas": 1, "Nota_Final_FE": 4}])
    assert situacion_acta(df2, 0, {"grado_oferta": "E"}) == {"sigla": "", "nombre": "", "usadas": 3, "maximo": 2, "plan_recuperacion": "", "fecha_recuperacion": ""}


def test_boletin_individual_avisa_si_la_nota_es_positiva_con_un_ra_no_superado_por_el_tutor():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    al = _al_id(curso)
    modulo.setdefault("config_redondeo", {}).update({"tutor_empresa_modo": "superado", "nota_aprobado": 5.0})
    modulo["df_ce"][0]["is_dual"] = True
    ra_id = modulo["df_ce"][0]["id_ra"]
    fila = next(r for r in curso["df_eval"] if r.get("ID") == al)
    fila["Nota_Final_FO"] = 7
    curso["df_feoe"] = [{"ID": al, "ra": {ra_id: {"resultado": "no_superado", "motivacion": "x"}}}]
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    assert "la nota de acta no debería ser positiva" in _texto_docx(contenido)
    fila["Nota_Final_FO"] = 4
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    assert "la nota de acta no debería ser positiva" not in _texto_docx(contenido)


def test_boletin_grupal_final_marca_con_cruz_la_nota_positiva_con_ra_no_superado_por_el_tutor():
    import re
    modulo, curso = _cargar(FPP), _cargar(FPC)
    al = _al_id(curso)
    modulo.setdefault("config_redondeo", {}).update({"tutor_empresa_modo": "superado", "nota_aprobado": 5.0})
    modulo["df_ce"][0]["is_dual"] = True
    ra_id = modulo["df_ce"][0]["id_ra"]
    fila = next(r for r in curso["df_eval"] if r.get("ID") == al)
    fila["Nota_Final_FO"] = 7
    fila.pop("Estado_Acta", None)
    curso["df_feoe"] = [{"ID": al, "ra": {ra_id: {"resultado": "no_superado", "motivacion": "x"}}}]
    contenido, _, _ = generar_documento("grupal_final", modulo, curso, fecha_corte="2026-01-31", file_format="docx")
    texto = re.sub(r"<[^>]+>", "|", zipfile.ZipFile(io.BytesIO(contenido)).read("word/document.xml").decode("utf-8"))
    assert "†" in texto and f"({ra_id})" in texto
    pdf, mime, _ = generar_documento("grupal_final", modulo, curso, fecha_corte="2026-01-31")
    assert mime == "application/pdf" and pdf.startswith(b"%PDF")
    fila["Nota_Final_FO"] = 3
    contenido, _, _ = generar_documento("grupal_final", modulo, curso, fecha_corte="2026-01-31", file_format="docx")
    assert "†" not in zipfile.ZipFile(io.BytesIO(contenido)).read("word/document.xml").decode("utf-8")


def test_boletin_individual_imprime_el_programa_de_recuperacion_de_pendientes():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    al = _al_id(curso)
    fila = next(r for r in curso["df_eval"] if r.get("ID") == al)
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    assert "Programa de recuperación del módulo pendiente" not in _texto_docx(contenido)
    fila["Plan_Recuperacion"] = "Entrega de tres prácticas y una prueba escrita"
    fila["Fecha_Recuperacion"] = "2026-05-20"
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    texto = _texto_docx(contenido)
    assert "Programa de recuperación del módulo pendiente" in texto and "Entrega de tres prácticas y una prueba escrita" in texto and "2026-05-20" in texto
    pdf, mime, _ = generar_documento("individual", modulo, curso, al_id=al)
    assert mime == "application/pdf" and pdf.startswith(b"%PDF")


def test_boletin_individual_imprime_las_adaptaciones_y_el_aviso_de_andalucia():
    modulo, curso = _cargar(FPP), _cargar(FPC)
    al = _al_id(curso)
    fila = next(r for r in curso["df_eval"] if r.get("ID") == al)
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    assert "Adaptaciones aplicadas" not in _texto_docx(contenido)
    fila["Adaptaciones"] = ["TIEMPO_EXTRA", "FORMATO_EXAMEN"]
    fila["Adaptacion_No_Altera"] = True
    fila["Adaptacion_Nota"] = "Examen en letra grande"
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    texto = _texto_docx(contenido)
    assert "Tiempo extra en pruebas, Adaptación de formato de examen" in texto and "Examen en letra grande" in texto
    assert "No alteran los resultados de aprendizaje" in texto and "no minoran la calificación" not in texto
    modulo.setdefault("config_redondeo", {})["perfil_comunidad"] = "andalucia"
    contenido, _, _ = generar_documento("individual", modulo, curso, al_id=al, file_format="docx")
    assert "Las adaptaciones no minoran la calificación" in _texto_docx(contenido)
    pdf, mime, _ = generar_documento("individual", modulo, curso, al_id=al)
    assert mime == "application/pdf" and pdf.startswith(b"%PDF")


def test_tope_suspenso_nunca_llega_a_aprobado_en_el_acta():
    from helpers_catalogo import nota_acta, tope_suspenso
    for modo in ("conservador", "cercano", "abajo", "arriba"):
        conf = {"nota_aprobado": 5.0, "decimales_acta": 0, "redondeo_acta": modo}
        assert nota_acta(tope_suspenso(conf), conf) < 5


def test_faltas_en_horas():
    # Lunes de 3 h y martes de 2 h: una falta de 1 h, otra sin detallar (cuenta el día entero), un retraso y una asistencia.
    curso = {
        "horario": {"Lun": 3, "Mar": 2},
        "attendance_ledger": {
            "2026-01-12": {"AN01": "falta"}, "2026-01-13": {"AN01": "falta"},
            "2026-01-19": {"AN01": "retraso"}, "2026-01-20": {"AN01": "presente"},
        },
        "attendance_hours": {"2026-01-12": {"AN01": 1}},
    }
    r = _compute_attendance_summary(curso, "AN01")
    assert (r["faltas"], r["horas_falta"], r["retrasos"]) == (2, 3, 1)
    assert r["pct_faltas"] == pytest.approx(30)


# ── Fallos vistos el 2026-12-31 al reproducir la programación 3013 en cfp web ──

def _tabla(contenido, cabecera):
    from docx import Document
    for t in Document(io.BytesIO(contenido)).tables:
        filas = [[c.text.strip() for c in r.cells] for r in t.rows]
        if any(f[:len(cabecera)] == cabecera for f in filas):
            return filas
    raise AssertionError(f"No está la tabla {cabecera}")


def _modulo_como_la_web():
    """Como lo guarda cfp: ids con punto («RA1.») y la evaluación escrita en la Temporización de cada unidad."""
    m = {"info_modulo": {"codigo": "3013", "p_ev": 15, "ccaa": "aragon"}}
    m["df_ra"] = [{"id_ra": "RA1.", "peso_ra": 40}, {"id_ra": "RA2.", "peso_ra": 60}]
    m["df_ud"] = [
        {"id_ud": "UD01", "desc_ud": "Primera", "horas_ud": 10, "RA1.": 4, "Temporizacion": "1.er trimestre. 10 h."},
        {"id_ud": "UD02", "desc_ud": "Segunda", "horas_ud": 10, "RA2.": 7, "Temporizacion": "2.º trimestre. 10 h."},
        {"id_ud": "UD03", "desc_ud": "Tercera", "horas_ud": 10, "RA2.": 3},
    ]
    m["instrumentos_seleccionados"], m["recursos_espacios"] = ["PRU-OBJ"], ["REC-AULA"]
    m["df_act"] = [{"tri_act": "1T", "Tipo": "Examen teórico escrito (E3)", "desc_act": "E3. Examen teórico escrito", "peso_act": 30}]
    m["config_contexto"] = {"texto_modelo_recuperacion": "La evaluación final consta de dos pruebas."}
    m["textos_pd_eval_recuperacion"] = "Texto general de recuperación."
    return m


def test_pd_suficiente_rellena_ra_y_evaluacion_sin_calendario():
    curso = {"df_sgmt": [{"id_ud": f"UD0{i}", "ev": 1} for i in (1, 2, 3)]}  # lo que manda la web sin fechas: «1» en todas
    contenido, _, _ = generar_documento("programacion_suficiente_tpl", _modulo_como_la_web(), curso, file_format="docx")
    filas = _tabla(contenido, ["N", "Ev.", "Unidades didácticas"])
    assert filas[-3:] == [["1", "1ª", "Primera", "10", "4", ""], ["2", "2ª", "Segunda", "10", "", "7"], ["3", "", "Tercera", "10", "", "3"]]
    assert [f[0] for f in _tabla(contenido, ["Tri."])[1:]] == ["1ª", "2ª", ""]
    texto = _texto_docx(contenido)
    assert "superior al 85 %" in texto and "superior al 15" not in texto
    assert "La evaluación final consta de dos pruebas." in texto and "Texto general de recuperación." in texto
    assert _tabla(contenido, ["Ev.", "Instrumento", "Peso"])[1][:3] == ["1ª", "E3. Examen teórico escrito", "30 %"]


def test_pd_suficiente_con_calendario_respeta_la_evaluacion_calculada():
    curso = {"info_fechas": {"ini_1t": "2026-09-08", "fin_1t": "2026-12-18"}, "horario": {"Lun": 2},
             "df_sgmt": [{"id_ud": "UD01", "ev": 3}, {"id_ud": "UD02", "ev": 3}, {"id_ud": "UD03", "ev": 3}]}
    contenido, _, _ = generar_documento("programacion_suficiente_tpl", _modulo_como_la_web(), curso, file_format="docx")
    assert [f[1] for f in _tabla(contenido, ["N", "Ev.", "Unidades didácticas"])[-3:]] == ["3ª"] * 3


def test_pd_jeg_sin_codigos_internos_y_con_ra():
    contenido, _, _ = generar_documento("programacion_jeg", _modulo_como_la_web(), {}, file_format="docx")
    texto = _texto_docx(contenido)
    assert "PRU-OBJ" not in texto and "REC-AULA" not in texto and "Prueba objetiva escrita" in texto
    assert [f[2] for f in _tabla(contenido, ["N", "Título"])[1:]] == ["RA1", "RA2", "RA2"]


@pytest.mark.parametrize("tipo", ["programacion_suficiente_tpl", "programacion_jeg"])
def test_anexo_de_rubricas_solo_si_las_hay(tipo):
    m = _modulo_como_la_web()
    assert "Anexo. Rúbricas" not in _texto_docx(generar_documento(tipo, m, {}, file_format="docx")[0])
    m["df_rubricas"] = [
        {"id_rubrica": "R1", "nombre": "Montaje <1>", "criterios": [
            {"id_criterio": "C1", "descripcion": "Esquema", "puntuacion_maxima": 4,
             "niveles": [{"id_nivel": "N1", "descripcion": "Con errores", "puntos": 1.32}, {"id_nivel": "N2", "descripcion": "Correcto", "puntos": 4}]},
            {"id_criterio": "C2", "descripcion": "Defensa", "puntuacion_maxima": 1, "niveles": []}]},
        {"id_rubrica": "R2", "nombre": "Vacía", "criterios": []},
    ]
    m["df_act"][0]["rubrica_id"] = "R1"
    contenido = generar_documento(tipo, m, {}, file_format="docx")[0]
    texto = _texto_docx(contenido)
    assert "Anexo. Rúbricas" in texto and "Montaje &lt;1&gt;" in texto and "Vacía" not in texto
    assert "Se usa en: E3. Examen teórico escrito (1ª evaluación)." in texto
    filas = _tabla(contenido, ["Criterio", "Nivel 1"])
    assert filas[1:] == [["Esquema\nMáximo: 4 puntos", "Con errores\n1,32 puntos", "Correcto\n4 puntos"], ["Defensa\nMáximo: 1 punto", "", ""]]


def test_pd_suficiente_habla_de_unidades_didacticas():
    texto = _texto_docx(generar_documento("programacion_suficiente_tpl", _modulo_como_la_web(), {}, file_format="docx")[0])
    assert "UD 1. Primera" in texto and "UF3013" not in texto and "unidades formativas" not in texto.lower()


@pytest.mark.parametrize("ccaa,nombre", [("castilla-leon", "de trabajo"), ("valencia", "de programación")])
def test_cada_comunidad_llama_a_las_unidades_por_su_nombre(ccaa, nombre):
    m = _modulo_como_la_web()
    m["info_modulo"]["ccaa"] = ccaa
    m["df_ud"][0]["desc_ud"] = "Mi unidad didáctica"  # lo que escribe el docente no se toca
    for tipo in ("programacion_suficiente_tpl", "programacion_jeg", "programacion_minima_tpl", "matrices", "clases_ud"):
        texto = _texto_docx(generar_documento(tipo, m, {}, file_format="docx")[0])
        resto = texto.replace("Mi unidad didáctica", "")
        assert "Mi unidad didáctica" in texto, tipo
        assert "unidad didáctica" not in resto.lower() and "unidades didácticas" not in resto.lower(), tipo
        assert f"nidad {nombre}" in resto or f"nidades {nombre}" in resto, tipo
    texto = _texto_docx(generar_documento("programacion_suficiente_tpl", m, {}, file_format="docx")[0])
    assert f"Unidades {nombre}, horas y pesos" in texto


def _con_textos_del_docente():
    m = _modulo_como_la_web()
    m["config_contexto"].update({"principios_metodologicos": "Mis principios.", "plan_desdobles": "Mi desdoble.",
                                 "texto_evaluacion_inicial": "Mi evaluación inicial.", "I1_transversales": "Mis transversales.",
                                 "og": "Mis objetivos.", "elenco_situaciones": "Mis situaciones."})
    m.update({"textos_pd_eval_pendientes": "Mis pendientes.", "textos_pd_eval_informacion": "Mi información.",
              "textos_pd_feoe_organizacion": "Ningún RA va a la empresa.", "texto_inclusion_libre": "Mi inclusión.",
              "textos_pd_metodologia_labor_coordinada": "Mi coordinación.", "textos_pd_publicidad": "Mi publicidad.",
              "df_ace": [{"Actividad": f"Visita {i}", "Trimestre": "1T"} for i in range(4)]})
    return m


def _bajo(contenido, titulo):
    """Párrafos entre un título y el siguiente."""
    from docx import Document
    pars = [(p.style.name, p.text.strip()) for p in Document(io.BytesIO(contenido)).paragraphs if p.text.strip()]
    i = next(k for k, (st, x) in enumerate(pars) if x == titulo and st.startswith("Heading"))
    j = next(k for k in range(i + 1, len(pars)) if pars[k][0].startswith("Heading"))
    return [x for _, x in pars[i + 1:j]]


@pytest.mark.parametrize("tipo", ["programacion_suficiente_tpl", "programacion_jeg"])
def test_ningun_texto_del_docente_se_pierde(tipo):
    texto = _texto_docx(generar_documento(tipo, _con_textos_del_docente(), {}, file_format="docx")[0])
    for x in ("Mis principios.", "Mi desdoble.", "Mi evaluación inicial.", "Mis transversales.", "Mis objetivos.", "Mis situaciones.",
              "Mis pendientes.", "Mi información.", "Ningún RA va a la empresa.", "Mi inclusión.", "Mi coordinación.", "Mi publicidad.", "Visita 3"):
        assert x in texto, x


def test_pd_jeg_lleva_cada_texto_a_su_apartado():
    vacio = _texto_docx(generar_documento("programacion_jeg", _modulo_como_la_web(), {}, file_format="docx")[0])
    contenido = generar_documento("programacion_jeg", _con_textos_del_docente(), {}, file_format="docx")[0]
    assert _bajo(contenido, "Principios metodológicos") == ["Mis principios."]
    assert _bajo(contenido, "Plan de aplicación de los desdobles") == ["Mi desdoble."]
    assert _bajo(contenido, "Evaluación inicial") == ["Mi evaluación inicial."]
    assert _bajo(contenido, "Plan de recuperación de módulos profesionales pendientes") == ["Mis pendientes."]
    assert len(_bajo(contenido, "Actividades complementarias y extraescolares")) == 4
    texto = _texto_docx(contenido)
    assert texto.count("Modalidad de la FEOE") < vacio.count("Modalidad de la FEOE") and "Este texto es explicativo" not in texto
    assert texto.count("[[") < vacio.count("[[")
    assert "Aprendizaje centrado en el alumnado." in vacio  # sin texto propio, se quedan las opciones de la plantilla


def test_curso_academico_sin_fechas_es_el_actual():
    import datetime
    hoy = datetime.date.today()
    y = hoy.year if hoy.month >= 9 else hoy.year - 1
    assert f"{y}/{y + 1}" in _texto_docx(generar_documento("programacion_jeg", _modulo_como_la_web(), {}, file_format="docx")[0])


# ── Cotejo de PD+ con la programación 3013 publicada (2026-12-31) ──

def test_pd_jeg_desarrolla_cada_unidad_con_sus_sesiones():
    m = _modulo_como_la_web()
    m["df_ud"][0].update({"Intencion_Educativa": "Objetivos específicos: Conocer.", "Transversalidad": "TIC: P1."})
    m["df_ce"] = [{"id_ce": "CE1a.", "id_ra": "RA1.", "peso_ce": 60}, {"id_ce": "CE1b.", "id_ra": "RA1.", "peso_ce": 40}]
    m["df_sesiones"] = [
        {"id_ud": "UD01", "Num_Orden": 2, "Horas": 7.5, "Tipo_Actividad": "Práctica", "RA_CE": "CE1b, CE1a, CE2f", "IE": 70, "Contenidos": "P1. Montaje."},
        {"id_ud": "UD01", "Num_Orden": 1, "Horas": 2.5, "Tipo_Actividad": "Teoría", "RA_CE": "", "Contenidos": "T1. Cables."},
    ]
    contenido = generar_documento("programacion_jeg", m, {}, file_format="docx")[0]
    assert _tabla(contenido, ["Nº", "Tipo", "Contenidos"]) == [
        ["Nº", "Tipo", "Contenidos", "IE (%)", "Criterios de evaluación", "H."],
        ["1", "Teoría", "T1. Cables.", "", "", "2,5"],
        ["2", "Práctica", "P1. Montaje.", "70", "CE1 (a, b); CE2 (f)", "7,5"],
        ["", "", "Total", "70", "", "10"]]
    texto = _texto_docx(contenido)
    assert "Anexo. Desarrollo de las unidades didácticas" in texto and "Objetivos específicos: Conocer." in texto and "TIC: P1." in texto
    assert _tabla(contenido, ["N", "Título"])[1][3] == "CE1 (a, b); CE2 (f)"
    assert ["a)", "60%"] == _tabla(contenido, ["RA1", "RA1"])[3][:2]  # la letra del criterio salía en blanco
    assert "UD 1. Primera: RA1 4 %." in texto
    sin = _texto_docx(generar_documento("programacion_jeg", _modulo_como_la_web(), {}, file_format="docx")[0])
    assert "Anexo. Desarrollo" not in sin


def test_pd_jeg_no_inventa_ni_deja_frases_a_medias():
    m = _con_textos_del_docente()
    m["recursos_espacios"] = ["REC-TALLER", "REC-PIZARRA"]
    m["info_modulo"].update({"h_boa": 300, "h_sem": 9})
    texto = _texto_docx(generar_documento("programacion_jeg", m, {}, file_format="docx")[0])
    for x in ("estructuradas por .", "En el curso  la", "equipos de 4 personas", "biblioteca y salón de actos del centro",
              "estrategias metodológicas:", "valorará cada actividad vinculada a un RA", "duración curricular de 0 horas"):
        assert x not in texto, x
    assert "300 horas" in texto and "proyecto o reto" in texto and "no hay evaluación compartida con la empresa" in texto


def test_pd_jeg_una_tabla_pegada_vuelve_a_ser_tabla():
    m = _modulo_como_la_web()
    m["textos_pd_eval_pendientes"] = "Antes.\nSituación\tQué se hace\nRepite\tPlan personalizado\nDespués."
    contenido = generar_documento("programacion_jeg", m, {}, file_format="docx")[0]
    assert _tabla(contenido, ["Situación", "Qué se hace"]) == [["Situación", "Qué se hace"], ["Repite", "Plan personalizado"]]
    assert _bajo(contenido, "Plan de recuperación de módulos profesionales pendientes") == ["Antes.", "Después."]


OG = [{"id": i, "desc": f"Enunciado oficial del objetivo {i}"} for i in "abcdefghijklmnñopq"]
CPPS = [{"id": i, "desc": f"Enunciado oficial de la competencia {i}"} for i in "abcd"]
CATALOGO = {"ra": [], "og": OG, "cpps": CPPS, "competencias": [
    {"es_conjunto": False, "competencias": [{"codigo": "ECP0001_1", "nombre": "Vigente", "activa": True}]},
    {"es_conjunto": False, "competencias": [{"codigo": "ECP0002_1", "nombre": "Suprimida", "activa": False}]},
    {"es_conjunto": True, "competencias": [{"codigo": "ECP0003_2", "nombre": "Una", "activa": True}, {"codigo": "ECP0004_2", "nombre": "Otra", "activa": True}]}]}


def _jeg(config=None, og=None, **textos):
    modulo = {**_modulo_como_la_web(), **textos}
    modulo["config_contexto"] = {**(modulo.get("config_contexto") or {}), "og": "", "cpe": "", "ecp": "", **(config or {})}
    modulo["info_modulo"] = {**modulo["info_modulo"], "ra_og_mapping": og or {}}
    return generar_documento("programacion_jeg", modulo, _cargar(FPC), curriculo_data=CATALOGO, grado_info={})[0]


def test_pd_jeg_pone_los_objetivos_competencias_y_estandares_del_titulo():
    c = _jeg(og={"1": ["RA1"], "15": ["RA1"]})
    og = "\n".join(_bajo(c, "Objetivos generales (OG)"))
    assert "b) Enunciado oficial del objetivo b" in og and "o) Enunciado oficial del objetivo o" in og  # la posición 15 es la «o»: antes va la «ñ»
    assert "objetivo a" not in og and "objetivo p" not in og and "[[" not in og
    ecp = "\n".join(_bajo(c, "Estándares de competencias profesionales (ECP)"))
    assert "ECP0001_1. Vigente." in ecp and "ECP0002_1" not in ecp and "ECP0003_2. Una; ECP0004_2. Otra (en conjunto)." in ecp
    cpe = "\n".join(_bajo(c, "Competencias profesionales y para la empleabilidad (CPE)"))
    assert "[[ deja solo las competencias a las que contribuye este módulo profesional ]]" in cpe and "d) Enunciado oficial de la competencia d" in cpe


def test_pd_jeg_manda_lo_que_escribe_el_docente():
    c = _jeg({"og": "Anexo II: a), de la c) a la e) y ñ*).", "cpe": "a) Montar canalizaciones a mi manera", "ecp": "Mi estándar"}, og={"1": ["RA1"]})
    og = "\n".join(_bajo(c, "Objetivos generales (OG)"))
    assert "Anexo II: a), de la c) a la e) y ñ*)." in og
    assert [i for i in "abcdefghijklmnñopq" if f"Enunciado oficial del objetivo {i}" in og] == list("acdeñ")
    cpe = "\n".join(_bajo(c, "Competencias profesionales y para la empleabilidad (CPE)"))
    assert "a mi manera" in cpe and "Enunciado oficial" not in cpe
    assert "Mi estándar" in "\n".join(_bajo(c, "Estándares de competencias profesionales (ECP)"))


@pytest.mark.parametrize("tipo", ["programacion_suficiente_tpl", "programacion_jeg"])
def test_seguimiento_convivencia_y_anexos(tipo):
    modulo, curso = _modulo_como_la_web(), _cargar(FPC)
    vacio = _texto_docx(generar_documento(tipo, modulo, curso)[0])
    assert "Convivencia, igualdad e inclusión" not in vacio
    modulo.update(textos_pd_seguimiento_programacion="Reviso la programación cada mes.", textos_pd_convivencia="Trato igual.\nÁmbito\tNorma\tHecho\nIgualdad\tLO 3/2007\t\nSin acoso.",
                  df_anexos=[{"id": "ANX01", "titulo": "Anexo A. Fichas", "texto": "Pieza\tUnidades\nTubo\t3"}, {"id": "ANX02", "titulo": "Planos", "texto": "Ver aula."},
                             {"id": "ANX03", "titulo": "", "texto": " "}])
    c = generar_documento(tipo, modulo, curso)[0]
    texto = _texto_docx(c)
    for x in ("Reviso la programación cada mes.", "Convivencia, igualdad e inclusión", "Trato igual.", "Sin acoso.", "Anexo A. Fichas", "Anexo. Planos", "Ver aula."):
        assert x in texto, x
    assert texto.index("Anexo A. Fichas") < texto.index("Anexo. Planos") and "Anexo. Anexo" not in texto
    assert _tabla(c, ["Pieza", "Unidades"])[1] == ["Tubo", "3"]
    assert _tabla(c, ["Ámbito", "Norma", "Hecho"])[1] == ["Igualdad", "LO 3/2007", ""]  # la última celda vacía no rompe la tabla
