export async function placeOrder(items) {
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items })
  })
  if (!response.ok) throw new Error('Could not create order')
  return response.json()
}

export async function loadProducts() {
  const response = await fetch('/api/products')
  if (!response.ok) throw new Error('Catalog unavailable')
  return response.json()
}
