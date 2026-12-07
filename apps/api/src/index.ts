import 'dotenv/config'
import { createApp } from './app'

const app = createApp()
const PORT = process.env.PORT || 3001

app.listen(PORT, () => {
  console.log(`Nibhrito API server running on port ${PORT}`)
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`)
  console.log(`Embedding provider: ${process.env.NIBHRITO_EMBEDDING_PROVIDER || 'hash (default)'}`)
})

export { app }
export default app
