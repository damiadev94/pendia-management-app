/** "Cargando", only if the data takes more than 300 ms (DESIGN.md §3.8). */
export function Loading(): React.JSX.Element {
  return <p className="loading mt-8 text-muted-foreground">Cargando…</p>
}
