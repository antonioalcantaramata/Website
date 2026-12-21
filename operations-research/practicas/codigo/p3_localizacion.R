# Práctica 3 · Qué centros logísticos abrir: localización con costes fijos y capacidad (PLE)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: ompr, ompr.roi, ROI.plugin.glpk
library(ompr); library(ompr.roi); library(ROI.plugin.glpk)

# ---- Datos ---------------------------------------------------------------
centros <- read.csv("p3_centros.csv", fileEncoding = "UTF-8")   # centro, coste_fijo, capacidad
zonas <- read.csv("p3_zonas.csv", fileEncoding = "UTF-8")       # zona, demanda
costes <- read.csv("p3_costes.csv", fileEncoding = "UTF-8")     # centro, zona, coste
nC <- nrow(centros); nZ <- nrow(zonas)
f <- centros$coste_fijo; Q <- centros$capacidad; d <- zonas$demanda
# matriz de costes c[i, j] (€ por unidad), con filas y columnas en el orden de los CSV
cm <- with(costes, tapply(coste, list(centro, zona), sum))[centros$centro, zonas$zona]

resolver <- function(relajada = FALSE, escala = 1, abrir = character(0)) {
  modelo <- MIPModel() |>
    add_variable(y[i], i = 1:nC, type = if (relajada) "continuous" else "binary",
                 lb = 0, ub = 1) |>                                # abrir el centro i
    add_variable(x[i, j], i = 1:nC, j = 1:nZ, lb = 0) |>           # unidades de i a j
    set_objective(sum_over(f[i] * y[i], i = 1:nC) +
                  sum_over(cm[i, j] * x[i, j], i = 1:nC, j = 1:nZ), "min") |>
    add_constraint(sum_over(x[i, j], i = 1:nC) == escala * d[j], j = 1:nZ) |>
    add_constraint(sum_over(x[i, j], j = 1:nZ) <= Q[i] * y[i], i = 1:nC)
  for (k in match(abrir, centros$centro))                           # centros obligados
    modelo <- add_constraint(modelo, y[k] == 1)
  solve_model(modelo, with_ROI(solver = "glpk"))
}

abiertos <- function(res) centros$centro[get_solution(res, y[i])$value > 0.5]

# ---- 1. Solución entera --------------------------------------------------
res <- resolver()
yv <- get_solution(res, y[i])$value
fijo <- sum(f * yv)
cat("Coste total:", objective_value(res), "  fijo:", fijo,
    "  transporte:", objective_value(res) - fijo, "\n")
cat("Centros abiertos:", abiertos(res), "\n\n")

x <- get_solution(res, x[i, j])
envios <- matrix(x$value[order(x$j, x$i)], nrow = nZ, byrow = TRUE,
                 dimnames = list(zonas$zona, centros$centro))
print(round(envios[, yv > 0.5], 1))
cat("\nUso de la capacidad (%):\n")
print(round(100 * colSums(envios)[yv > 0.5] / Q[yv > 0.5], 1))

# ---- 2. Relajación lineal (y entre 0 y 1) --------------------------------
rel <- resolver(relajada = TRUE)
cat("\nRelajación lineal: Z_LP =", round(objective_value(rel), 2), "\n")
print(setNames(round(get_solution(rel, y[i])$value, 3), centros$centro))
gap <- 100 * (objective_value(res) - objective_value(rel)) / objective_value(res)
cat("gap de la relajación =", round(gap, 1), "%\n\n")

# ---- 3. Escenarios -------------------------------------------------------
escenarios <- list("base" = list(), "Madrid abierto" = list(abrir = "Madrid"),
                   "demanda +20 %" = list(escala = 1.2))
for (nombre in names(escenarios)) {
  r <- do.call(resolver, escenarios[[nombre]])
  cat(sprintf("%-15s coste = %9.2f  abiertos = %s\n", nombre, objective_value(r),
              paste(abiertos(r), collapse = ", ")))
}
