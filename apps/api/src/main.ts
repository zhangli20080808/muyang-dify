import 'reflect-metadata'
import { createApp } from './bootstrap'
import { API_CONFIG, type ApiConfig } from './infrastructure/infrastructure.module'
async function main() {
  const app = await createApp()
  const env = app.get<ApiConfig>(API_CONFIG)
  await app.listen(env.API_PORT, '127.0.0.1')
  console.log(`API listening on 127.0.0.1:${env.API_PORT}`)
}
void main().catch(() => {
  console.error('API startup failed')
  process.exit(1)
})
