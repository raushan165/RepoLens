import { Router } from 'express'
import { checkout } from '../services/checkout.js'

const router = Router()
router.post('/api/orders', async (req, res) => {
  try {
    const order = await checkout(req.body.items)
    res.status(201).json(order)
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
})
export default router
