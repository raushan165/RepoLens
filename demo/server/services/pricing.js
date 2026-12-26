// All prices are in paise.
export function calculateTotal(lines) {
  return lines.reduce((total, line) => total + line.price * line.quantity, 0)
}
