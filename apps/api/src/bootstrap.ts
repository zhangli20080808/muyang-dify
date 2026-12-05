import { NestFactory } from '@nestjs/core'
import express from 'express'
import { AppModule } from './app.module'
import { requestContext } from './common/middleware/request-context.middleware'
export async function createApp() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'], bodyParser: false })
  app.use(requestContext)
  app.use(express.json({ limit: '16kb' }))
  app.enableShutdownHooks()
  return app
}
