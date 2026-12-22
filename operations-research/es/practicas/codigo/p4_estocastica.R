# Práctica 4 · Pedido de temporada de una importadora de juguetes (programación estocástica)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: ompr, ompr.roi, ROI.plugin.glpk
library(ompr); library(ompr.roi); library(ROI.plugin.glpk)

# ---- Datos ---------------------------------------------------------------
esc <- read.csv("p4_escenarios.csv")          # escenario, prob, demanda de cada producto
prod <- c("patinete", "dron", "construccion")
dem <- as.matrix(esc[, prod])                 # dem[s, i]
p <- esc$prob                                 # probabilidades de los escenarios
coste   <- c(60, 40, 15)       # € por unidad pedida en junio (llega en barco)
precio  <- c(120, 100, 35)     # € por unidad vendida en la campaña
urgente <- c(95, 75, 25)       # € por unidad repuesta por avión en diciembre
tope    <- c(200, 300, 500)    # unidades repuestas por avión, como mucho
saldo   <- c(40, 10, 10)       # € por unidad liquidada en enero
vol     <- c(0.05, 0.02, 0.02) # m3 por unidad
espacio <- 50                  # m3 reservados en el barco

# ---- Forma extensiva para cualquier conjunto de escenarios -----------------
# D: matriz de demandas (una fila por escenario); prob: sus probabilidades.
# Si se da x_fijo, el pedido queda fijado y solo se decide la segunda etapa.
modelo <- function(D, prob, x_fijo = NULL) {
  S <- nrow(D)
  m <- MIPModel() |>
    add_variable(x[i], i = 1:3, lb = 0) |>                   # pedido en junio (1.ª etapa)
    add_variable(w[i, s], i = 1:3, s = 1:S, lb = 0) |>       # vendidas en el escenario s
    add_variable(y[i, s], i = 1:3, s = 1:S, lb = 0) |>       # repuestas por avión
    add_variable(l[i, s], i = 1:3, s = 1:S, lb = 0) |>       # liquidadas en enero
    set_bounds(y[i, s] <= tope[i], i = 1:3, s = 1:S) |>      # tope del avión
    set_objective(sum_over(-coste[i] * x[i], i = 1:3) +
                  sum_over(prob[s] * (precio[i] * w[i, s] - urgente[i] * y[i, s] +
                                      saldo[i] * l[i, s]), i = 1:3, s = 1:S), "max") |>
    add_constraint(sum_over(vol[i] * x[i], i = 1:3) <= espacio) |>   # espacio (fila 1)
    add_constraint(w[i, s] <= D[s, i], i = 1:3, s = 1:S) |>                  # demanda
    add_constraint(w[i, s] + l[i, s] == x[i] + y[i, s], i = 1:3, s = 1:S)   # balance
  if (!is.null(x_fijo)) m <- add_constraint(m, x[i] == x_fijo[i], i = 1:3)
  m
}
resolver <- function(...) solve_model(modelo(...), with_ROI(solver = "glpk"))
pedido <- function(res) get_solution(res, x[i])$value

# ---- Los cuatro problemas --------------------------------------------------
rp <- resolver(dem, p)                                         # estocástico (RP)
media <- matrix(colSums(p * dem), nrow = 1)                    # un solo escenario: la media
ev <- resolver(media, 1)                                       # valor medio (EV)
eev <- resolver(dem, p, x_fijo = pedido(ev))                   # su pedido, en los escenarios
ws <- lapply(1:nrow(dem), function(s) resolver(dem[s, , drop = FALSE], 1))  # cada uno solo
ben_ws <- sapply(ws, objective_value)
RP <- objective_value(rp); EV <- objective_value(ev); EEV <- objective_value(eev)
WS <- sum(p * ben_ws)

# ---- Resultados ----------------------------------------------------------
m <- modelo(dem, p)
cat("Estado:", solver_status(rp), "  escenarios:", nrow(dem), "  variables:",
    length(variable_keys(m)), "  restricciones:", nconstraints(m), "\n\n")

cat("PEDIDO EN JUNIO (primera etapa)\n")
plan <- rbind(estocastico = pedido(rp), valor_medio = pedido(ev))
colnames(plan) <- prod
print(cbind(plan, espacio_m3 = c(plan %*% vol)))
cat("\nValor de 1 m3 más de espacio (dual): estocástico", get_row_duals(rp)[1],
    "  valor medio", get_row_duals(ev)[1], "\n\n")

cat("BENEFICIO ESPERADO (€)\n")
print(c(RP = RP, EV = EV, EEV = EEV, WS = WS, EVPI = WS - RP, VSS = RP - EEV))

# Segunda etapa como matriz (escenarios x productos), y beneficio de cada escenario:
# ingresos de la segunda etapa menos el coste del pedido
cuadro <- function(sol) xtabs(value ~ s + i, sol)
beneficio <- function(res) {
  cuadro(get_solution(res, w[i, s])) %*% precio -
    cuadro(get_solution(res, y[i, s])) %*% urgente +
    cuadro(get_solution(res, l[i, s])) %*% saldo - sum(coste * pedido(res))
}
cat("\nBENEFICIO DE CADA PLAN EN CADA ESCENARIO (€)\n")
print(data.frame(escenario = esc$escenario, prob = p, dem_dron = esc$dron,
                 estocastico = c(beneficio(rp)), valor_medio = c(beneficio(eev)),
                 info_perfecta = ben_ws), row.names = FALSE)

cat("\nSEGUNDA ETAPA DEL PLAN ESTOCÁSTICO (unidades)\n")
rep <- cuadro(get_solution(rp, y[i, s])); liq <- cuadro(get_solution(rp, l[i, s]))
tabla <- data.frame(rep_pat = rep[, 1], rep_dron = rep[, 2], rep_cons = rep[, 3],
                    liq_pat = liq[, 1], liq_dron = liq[, 2], liq_cons = liq[, 3])
print(data.frame(escenario = esc$escenario, round(tabla)), row.names = FALSE)
