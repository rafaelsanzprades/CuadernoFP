"""
Helpers de tablas python-docx compartidos entre generadores de PD (PD- y PD=).

Construir la tabla directamente con python-docx (en vez de una tabla estática
en la plantilla docxtpl) es lo que permite que tenga tantas filas como haga
falta y que el ancho de columna se controle de forma fiable — ver el propio
comentario de insertar_tabla_instrumentos sobre el bug de table.columns[i].width.
"""

import re

from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_SECTION, WD_ORIENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

TEXTO_ESTIMACION_PLANIFICACION = (
    "Esta previsión se calcula día a día con el calendario de festivos y el horario semanal "
    "que ya tienes registrados — no es una estimación proporcional. Cambiará si el calendario "
    "oficial del curso o la distribución definitiva del horario semanal todavía no están "
    "completos."
)


def aplicar_bordes_rejilla(table):
    """Aplica bordes de cuadrícula a `table` a mano (equivalente al estilo
    'Table Grid') en vez de asignar table.style — no todas las plantillas
    tienen ese estilo activado (la del BOA no lo trae), así que confiar en
    el nombre de estilo rompe con KeyError en cuanto cambia la plantilla."""
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        el = OxmlElement(f'w:{edge}')
        el.set(qn('w:val'), 'single')
        el.set(qn('w:sz'), '4')
        el.set(qn('w:space'), '0')
        el.set(qn('w:color'), '000000')
        borders.append(el)
    tbl_pr.append(borders)


def insertar_tabla_instrumentos(doc, paragraph, list_instrumentos, pond_1t, pond_2t, pond_3t):
    """
    Inserta, justo después de `paragraph`, la tabla "Instrumento | 1er/2º/3er
    Tri." (9+3+3+3cm, columnas 2-4 centradas) y elimina `paragraph` (se asume
    que solo contenía el marcador de posición, ya vacío en este punto) para
    que no quede una línea en blanco antes de la tabla.
    """
    table = doc.add_table(rows=1 + len(list_instrumentos), cols=4)
    aplicar_bordes_rejilla(table)

    # 18 cm de ancho total = 21 cm (A4) - 2 cm izq. - 1 cm der.
    col_widths = [Cm(9.0), Cm(3.0), Cm(3.0), Cm(3.0)]
    for i, w in enumerate(col_widths):
        table.columns[i].width = w
    # table.columns[i].width por sí solo no basta: Word respeta el ancho de
    # cada celda (tcW) por encima del gridCol de la tabla, así que hay que
    # fijarlo también celda a celda, en todas las filas.
    for row in table.rows:
        for i, w in enumerate(col_widths):
            row.cells[i].width = w

    hdr_cells = table.rows[0].cells
    hdr_cells[0].text = "Instrumento"
    for i, (tri, pond) in enumerate((("1er", pond_1t), ("2º", pond_2t), ("3er", pond_3t)), 1):
        hdr_cells[i].text = f"{tri} Tri." + (f" ({pond}%)" if pond not in (None, "") else "")

    for i, cell in enumerate(hdr_cells):
        for hp in cell.paragraphs:
            if i > 0:
                hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for r in hp.runs:
                r.bold = True
                r.font.name = 'Arial'
                r.font.size = Pt(9)
                r.font.color.rgb = RGBColor(0, 0, 0)

    for i, instr in enumerate(list_instrumentos):
        row_cells = table.rows[i + 1].cells
        row_cells[0].text = instr.get("nombre", "")
        row_cells[1].text = instr.get("pct_1t", "")
        row_cells[2].text = instr.get("pct_2t", "")
        row_cells[3].text = instr.get("pct_3t", "")

        for j, cell in enumerate(row_cells):
            for cp in cell.paragraphs:
                if j > 0:
                    cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                for r in cp.runs:
                    r.font.name = 'Arial'
                    r.font.size = Pt(9)
                    r.font.color.rgb = RGBColor(0, 0, 0)

    paragraph._p.addnext(table._tbl)
    paragraph._p.getparent().remove(paragraph._p)
    return table


def _shade_cell(cell, hex_color):
    shd = OxmlElement('w:shd')
    shd.set(qn('w:fill'), hex_color)
    cell._tc.get_or_add_tcPr().append(shd)


def insertar_tabla_planificacion(doc, df_ud, info_fechas, horario, calendar_notes, formato_alumnado=False, ccaa=""):
    """
    Añade al final de `doc`, en una nueva sección apaisada, la previsión de
    planificación mensual: Tri. | UD | Prev. total | Prev. por mes, con la
    fila FEOE colocada por orden cronológico (no siempre al final).

    A diferencia de /sesiones?tab=avance-ud (PlanificacionMensualTab.tsx),
    que muestra Prv/Imp/%Imp/Prv porque es una herramienta de seguimiento
    día a día, esta página del PD es solo una previsión — un documento que
    normalmente se entrega antes de empezar a impartir el módulo, así que no
    tiene sentido mostrar una columna "impartido" (a petición de Rafael:
    "es una previsión... solo se debe mostrar una columna la llamada Prev.").
    Por eso una sola columna por mes, en vez de la pareja Prv/Imp.

    Recalcula el reparto con planning_generator.generate_planning() — el
    port a Python de planningGenerator.ts — en vez de leer el df_sgmt
    guardado en curso_data: esa página nunca lee el snapshot guardado, lo
    recalcula en cada render a partir de df_ud + info_fechas + horario +
    calendar_notes, así que el snapshot puede estar desactualizado respecto
    a esos datos de origen. Recalcular aquí es lo único que garantiza que el
    PD coincide con lo que ve el profesorado en la app.

    La sección apaisada es necesaria porque la tabla tiene 13 columnas
    (3 fijas + 10 meses); doc.sections[0] no sirve porque solo controla
    la orientación de todo el documento, no de un tramo — de ahí
    doc.add_section(WD_SECTION.NEW_PAGE) + orientación propia de esa sección.
    """
    from planning_generator import generate_planning, MESES_DISPLAY as meses_display

    df_ud = df_ud or []
    filas = generate_planning(df_ud, info_fechas, horario, calendar_notes)

    section = doc.add_section(WD_SECTION.NEW_PAGE)
    _seguir_numeracion(section)
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width, section.page_height = section.page_height, section.page_width
    section.left_margin = Cm(1.5)
    section.right_margin = Cm(1.5)
    section.top_margin = Cm(1.5)
    section.bottom_margin = Cm(1.5)

    # formato_alumnado (PD-): títulos y cifras más grandes para leerse bien en el folio, sin la nota de estimación.
    titulo = _titulo_anexo(doc, "Previsión de planificación mensual", level=1)
    if formato_alumnado:
        for r in titulo.runs:
            r.font.name = 'Arial'
            r.font.size = Pt(12)
    else:
        p_nota = doc.add_paragraph(TEXTO_ESTIMACION_PLANIFICACION)
        for r in p_nota.runs:
            r.italic = True
            r.font.size = Pt(8)
            r.font.color.rgb = RGBColor(0x55, 0x55, 0x55)
    tam_cab, tam_ud, tam_mes = (12, 10, 12) if formato_alumnado else (8, 8, 7)

    N_FIXED = 3  # Tri., UD, Prev.
    n_cols = N_FIXED + len(meses_display)

    ud_desc_map = {str(ud.get("id_ud", "")): ud.get("desc_ud", "") for ud in df_ud}

    def _ud_label(fila):
        uid = str(fila.get("id_ud", ""))
        if uid == "Sin docencia":
            return uid
        desc = fila.get("desc_ud") or ud_desc_map.get(uid, "")
        return f"{uid}. {desc}" if desc else uid

    table = doc.add_table(rows=1 + len(filas), cols=n_cols)
    aplicar_bordes_rejilla(table)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.allow_autofit = False

    HEADER_BG = "F0F0F0"

    def set_cell(cell, text, bold=False, size=8, align=WD_ALIGN_PARAGRAPH.CENTER):
        cell.text = ""
        p = cell.paragraphs[0]
        p.alignment = align
        run = p.add_run(str(text))
        run.bold = bold
        run.font.name = 'Arial'
        run.font.size = Pt(size)

    headers = ["Tri.", con_nombre_unidad("UD. Unidad didáctica", ccaa), "Prev."] + list(meses_display)
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell(cell, h, bold=True, size=tam_cab, align=(WD_ALIGN_PARAGRAPH.LEFT if i == 1 else WD_ALIGN_PARAGRAPH.CENTER))
        _shade_cell(cell, HEADER_BG)

    for r_idx, fila in enumerate(filas):
        r = 1 + r_idx
        ev = fila.get("ev")
        horas_ud = fila.get("horas_ud", 0) or 0

        set_cell(table.rows[r].cells[0], f"{ev}ª" if ev else "", bold=True, size=tam_cab)
        set_cell(table.rows[r].cells[1], _ud_label(fila), bold=True, size=tam_ud, align=WD_ALIGN_PARAGRAPH.LEFT)
        set_cell(table.rows[r].cells[2], (int(horas_ud) if float(horas_ud).is_integer() else horas_ud) if horas_ud else "", bold=True, size=tam_cab)
        for mi, m in enumerate(meses_display):
            prv = int(fila.get(f"{m}_Prv", 0) or 0)
            set_cell(table.rows[r].cells[N_FIXED + mi], prv if prv else "", size=tam_mes)

    col_widths = [Cm(1.2), Cm(8.5), Cm(1.5)] + [Cm(1.5)] * len(meses_display)
    if formato_alumnado:
        col_widths = [Cm(1.2), Cm(10.0), Cm(1.6)] + [Cm(1.2)] * len(meses_display)
    for row in table.rows:
        for i, w in enumerate(col_widths):
            row.cells[i].width = w


# ── Datos de la app que antes no llegaban a ningún documento (localidad, provincia, comunidad, sesiones, proyectos y
#    retos, actividades de evaluación y régimen dual). Los tres generadores de PD los usan desde aquí.

CCAA_NOMBRES = {
    "andalucia": "Andalucía", "aragon": "Aragón", "asturias": "Principado de Asturias", "baleares": "Islas Baleares",
    "canarias": "Canarias", "cantabria": "Cantabria", "cataluna": "Cataluña", "extremadura": "Extremadura", "galicia": "Galicia",
    "madrid": "Comunidad de Madrid", "murcia": "Región de Murcia", "navarra": "Comunidad Foral de Navarra",
    "valencia": "Comunidad Valenciana", "ceuta": "Ceuta", "melilla": "Melilla", "larioja": "La Rioja", "la-rioja": "La Rioja",
    "castilla-la-mancha": "Castilla-La Mancha", "castilla-y-leon": "Castilla y León", "pais-vasco": "País Vasco",
    "castilla-mancha": "Castilla-La Mancha", "castilla-leon": "Castilla y León",  # ids del desplegable de Contexto
}

# Cómo llama cada comunidad a las partes de la programación. Las que no están aquí: «unidades didácticas».
# Decretos 24/2024 y 25/2024 de Castilla y León, art. 12.4; Resolución de 16-7-2026 de la Comunitat Valenciana, apartado 7.
UNIDAD_APELLIDO = {"castilla-leon": "de trabajo", "castilla-y-leon": "de trabajo", "valencia": "de programación"}
_UNIDAD_RE = re.compile(r"(unidad(?:es)?) (did[aá]cticas?)", re.IGNORECASE)


def con_nombre_unidad(texto, ccaa):
    """«Unidades didácticas» -> «Unidades de trabajo» o «de programación», según la comunidad. Solo para textos de cfp, no del docente."""
    apellido = UNIDAD_APELLIDO.get((ccaa or "").strip().lower())
    if not apellido:
        return texto
    return _UNIDAD_RE.sub(lambda m: f"{m[1]} {apellido.upper() if m[2].isupper() else apellido}", texto)


def adaptar_plantilla_unidades(doc, ccaa):
    """Lo mismo en una plantilla .docx, antes de rellenarla (así no toca lo que haya escrito el docente)."""
    if (ccaa or "").strip().lower() not in UNIDAD_APELLIDO:
        return
    partes = [doc.element.body]
    for s in doc.sections:
        partes += [s.header._element, s.footer._element]
    for parte in partes:
        for p in parte.iter(qn("w:p")):
            trozos = [t for t in p.iter(qn("w:t")) if t.text and next(t.iterancestors(qn("w:p"))) is p]
            if not _UNIDAD_RE.search("".join(t.text for t in trozos)):
                continue
            for t in trozos:
                t.text = con_nombre_unidad(t.text, ccaa)
            entero = "".join(t.text for t in trozos)
            if _UNIDAD_RE.search(entero):  # la expresión está partida en varios trozos: se junta en el primero
                trozos[0].text = con_nombre_unidad(entero, ccaa)
                trozos[0].set(qn("xml:space"), "preserve")
                for t in trozos[1:]:
                    t.text = ""


def nombre_ccaa(valor):
    """«aragon» -> «Aragón». Un valor que no esté en la lista se devuelve legible (o vacío si no hay)."""
    v = (valor or "").strip()
    if not v:
        return ""
    return CCAA_NOMBRES.get(v.lower(), v.replace("-", " ").replace("_", " ").capitalize())


def ubicacion_centro(municipio, provincia):
    """«Zaragoza (Zaragoza)», «Zaragoza», «provincia de Zaragoza» o vacío, según lo que haya escrito el docente."""
    m, p = (municipio or "").strip(), (provincia or "").strip()
    if m and p and m.lower() != p.lower():
        return f"{m} ({p})"
    return m or (f"provincia de {p}" if p else "")


def contenidos_por_ud(df_sesiones):
    """{id_ud: [contenido de cada sesión, en orden]} a partir de Currículo › Secuenciación de UD."""
    res = {}
    for s in sorted(df_sesiones or [], key=lambda x: (str(x.get("id_ud", "")), x.get("Num_Orden") or 0)):
        texto = str(s.get("Contenidos") or "").strip()
        if texto:
            res.setdefault(str(s.get("id_ud", "")), []).append(texto if texto.endswith((".", ";", ":")) else texto + ".")
    return res


_TIPO_ACT = {"teoria": "teoría", "practica": "práctica", "informes": "informes", "tareas": "tareas"}


def letra_ce(id_ce) -> str:
    """«CE1a.», «CE1.a» o «1a» -> «a)»; «CE1.3» -> «3». cfp los guarda con el punto al final y salían en blanco."""
    m = re.search(r"\d\.?([a-zñ]\*?|(?<=\.)\d+)\.?$", str(id_ce or "").strip(), re.IGNORECASE)
    return "" if not m else m[1] + (")" if not m[1].isdigit() else "")


def filas_instrumentos_ce(df_act):
    """[{evaluacion, instrumento, peso, ces}] de Instrumentos › Trimestres. Los criterios son las casillas marcadas («CE1a.»: true)."""
    filas = []
    for a in df_act or []:
        desc = str(a.get("desc_act") or "").strip()
        if a.get("is_active") is False or not desc:
            continue
        tipo = _TIPO_ACT.get(str(a.get("Tipo") or "").lower(), str(a.get("Tipo") or "").lower())
        if tipo and re.sub(r"\W+", " ", re.sub(r"\s*\([^)]*\)\s*$", "", tipo)).strip() in re.sub(r"\W+", " ", desc.lower()):
            tipo = ""  # el tipo ya está en la descripción
        tri = str(a.get("tri_act") or "")
        filas.append({"evaluacion": f"{tri[0]}ª" if tri[:1].isdigit() else tri, "instrumento": f"{desc} ({tipo})" if tipo else desc,
                      "peso": f"{_numero(a.get('peso_act'))} %" if _numero(a.get("peso_act")) else "",
                      "ces": [k for k, v in a.items() if v is True and re.match(r"CE\s*\d", k)]})
    return sorted(filas, key=lambda f: f["evaluacion"] or "z")


def insertar_tabla_instrumentos_ce(parrafo, df_act, df_ce):
    """Tabla «Evaluación | Instrumento | Peso | Criterios» en lugar de `parrafo` (letra f del art. 100.2). Las celdas iguales seguidas se unen."""
    doc = parrafo.part.document
    filas = filas_instrumentos_ce(df_act)
    if filas:
        sin_marcar = "[[ Indica aquí los criterios que evalúa. ]]"
        datos = [(f["evaluacion"], f["instrumento"], f["peso"], criterios_compactos(", ".join(f["ces"])) or sin_marcar) for f in filas]
        s = doc.sections[0]
        ancho = (s.page_width - s.left_margin - s.right_margin) / 360000
        anchos = [1.2, 5.6, 1.6]
        anchos.append(ancho - sum(anchos))
        tabla = doc.add_table(rows=1 + len(datos), cols=4)
        aplicar_bordes_rejilla(tabla)
        tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
        tabla.autofit = False
        for i, fila in enumerate([("Ev.", "Instrumento", "Peso", "Criterios que evalúa")] + datos):
            for j, x in enumerate(fila):
                _celda(tabla.rows[i].cells[j], x, negrita=i == 0, centro=j in (0, 2))
                tabla.rows[i].cells[j].width = Cm(anchos[j])
        for j in (0, 3):
            i = 0
            while i < len(datos):
                k = i
                while k + 1 < len(datos) and datos[k + 1][0] == datos[i][0] and datos[k + 1][j] == datos[i][j]:
                    k += 1
                if k > i:
                    for n in range(i + 1, k + 1):
                        tabla.rows[n + 1].cells[j].text = ""
                    celda = tabla.rows[i + 1].cells[j].merge(tabla.rows[k + 1].cells[j])
                    _celda(celda, datos[i][j], centro=j == 0)
                i = k + 1
        _repetir_cabecera(tabla)
        no_partir_tabla(tabla)
        parrafo._p.addprevious(tabla._tbl)
        usados = {re.sub(r"[\s.]", "", x).lower() for f in filas for x in f["ces"]}
        sueltos = [str(c.get("id_ce")) for c in df_ce or [] if c.get("id_ce") and re.sub(r"[\s.]", "", str(c["id_ce"])).lower() not in usados]
        if usados and sueltos:
            parrafo.text = f"[[ Ningún instrumento evalúa estos criterios: {criterios_compactos(', '.join(sueltos))}. ]]"
            return
    parrafo.text = ""


def separar_lineas(doc):
    """Un texto de varias líneas entra por la plantilla en un solo párrafo: justificado, Word separa las palabras de cada línea para
    llenar el ancho. Cada línea pasa a ser un párrafo, y las de una tabla pegada (con tabuladores) vuelven a ser tabla."""
    import copy
    from docx.text.paragraph import Paragraph
    for p in list(doc.paragraphs):
        saltos = p._p.xpath("./w:r/w:br[not(@w:type)]")
        if not saltos:
            continue
        if p._p.xpath(".//w:drawing|.//w:fldChar"):
            continue
        for bloque in lineas_y_tablas(lineas_de(p.text)):
            if isinstance(bloque, str):
                q = copy.deepcopy(p._p)
                p._p.addprevious(q)
                q = Paragraph(q, p._parent)
                primero = q.runs[0]
                for r in q.runs[1:]:
                    r._r.getparent().remove(r._r)
                primero.text = bloque
                for n in q._p.findall(".//" + qn("w:numPr")):
                    n.getparent().remove(n)
            else:
                p._p.addprevious(tabla_de_texto(doc, bloque)._tbl)
                p._p.addprevious(OxmlElement("w:p"))
        p._p.getparent().remove(p._p)
    for p in doc.paragraphs:
        if "http" in p.text:  # una dirección larga no se parte y estira la línea de antes
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT


def proyectos_retos(df_tareas):
    """Proyectos y retos de Currículo › Proyectos y retos, como dicts con tipo, título, reto, RA, instrumento y descripción."""
    from helpers_catalogo import INSTRUMENTOS_LABELS
    res = []
    for t in df_tareas or []:
        titulo = str(t.get("Nombre_Tarea") or "").strip()
        if not titulo:
            continue
        reto = str(t.get("Reto") or "").strip()
        res.append({
            "tipo": "Reto" if reto else "Proyecto",
            "titulo": titulo,
            "reto": reto,
            "ra": str(t.get("RA_Asociados") or "").strip(),
            "instrumento": INSTRUMENTOS_LABELS.get(str(t.get("Instrumento") or "").strip(), str(t.get("Instrumento") or "").strip()),
            "descripcion": str(t.get("desc_act") or "").strip(),
        })
    return res


def regimen_dual_texto(dual_regimen, tipo_dual=""):
    """«general» / «intensivo» si el módulo es dual (Identificación, o el tipo del Periodo FEOE si ahí se eligió intensiva); si no, ''."""
    d = (dual_regimen or "").strip().lower()
    if d in ("general", "intensivo"):
        return d
    return ""


def criterios_compactos(texto):
    """«CE1a, CE1b, CE3f» -> «CE1 (a, b); CE3 (f)». Lo que no tenga esa forma se deja como está."""
    por_ra, resto = {}, []
    for x in re.split(r"[,;]\s*", str(texto or "")):
        m = re.fullmatch(r"\s*(?:CE)?\s*(\d+)\.?\s*([a-zñ]\*?)\.?\s*", x, re.IGNORECASE)
        if m:
            letras = por_ra.setdefault(int(m[1]), [])
            if m[2].lower() not in letras:
                letras.append(m[2].lower())
        elif x.strip():
            resto.append(x.strip())
    return "; ".join([f"CE{n} ({', '.join(sorted(v))})" for n, v in sorted(por_ra.items())] + resto)


def _numero(n):
    """18.0 -> «18»; 2.5 -> «2,5»; vacío si no hay."""
    try:
        return f"{float(n):.2f}".rstrip("0").rstrip(".").replace(".", ",")
    except (TypeError, ValueError):
        return ""


def _seguir_numeracion(seccion):
    """Una sección nueva copia los ajustes de la anterior, también «empezar en la página 1»: los anexos salían como «2 de 32»."""
    for x in seccion._sectPr.findall(qn("w:pgNumType")):
        x.attrib.pop(qn("w:start"), None)


def _titulo_anexo(doc, texto, level=1):
    """Título de anexo: a la izquierda (justificado, uno de dos líneas sale estirado) y sin el resaltado amarillo que trae el estilo en PD=."""
    p = doc.add_heading(texto, level=level)
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    for r in p.runs:
        marca = OxmlElement("w:highlight")
        marca.set(qn("w:val"), "none")
        r._r.get_or_add_rPr().append(marca)
    return p


def _abrir_anexo(doc, titulo):
    """Título de anexo en página nueva y vertical. Devuelve el ancho útil en cm."""
    ultima = doc.sections[-1]
    if ultima.orientation == WD_ORIENT.LANDSCAPE or ultima.page_width > ultima.page_height:
        s = doc.add_section(WD_SECTION.NEW_PAGE)  # la previsión mensual de PD= va apaisada
        _seguir_numeracion(s)
        s.orientation = WD_ORIENT.PORTRAIT
        s.page_width, s.page_height = s.page_height, s.page_width
        s.left_margin = s.right_margin = s.top_margin = s.bottom_margin = Cm(1.5)
        _titulo_anexo(doc, titulo, level=1)
    else:
        _titulo_anexo(doc, titulo, level=1).paragraph_format.page_break_before = True
    s = doc.sections[-1]
    return (s.page_width - s.left_margin - s.right_margin) / 360000


def _celda(cell, texto, negrita=False, centro=False):
    cell.text = str(texto or "")
    for p in cell.paragraphs:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER if centro else WD_ALIGN_PARAGRAPH.LEFT
        for r in p.runs:
            r.bold = negrita
            r.font.name = "Arial"
            r.font.size = Pt(8)
            r.font.color.rgb = RGBColor(0, 0, 0)


def _repetir_cabecera(tabla):
    rep = OxmlElement("w:tblHeader")
    rep.set(qn("w:val"), "true")
    tabla.rows[0]._tr.get_or_add_trPr().append(rep)
    for fila in tabla.rows[1:]:
        fila._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))


def no_partir_tabla(tabla):
    """Una tabla que cabe en una página no se corta entre dos: cada fila va con la siguiente."""
    if len(tabla.rows) <= 25:
        for fila in tabla.rows[:-1]:
            for p in fila._tr.iter(qn("w:p")):
                pr = p.get_or_add_pPr()
                if pr.find(qn("w:keepNext")) is None:
                    pr._insert_keepNext(OxmlElement("w:keepNext"))


def tabla_de_texto(doc, filas):
    """Tabla con la primera fila de cabecera; cada columna, según lo que lleva. `filas`: listas de textos del mismo largo."""
    s = doc.sections[-1]
    ancho = (s.page_width - s.left_margin - s.right_margin) / 360000
    tabla = doc.add_table(rows=len(filas), cols=len(filas[0]))
    aplicar_bordes_rejilla(tabla)
    tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
    tabla.autofit = False
    if len(filas[0]) > 8:  # con muchas columnas, el margen de cada celda se come el sitio de los números
        margenes = OxmlElement("w:tblCellMar")
        for lado in ("left", "right"):
            m = OxmlElement(f"w:{lado}")
            m.set(qn("w:w"), "30")
            m.set(qn("w:type"), "dxa")
            margenes.append(m)
        pr = tabla._tbl.tblPr
        for viejo in pr.findall(qn("w:tblCellMar")):
            pr.remove(viejo)
        look = pr.find(qn("w:tblLook"))
        look.addprevious(margenes) if look is not None else pr.append(margenes)
    pesos = [max(3, min(40, max(len(f[j].strip()) for f in filas))) for j in range(len(filas[0]))]
    for i, fila in enumerate(filas):
        for j, x in enumerate(fila):
            _celda(tabla.rows[i].cells[j], x.strip(), negrita=i == 0)
            tabla.rows[i].cells[j].width = Cm(ancho * pesos[j] / sum(pesos))
    _repetir_cabecera(tabla)
    return tabla


def insertar_desarrollo_unidades(doc, unidades, df_sesiones, ccaa=""):
    """
    Anexo con el desarrollo de cada unidad: sus objetivos, agrupamientos y formación transversal (rueda de la unidad en
    Currículo › Secuenciación) y la tabla de sesiones con el tipo, el peso de cada instrumento, sus criterios y las horas.
    `unidades`: [{num, id, titulo, horas, evaluacion, ra, ud}]. Sin sesiones ni textos, no añade nada.
    """
    por_ud = {}
    for s in sorted(df_sesiones or [], key=lambda x: (str(x.get("id_ud", "")), x.get("Num_Orden") or 0)):
        por_ud.setdefault(str(s.get("id_ud", "")), []).append(s)
    campos = (("Intencion_Educativa", "Intención educativa"), ("Agrupamientos", "Agrupamientos"), ("Transversalidad", "Formación transversal"))
    if not any(por_ud.get(u["id"]) or any(str(u["ud"].get(k) or "").strip() for k, _ in campos) for u in unidades):
        return
    ancho = _abrir_anexo(doc, con_nombre_unidad("Anexo. Desarrollo de las unidades didácticas", ccaa))
    for u in unidades:
        _titulo_anexo(doc, f"UD {u['num']}. {u['titulo']}", level=2)
        datos = [x for x in (f"{u['horas']} horas" if u["horas"] else "", u["evaluacion"], f"Peso en la nota: {u['ra']}" if u["ra"] else "") if x]
        if datos:
            doc.add_paragraph(". ".join(datos) + ".")
        for clave, rotulo in campos:
            texto = str(u["ud"].get(clave) or "").strip()
            if texto:
                con_rotulo = texto if re.match(r"(objetivos|intenci[oó]n)[^.:]{0,30}:", texto, re.IGNORECASE) else f"{rotulo}: {texto}"
                doc.add_paragraph(con_rotulo)
        sesiones = por_ud.get(u["id"]) or []
        if not sesiones:
            continue
        cab = ["Nº", "Tipo", "Contenidos", "IE (%)", "Criterios de evaluación", "H."]
        anchos = [0.9, 1.8, 0, 1.3, 4.2, 1.0]
        anchos[2] = ancho - sum(anchos)
        tabla = doc.add_table(rows=1 + len(sesiones) + 1, cols=len(cab))
        aplicar_bordes_rejilla(tabla)
        tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
        tabla.autofit = False
        for i, x in enumerate(cab):
            _celda(tabla.rows[0].cells[i], x, negrita=True, centro=i not in (2, 4))
        for fila, s in zip(tabla.rows[1:], sesiones):
            for i, x in enumerate((_numero(s.get("Num_Orden")), s.get("Tipo_Actividad"), s.get("Contenidos"), _numero(s.get("IE")),
                                   criterios_compactos(s.get("RA_CE")), _numero(s.get("Horas")))):
                _celda(fila.cells[i], x, centro=i not in (2, 4))
        suma = lambda k: _numero(sum(float(s.get(k) or 0) for s in sesiones))  # noqa: E731
        for i, x in enumerate(("", "", "Total", suma("IE") if any(s.get("IE") for s in sesiones) else "", "", suma("Horas"))):
            _celda(tabla.rows[-1].cells[i], x, negrita=True, centro=i not in (2, 4))
        _repetir_cabecera(tabla)
        for fila in tabla.rows:
            for i, w in enumerate(anchos):
                fila.cells[i].width = Cm(w)
        doc.add_paragraph()


def _puntos(n):
    try:
        t = f"{float(n):.2f}".rstrip("0").rstrip(".").replace(".", ",")
    except (TypeError, ValueError):
        return ""
    return f"{t} punto" if t == "1" else f"{t} puntos"


def insertar_anexo_rubricas(doc, df_rubricas, df_act):
    """
    Añade al final de `doc` el anexo «Rúbricas»: una tabla por rúbrica (criterios en filas, niveles en columnas)
    y las actividades que la usan (df_act.rubrica_id). Sin rúbricas con criterios, no añade nada.
    """
    rubricas = [r for r in (df_rubricas or []) if r.get("criterios")]
    if not rubricas:
        return
    ultima = doc.sections[-1]
    if ultima.orientation == WD_ORIENT.LANDSCAPE or ultima.page_width > ultima.page_height:
        s = doc.add_section(WD_SECTION.NEW_PAGE)  # la previsión mensual de PD= va apaisada
        _seguir_numeracion(s)
        s.orientation = WD_ORIENT.PORTRAIT
        s.page_width, s.page_height = s.page_height, s.page_width
        s.left_margin = s.right_margin = s.top_margin = s.bottom_margin = Cm(1.5)
        titulo = _titulo_anexo(doc, "Anexo. Rúbricas", level=1)
    else:
        titulo = _titulo_anexo(doc, "Anexo. Rúbricas", level=1)
        titulo.paragraph_format.page_break_before = True
    ancho = (doc.sections[-1].page_width - doc.sections[-1].left_margin - doc.sections[-1].right_margin) / 360000

    def celda(cell, texto, negrita=False, centro=False):
        cell.text = str(texto or "")
        for p in cell.paragraphs:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if centro else WD_ALIGN_PARAGRAPH.LEFT
            for r in p.runs:
                r.bold = negrita
                r.font.name = "Arial"
                r.font.size = Pt(8)
                r.font.color.rgb = RGBColor(0, 0, 0)

    for rub in rubricas:
        _titulo_anexo(doc, rub.get("nombre") or "Rúbrica", level=2)
        if (rub.get("descripcion") or "").strip():
            doc.add_paragraph(rub["descripcion"].strip())
        usos = {}
        for a in df_act or []:
            if a.get("rubrica_id") and a.get("rubrica_id") == rub.get("id_rubrica") and a.get("is_active") is not False:
                tri = str(a.get("tri_act") or "")[:1]
                usos.setdefault(a.get("desc_act") or a.get("Tipo") or a.get("id_act") or "", []).append(f"{tri}ª" if tri.isdigit() else "")
        if usos:
            partes = []
            for nombre, evs in usos.items():
                evs = sorted({e for e in evs if e})
                partes.append(f"{nombre} ({', '.join(evs)} evaluación)" if evs else nombre)
            doc.add_paragraph("Se usa en: " + "; ".join(partes) + ".")
        n = max(len(c.get("niveles") or []) for c in rub["criterios"])
        tabla = doc.add_table(rows=1 + len(rub["criterios"]), cols=1 + n)
        aplicar_bordes_rejilla(tabla)
        tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
        tabla.autofit = False
        primera = ancho if not n else min(4.5, ancho / 3)
        anchos = [Cm(primera)] + [Cm((ancho - primera) / n)] * n if n else [Cm(primera)]
        celda(tabla.rows[0].cells[0], "Criterio", negrita=True)
        for i in range(n):
            celda(tabla.rows[0].cells[1 + i], f"Nivel {i + 1}", negrita=True, centro=True)
        rep = OxmlElement("w:tblHeader")
        rep.set(qn("w:val"), "true")
        tabla.rows[0]._tr.get_or_add_trPr().append(rep)
        for fila, c in zip(tabla.rows[1:], rub["criterios"]):
            maximo = _puntos(c.get("puntuacion_maxima"))
            celda(fila.cells[0], (c.get("descripcion") or "") + (f"\nMáximo: {maximo}" if maximo else ""))
            for i, niv in enumerate(c.get("niveles") or []):
                celda(fila.cells[1 + i], "\n".join(x for x in (niv.get("descripcion"), _puntos(niv.get("puntos"))) if x), centro=True)
            no_partir = OxmlElement("w:cantSplit")
            fila._tr.get_or_add_trPr().append(no_partir)
        for fila in tabla.rows:
            for i, w in enumerate(anchos):
                fila.cells[i].width = w
        doc.add_paragraph()


def lineas_de(texto) -> list:
    """Líneas con texto. No se quitan los tabuladores de los lados: son las celdas vacías de una tabla pegada."""
    return [ln.strip(" \r") for ln in str(texto or "").split("\n") if ln.strip()]


def tablas_en_parrafos(doc, lineas):
    """En PD= los textos entran por la plantilla, un párrafo por línea: las filas de una tabla pegada vuelven a ser tabla."""
    filas = {ln for ln in lineas if "\t" in ln}
    pars = list(doc.paragraphs) if filas else []
    i = 0
    while i < len(pars):
        j, n = i, pars[i].text.count("\t")
        while j < len(pars) and pars[j].text in filas and pars[j].text.count("\t") == n:
            j += 1
        if j - i >= 2:
            pars[i]._p.addprevious(tabla_de_texto(doc, [p.text.split("\t") for p in pars[i:j]])._tbl)
            for p in pars[i + 1:j]:
                p._p.getparent().remove(p._p)
            pars[i].text = ""  # separa la tabla de lo que sigue
            i = j
        else:
            i += 1


def lineas_y_tablas(lineas: list) -> list:
    """Una tabla pegada en cfp llega como líneas con tabuladores: dos o más seguidas, con las mismas columnas, vuelven a ser tabla."""
    r, i = [], 0
    while i < len(lineas):
        n = lineas[i].count("\t")
        j = i
        while n and j < len(lineas) and lineas[j].count("\t") == n:
            j += 1
        if n and j - i >= 2:
            r.append([ln.split("\t") for ln in lineas[i:j]])
            i = j
        else:
            r.append(" ".join(lineas[i].split("\t")).strip())
            i += 1
    return r


def insertar_anexos_libres(doc, df_anexos):
    """Anexos que escribe el docente (Contexto › Identificación › Anexos): título y texto, al final del documento y en su orden."""
    anexos = [a for a in df_anexos or [] if isinstance(a, dict) and (str(a.get("titulo") or "").strip() or str(a.get("texto") or "").strip())]
    for i, a in enumerate(anexos):
        titulo = str(a.get("titulo") or "").strip()
        titulo = titulo if re.match(r"anexo\b", titulo, re.IGNORECASE) else f"Anexo. {titulo}" if titulo else "Anexo"
        if i == 0:
            _abrir_anexo(doc, titulo)
        else:
            _titulo_anexo(doc, titulo, level=1)
        for bloque in lineas_y_tablas(lineas_de(a.get("texto"))):
            if isinstance(bloque, str):
                doc.add_paragraph(bloque)
            else:
                tabla_de_texto(doc, bloque)
                doc.add_paragraph()
