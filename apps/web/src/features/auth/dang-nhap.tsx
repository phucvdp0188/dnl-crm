'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import logo from '../../assets/logo-dnl.png';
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
  const [hien, setHien] = useState(false);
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
    <main className="dn">
      <section className="dn-trai" aria-label="Giới thiệu">
        <div className="dn-logo">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo nhỏ, đã gắn vào bundle */}
          <img src={logo.src} width={logo.width} height={logo.height} alt="DNL" />
        </div>
        <div>
          <p className="dn-lon">Quản lý khách hàng, hợp đồng và công việc trong một nơi</p>
          <p className="dn-phu">Kế toán · Pháp lý · Thuế</p>
        </div>
        <p className="dn-chan">DNL CRM</p>
      </section>
      <section className="dn-phai">
        <div className="dn-hop">
          <div className="dn-logo dn-logo-nho">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo nhỏ, đã gắn vào bundle */}
            <img src={logo.src} width={logo.width} height={logo.height} alt="DNL" />
          </div>
          <h1>Đăng nhập</h1>
          <p className="mo">Dùng tài khoản do quản trị cấp.</p>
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
            <div className="rong o">
              <label htmlFor="dn-mat-khau">
                Mật khẩu<span aria-hidden="true"> *</span>
              </label>
              <div className="dn-mk">
                <input
                  id="dn-mat-khau"
                  type={hien ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="nut-chu"
                  aria-pressed={hien}
                  onClick={() => setHien(!hien)}
                >
                  {hien ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
            </div>
          </Form>
          <p className="mo dn-quen">Quên mật khẩu? Liên hệ quản trị viên để được đặt lại.</p>
        </div>
      </section>
    </main>
  );
}
