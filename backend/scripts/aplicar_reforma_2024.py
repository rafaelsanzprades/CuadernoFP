"""Aplica a los títulos que se habían quedado sin ella la reforma estatal de 2024 (2026-12-30).

Norma: Real Decreto 499/2024 (grado medio) y Real Decreto 500/2024 (grado superior), de 21 de mayo. Su artículo primero.Dos reparte los
títulos en grupos, y el artículo que modifica el 10 (el 9 en los aeronáuticos) dice qué módulos se suprimen y cuáles se incluyen en cada uno:

  medio a)     fuera FOL, EIE y FCT; entran 0156, 1709, 1710, 1664, 1708 y 1713
  medio b)     igual, pero 0156 ya estaba: pasa a llamarse Inglés Profesional (GM) con el currículo nuevo
  medio c)     como b), y el título no tenía EIE
  superior a)  fuera FOL, EIE y FCT; entran 0179, 1709, 1710, 1665 y 1708
  superior b)  igual, pero 0179 ya estaba: pasa a llamarse Inglés Profesional (GS)
  superior d)  aeronáuticos: fuera EIE y FCT; entran 0179, 1710, 1665 y 1708 (NO el 1709)
  En grado superior, «Proyecto de…» pasa a «Proyecto Intermodular de…» con su mismo código.

Los RA y CE se copian de un título ya reformado, y el curso también (orientativo, como en los demás ciclos). Las horas de los módulos que se añaden se
dejan vacías: dependen de cada comunidad y aquí no hay dato oficial. No toca SAN201 ni SAN302 (títulos de 1995) ni el módulo optativo (lo fija cada comunidad). Se puede repetir sin efecto.

Uso: python scripts/aplicar_reforma_2024.py [base.db]
"""
import collections
import re
import sqlite3
import sys

GRUPOS = {
    ("MEDIO", "a"): "VIC201 ARG201 FME204 IEX202 MAM203 TCP203 TCP204 TMV206 TMV207 MAP201 MAP204 AFD202",
    ("MEDIO", "b"): "TMV203 TMV205 MAP202 MAP203",
    ("MEDIO", "c"): "COM202",
    ("SUPERIOR", "a"): "VIC301 ENA303 ENA304 IMP305 SAN307 TCP305 TCP306 TCP307 MAP301 ART301 SAN310 ARG302 SSC306",
    ("SUPERIOR", "b"): "MAP302 MAP305",
    ("SUPERIOR", "d"): "TMV302 TMV303 TMV304 TMV305",
}
ENTRAN = {"MEDIO": ["0156", "1709", "1710", "1664", "1708", "1713"], "SUPERIOR": ["0179", "1709", "1710", "1665", "1708"]}
FUERA = re.compile(r"^(formaci[oó]n y orientaci[oó]n laboral|empresa e iniciativa emprendedora|formaci[oó]n en centros de trabajo)\s*$", re.I)
HOY = "2026-12-30"


def ra_ce(c, mid):
    return [(n, d, e, q, k, c.execute("select ce_code,description,cotejo_boe,nota_cotejo from evaluation_criteria where learning_outcome_id=? order by id", (i,)).fetchall())
            for i, n, d, e, q, k in c.execute("select id,ra_number,description,ecp_code,cotejo_boe,nota_cotejo from learning_outcomes where module_id=? order by ra_number", (mid,)).fetchall()]


def textos(x):
    return [(r[0], r[1], [q[:2] for q in r[5]]) for r in x]


def modelo(c, codigo, nivel, mios):
    """El módulo tal como está en la mayoría de los títulos ya reformados de ese nivel."""
    filas = [m for m in c.execute("select m.id,m.name,m.convalidation_competences,m.fuente_url,d.code,m.curso from modules m join degrees d on d.id=m.degree_id "
                                  "where m.code=? and d.level=? and m.ambito='estatal' order by m.id", (codigo, nivel)).fetchall() if m[4] not in mios]
    votos = collections.Counter(repr(textos(ra_ce(c, m[0]))) for m in filas)
    gana, n = votos.most_common(1)[0]
    m = next(m for m in filas if repr(textos(ra_ce(c, m[0]))) == gana and m[5] and m[1].startswith(("Inglés Prof", "Itin", "Digi", "Sost", "Proy")))
    return {"nombre": m[1], "conv": m[2], "url": m[3], "curso": m[5], "ra": ra_ce(c, m[0]), "votos": f"{n}/{len(filas)}"}


def borra_ra(c, mid):
    c.execute("delete from evaluation_criteria where learning_outcome_id in (select id from learning_outcomes where module_id=?)", (mid,))
    c.execute("delete from learning_outcomes where module_id=?", (mid,))


def pon_ra(c, mid, ra):
    for n, d, e, q, k, ces in ra:
        i = c.execute("insert into learning_outcomes(module_id,ra_number,description,ecp_code,cotejo_boe,nota_cotejo) values(?,?,?,?,?,?)", (mid, n, d, e, q, k)).lastrowid
        c.executemany("insert into evaluation_criteria(learning_outcome_id,ce_code,description,cotejo_boe,nota_cotejo) values(?,?,?,?,?)", [(i, *x) for x in ces])


def aplica(ruta):
    c = sqlite3.connect(ruta)
    c.execute("pragma foreign_keys=off")
    mios = {t for v in GRUPOS.values() for t in v.split()}
    mod = {(n, k): modelo(c, k, n, mios) for n, ks in ENTRAN.items() for k in ks}
    print({k: v["votos"] for k, v in mod.items()})
    tot = collections.Counter()
    for (nivel, grupo), titulos in GRUPOS.items():
        for t in titulos.split():
            did, niv = c.execute("select id,level from degrees where code=?", (t,)).fetchone()
            assert niv == nivel, t
            hecho = []
            for mid, k, nombre in c.execute("select id,code,name from modules where degree_id=?", (did,)).fetchall():
                if FUERA.match(nombre):
                    borra_ra(c, mid)
                    c.execute("delete from module_ccaa where module_id=?", (mid,))
                    c.execute("delete from modules where id=?", (mid,))
                    hecho.append(f"-{k}"); tot["suprimidos"] += 1
                elif nivel == "SUPERIOR" and re.match(r"Proyecto (?!intermodular)", nombre, re.I):
                    c.execute("update modules set name=? where id=?", (re.sub(r"^Proyecto ", "Proyecto Intermodular ", nombre), mid))
                    hecho.append(f"~{k}"); tot["proyectos"] += 1
            for k in ENTRAN[nivel]:
                if grupo == "d" and k == "1709":
                    continue
                m = mod[nivel, k]
                fila = c.execute("select id,name,ambito from modules where degree_id=? and code=?", (did, k)).fetchone()
                if not fila:
                    mid = c.execute("insert into modules(degree_id,code,name,curso,convalidation_competences,ambito,fuente_url,verificado_el) values(?,?,?,?,?,'estatal',?,?)",
                                    (did, k, m["nombre"], m["curso"], m["conv"], m["url"], HOY)).lastrowid
                    pon_ra(c, mid, m["ra"])
                    hecho.append(f"+{k}"); tot["añadidos"] += 1
                    continue
                mid, nombre, ambito = fila
                if ambito != "estatal":  # estaba como si solo fuera de Aragón: conserva sus horas
                    c.execute("update modules set ambito='estatal',region_id=null,nota_cotejo=null,verificado_el=? where id=?", (HOY, mid))
                    hecho.append(f"E{k}"); tot["pasan a estatales"] += 1
                if nombre != m["nombre"]:
                    c.execute("update modules set name=?,convalidation_competences=?,fuente_url=?,verificado_el=? where id=?", (m["nombre"], m["conv"], m["url"], HOY, mid))
                    hecho.append(f"~{k}"); tot["renombrados"] += 1
                if textos(ra_ce(c, mid)) != textos(m["ra"]):
                    borra_ra(c, mid)
                    pon_ra(c, mid, m["ra"])
                    hecho.append(f"R{k}"); tot["RA y CE puestos al día"] += 1
            print(t, " ".join(hecho) or "sin cambios")
    c.commit()
    print(dict(tot), c.execute("pragma integrity_check").fetchone())


if __name__ == "__main__":
    aplica(sys.argv[1] if len(sys.argv) > 1 else "cdd_pro.db")
