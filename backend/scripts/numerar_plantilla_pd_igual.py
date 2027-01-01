"""Plantilla de PD= (modelo_pd_fp=.docx): apartados con la letra del artículo 100.2 y numeración decimal («3 c)», «3.1»),
índice que funciona en Word en español y cada cosa bajo la letra que la pide. Se ejecuta una vez; si ya está hecho, no hace nada."""
import copy
import os

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph

RUTA = os.path.join(os.path.dirname(__file__), "..", "templates", "modelo_pd_fp=.docx")
TITULOS = {
    "A. INTRO": "1 a) Introducción", "B. RESUL": "2 b) Resultados de aprendizaje en la empresa",
    "C. SECUE": "3 c) Secuenciación y temporalización", "C1. CONT": "3.3 Contenidos", "C2. CRIT": "3.4 Criterios de evaluación",
    "D. PRINC": "4 d) Principios metodológicos", "E. EVALU": "5 e) Evaluación inicial",
    "F. PROCE": "6 f) Procedimientos e instrumentos de evaluación", "C3. CRIT": "6.2 Criterios de calificación",
    "G. ACTIV": "7 g) Recuperación, refuerzo y diferencias individuales", "E1. ATEN": "7.2 Atención a las diferencias individuales",
    "G1. PLAN": "7.3 Módulos pendientes", "H. RESUL": "8 h) Calificación mínima por resultado de aprendizaje",
    "I. PLAN ": "9 i) Desdobles", "J. MATER": "10 j) Materiales y recursos didácticos",
    "K. ACTIV": "11 k) Actividades complementarias y extraescolares", "L. MEDID": "12 l) Proyectos e itinerarios bilingües",
    "M. MECAN": "13 m) Seguimiento y valoración", "N. PLAN ": "14 n) Plan de contingencia",
}
NOTA = ("Los apartados siguen las letras a) a n) del artículo 100.2 del Decreto 91/2024, de 5 de junio, del Gobierno de Aragón "
        "(BOA núm. 109, de 6 de junio de 2024), en la redacción del Decreto 107/2025, de 10 de septiembre (BOA núm. 181, de 18 de "
        "septiembre de 2025). Los títulos están resumidos; el texto de la norma abre cada apartado.")


def main():
    doc = Document(RUTA)
    body = doc.element.body
    pars = lambda: [Paragraph(p, doc) for p in body.findall(qn("w:p"))]  # noqa: E731
    if any(p.text.startswith("1 a) ") for p in pars()):
        return print("ya estaba hecho")

    def poner(p, texto):
        runs = [r for r in p.runs if r.text]
        runs[0].text = texto
        for r in runs[1:]:
            r._r.getparent().remove(r._r)

    def busca(ini):
        r = [p for p in pars() if p.text.strip().startswith(ini)]
        assert len(r) == 1, (ini, len(r))
        return r[0]

    def quita(*ps):
        for p in ps:
            p._p.getparent().remove(p._p)

    def nuevo(modelo, texto, antes_de):
        p = Paragraph(copy.deepcopy(modelo._p), doc)
        for m in p._p.findall(qn("w:bookmarkStart")) + p._p.findall(qn("w:bookmarkEnd")):
            p._p.remove(m)
        antes_de._p.addprevious(p._p)
        poner(p, texto)
        return p

    def bloque(ini, fin):
        """Párrafos desde el título `ini` hasta justo antes de `fin`."""
        todos = pars()
        a = next(i for i, p in enumerate(todos) if p._p is ini._p)
        b = next(i for i, p in enumerate(todos) if p._p is fin._p)
        return todos[a:b]

    tit = {k: busca(k) for k in TITULOS}
    h2 = tit["C1. CONT"]

    # 1 a): sin la lista de unidades, que ya está en la tabla de 3.1
    uds = busca("{{ texto_uds_modulo }}")
    todos = pars()
    i = next(n for n, p in enumerate(todos) if p._p is uds._p)
    assert "list_uf_items" in todos[i + 1].text and "endfor" in todos[i + 3].text
    quita(*todos[i - 1:i + 4])
    # 2 b): fuera el aviso del salto de página, que se imprimía
    b = bloque(tit["B. RESUL"], tit["C. SECUE"])
    k = next(n for n, p in enumerate(b) if "{{ texto_feoe }}" in p.text)
    quita(*b[k + 1:])
    # 3 c)
    c = bloque(tit["C. SECUE"], tit["C1. CONT"])
    nuevo(h2, "3.1 Unidades didácticas, horas y pesos", next(p for p in c if p.text.startswith("Los Contenidos, estructurados")))
    quita(next(p for p in c if p.text.startswith("Esta tabla relaciona cada una")))
    nuevo(h2, "3.2 Objetivos generales y competencias", next(p for p in c if "in list_og_ud" in p.text))
    c1 = bloque(tit["C1. CONT"], tit["C2. CRIT"])
    k = next(n for n, p in enumerate(c1) if "{{ ud }}" in p.text)
    quita(*c1[k + 2:])                                                   # segunda lista de unidades
    quita(next(p for p in c1 if p.text.strip() == "UNIDADES DIDÁCTICAS"))
    # 6 f): procedimientos, tabla de instrumentos con sus criterios y, detrás, la calificación
    calif, e1 = bloque(tit["C3. CRIT"], tit["D. PRINC"]), bloque(tit["E1. ATEN"], tit["F. PROCE"])
    t = busca("{{ texto_procedimientos_instrumentos }}")
    nuevo(h2, "6.1 Instrumentos y criterios que evalúan", t)
    nuevo(t, "[[TABLA_INSTRUMENTOS_CE]]", tit["G. ACTIV"])
    for p in calif:
        tit["G. ACTIV"]._p.addprevious(p._p)
    p = next(x for x in calif if x.text.startswith("El alumnado debe tener un nivel de asistencia"))
    poner(p, "El alumnado debe tener un nivel de asistencia superior al {{ p_asistencia }} % para no perder el derecho a la evaluación continua. {{ texto_perdida_c3 }}")
    p = next(x for x in calif if "{{ texto_criterios_calificacion }}" in x.text)
    for n in p._p.findall(".//" + qn("w:numPr")):
        n.getparent().remove(n)
    # 7 g): recuperación, diferencias individuales y pendientes
    nuevo(h2, "7.1 Recuperación y refuerzo", next(p for p in pars() if "in list_g %" in p.text))
    for p in e1:
        tit["G1. PLAN"]._p.addprevious(p._p)
    for k, texto in TITULOS.items():
        poner(tit[k], texto)

    # Un título no se queda solo al pie de la página
    for nombre in ("Heading 1", "Heading 2"):
        doc.styles[nombre].paragraph_format.keep_with_next = True
    # Estilos del índice: sin ellos Word pone los suyos, con más aire, y no cabe en una página
    from docx.enum.style import WD_STYLE_TYPE
    from docx.shared import Cm, Pt
    for nivel, sangria in ((1, 0), (2, 0.6)):
        e = doc.styles.add_style(f"toc {nivel}", WD_STYLE_TYPE.PARAGRAPH, builtin=True)
        e.base_style = doc.styles["Normal"]
        e.paragraph_format.left_indent = Cm(sangria)
        e.paragraph_format.space_before, e.paragraph_format.space_after = Pt(0), Pt(3)
        e.paragraph_format.line_spacing = 1.0
        e.font.size = Pt(10)

    # Nota e índice
    poner(busca("Actualizado al BOA"), NOTA)
    quita(busca("Para facilitar la lectura, se han simplificado"))
    indice = body.find(qn("w:sdt")).find(qn("w:sdtContent"))
    lineas = indice.findall(qn("w:p"))
    campo = next(x for x in lineas[0].iter(qn("w:instrText")))
    campo.text = ' TOC \\o "1-2" \\h \\z \\u '
    uno, dos = lineas[1], lineas[3]
    inicio = [r for r in lineas[0].findall(qn("w:r"))]                    # begin, instrucción y separate
    fin = next(r for r in indice.iter(qn("w:r")) if r.find(qn("w:fldChar")) is not None and r.find(qn("w:fldChar")).get(qn("w:fldCharType")) == "end")
    ultimo = next(fin.iterancestors(qn("w:p")))
    uno, dos = copy.deepcopy(uno), copy.deepcopy(dos)
    fin = copy.deepcopy(fin)
    for x in list(indice):
        indice.remove(x)
    titulos = [p for p in pars() if p.style.name in ("Heading 1", "Heading 2") and p.text.strip()]
    for n, p in enumerate(titulos):
        x = copy.deepcopy(uno if p.style.name == "Heading 1" else dos)
        enlace = x.find(qn("w:hyperlink"))
        runs = enlace.findall(qn("w:r"))
        runs[0].find(qn("w:t")).text = p.text
        for r in runs[1:]:
            enlace.remove(r)                                               # el número lo pone Word al abrir
        marca = f"_pdigual{n}"
        enlace.set(qn("w:anchor"), marca)
        ini, cierre = OxmlElement("w:bookmarkStart"), OxmlElement("w:bookmarkEnd")
        for e in (ini, cierre):
            e.set(qn("w:id"), str(9000 + n))
        ini.set(qn("w:name"), marca)
        p.runs[0]._r.addprevious(ini)
        p._p.append(cierre)
        if n == 0:
            for r in reversed(inicio):
                x.insert(1 if x.find(qn("w:pPr")) is not None else 0, copy.deepcopy(r))
        indice.append(x)
    indice.findall(qn("w:p"))[-1].append(fin)
    # Una sola línea en blanco entre la nota y el índice, y ninguna de sobra en la calificación
    todos = pars()
    n = next(k for k, p in enumerate(todos) if p.text == NOTA)
    quita(todos[n + 1])
    todos = pars()
    n = next(k for k, p in enumerate(todos) if p.text.startswith("Se realiza una evaluación por trimestre"))
    quita(*[p for p in todos[n + 1:n + 3] if not p.text.strip()])
    # Página nueva para el apartado 1 y nada de títulos vacíos
    for p in pars():
        if p.style.name.startswith("Heading") and not p.text.strip():
            quita(p)
    ajustes = doc.settings.element
    if ajustes.find(qn("w:updateFields")) is None:
        x = OxmlElement("w:updateFields")
        x.set(qn("w:val"), "true")
        ajustes.insert_element_before(x, "w:hdrShapeDefaults", "w:footnotePr", "w:endnotePr", "w:compat", "w:docVars", "w:rsids", "m:mathPr",
                                      "w:themeFontLang", "w:clrSchemeMapping", "w:shapeDefaults", "w:decimalSymbol", "w:listSeparator")
    doc.save(RUTA)
    print("hecho", len(titulos), "títulos")


if __name__ == "__main__":
    main()
