import { defineConfig } from 'tsup'
export default defineConfig({
  entry: ['src/main.ts'],
  format: ['cjs'],
  target: 'node22',
  clean: true,
  external: ['typeorm', 'pg'],
  noExternal: [/^@zhiliu\//],
  sourcemap: true,
})
