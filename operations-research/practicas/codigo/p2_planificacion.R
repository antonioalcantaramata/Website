# Práctica 2 · Planificación de la producción de seis meses con inventario y horas extra (PL)
# Investigación Operativa (G253) · CUNEF Universidad · Datos ficticios.
# Paquetes: ompr, ompr.roi, ROI.plugin.glpk
library(ompr); library(ompr.roi); library(ROI.plugin.glpk)

# ---- Datos ---------------------------------------------------------------
dem <- read.csv("p2_demanda.csv")              # unidades por mes y producto
meses <- dem$mes                               # ene, ..., jun
d <- as.matrix(dem[, c("aire", "deshum")])     # d[t, p]
nT <- nrow(d); nP <- ncol(d)
horas_ud <- c(1.5, 1.0)                        # h de montaje por unidad
c_alm <- c(6, 3)                               # € por unidad y mes en almacén
stock_inicial <- c(50, 100)
H <- 1500; H_extra <- 300; c_extra <- 20       # h normales, h extra máx., €/h extra
almacen <- 1200                                # unidades en almacén, como mucho

resolver <- function(almacen) {
  MIPModel() |>
    add_variable(x[p, t], p = 1:nP, t = 1:nT, lb = 0) |>    # unidades fabricadas
    add_variable(I[p, t], p = 1:nP, t = 1:nT, lb = 0) |>    # inventario a final de mes
    add_variable(h[t], t = 1:nT, lb = 0, ub = H_extra) |>   # horas extra
    set_objective(c_extra * sum_over(h[t], t = 1:nT) +
                  sum_over(c_alm[p] * I[p, t], p = 1:nP, t = 1:nT), "min") |>
    # horas (filas 1-6) y almacén (filas 7-12)
    add_constraint(sum_over(horas_ud[p] * x[p, t], p = 1:nP) <= H + h[t], t = 1:nT) |>
    add_constraint(sum_over(I[p, t], p = 1:nP) <= almacen, t = 1:nT) |>
    # balance del primer mes (filas 13-14) y de los demás (filas 15-24)
    add_constraint(x[p, 1] - I[p, 1] == d[1, p] - stock_inicial[p], p = 1:nP) |>
    add_constraint(I[p, t - 1] + x[p, t] - I[p, t] == d[t, p], p = 1:nP, t = 2:nT) |>
    solve_model(with_ROI(solver = "glpk"))
}

res <- resolver(almacen)

# ---- Resultados ----------------------------------------------------------
extra <- c_extra * sum(get_solution(res, h[t])$value)
cat("Estado:", solver_status(res), "  coste =", objective_value(res), "\n")
cat("  horas extra:", extra, "  almacén:", objective_value(res) - extra, "\n\n")

x <- get_solution(res, x[p, t]); I <- get_solution(res, I[p, t])
plan <- data.frame(
  x_aire = x$value[x$p == 1], x_deshum = x$value[x$p == 2],
  I_aire = I$value[I$p == 1], I_deshum = I$value[I$p == 2],
  h_extra = get_solution(res, h[t])$value, row.names = meses)
print(round(plan, 1))
cat("\n")

# Duales: vienen en el orden en que se añadieron las filas. En las filas 15-24,
# ompr recorre primero t y luego p: aire feb-jun (15-19), deshum feb-jun (20-24).
y <- get_row_duals(res)
duales <- data.frame(horas = y[1:6], almacen = y[7:12],
                     bal_aire = c(y[13], y[15:19]), bal_deshum = c(y[14], y[20:24]),
                     row.names = meses)
print(round(duales, 2))

# ---- ¿Y si se alquilan 300 plazas más de almacén? -------------------------
cat("\nAlmacén de", almacen + 300, "unidades: coste =",
    objective_value(resolver(almacen + 300)), "\n")
