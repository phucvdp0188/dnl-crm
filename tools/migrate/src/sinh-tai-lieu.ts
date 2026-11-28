import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cap_nhat_tai_lieu } from './mapping/tai-lieu.js';

/** `pnpm --filter @dnl/migrate gen:docs`: cập nhật các khối sinh trong docs/migration-mapping.md. */
const file = fileURLToPath(new URL('../../../docs/migration-mapping.md', import.meta.url));
const cu = readFileSync(file, 'utf8');
const moi = cap_nhat_tai_lieu(cu);
if (moi !== cu) writeFileSync(file, moi, 'utf8');
console.log(
  moi === cu ? 'migration-mapping.md đã khớp spec.' : 'Đã cập nhật migration-mapping.md.',
);
