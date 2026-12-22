# Práctica 4 · Pedido de temporada de una importadora de juguetes (programación estocástica)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: pyomo, pandas; solver GLPK (glpsol en el PATH)
import pandas as pd
import pyomo.environ as pyo

# ---- Datos ---------------------------------------------------------------
esc = pd.read_csv("p4_escenarios.csv", index_col="escenario")  # prob y demanda por producto
I = ["patinete", "dron", "construccion"]
dem = esc[I]                                                    # dem.loc[s, i]
p = esc["prob"]                                                 # probabilidades
coste = {"patinete": 60, "dron": 40, "construccion": 15}        # € por unidad pedida
precio = {"patinete": 120, "dron": 100, "construccion": 35}     # € por unidad vendida
urgente = {"patinete": 95, "dron": 75, "construccion": 25}      # € por unidad del avión
tope = {"patinete": 200, "dron": 300, "construccion": 500}      # unidades del avión, máximo
saldo = {"patinete": 40, "dron": 10, "construccion": 10}        # € por unidad liquidada
vol = {"patinete": 0.05, "dron": 0.02, "construccion": 0.02}    # m3 por unidad
espacio = 50                                                    # m3 reservados en el barco


# ---- Forma extensiva para cualquier conjunto de escenarios -----------------
# D: tabla de demandas (una fila por escenario); prob: sus probabilidades.
# Si se da x_fijo, el pedido queda fijado y solo se decide la segunda etapa.
def resolver(D, prob, x_fijo=None):
    S = list(D.index)
    m = pyo.ConcreteModel()
    m.x = pyo.Var(I, within=pyo.NonNegativeReals)              # pedido en junio (1.ª etapa)
    m.w = pyo.Var(I, S, within=pyo.NonNegativeReals)           # vendidas en el escenario s
    m.y = pyo.Var(I, S, bounds=lambda m, i, s: (0, tope[i]))   # repuestas por avión
    m.l = pyo.Var(I, S, within=pyo.NonNegativeReals)           # liquidadas en enero
    # valor esperado de la segunda etapa
    segunda = sum(prob[s] * (precio[i] * m.w[i, s] - urgente[i] * m.y[i, s]
                             + saldo[i] * m.l[i, s]) for i in I for s in S)
    m.beneficio = pyo.Objective(expr=-sum(coste[i] * m.x[i] for i in I) + segunda,
                                sense=pyo.maximize)
    m.espacio = pyo.Constraint(expr=sum(vol[i] * m.x[i] for i in I) <= espacio)
    m.demanda = pyo.Constraint(I, S, rule=lambda m, i, s: m.w[i, s] <= D.loc[s, i])
    m.balance = pyo.Constraint(I, S, rule=lambda m, i, s:
                               m.w[i, s] + m.l[i, s] == m.x[i] + m.y[i, s])
    if x_fijo is not None:
        for i in I:
            m.x[i].fix(x_fijo[i])
    m.dual = pyo.Suffix(direction=pyo.Suffix.IMPORT)
    m.res = pyo.SolverFactory("glpk").solve(m)                 # guarda el estado del solver
    return m


def pedido(m):
    return {i: pyo.value(m.x[i]) for i in I}


# ---- Los cuatro problemas --------------------------------------------------
rp = resolver(dem, p)                                         # estocástico (RP)
media = dem.mul(p, axis=0).sum().to_frame("media").T          # un solo escenario: la media
ev = resolver(media, {"media": 1})                            # valor medio (EV)
eev = resolver(dem, p, x_fijo=pedido(ev))                     # su pedido, en los escenarios
ws = {s: resolver(dem.loc[[s]], {s: 1}) for s in dem.index}   # cada escenario solo (WS)
ben_ws = pd.Series({s: pyo.value(ws[s].beneficio) for s in dem.index})
RP, EV, EEV = (pyo.value(m.beneficio) for m in (rp, ev, eev))
WS = (p * ben_ws).sum()

# ---- Resultados ----------------------------------------------------------
print("Estado:", rp.res.solver.termination_condition, "  escenarios:", len(dem),
      "  variables:", rp.nvariables(), "  restricciones:", rp.nconstraints(), "\n")

print("PEDIDO EN JUNIO (primera etapa)")
plan = pd.DataFrame({"estocastico": pedido(rp), "valor_medio": pedido(ev)}).T
plan["espacio_m3"] = plan[I] @ pd.Series(vol)
print(plan.round(1), "\n")
print("Valor de 1 m3 más de espacio (dual): estocástico", rp.dual[rp.espacio],
      "  valor medio", ev.dual[ev.espacio], "\n")

print("BENEFICIO ESPERADO (€)")
print(pd.Series({"RP": RP, "EV": EV, "EEV": EEV, "WS": WS,
                 "EVPI": WS - RP, "VSS": RP - EEV}).round(2).to_string(), "\n")


# Segunda etapa como tabla (escenarios x productos), y beneficio de cada escenario:
# ingresos de la segunda etapa menos el coste del pedido
def cuadro(m, var):
    return pd.DataFrame({i: [pyo.value(var[i, s]) for s in dem.index] for i in I},
                        index=dem.index)


def beneficio(m):
    return (cuadro(m, m.w) @ pd.Series(precio) - cuadro(m, m.y) @ pd.Series(urgente)
            + cuadro(m, m.l) @ pd.Series(saldo) - sum(coste[i] * m.x[i].value for i in I))


print("BENEFICIO DE CADA PLAN EN CADA ESCENARIO (€)")
print(pd.DataFrame({"prob": p, "dem_dron": dem["dron"], "estocastico": beneficio(rp),
                    "valor_medio": beneficio(eev), "info_perfecta": ben_ws}).round(2), "\n")

print("SEGUNDA ETAPA DEL PLAN ESTOCÁSTICO (unidades)")
rep, liq = cuadro(rp, rp.y), cuadro(rp, rp.l)
print(pd.DataFrame({"rep_pat": rep["patinete"], "rep_dron": rep["dron"],
                    "rep_cons": rep["construccion"], "liq_pat": liq["patinete"],
                    "liq_dron": liq["dron"], "liq_cons": liq["construccion"]}).round(1))
