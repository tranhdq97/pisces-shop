export const isLow = (item) =>
  item.low_stock_threshold != null && Number(item.current_quantity) <= Number(item.low_stock_threshold)
