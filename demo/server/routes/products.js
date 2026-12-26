import { Router } from 'express'
import { listProducts } from '../services/inventory.js'

const router = Router()
router.get('/api/products', (req, res) => {
  res.json(listProducts())
})
export default router
