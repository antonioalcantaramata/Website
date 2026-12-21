# Práctica 3 · Qué centros logísticos abrir: localización con costes fijos y capacidad (PLE)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: pyomo, pandas; solver HiGHS (pip install highspy)
import pandas as pd
import pyomo.environ as pyo

# ---- Datos ---------------------------------------------------------------
centros = pd.read_csv("p3_centros.csv", index_col="centro")   # coste_fijo, capacidad
zonas = pd.read_csv("p3_zonas.csv", index_col="zona")         # demanda
costes = pd.read_csv("p3_costes.csv")                         # centro, zona, coste
C, Z = list(centros.index), list(zonas.index)
f, Q = centros.coste_fijo.to_dict(), centros.capacidad.to_dict()
c = costes.set_index(["centro", "zona"]).coste.to_dict()      # € por unidad


def resolver(relajada=False, escala=1.0, abrir=()):
    m = pyo.ConcreteModel()
    m.y = pyo.Var(C, within=pyo.UnitInterval if relajada else pyo.Binary)   # abrir el centro i
    m.x = pyo.Var(C, Z, within=pyo.NonNegativeReals)                       # unidades de i a j
    m.fijo = pyo.Expression(expr=sum(f[i] * m.y[i] for i in C))
    m.transporte = pyo.Expression(expr=sum(c[i, j] * m.x[i, j] for i in C for j in Z))
    m.coste = pyo.Objective(expr=m.fijo + m.transporte)
    m.demanda = pyo.Constraint(Z, rule=lambda m, j:
                               sum(m.x[i, j] for i in C) == escala * zonas.demanda[j])
    m.capacidad = pyo.Constraint(C, rule=lambda m, i:
                                 sum(m.x[i, j] for j in Z) <= Q[i] * m.y[i])
    for i in abrir:                  # centros que se obligan a abrir
        m.y[i].fix(1)
    pyo.SolverFactory("appsi_highs").solve(m)
    return m


def abiertos(m):
    return [i for i in C if pyo.value(m.y[i]) > 0.5]


# ---- 1. Solución entera --------------------------------------------------
m = resolver()
print("Coste total:", round(pyo.value(m.coste), 2), "  fijo:", round(pyo.value(m.fijo), 2),
      "  transporte:", round(pyo.value(m.transporte), 2))
print("Centros abiertos:", abiertos(m), "\n")

envios = pd.DataFrame({i: [pyo.value(m.x[i, j]) for j in Z] for i in abiertos(m)}, index=Z)
print(envios.round(1), "\n")
uso = envios.sum() / pd.Series(Q)[abiertos(m)]
print("Uso de la capacidad (%):", (100 * uso).round(1).to_dict(), "\n")

# ---- 2. Relajación lineal (y entre 0 y 1) --------------------------------
r = resolver(relajada=True)
print("Relajación lineal: Z_LP =", round(pyo.value(r.coste), 2))
print("  y =", {i: round(pyo.value(r.y[i]), 3) for i in C})
gap = 100 * (pyo.value(m.coste) - pyo.value(r.coste)) / pyo.value(m.coste)
print("  gap de la relajación =", round(gap, 1), "%\n")

# ---- 3. Escenarios -------------------------------------------------------
escenarios = {"base": {}, "Madrid abierto": {"abrir": ["Madrid"]},
              "demanda +20 %": {"escala": 1.2}}
for nombre, opciones in escenarios.items():
    me = resolver(**opciones)
    print(f"{nombre:15s} coste = {pyo.value(me.coste):9.2f}  abiertos = {abiertos(me)}")
