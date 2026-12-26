import { defineConfig } from 'drizzle-kit';

// Chỉ dùng để sinh migration (`pnpm --filter @dnl/api db:generate`), không cần kết nối DB.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  schemaFilter: ['sys', 'crm', 'sales', 'fin', 'ops', 'hr', 'mig'],
});
