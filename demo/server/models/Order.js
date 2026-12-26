import { randomUUID } from 'node:crypto'
const orders = new Map()

export async function saveOrder(data) {
  const order = { id: randomUUID(), ...data }
  orders.set(order.id, order)
  return order
}
