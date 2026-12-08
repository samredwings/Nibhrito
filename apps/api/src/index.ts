import 'dotenv/config'
import { createApp } from './app'

const app = createApp()
const PORT = Number.parseInt(process.env.PORT || '3001', 10)
const HOST = process.env.NIBHRITO_API_HOST || '127.0.0.1'
const isLoopback = HOST === '127.0.0.1' || HOST === 'localhost' || HOST === '::1'

if (!isLoopback && process.env.NIBHRITO_REQUIRE_LOCAL_PIN !== 'true') {
  throw new Error(
    'Refusing to bind the Nibhrito API to a non-loopback interface without PIN enforcement. ' +
    'Set NIBHRITO_REQUIRE_LOCAL_PIN=true and configure a local profile first.',
  )
}

app.listen(PORT, HOST, () => {
  console.log(`Nibhrito API server running at http://${HOST}:${PORT}`)
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`)
  console.log(`Local PIN enforcement: ${process.env.NIBHRITO_REQUIRE_LOCAL_PIN === 'true' ? 'enabled' : 'disabled (loopback only)'}`)
  console.log(`Embedding provider: ${process.env.NIBHRITO_EMBEDDING_PROVIDER || 'hash (default)'}`)
})

export { app }
export default app
