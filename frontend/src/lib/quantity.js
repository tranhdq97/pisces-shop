const QTY = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 })

/** Stock quantity without trailing zeros: 1250.5 → "1.250,5". */
export const formatQty = (n) => QTY.format(Number(n) || 0)
