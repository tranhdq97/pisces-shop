export const invalidateCosts = (qc) => {
  for (const key of ['financials-pnl', 'financials-yearly', 'financials-templates']) {
    qc.invalidateQueries({ queryKey: [key] })
  }
}
