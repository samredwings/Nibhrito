import 'dotenv/config'
import { createApp } from './app'

const app = createApp()
const PORT = Number.parseInt(process.env.PORT || '3001', 10)
// Keep a private desktop install local by default. Set NIBHRITO_API_HOST=0.0.0.0
// only when another trusted device (such as the Android app) must reach it.
const HOST = process.env.NIBHRITO_API_HOST || '127.0.0.1'

app.listen(PORT, HOST, () => {
  console.log(`Nibhrito API server running at http://${HOST}:${PORT}`)
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`)
  console.log(`Embedding provider: ${process.env.NIBHRITO_EMBEDDING_PROVIDER || 'hash (default)'}`)
})

export { app }
export default app
