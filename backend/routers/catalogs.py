from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
import json
from pydantic import BaseModel
from database import get_db
from models import (
    Module, ProfessionalFamily, Degree, Center, LearningOutcome,
    ModuleDocument, IncualFamilyData
)

router = APIRouter(prefix="/api", tags=["Catalogs"])


@router.get("/admin/modules")
def list_admin_modules(db: Session = Depends(get_db)):
    try:
        modules = db.query(Module).all()
        return {
            "status": "success",
            "data": [{"id": m.id, "code": m.code, "name": m.name} for m in modules]
        }
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")


class FamilyResponse(BaseModel):
    id: int
    code: str
    name: str
    icon_url: str | None = None
    color_hex: str | None = None
    degrees: list[dict]

    model_config = {"from_attributes": True}


@router.get("/families")
def list_families(region_id: int = Query(1), db: Session = Depends(get_db)):
    try:
        # Get all families with their degrees
        families = db.query(ProfessionalFamily).all()
        result = []
        
        # Define level order for sorting
        level_order = {"BASICA": 1, "MEDIO": 2, "SUPERIOR": 3, "ESPECIALIZACION": 4}
        
        for f in families:
            # region_id=NULL = currículo estatal (BOE), sin capa autonómica propia
            # todavía -- se muestra como fallback para títulos que Aragón no ha
            # publicado (p.ej. porque ningún centro los imparte), igual que
            # cualquier título con region_id=region_id (Aragón).
            degrees = db.query(Degree).filter(
                Degree.family_id == f.id,
                Degree.code.isnot(None),
                or_(Degree.region_id == region_id, Degree.region_id.is_(None))
            ).order_by(Degree.level, Degree.code).all()
            
            # Determine the lowest level for this family (for sorting)
            lowest_level = 99
            if degrees:
                for d in degrees:
                    level_str = d.level.value if hasattr(d.level, 'value') else d.level
                    level_num = level_order.get(level_str, 99)
                    lowest_level = min(lowest_level, level_num)
            
            result.append({
                "id": f.id,
                "code": f.code,
                "name": f.name,
                "icon_url": f.icon_url,
                "color_hex": f.color_hex,
                "degrees": [{"id": d.id, "name": d.name, "code": d.code, "level": d.level.value if hasattr(d.level, 'value') else d.level, "boa_articles": d.boa_articles} for d in degrees],
                "_sort_level": lowest_level  # Internal field for sorting
            })
        
        # Sort families by lowest level first, then by code
        result.sort(key=lambda x: (x["_sort_level"], x["code"]))
        
        # Remove the internal sorting field
        for f in result:
            del f["_sort_level"]
        
        return {"status": "success", "data": result}
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")

@router.get("/families/{family_id}/incual")
def get_incual_data(family_id: int, db: Session = Depends(get_db)):
    try:
        incual_data = db.query(IncualFamilyData).filter(IncualFamilyData.family_id == family_id).first()
        if not incual_data:
            return {"status": "success", "data": None}
            
        return {
            "status": "success", 
            "data": {
                "id": incual_data.id,
                "incual_slug": incual_data.incual_slug,
                "description": incual_data.description,
                "oferta_grado_c": incual_data.oferta_grado_c,
                "oferta_grado_d": incual_data.oferta_grado_d,
                "oferta_grado_e": incual_data.oferta_grado_e,
                "crn_centers": incual_data.crn_centers,
                "ecp_nivel_1": incual_data.ecp_nivel_1,
                "ecp_nivel_2": incual_data.ecp_nivel_2,
                "ecp_nivel_3": incual_data.ecp_nivel_3,
                "last_scraped": incual_data.last_scraped.isoformat() if incual_data.last_scraped else None
            }
        }
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")


@router.get("/modules")
def list_modules(db: Session = Depends(get_db)):
    try:
        docs = db.query(ModuleDocument.id).all()
        ids = [doc.id for doc in docs]

        pd_modules = [i for i in ids if i.endswith("-pd") or ("curso" not in i and i != "ciclos-fp")]
        curso_modules = [i for i in ids if "curso" in i]
        centro_modules = [i for i in ids if i == "ciclos-fp" or i.endswith("-centro")]

        return {
            "status": "success",
            "data": {
                "centro_modules": sorted(list(set(centro_modules))),
                "pd_modules": sorted(list(set(pd_modules))),
                "curso_modules": sorted(list(set(curso_modules)))
            }
        }
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")


@router.get("/centers")
def list_centers(db: Session = Depends(get_db)):
    try:
        centers = db.query(Center).order_by(Center.name).all()
        return {
            "status": "success",
            "data": [{"id": c.id, "name": c.name, "titularity": c.titularity.value if hasattr(c.titularity, 'value') else c.titularity, "code": c.code} for c in centers]
        }
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")


@router.get("/learning_outcomes")
def list_learning_outcomes(db: Session = Depends(get_db)):
    try:
        modules = db.query(Module).all()
        result = {}
        for m in modules:
            ras = db.query(LearningOutcome).filter(LearningOutcome.module_id == m.id).order_by(LearningOutcome.ra_number).all()
            if ras:
                result[m.code] = [{"raNumber": r.ra_number, "description": r.description} for r in ras]
        return {"status": "success", "data": result}
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")

from models import EvaluationCriterion, DegreeCCAA, ModuleCCAA, Region


# Orden oficial de las comunidades (el del INE, el de las webs institucionales)
ORDEN_CCAA = ["Andalucía", "Aragón", "Asturias", "Illes Balears", "Canarias", "Cantabria", "Castilla y León", "Castilla-La Mancha", "Cataluña",
              "Comunitat Valenciana", "Extremadura", "Galicia", "Comunidad de Madrid", "Región de Murcia", "Navarra", "País Vasco", "La Rioja", "Ceuta (Ministerio)", "Melilla (Ministerio)"]


def resumen_cotejo(valores):
    """Estado de cotejo de los RA y CE de un módulo con el BOE, a partir de los `cotejo_boe` de sus RA.
    igual | corregido_boe | rd659_2023 (módulo transversal, texto del RD 659/2023) | autonomico | sin_cotejo | difiere | sin_ra"""
    v = {x or "sin_cotejo" for x in valores}
    if not v:
        return "sin_ra"
    if "difiere" in v:
        return "difiere"
    if "sin_cotejo" in v:
        return "sin_cotejo"
    if v == {"autonomico"}:
        return "autonomico"
    if "corregido_boe" in v:
        return "corregido_boe"
    if "rd659_2023" in v:
        return "rd659_2023"
    return "igual"


def procedencia_titulo(db, degree):
    """Procedencia de los datos de un título: norma estatal (BOE), cotejo y currículo autonómico por comunidad."""
    regiones = sorted(db.query(Region).all(), key=lambda r: ORDEN_CCAA.index(r.name) if r.name in ORDEN_CCAA else 99)
    por_region = {d.region_id: d for d in db.query(DegreeCCAA).filter(DegreeCCAA.degree_id == degree.id).all()}
    ccaa = []
    for r in regiones:
        d = por_region.get(r.id)
        ccaa.append({
            "comunidad": r.name,
            "boletin": (d.boletin if d and d.boletin else r.boletin),
            # Sin fila propia: la comunidad todavía no se ha consultado para este título
            "estado": d.estado if d else "sin_cargar",
            "norma": d.norma if d else None,
            "url_curriculo": d.url_curriculo if d else None,
            "url_horario": d.url_horario if d else None,
            "url_horario_ley_fp": d.url_horario_ley_fp if d else None,
            "url_modificaciones": d.url_modificaciones if d else None,
            "url_portal": r.url_normativa_fp,
            "nota": d.nota if d else None,
            "verificado_el": d.verificado_el if d else None,
        })
    return {
        "norma_estatal": degree.fuente_norma,
        "url_norma_estatal": degree.fuente_url,
        "verificado_el": degree.verificado_el,
        "verificacion": degree.verificacion,
        "comunidades": ccaa,
    }


def ccaa_de_modulo(db, module):
    filas = db.query(ModuleCCAA, Region).join(Region, Region.id == ModuleCCAA.region_id).filter(ModuleCCAA.module_id == module.id).all()
    return [{"comunidad": r.name, "horas": m.hours, "curso": m.curso, "estado": m.estado, "fuente": m.fuente, "nota": m.nota} for m, r in filas]

import logging as _logging
logger = _logging.getLogger(__name__)

@router.get("/catalog/curriculum/{degree_code}")
def get_curriculum(degree_code: str, region_id: int = Query(1), db: Session = Depends(get_db)):
    try:
        degree = db.query(Degree).filter(Degree.code == degree_code, Degree.region_id == region_id).first()
        if not degree:
            # Fallback for old requests without region_id that might match only one
            degree = db.query(Degree).filter(Degree.code == degree_code).first()
        if not degree:
            raise HTTPException(status_code=404, detail="Degree not found")
            
        family = db.query(ProfessionalFamily).filter(ProfessionalFamily.id == degree.family_id).first()
        
        modules = db.query(Module).filter(Module.degree_id == degree.id).all()
        
        modulos_data = []
        for m in modules:
            ras = db.query(LearningOutcome).filter(LearningOutcome.module_id == m.id).order_by(LearningOutcome.ra_number).all()
            ra_data = []
            for ra in ras:
                ces = db.query(EvaluationCriterion).filter(EvaluationCriterion.learning_outcome_id == ra.id).all()
                ce_data = [{"id": ce.ce_code, "descripcion": ce.description, **({"nota": ce.nota_cotejo} if ce.nota_cotejo else {})} for ce in ces]
                ra_data.append({
                    "id": f"RA{ra.ra_number}.",
                    "descripcion": ra.description,
                    "ce": ce_data,
                    **({"nota": ra.nota_cotejo} if ra.nota_cotejo else {}),
                })
            
            # We now have 'curso' in the DB. Format as "1º", "2º", or "Ambos".
            curso_str = "1º"
            if m.curso:
                if "1" in str(m.curso) and "2" in str(m.curso):
                    curso_str = "Ambos"
                elif "2" in str(m.curso):
                    curso_str = "2º"
                elif "3" in str(m.curso):
                    curso_str = "3º"
                    
            comp_data = []
            if m.convalidation_competences:
                try:
                    comp_data = json.loads(m.convalidation_competences)
                except:
                    pass

            modulos_data.append({
                "codigo": m.code,
                "nombre": m.name,
                "horas": m.hours,
                "curso": curso_str, 
                "ra": ra_data,
                "competencias": comp_data,
                "ambito": m.ambito or "estatal",
                "cotejo": resumen_cotejo([ra.cotejo_boe for ra in ras]),
                "ccaa": ccaa_de_modulo(db, m),
                "fuente_url": m.fuente_url,
                "verificado_el": m.verificado_el,
                "nota_cotejo": m.nota_cotejo,
            })
            
        return {
            "status": "success",
            "data": {
                "familia": family.name if family else "",
                "titulo_fp": degree.name,
                "nivel": degree.level,
                "modulos": modulos_data,
                "boa_articles": degree.boa_articles,
                "procedencia": procedencia_titulo(db, degree),
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")


@router.get("/catalog/pd-context/{module_code}")
def get_pd_context(module_code: str, degree_code: str | None = Query(None), db: Session = Depends(get_db)):
    """Catálogo oficial que necesitan las programaciones (RA/CE con su texto y datos del título).

    Solo recibe el código de módulo y el del título: es lo único que el navegador envía al servidor al
    generar una programación, que se compone después en el propio equipo del docente."""
    from helpers_catalogo import fetch_curriculo_from_db, resolve_grado_info
    return {
        "status": "success",
        "data": {
            "curriculo_data": fetch_curriculo_from_db(module_code, db, degree_code or ""),
            "grado_info": resolve_grado_info(module_code, db, degree_code or ""),
        },
    }


@router.get("/catalog/module/{module_code}")
def get_module_curriculum(module_code: str, degree_code: str | None = Query(None), db: Session = Depends(get_db)):
    try:
        # Un mismo código de módulo puede existir en varios títulos distintos
        # con contenido distinto (p.ej. '0237' es a la vez un módulo de
        # ELE203 y de ELE202) -- si el llamador sabe a qué título pertenece
        # (info_modulo.titulo_codigo, guardado al crear la programación
        # desde el catálogo), se usa para desambiguar. Si no lo sabe, o el
        # título indicado no tiene ese módulo, se cae al primero que
        # encuentre -- mismo comportamiento que había antes de este cambio.
        module = None
        if degree_code:
            module = (
                db.query(Module)
                .join(Degree, Module.degree_id == Degree.id)
                .filter(Module.code == module_code, Degree.code == degree_code)
                .first()
            )
        if not module:
            module = db.query(Module).filter(Module.code == module_code).first()
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
            
        ras = db.query(LearningOutcome).filter(LearningOutcome.module_id == module.id).order_by(LearningOutcome.ra_number).all()
        ra_data = []
        for ra in ras:
            ces = db.query(EvaluationCriterion).filter(EvaluationCriterion.learning_outcome_id == ra.id).all()
            ce_data = [{"id": ce.ce_code, "descripcion": ce.description, **({"nota": ce.nota_cotejo} if ce.nota_cotejo else {})} for ce in ces]
            ra_data.append({
                "id": f"RA{ra.ra_number}.",
                "descripcion": ra.description,
                **({"nota": ra.nota_cotejo} if ra.nota_cotejo else {}),
                "ce": ce_data
            })
            
        curso_str = "1º"
        if module.curso:
            if "1" in str(module.curso) and "2" in str(module.curso):
                curso_str = "Ambos"
            elif "2" in str(module.curso):
                curso_str = "2º"
            elif "3" in str(module.curso):
                curso_str = "3º"
                
        comp_data = []
        if module.convalidation_competences:
            try:
                comp_data = json.loads(module.convalidation_competences)
            except:
                pass
                
        # Get degree code for OG/CPPS resolution
        degree_code = None
        if module.degree_id:
            degree = db.query(Degree).filter(Degree.id == module.degree_id).first()
            if degree:
                degree_code = degree.code

        return {
            "status": "success",
            "data": {
                "codigo": module.code,
                "nombre": module.name,
                "horas": module.hours,
                "curso": curso_str,
                "ra": ra_data,
                "competencias": comp_data,
                "degree_code": degree_code,
                "ambito": module.ambito or "estatal",
                "cotejo": resumen_cotejo([ra.cotejo_boe for ra in ras]),
                "fuente_url": module.fuente_url,
                "verificado_el": module.verificado_el,
                "nota_cotejo": module.nota_cotejo,
                "ccaa": ccaa_de_modulo(db, module),
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error en la petición")
        raise HTTPException(status_code=500, detail="Error interno del servidor")
