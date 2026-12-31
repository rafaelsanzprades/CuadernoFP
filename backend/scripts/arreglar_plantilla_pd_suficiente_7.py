"""
Script one-shot (7ª pasada) de la plantilla PD= (modelo_pd_fp=.docx): «unidades formativas» pasa a «unidades didácticas»,
que es lo que pide la programación (Decreto 91/2024 de Aragón, art. 100.2.c). «Unidad formativa» era de los certificados
de profesionalidad y hoy es «bloque formativo» (RD 659/2023, disposición transitoria primera).

Idempotente.  Uso:  cd backend && python scripts/arreglar_plantilla_pd_suficiente_7.py
"""

from docx import Document

from arreglar_plantilla_pd_suficiente_4 import TEMPLATE_PATH, _poner_texto


def main():
    doc = Document(TEMPLATE_PATH)
    n = 0
    for p in list(doc.paragraphs) + [p for t in doc.tables for f in t.rows for c in f.cells for p in c.paragraphs]:
        nuevo = p.text.replace("UNIDADES FORMATIVAS", "UNIDADES DIDÁCTICAS").replace("unidades formativas", "unidades didácticas")
        if nuevo != p.text:
            _poner_texto(p, nuevo)
            n += 1
    if n:
        doc.save(TEMPLATE_PATH)
    print(f"{n} cambios")


if __name__ == "__main__":
    main()
