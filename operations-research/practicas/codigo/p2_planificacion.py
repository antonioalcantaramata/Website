# Práctica 2 · Planificación de la producción de seis meses con inventario y horas extra (PL)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: pyomo, pandas; solver GLPK (glpsol en el PATH)
import pandas as pd
import pyomo.environ as pyo

# ---- Datos ---------------------------------------------------------------
dem = pd.read_csv("p2_demanda.csv", index_col="mes")    # unidades por mes y producto
T = list(dem.index)                                     # ene, ..., jun
P = list(dem.columns)                                   # aire, deshum
horas_ud = {"aire": 1.5, "deshum": 1.0}                 # h de montaje por unidad
c_alm = {"aire": 6, "deshum": 3}                        # € por unidad y mes en almacén
stock_inicial = {"aire": 50, "deshum": 100}
H, H_extra, c_extra = 1500, 300, 20                     # h normales, h extra máx., €/h extra
almacen = 1200                                          # unidades en almacén, como mucho


def anterior(m, p, t):            # inventario al final del mes anterior
    k = T.index(t)
    return stock_inicial[p] if k == 0 else m.I[p, T[k - 1]]


def resolver(almacen):
    m = pyo.ConcreteModel()
    m.x = pyo.Var(P, T, within=pyo.NonNegativeReals)      # unidades fabricadas
    m.I = pyo.Var(P, T, within=pyo.NonNegativeReals)      # inventario a final de mes
    m.h = pyo.Var(T, bounds=(0, H_extra))                 # horas extra
    m.coste = pyo.Objective(expr=c_extra * sum(m.h[t] for t in T)
                            + sum(c_alm[p] * m.I[p, t] for p in P for t in T))
    m.balance = pyo.Constraint(P, T, rule=lambda m, p, t:
                               anterior(m, p, t) + m.x[p, t] - m.I[p, t] == dem.loc[t, p])
    m.horas = pyo.Constraint(T, rule=lambda m, t:
                             sum(horas_ud[p] * m.x[p, t] for p in P) <= H + m.h[t])
    m.almacen = pyo.Constraint(T, rule=lambda m, t: sum(m.I[p, t] for p in P) <= almacen)
    m.dual = pyo.Suffix(direction=pyo.Suffix.IMPORT)
    res = pyo.SolverFactory("glpk").solve(m)
    return m, res


m, res = resolver(almacen)

# ---- Resultados ----------------------------------------------------------
print("Estado:", res.solver.termination_condition, "  coste =", pyo.value(m.coste))
extra = c_extra * sum(pyo.value(m.h[t]) for t in T)
print("  horas extra:", extra, "  almacén:", pyo.value(m.coste) - extra, "\n")

plan = pd.DataFrame({
    "x_aire": [pyo.value(m.x["aire", t]) for t in T],
    "x_deshum": [pyo.value(m.x["deshum", t]) for t in T],
    "I_aire": [pyo.value(m.I["aire", t]) for t in T],
    "I_deshum": [pyo.value(m.I["deshum", t]) for t in T],
    "h_extra": [pyo.value(m.h[t]) for t in T]}, index=T)
print(plan.round(1), "\n")

duales = pd.DataFrame({
    "horas": [m.dual[m.horas[t]] for t in T],
    "almacen": [m.dual[m.almacen[t]] for t in T],
    "bal_aire": [m.dual[m.balance["aire", t]] for t in T],
    "bal_deshum": [m.dual[m.balance["deshum", t]] for t in T]}, index=T)
print(duales.round(2), "\n")

# ---- ¿Y si se alquilan 300 plazas más de almacén? -------------------------
m2, _ = resolver(almacen + 300)
print("Almacén de", almacen + 300, "unidades: coste =", pyo.value(m2.coste))
