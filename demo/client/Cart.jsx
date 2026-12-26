export default function Cart({ items }) {
  return <ul>{items.map(item =>
    <li key={item.sku}>{item.sku} × {item.quantity}</li>
  )}</ul>
}
