"""Los 38 cursos de especialización (grado E) del catálogo, leídos de sus reales decretos."""
import pytest

from database import SessionLocal
from helpers_catalogo import resolve_grado_info
from models import Degree, NivelFP


@pytest.fixture
def db():
    s = SessionLocal()
    yield s
    s.close()


def test_cursos_completos(db):
    cursos = db.query(Degree).filter(Degree.level == NivelFP.ESPECIALIZACION).all()
    assert len(cursos) == 38
    for c in cursos:
        assert 300 <= c.hours <= 900, c.code
        assert c.boa_articles["fuente"]["boe_url"].startswith("https://www.boe.es/"), c.code
        assert c.modules, c.code
        for m in c.modules:
            assert m.code and m.hours, c.code
            assert m.learning_outcomes, m.code
            for i, ra in enumerate(sorted(m.learning_outcomes, key=lambda r: r.ra_number), 1):
                assert ra.ra_number == i and ra.evaluation_criteria, m.code


def test_titulo_segun_el_grado(db):
    assert resolve_grado_info("5071", db, "IFCCE03")["titulacion"] == "Máster de Formación Profesional"
    assert resolve_grado_info("5060", db, "TMVCE02")["titulacion"] == "Especialista"
    assert resolve_grado_info("0237", db, "ELE203")["titulacion"] == "Técnico"
