import { describe, expect, it } from 'vitest';
import { dia_chi_api } from './ung-dung';

describe('dia_chi_api', () => {
  it('mặc định trỏ về API dev', () => {
    expect(dia_chi_api({})).toBe('http://localhost:3001');
  });

  it('bỏ dấu / cuối', () => {
    expect(dia_chi_api({ NEXT_PUBLIC_API_URL: 'https://api.example.test/' })).toBe(
      'https://api.example.test',
    );
  });
});
