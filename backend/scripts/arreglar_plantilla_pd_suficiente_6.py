"""
Script one-shot (6ª pasada) de la plantilla PD= (modelo_pd_fp=.docx). Apartado C3:
  - «asistencia superior al {{ p_ev }}%» decía lo contrario: p_ev es el % de FALTAS. Pasa a {{ p_asistencia }} (100 - p_ev).
  - «ponderando estos dos bloques» anunciaba dos bloques que no existen: es la tabla de instrumentos.

Idempotente.  Uso:  cd backend && python scripts/arreglar_plantilla_pd_suficiente_6.py
"""

from docx import Document

from arreglar_plantilla_pd_suficiente_4 import TEMPLATE_PATH, _poner_texto

CAMBIOS = (("superior al {{ p_ev }}%", "superior al {{ p_asistencia }} %"),
           ("ponderando estos dos bloques", "ponderando los instrumentos de la tabla"))


def main():
    doc = Document(TEMPLATE_PATH)
    n = 0
    for p in doc.paragraphs:
        for viejo, nuevo in CAMBIOS:
            if viejo in p.text:
                _poner_texto(p, p.text.replace(viejo, nuevo))
                n += 1
    if n:
        doc.save(TEMPLATE_PATH)
    print(f"{n} cambios")


if __name__ == "__main__":
    main()
