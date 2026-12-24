import client from './client'

export const getOrderFormDefaults = () =>
  client.get('/orders/defaults').then((r) => r.data)

export const patchOrderFormDefaults = (body) =>
  client.patch('/orders/defaults', body).then((r) => r.data)

export const getOrders = (params = {}) =>
  client
    .get('/orders', {
      params,
      paramsSerializer: { indexes: null },
    })
    .then((r) => r.data)

export const getOrder = (id) => client.get(`/orders/${id}`).then((r) => r.data)

export const getOrderPayment = (orderId) =>
  client.get(`/orders/${orderId}/payment`).then((r) => r.data)

export const createOrder = (data) => client.post('/orders', data).then((r) => r.data)

/** Pay a takeaway order (requires open cashier shift + tables.pay). */
export const payTakeawayOrder = (id, data) =>
  client.post(`/orders/${id}/pay`, data).then((r) => r.data)

export const updateStatus = (id, status, opts = {}) =>
  client
    .patch(`/orders/${id}/status`, { status, ...opts })
    .then((r) => r.data)

/** `body`: `{ details?, note? }` — omit a key to leave it unchanged; `note: null` clears it. */
export const updateOrder = (id, body) =>
  client.patch(`/orders/${id}/items`, body).then((r) => r.data)

/** `body`: `{ discount_type, discount_value }` or `{ discount_type: null, discount_value: null }` to clear. */
export const patchOrderDiscount = (id, body) =>
  client.patch(`/orders/${id}/discount`, body).then((r) => r.data)

export const deleteOrder = (id) => client.delete(`/orders/${id}`)

export const serveOrderItem = (orderId, itemId, qty = 1) =>
  client.patch(`/orders/${orderId}/serve-item`, { item_id: itemId, qty }).then((r) => r.data)
