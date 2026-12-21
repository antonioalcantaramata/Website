# Práctica 1 · Plan de producción de una fábrica de cosmética natural (PL)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: pyomo; solver GLPK (glpsol en el PATH)
import pyomo.environ as pyo

# ---- Datos ---------------------------------------------------------------
P = ["crema", "gel", "champu", "jabon"]
beneficio = {"crema": 40, "gel": 22, "champu": 26, "jabon": 18}       # € por caja
R = ["mezclado", "envasado", "aceite"]
uso = {"mezclado": {"crema": 2.0, "gel": 1.0, "champu": 1.5, "jabon": 0.5},  # h por caja
       "envasado": {"crema": 1.0, "gel": 1.0, "champu": 1.0, "jabon": 1.0},  # h por caja
       "aceite":   {"crema": 0.5, "gel": 0.2, "champu": 0.3, "jabon": 0.4}}  # litros por caja
disponible = {"mezclado": 340, "envasado": 200, "aceite": 65}
demanda_crema = 90          # cajas, como mucho
contrato_champu = 40        # cajas, como mínimo


# ---- Modelo (en una función, para poder cambiar los datos) ---------------
def resolver(disponible):
    m = pyo.ConcreteModel()
    m.x = pyo.Var(P, within=pyo.NonNegativeReals)
    m.z = pyo.Objective(expr=sum(beneficio[j] * m.x[j] for j in P), sense=pyo.maximize)
    m.recurso = pyo.Constraint(
        R, rule=lambda m, i: sum(uso[i][j] * m.x[j] for j in P) <= disponible[i])
    m.demanda_crema = pyo.Constraint(expr=m.x["crema"] <= demanda_crema)
    m.contrato_champu = pyo.Constraint(expr=m.x["champu"] >= contrato_champu)
    m.dual = pyo.Suffix(direction=pyo.Suffix.IMPORT)   # duales de las restricciones
    m.rc = pyo.Suffix(direction=pyo.Suffix.IMPORT)     # costes reducidos
    res = pyo.SolverFactory("glpk").solve(m)
    return m, res


m, res = resolver(disponible)

# ---- Resultados ----------------------------------------------------------
print("Estado:", res.solver.termination_condition, "  Z* =", pyo.value(m.z), "\n")

print(f"{'producto':10s} {'cajas':>8s} {'coste_reducido':>15s}")
for j in P:
    print(f"{j:10s} {pyo.value(m.x[j]):8.2f} {m.rc[m.x[j]]:15.2f}")

print(f"\n{'restriccion':16s} {'usado':>8s} {'lado_derecho':>13s} {'dual':>7s}")
filas = [(i, m.recurso[i], disponible[i]) for i in R] + [
    ("demanda_crema", m.demanda_crema, demanda_crema),
    ("contrato_champu", m.contrato_champu, contrato_champu)]
for nombre, restr, ld in filas:
    print(f"{nombre:16s} {pyo.value(restr.body):8.2f} {ld:13.2f} {m.dual[restr]:7.2f}")

# ---- ¿Hasta dónde vale el precio sombra del aceite? -----------------------
# Se vuelve a resolver con distintos litros de aceite disponibles.
print(f"\n{'aceite':>7s} {'Z':>9s} {'dual_aceite':>12s}")
for b in range(45, 100, 5):
    mb, _ = resolver({**disponible, "aceite": b})
    print(f"{b:7d} {pyo.value(mb.z):9.2f} {mb.dual[mb.recurso['aceite']]:12.2f}")
