const catalog = [
  { sku: 'tea', price: 4500 },
  { sku: 'coffee', price: 7500 }
]

export function listProducts() {
  return catalog
}

export function getProduct(sku) {
  const product = catalog.find(item => item.sku === sku)
  if (!product) throw new Error('Unknown product')
  return product
}
