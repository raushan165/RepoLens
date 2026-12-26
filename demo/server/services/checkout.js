import { saveOrder } from '../models/Order.js'
import { getProduct } from './inventory.js'
import { calculateTotal } from './pricing.js'

export async function checkout(items) {
  if (!Array.isArray(items) || !items.length) throw new Error('Cart is empty')
  const lines = items.map(({ sku, quantity }) => {
    const product = getProduct(sku)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100)
      throw new Error('Invalid quantity')
    return { sku, quantity, price: product.price }
  })
  const total = calculateTotal(lines)
  return saveOrder({ lines, total })
}
