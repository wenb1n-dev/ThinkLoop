import { createServer } from './server'

const PORT = parseInt(process.env.PORT || '3001', 10)
const server = createServer({ port: PORT })

console.log(`Server listening on port ${server.address()?.port}`)
