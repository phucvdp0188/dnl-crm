'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Form, O } from '../../components/ui';
import { api, lay, phien } from '../../lib/api';
import { usePhien } from '../../lib/hooks';
import { duongSauDangNhap } from '../../lib/lien-ket';

export function DangNhap() {
  const router = useRouter();
  const tiep = useSearchParams().get('tiep');
  const p = usePhien();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: () =>
      lay(api.POST('/v1/auth/login', { body: { username, password, client: 'web' } })),
    onSuccess: (s) => phien.nhan(s),
  });

  useEffect(() => {
    if (p.trang_thai !== 'da_dang_nhap') return;
    router.replace(p.me.must_change_password ? '/change-password' : duongSauDangNhap(tiep));
  }, [p, router, tiep]);

  return (
    <main className="giua">
      <div className="the">
        <h1>Đăng nhập DNL CRM</h1>
        <Form onGui={() => m.mutate()} nut="Đăng nhập" dangGui={m.isPending} loi={m.error}>
          <div className="rong">
            <O
              ten="Tên đăng nhập"
              autoComplete="username"
              autoCapitalize="none"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="rong">
            <O
              ten="Mật khẩu"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </Form>
      </div>
    </main>
  );
}
