import { Study1797300000000 } from './migrations/Study1797300000000'
import { LearningNotes1797200000000 } from './migrations/LearningNotes1797200000000'
import { LocalEmbedding1797000000000 } from './migrations/LocalEmbedding1797000000000'
import { Knowledge1796900000000 } from './migrations/Knowledge1796900000000'
import { Publications1796800000000 } from './migrations/Publications1796800000000'
import { Responses1796700000000 } from './migrations/Responses1796700000000'
import { Models1796600000000 } from './migrations/Models1796600000000'
import { AppKeyReveal1797100000000 } from './migrations/AppKeyReveal1797100000000'
import 'reflect-metadata'
import { Execution1796590000000 } from './migrations/Execution1796590000000'
import { DataSource, type DataSourceOptions } from 'typeorm'
import { entities } from './entities'
import { Foundation1796500000000 } from './migrations/Foundation1796500000000'
import { Applications1796500000001 } from './migrations/Applications1796500000001'

export function databaseOptions(url = process.env.DATABASE_URL): DataSourceOptions {
  if (!url) throw new Error('DATABASE_URL is required')
  return {
    type: 'postgres',
    url,
    entities,
    migrations: [
      Foundation1796500000000,
      Applications1796500000001,
      Execution1796590000000,
      Models1796600000000,
      Responses1796700000000,
      Publications1796800000000,
      Knowledge1796900000000,
      LocalEmbedding1797000000000,
      AppKeyReveal1797100000000,
      LearningNotes1797200000000,
      Study1797300000000,
    ],
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    migrationsRun: false,
    logging: false,
    extra: { connectionTimeoutMillis: 5000 },
  }
}
export function createDatabase(url?: string) {
  return new DataSource(databaseOptions(url))
}
