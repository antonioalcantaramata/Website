# Práctica 5 · Un taller de mecanizado con tiempos inciertos: optimización robusta (PL)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: ompr, ompr.roi, ROI.plugin.glpk
library(ompr); library(ompr.roi); library(ROI.plugin.glpk)

# ---- Datos ---------------------------------------------------------------
piezas <- read.csv("p5_piezas.csv", fileEncoding = "UTF-8")   # una fila por pieza
maq <- c("torno", "fresadora", "rectificadora")
horas <- c(85, 85, 60)                                        # h disponibles a la semana
nJ <- nrow(piezas); nM <- length(maq)
margen <- piezas$margen; max_lotes <- piezas$max_lotes        # € por lote; lotes, como mucho
a  <- t(as.matrix(piezas[, maq]))                             # a[i, j]: h por lote (nominal)
ah <- t(as.matrix(piezas[, paste0("desv_", maq)]))            # desviación máxima

# Contrapartida robusta con presupuesto G en cada máquina (Bertsimas y Sim, 2004)
robusto <- function(G) {
  res <- MIPModel() |>
    add_variable(x[j], j = 1:nJ, lb = 0) |>                   # lotes de cada pieza
    set_bounds(x[j] <= max_lotes[j], j = 1:nJ) |>
    add_variable(z[i], i = 1:nM, lb = 0) |>                   # umbral de cada máquina
    add_variable(p[i, j], i = 1:nM, j = 1:nJ, lb = 0) |>      # exceso sobre el umbral
    set_objective(sum_over(margen[j] * x[j], j = 1:nJ), "max") |>
    add_constraint(sum_over(a[i, j] * x[j], j = 1:nJ) + G * z[i] +
                   sum_over(p[i, j], j = 1:nJ) <= horas[i], i = 1:nM) |>
    add_constraint(p[i, j] >= ah[i, j] * x[j] - z[i], i = 1:nM, j = 1:nJ) |>
    solve_model(with_ROI(solver = "glpk"))
  list(x = get_solution(res, x[j])$value, margen = objective_value(res))
}

# ---- Barrido de G: de 0 (nominal) a 5 (conjunto caja) --------------------
n <- nJ                                   # coeficientes inciertos en cada máquina
sol <- lapply(0:n, robusto)
planes <- t(sapply(sol, function(s) s$x))                     # una fila por valor de G
dimnames(planes) <- list(0:n, piezas$pieza)
tabla <- data.frame(planes, margen = sapply(sol, function(s) s$margen))
tabla$precio <- tabla$margen[1] - tabla$margen                # precio de la robustez (€)
tabla$`precio_%` <- 100 * tabla$precio / tabla$margen[1]
cat("Plan (lotes por semana), margen (€) y precio de la robustez\n")
print(round(tabla, 2)); cat("\n")

# ---- Horas de cada máquina: nominales y protección -----------------------
nominal <- function(x) as.vector(a %*% x)   # horas que usa el plan con los tiempos nominales
proteccion <- function(x, G)                # suma de las G mayores desviaciones (por máquina)
  apply(ah, 1, function(d) sum(sort(d * x, decreasing = TRUE)[seq_len(G)]))

nom <- t(apply(planes, 1, nominal))
prot <- t(sapply(0:n, function(G) proteccion(planes[G + 1, ], G)))
dimnames(nom) <- dimnames(prot) <- list(0:n, maq)
cat("Horas nominales del plan; disponibles:", horas, "\n")
print(round(nom, 2)); cat("\n")
cat("Protección: suma de las G mayores desviaciones (h)\n")
print(round(prot, 2)); cat("\n")

# ---- Evaluación por simulación: 10.000 semanas con tiempos aleatorios -----
sim <- read.csv("p5_simulacion.csv")      # eta de cada máquina y pieza, en [-1, 1]

prob_falta <- function(x) {               # proporción de semanas en que faltan horas
  falta <- sapply(1:nM, function(i) {
    eta <- as.matrix(sim[, paste0(maq[i], "_", piezas$pieza)])   # semanas x piezas
    uso <- sum(a[i, ] * x) + eta %*% (ah[i, ] * x)               # horas reales de cada semana
    uso > horas[i]
  })
  c(colMeans(falta), alguna = mean(apply(falta, 1, any)))
}

cat("Probabilidad de que falten horas en", nrow(sim), "semanas simuladas\n")
prob <- t(apply(planes, 1, prob_falta))
dimnames(prob) <- list(0:n, c(maq, "alguna"))
print(round(prob, 4))
