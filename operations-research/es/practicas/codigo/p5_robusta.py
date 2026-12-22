# Práctica 5 · Un taller de mecanizado con tiempos inciertos: optimización robusta (PL)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: pyomo, pandas, numpy; solver GLPK (glpsol en el PATH)
import numpy as np
import pandas as pd
import pyomo.environ as pyo

# ---- Datos ---------------------------------------------------------------
piezas = pd.read_csv("p5_piezas.csv", index_col="pieza")     # una fila por pieza
J = list(piezas.index)                                       # eje, ..., engranaje
M = ["torno", "fresadora", "rectificadora"]
horas = {"torno": 85, "fresadora": 85, "rectificadora": 60}  # h disponibles a la semana
margen, max_lotes = piezas.margen, piezas.max_lotes          # € por lote; lotes, como mucho
a = {(i, j): piezas.loc[j, i] for i in M for j in J}              # h por lote (nominal)
ah = {(i, j): piezas.loc[j, "desv_" + i] for i in M for j in J}   # desviación máxima


def robusto(G):
    """Contrapartida robusta con presupuesto G en cada máquina (Bertsimas y Sim, 2004)."""
    m = pyo.ConcreteModel()
    m.x = pyo.Var(J, bounds=lambda m, j: (0, max_lotes[j]))    # lotes de cada pieza
    m.z = pyo.Var(M, within=pyo.NonNegativeReals)              # umbral de cada máquina
    m.p = pyo.Var(M, J, within=pyo.NonNegativeReals)           # exceso sobre el umbral
    m.margen = pyo.Objective(expr=sum(margen[j] * m.x[j] for j in J), sense=pyo.maximize)
    m.horas = pyo.Constraint(M, rule=lambda m, i: sum(a[i, j] * m.x[j] for j in J)
                             + G * m.z[i] + sum(m.p[i, j] for j in J) <= horas[i])
    m.exceso = pyo.Constraint(M, J, rule=lambda m, i, j:
                              m.p[i, j] >= ah[i, j] * m.x[j] - m.z[i])
    pyo.SolverFactory("glpk").solve(m)
    return np.array([pyo.value(m.x[j]) for j in J]), pyo.value(m.margen)


# ---- Barrido de G: de 0 (nominal) a 5 (conjunto caja) --------------------
n = len(J)                                  # coeficientes inciertos en cada máquina
planes, margenes = {}, {}
for G in range(n + 1):
    planes[G], margenes[G] = robusto(G)

tabla = pd.DataFrame(planes, index=J).T.rename_axis("G")
tabla["margen"] = pd.Series(margenes)
tabla["precio"] = tabla.margen[0] - tabla.margen               # precio de la robustez (€)
tabla["precio_%"] = 100 * tabla.precio / tabla.margen[0]
print("Plan (lotes por semana), margen (€) y precio de la robustez")
print(tabla.round(2), "\n")


# ---- Horas de cada máquina: nominales y protección -----------------------
abar = {i: np.array([a[i, j] for j in J]) for i in M}      # tiempos nominales de la máquina i
ahat = {i: np.array([ah[i, j] for j in J]) for i in M}     # desviaciones máximas


def nominal(x):                 # horas que usa el plan con los tiempos nominales
    return [abar[i] @ x for i in M]


def proteccion(x, G):           # suma de las G mayores desviaciones de cada máquina
    return [np.sort(ahat[i] * x)[::-1][:G].sum() for i in M]


def por_G(f):                   # tabla con una fila por valor de G
    return pd.DataFrame([f(G) for G in planes], index=tabla.index)


print("Horas nominales del plan; disponibles:", list(horas.values()))
print(por_G(lambda G: nominal(planes[G])).set_axis(M, axis=1).round(2), "\n")
print("Protección: suma de las G mayores desviaciones (h)")
print(por_G(lambda G: proteccion(planes[G], G)).set_axis(M, axis=1).round(2), "\n")

# ---- Evaluación por simulación: 10.000 semanas con tiempos aleatorios -----
sim = pd.read_csv("p5_simulacion.csv")      # eta de cada máquina y pieza, en [-1, 1]


def prob_falta(x):
    """Proporción de semanas en que faltan horas en cada máquina y en alguna."""
    falta = []
    for i in M:
        eta = sim[[f"{i}_{j}" for j in J]].to_numpy()          # semanas x piezas
        uso = abar[i] @ x + eta @ (ahat[i] * x)                # horas reales de cada semana
        falta.append(uso > horas[i])
    falta = np.column_stack(falta)
    return [*falta.mean(axis=0), falta.any(axis=1).mean()]


print("Probabilidad de que falten horas en", len(sim), "semanas simuladas")
print(por_G(lambda G: prob_falta(planes[G])).set_axis([*M, "alguna"], axis=1).round(4))
