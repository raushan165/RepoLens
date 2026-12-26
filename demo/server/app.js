import express from 'express'
import orders from './routes/orders.js'
import products from './routes/products.js'

const app = express()
app.use(express.json())
app.use(orders)
app.use(products)
app.listen(3000)
