import { placeOrder } from './api.js'
import { useState } from 'react'
import Cart from './Cart.jsx'

export default function Checkout({ items }) {
  const [status, setStatus] = useState('')
  async function checkout() {
    setStatus('Submitting')
    try {
      const order = await placeOrder(items)
      setStatus('Order confirmed ' + order.id)
    } catch (error) {
      setStatus(error.message)
    }
  }
  return <section>
    <Cart items={items} />
    <button disabled={!items.length || status === 'Submitting'} onClick={checkout}>Place order</button>
    <p>{status}</p>
  </section>
}
