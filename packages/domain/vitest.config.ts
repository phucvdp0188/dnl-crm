import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts'],
      reporter: ['text-summary'],
      // KE_HOACH mục 7.4 (S4b): logic thuần phải có coverage ≥ 85%.
      // S7a: nhóm file của module công nợ phải ≥ 90% (vitest tính gộp theo glob; thực tế từng file
      // cũng ≥ 90%). Kế hoạch golden mục 5.
      thresholds: {
        lines: 85,
        functions: 85,
        branches: 85,
        statements: 85,
        'src/{viec-dinh-ky,lich-nghia-vu,bang-viec,bao-cao-thue,khoa-so}.ts': {
          lines: 90,
          functions: 90,
          branches: 90,
          statements: 90,
        },
        'src/{tien,phi-dinh-ky,cong-no,doi-chieu,nhac-no,rui-ro-no}.ts': {
          lines: 90,
          functions: 90,
          branches: 90,
          statements: 90,
        },
        // S31 (S7-M3 lát x): quy tắc tích hợp.
        'src/{kenh-gui,web-lead,mau-email-cong-viec,thong-bao-nop}.ts': {
          lines: 90,
          functions: 90,
          branches: 90,
          statements: 90,
        },
      },
    },
  },
});
