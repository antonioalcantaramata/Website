# Práctica 1 · Plan de producción de una fábrica de cosmética natural (PL)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: ompr, ompr.roi, ROI.plugin.glpk
library(ompr); library(ompr.roi); library(ROI.plugin.glpk)

# ---- Datos ---------------------------------------------------------------
productos <- c("crema", "gel", "champu", "jabon")
n <- length(productos)
beneficio <- c(40, 22, 26, 18)                 # € por caja
recursos <- c("mezclado", "envasado", "aceite")
uso <- rbind(mezclado = c(2.0, 1.0, 1.5, 0.5),  # h por caja
             envasado = c(1.0, 1.0, 1.0, 1.0),  # h por caja
             aceite   = c(0.5, 0.2, 0.3, 0.4))  # litros por caja
disponible <- c(mezclado = 340, envasado = 200, aceite = 65)
demanda_crema <- 90                            # cajas, como mucho
contrato_champu <- 40                          # cajas, como mínimo

# ---- Modelo (en una función, para poder cambiar los datos) ---------------
resolver <- function(disponible) {
  MIPModel() |>
    add_variable(x[j], j = 1:n, lb = 0) |>
    set_objective(sum_over(beneficio[j] * x[j], j = 1:n), "max") |>
    add_constraint(sum_over(uso[i, j] * x[j], j = 1:n) <= disponible[i],
                   i = 1:length(recursos)) |>               # filas 1-3
    add_constraint(x[1] <= demanda_crema) |>                # fila 4
    add_constraint(x[3] >= contrato_champu) |>              # fila 5
    solve_model(with_ROI(solver = "glpk"))
}

res <- resolver(disponible)

# ---- Resultados ----------------------------------------------------------
cat("Estado:", solver_status(res), "  Z* =", objective_value(res), "\n\n")

plan <- get_solution(res, x[j])
data.frame(producto = productos, cajas = unname(plan$value),
           coste_reducido = unname(get_column_duals(res))) |> print()
cat("\n")

filas <- c(recursos, "demanda_crema", "contrato_champu")
usado <- c(uso %*% plan$value, plan$value[1], plan$value[3])
lado_derecho <- c(disponible, demanda_crema, contrato_champu)
data.frame(restriccion = filas, usado = usado, lado_derecho = unname(lado_derecho),
           dual = get_row_duals(res)) |> print()
cat("\n")

# ---- ¿Hasta dónde vale el precio sombra del aceite? -----------------------
# Se vuelve a resolver con distintos litros de aceite disponibles.
litros <- seq(45, 95, by = 5)
param <- t(sapply(litros, function(b) {
  r <- resolver(replace(disponible, "aceite", b))
  c(aceite = b, Z = objective_value(r), dual_aceite = get_row_duals(r)[3])
}))
print(as.data.frame(param), row.names = FALSE)
