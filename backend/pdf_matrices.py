# -*- coding: utf-8 -*-
"""
pdf_matrices.py
PDF A4 apaisado - Matrices RA → UD (sin Criterios de Evaluación).
"""
from helpers_pd_tablas import con_nombre_unidad
import io
import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.platypus import (
    BaseDocTemplate, Frame, PageTemplate,
    Table, TableStyle, Paragraph, Spacer
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from pdf_helpers import esc


def _draw_page_decorations(canv, doc):
    canv.saveState()
    W, H = landscape(A4)
    canv.setFont("Helvetica-Bold", 10)
    canv.setFillColor(colors.HexColor("#777777"))
    canv.drawCentredString(W / 2, H - 1.5 * cm, doc.cal_titulo)
    canv.setFont("Helvetica", 9)
    canv.drawRightString(W - 1 * cm, 1 * cm, doc.cal_pie)
    canv.restoreState()


def _ra_sin_huecos(df_ud):
    """Una unidad sin peso en algún RA llega como NaN y rompía int(): cuenta como 0."""
    if df_ud is None or df_ud.empty:
        return df_ud
    ras = [c for c in df_ud.columns if str(c).startswith("RA")] + [c for c in ("horas_ud",) if c in df_ud.columns]
    return df_ud.assign(**{c: pd.to_numeric(df_ud[c], errors="coerce").fillna(0) for c in ras})


def _build_ra_to_og(info_modulo: dict) -> dict:
    """RA -> lista de ids de OG a los que contribuye. `ra_og_mapping` está
    indexado por posición de OG (mismo formato que usa el frontend en
    RaOgMatrix.tsx), no por su id, así que hay que invertirlo aquí."""
    ogs_raw = info_modulo.get("objetivos_generales", []) or []
    ogs = [{"id": chr(97 + i), "desc": desc} for i, desc in enumerate(ogs_raw)]
    mapping = info_modulo.get("ra_og_mapping", {}) or {}
    ra_to_og: dict = {}
    for idx, og in enumerate(ogs):
        ra_ids = mapping.get(str(idx)) or mapping.get(idx) or []
        for ra_id in ra_ids:
            ra_to_og.setdefault(ra_id, []).append(og["id"])
    return ra_to_og


def generar_pdf_matrices(
    info_modulo: dict,
    df_ra: pd.DataFrame,
    df_ud: pd.DataFrame,
    df_act: pd.DataFrame = None,
):
    buffer = io.BytesIO()
    W, H = landscape(A4)
    left_m   = 2.0 * cm
    right_m  = 1.0 * cm
    top_m    = 2.0 * cm
    bottom_m = 1.5 * cm

    doc = BaseDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=left_m, rightMargin=right_m,
        topMargin=top_m, bottomMargin=bottom_m,
    )

    df_ud = _ra_sin_huecos(df_ud)
    nombre_modulo = info_modulo.get("modulo", "Módulo")
    doc.cal_titulo = f"Matrices RA → UD  ·  {nombre_modulo}"
    doc.cal_pie    = f"{info_modulo.get('centro', '')} ({info_modulo.get('profesorado', '')})"

    frame = Frame(left_m, bottom_m, W - left_m - right_m, H - top_m - bottom_m, id="main")
    doc.addPageTemplates([PageTemplate(id="port", frames=[frame], onPage=_draw_page_decorations)])

    styles = getSampleStyleSheet()
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=14, spaceAfter=8, textColor=colors.black, spaceBefore=4)
    norm = ParagraphStyle("Nor", parent=styles["Normal"], fontSize=9, leading=11, alignment=TA_CENTER)
    normB = ParagraphStyle("NorB", parent=styles["Normal"], fontSize=9, leading=11, fontName="Helvetica-Bold", alignment=TA_CENTER)
    norm_left = ParagraphStyle("NorL", parent=styles["Normal"], fontSize=9, leading=11, alignment=TA_LEFT)
    normB_left = ParagraphStyle("NorBL", parent=styles["Normal"], fontSize=9, leading=11, fontName="Helvetica-Bold", alignment=TA_LEFT)
    sml = ParagraphStyle("Sm", parent=styles["Normal"], fontSize=8, leading=9, alignment=TA_CENTER)
    smlB = ParagraphStyle("SmB", parent=styles["Normal"], fontSize=8, leading=9, fontName="Helvetica-Bold", alignment=TA_CENTER)
    sml_left = ParagraphStyle("SmL", parent=styles["Normal"], fontSize=8, leading=9, alignment=TA_LEFT)

    elements = []

    # ═══════════════════════════════════════════════════════════
    #  SECCIÓN 1: Resultados de Aprendizaje (RA)
    # ═══════════════════════════════════════════════════════════
    elements.append(Paragraph("Resultados de aprendizaje (RA)", h2))

    if not df_ra.empty:
        ra_header = [
            Paragraph("<b>ID-RA</b>", smlB),
            Paragraph("<b>% RA</b>", smlB),
            Paragraph("<b>FEOE</b>", smlB),
            Paragraph("<b>Descripción del Resultado de Aprendizaje</b>", smlB),
        ]

        ra_data = [ra_header]
        total_peso = 0
        for _, row in df_ra.iterrows():
            try:
                peso = float(row.get("peso_ra", 0) or 0)
            except ValueError:
                peso = 0
            total_peso += peso
            is_dual = row.get("is_dual", False)
            ra_data.append([
                Paragraph(f"<b>{row.get('id_ra', '')}</b>", normB),
                Paragraph(f"{peso}", norm),
                Paragraph("✓" if is_dual else "", norm),
                Paragraph(esc(row.get("desc_ra", "")), norm_left),
            ])

        # Fila de totales
        color_total = "#228B22" if total_peso == 100 else "#cc0000"
        ra_data.append([
            Paragraph("<b>TOTAL</b>", normB),
            Paragraph(f"<b><font color='{color_total}'>{total_peso}%</font></b>", normB),
            "",
            "",
        ])

        avail_w = W - left_m - right_m
        ra_col_widths = [2 * cm, 1.5 * cm, 1.5 * cm, avail_w - 5 * cm]

        ra_table = Table(ra_data, colWidths=ra_col_widths, repeatRows=1)
        ra_table.setStyle(TableStyle([
            ("BACKGROUND",    (0, 0), (-1, 0), colors.HexColor("#f0f0f0")),
            ("TEXTCOLOR",     (0, 0), (-1, 0), colors.black),
            ("FONTNAME",      (0, 0), (-1, 0), "Helvetica-Bold"),
            ("LINEBELOW",     (0, 0), (-1, 0), 1.5, colors.HexColor("#222222")),
            ("VALIGN",        (0, 0), (-1, -1), "MIDDLE"),
            ("BOX",           (0, 0), (-1, -1), 1.5, colors.HexColor("#222222")),
            ("GRID",          (0, 0), (-1, -1), 0.5, colors.HexColor("#bbbbbb")),
            ("TOPPADDING",    (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ("LEFTPADDING",   (0, 0), (-1, -1), 4),
            ("RIGHTPADDING",  (0, 0), (-1, -1), 4),
            # Total row
            ("BACKGROUND",    (0, -1), (-1, -1), colors.HexColor("#e8e8e8")),
            ("LINEABOVE",     (0, -1), (-1, -1), 1.5, colors.HexColor("#222222")),
        ]))
        elements.append(ra_table)
    else:
        elements.append(Paragraph("<i>No hay Resultados de Aprendizaje definidos.</i>", norm_left))

    elements.append(Spacer(1, 20))

    # ═══════════════════════════════════════════════════════════
    #  SECCIÓN 2: Unidades Didácticas × RA (tabla cruzada)
    # ═══════════════════════════════════════════════════════════
    elements.append(Paragraph(con_nombre_unidad("Unidades didácticas (UD) × Resultados de aprendizaje (RA)", info_modulo.get("ccaa")), h2))

    if not df_ud.empty and not df_ra.empty:
        ra_ids = df_ra["id_ra"].tolist() if "id_ra" in df_ra.columns else []

        # Header
        ud_header = [
            Paragraph("<b>ID-UD</b>", smlB),
            Paragraph("<b>Horas</b>", smlB),
            Paragraph(con_nombre_unidad("<b>Unidad didáctica</b>", info_modulo.get("ccaa")), smlB),
        ]
        for ra_id in ra_ids:
            peso_ra_arr = df_ra.loc[df_ra["id_ra"] == ra_id, "peso_ra"].values
            peso_str = ""
            if len(peso_ra_arr) > 0:
                try:
                    peso_str = f"{int(float(peso_ra_arr[0] or 0))}%"
                except ValueError:
                    peso_str = "0%"
            ud_header.append(Paragraph(f"<b>{ra_id}</b><br/><font size='7'>({peso_str})</font>", smlB))

        ud_data = [ud_header]

        for _, row in df_ud.iterrows():
            ud_row = [
                Paragraph(f"<b>{row.get('id_ud', '')}</b>", normB),
                Paragraph(f"{int(row.get('horas_ud', 0))}", norm),
                Paragraph(esc(row.get("desc_ud", "")), sml_left),
            ]
            for ra_id in ra_ids:
                val = row.get(ra_id, 0)
                try:
                    val_float = float(val or 0)
                except ValueError:
                    val_float = 0
                if val_float > 0:
                    ud_row.append(Paragraph(f"<b>{int(val_float)}%</b>", normB))
                else:
                    ud_row.append("")
            ud_data.append(ud_row)

        # Total row
        total_horas = df_ud["horas_ud"].sum() if "horas_ud" in df_ud.columns else 0
        total_row = [
            Paragraph("<b>TOTAL</b>", normB),
            Paragraph(f"<b>{int(total_horas)}</b>", normB),
            "",
        ]
        for ra_id in ra_ids:
            col_sum = 0
            for _, row in df_ud.iterrows():
                try:
                    col_sum += float(row.get(ra_id, 0) or 0)
                except ValueError:
                    pass
            color_sum = "#228B22" if col_sum == 100 else "#cc0000"
            total_row.append(Paragraph(f"<b><font color='{color_sum}'>{int(col_sum)}%</font></b>", normB))
        ud_data.append(total_row)

        # Column widths
        n_ra = len(ra_ids)
        fixed_w = 1.8 * cm + 1.3 * cm  # id_ud + horas
        avail_w = W - left_m - right_m
        desc_w = max(4 * cm, avail_w - fixed_w - n_ra * 1.6 * cm)
        ud_col_widths = [1.8 * cm, 1.3 * cm, desc_w] + [1.6 * cm] * n_ra

        ud_table = Table(ud_data, colWidths=ud_col_widths, repeatRows=1)

        ts_cmds = [
            ("BACKGROUND",    (0, 0), (-1, 0), colors.HexColor("#f0f0f0")),
            ("TEXTCOLOR",     (0, 0), (-1, 0), colors.black),
            ("FONTNAME",      (0, 0), (-1, 0), "Helvetica-Bold"),
            ("LINEBELOW",     (0, 0), (-1, 0), 1.5, colors.HexColor("#222222")),
            ("VALIGN",        (0, 0), (-1, -1), "MIDDLE"),
            ("BOX",           (0, 0), (-1, -1), 1.5, colors.HexColor("#222222")),
            ("GRID",          (0, 0), (-1, -1), 0.5, colors.HexColor("#bbbbbb")),
            ("TOPPADDING",    (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ("LEFTPADDING",   (0, 0), (-1, -1), 3),
            ("RIGHTPADDING",  (0, 0), (-1, -1), 3),
            # Total row
            ("BACKGROUND",    (0, -1), (-1, -1), colors.HexColor("#e8e8e8")),
            ("LINEABOVE",     (0, -1), (-1, -1), 1.5, colors.HexColor("#222222")),
        ]

        # Highlight RA columns with alternating backgrounds
        for i, _ in enumerate(ra_ids):
            col_idx = 3 + i
            if i % 2 == 0:
                ts_cmds.append(("BACKGROUND", (col_idx, 1), (col_idx, -2), colors.HexColor("#f8fae6")))
            else:
                ts_cmds.append(("BACKGROUND", (col_idx, 1), (col_idx, -2), colors.HexColor("#f0f4ff")))

        ud_table.setStyle(TableStyle(ts_cmds))
        elements.append(ud_table)
    else:
        elements.append(Paragraph(con_nombre_unidad("<i>No hay datos de Unidades didácticas o RA definidos.</i>", info_modulo.get("ccaa")), norm_left))

    elements.append(Spacer(1, 20))

    # ═══════════════════════════════════════════════════════════
    #  SECCIÓN 3: Relación RA ↔ UD (resumen jerárquico)
    # ═══════════════════════════════════════════════════════════
    elements.append(Paragraph(con_nombre_unidad("Relación entre Resultados de aprendizaje y Unidades didácticas", info_modulo.get("ccaa")), h2))

    if not df_ra.empty and not df_ud.empty:
        ra_title = ParagraphStyle("RaTitle", parent=styles["Normal"], fontSize=11, leading=14, fontName="Helvetica-Bold", alignment=TA_LEFT, spaceBefore=10, spaceAfter=2)
        ud_item = ParagraphStyle("UdItem", parent=styles["Normal"], fontSize=9, leading=12, alignment=TA_LEFT, leftIndent=30, spaceAfter=1)
        ud_none = ParagraphStyle("UdNone", parent=styles["Normal"], fontSize=9, leading=12, alignment=TA_LEFT, leftIndent=30, textColor=colors.HexColor("#888888"), fontName="Helvetica-Oblique")

        for _, ra_row in df_ra.iterrows():
            ra_id = ra_row.get("id_ra", "")
            peso_ra = ra_row.get("peso_ra", 0)
            desc_ra = ra_row.get("desc_ra", "")

            elements.append(Paragraph(f"{ra_id} ({peso_ra}%). <font size='9' color='#555555'>{esc(desc_ra)}</font>", ra_title))

            # Find UDs linked to this RA
            has_uds = False
            for _, ud_row in df_ud.iterrows():
                val = ud_row.get(ra_id, 0)
                try:
                    val_float = float(val or 0)
                except ValueError:
                    val_float = 0
                if val_float > 0:
                    has_uds = True
                    ud_id = ud_row.get("id_ud", "")
                    horas = int(ud_row.get("horas_ud", 0) or 0)
                    elements.append(Paragraph(f"→ {ud_id} ({horas}h) - {int(val_float)}%", ud_item))

            if not has_uds:
                elements.append(Paragraph("Sin UDs asignadas", ud_none))
    else:
        elements.append(Paragraph("<i>No hay datos para mostrar la relación RA ↔ UD.</i>", norm_left))

    # ═══════════════════════════════════════════════════════════
    #  SECCIÓN 4: Contenidos → UD (bloque 5, Alcántara-Alabort)
    # ═══════════════════════════════════════════════════════════
    elements.append(Spacer(1, 20))
    elements.append(Paragraph("Contenidos → UD", h2))

    if not df_ud.empty:
        act_df = df_act if df_act is not None else pd.DataFrame()
        ra_to_og = _build_ra_to_og(info_modulo)

        cud_header = [
            Paragraph("<b>Bloque de contenidos</b>", smlB),
            Paragraph("<b>Contenidos por UD</b>", smlB),
            Paragraph("<b>RA</b>", smlB),
            Paragraph("<b>Obj</b>", smlB),
            Paragraph("<b>Horas</b>", smlB),
            Paragraph("<b>EVAL.</b>", smlB),
        ]
        cud_data = [cud_header]

        ra_ids_all = df_ra["id_ra"].tolist() if "id_ra" in df_ra.columns else []
        for _, ud_row in df_ud.iterrows():
            ras_ud = [ra_id for ra_id in ra_ids_all if float(ud_row.get(ra_id, 0) or 0) > 0]
            ogs_ud = sorted(set(og_id for ra_id in ras_ud for og_id in ra_to_og.get(ra_id, [])))
            if not act_df.empty and "id_ud" in act_df.columns:
                evals_ud = act_df.loc[act_df["id_ud"] == ud_row.get("id_ud"), "id_act"].tolist() if "id_act" in act_df.columns else []
            else:
                evals_ud = []
            cud_data.append([
                Paragraph(esc(ud_row.get("bloque_contenido") or "").strip() or "<i>Sin bloque asignado</i>", sml_left),
                Paragraph(f"<b>{ud_row.get('id_ud', '')}</b> — {esc(ud_row.get('desc_ud', ''))}", sml_left),
                Paragraph(", ".join(ras_ud) or "—", sml),
                Paragraph(", ".join(f"OG{g}" for g in ogs_ud) or "—", sml),
                Paragraph(f"{int(ud_row.get('horas_ud', 0) or 0)}", sml),
                Paragraph(", ".join(evals_ud) or "sin asignar", sml),
            ])

        avail_w = W - left_m - right_m
        cud_col_widths = [3.5 * cm, avail_w - 12.5 * cm, 2 * cm, 2 * cm, 1.5 * cm, 3.5 * cm]

        cud_table = Table(cud_data, colWidths=cud_col_widths, repeatRows=1)
        cud_table.setStyle(TableStyle([
            ("BACKGROUND",    (0, 0), (-1, 0), colors.HexColor("#f0f0f0")),
            ("TEXTCOLOR",     (0, 0), (-1, 0), colors.black),
            ("FONTNAME",      (0, 0), (-1, 0), "Helvetica-Bold"),
            ("LINEBELOW",     (0, 0), (-1, 0), 1.5, colors.HexColor("#222222")),
            ("VALIGN",        (0, 0), (-1, -1), "MIDDLE"),
            ("BOX",           (0, 0), (-1, -1), 1.5, colors.HexColor("#222222")),
            ("GRID",          (0, 0), (-1, -1), 0.5, colors.HexColor("#bbbbbb")),
            ("TOPPADDING",    (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ("LEFTPADDING",   (0, 0), (-1, -1), 3),
            ("RIGHTPADDING",  (0, 0), (-1, -1), 3),
        ]))
        elements.append(cud_table)
    else:
        elements.append(Paragraph(con_nombre_unidad("<i>No hay Unidades didácticas definidas.</i>", info_modulo.get("ccaa")), norm_left))

    doc.build(elements)
    buffer.seek(0)
    return buffer


def generar_docx_matrices(info_modulo, df_ra, df_ud, df_act=None):
    """Versión .docx editable: tabla de RA + tabla cruzada RA x UD + Contenidos -> UD."""
    from docx_helpers import new_document, add_title, add_meta_line, add_section_heading, add_table, doc_to_bytes

    doc = new_document(landscape=True)
    df_ud = _ra_sin_huecos(df_ud)
    add_title(doc, "Matrices RA → UD", info_modulo.get("modulo", "Módulo"))
    add_meta_line(doc, f"{info_modulo.get('centro', '')} ({info_modulo.get('profesorado', '')})")

    add_section_heading(doc, "Resultados de aprendizaje (RA)")
    if not df_ra.empty:
        rows = []
        total_peso = 0
        for _, row in df_ra.iterrows():
            try:
                peso = float(row.get("peso_ra", 0) or 0)
            except ValueError:
                peso = 0
            total_peso += peso
            rows.append([row.get("id_ra", ""), f"{peso}%", "✓" if row.get("is_dual", False) else "",
                         row.get("desc_ra", "")])
        rows.append(["TOTAL", f"{total_peso}%", "", ""])
        add_table(doc, ["ID-RA", "% RA", "FEOE", "Descripción"], rows,
                   col_widths_cm=[2, 2, 2, 12], total_row_bg="E8E8E8")
    else:
        doc.add_paragraph("No hay Resultados de Aprendizaje definidos.")

    add_section_heading(doc, con_nombre_unidad("Unidades didácticas (UD) × Resultados de aprendizaje (RA)", info_modulo.get("ccaa")))
    if not df_ud.empty and not df_ra.empty:
        ra_ids = df_ra["id_ra"].tolist() if "id_ra" in df_ra.columns else []
        rows = []
        for _, row in df_ud.iterrows():
            fila = [row.get("id_ud", ""), int(row.get("horas_ud", 0) or 0), row.get("desc_ud", "")]
            for ra_id in ra_ids:
                try:
                    val = float(row.get(ra_id, 0) or 0)
                except ValueError:
                    val = 0
                fila.append(f"{int(val)}%" if val > 0 else "")
            rows.append(fila)
        total_horas = int(df_ud["horas_ud"].sum()) if "horas_ud" in df_ud.columns else 0
        total_row = ["TOTAL", total_horas, ""]
        for ra_id in ra_ids:
            col_sum = sum(float(r.get(ra_id, 0) or 0) for _, r in df_ud.iterrows())
            total_row.append(f"{int(col_sum)}%")
        rows.append(total_row)
        add_table(doc, ["ID-UD", "Horas", con_nombre_unidad("Unidad didáctica", info_modulo.get("ccaa"))] + ra_ids, rows,
                   col_widths_cm=[1.8, 1.5, 6] + [1.5] * len(ra_ids), total_row_bg="E8E8E8")
    else:
        doc.add_paragraph(con_nombre_unidad("No hay datos de Unidades didácticas o RA definidos.", info_modulo.get("ccaa")))

    add_section_heading(doc, "Contenidos → UD")
    if not df_ud.empty:
        act_df = df_act if df_act is not None else pd.DataFrame()
        ra_to_og = _build_ra_to_og(info_modulo)
        ra_ids_all = df_ra["id_ra"].tolist() if "id_ra" in df_ra.columns else []
        rows = []
        for _, ud_row in df_ud.iterrows():
            ras_ud = [ra_id for ra_id in ra_ids_all if float(ud_row.get(ra_id, 0) or 0) > 0]
            ogs_ud = sorted(set(og_id for ra_id in ras_ud for og_id in ra_to_og.get(ra_id, [])))
            if not act_df.empty and "id_ud" in act_df.columns:
                evals_ud = act_df.loc[act_df["id_ud"] == ud_row.get("id_ud"), "id_act"].tolist() if "id_act" in act_df.columns else []
            else:
                evals_ud = []
            rows.append([
                str(ud_row.get("bloque_contenido") or "").strip() or "Sin bloque asignado",
                f"{ud_row.get('id_ud', '')} — {ud_row.get('desc_ud', '')}",
                ", ".join(ras_ud) or "—",
                ", ".join(f"OG{g}" for g in ogs_ud) or "—",
                int(ud_row.get("horas_ud", 0) or 0),
                ", ".join(evals_ud) or "sin asignar",
            ])
        add_table(doc, ["Bloque de contenidos", "Contenidos por UD", "RA", "Obj", "Horas", "EVAL."], rows,
                   col_widths_cm=[3.5, 8, 2, 2, 1.5, 3.5])
    else:
        doc.add_paragraph(con_nombre_unidad("No hay Unidades didácticas definidas.", info_modulo.get("ccaa")))

    return doc_to_bytes(doc)

