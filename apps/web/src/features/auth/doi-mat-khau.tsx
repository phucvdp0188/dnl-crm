'use client';

import { DO_DAI_MAT_KHAU_TOI_THIEU } from '@dnl/domain';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Form, O } from '../../components/ui';
import { api, lay, phien } from '../../lib/api';
import { usePhien } from '../../lib/hooks';

export function DoiMatKhau() {
  const router = useRouter();
  const p = usePhien();
  const [cu, setCu] = useState('');
  const [moi, setMoi] = useState('');
  const [lai, setLai] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      if (moi !== lai) throw new Error('Hai lần nhập mật khẩu mới không giống nhau.');
      return lay(
        api.POST('/v1/auth/change-password', {
          body: { old_password: cu, new_password: moi, client: 'web' },
        }),
      );
    },
    onSuccess: (s) => {
      phien.nhan(s);
      router.replace('/');
    },
  });

  useEffect(() => {
    if (p.trang_thai === 'khach') router.replace('/login');
  }, [p.trang_thai, router]);

  const batBuoc = p.trang_thai === 'da_dang_nhap' && p.me.must_change_password;

  return (
    <main className="giua">
      <div className="the">
        <h1>Đổi mật khẩu</h1>
        {batBuoc ? <p>Bạn cần đổi mật khẩu trước khi tiếp tục.</p> : null}
        <Form
          onGui={() => m.mutate()}
          nut="Đổi mật khẩu"
          dangGui={m.isPending}
          loi={m.error}
          phu={batBuoc ? null : <Link href="/">Quay lại</Link>}
        >
          <div className="rong">
            <O
              ten="Mật khẩu hiện tại"
              type="password"
              autoComplete="current-password"
              required
              value={cu}
              onChange={(e) => setCu(e.target.value)}
            />
          </div>
          <div className="rong">
            <O
              ten="Mật khẩu mới"
              type="password"
              autoComplete="new-password"
              required
              minLength={DO_DAI_MAT_KHAU_TOI_THIEU}
              goiY={`Ít nhất ${DO_DAI_MAT_KHAU_TOI_THIEU} ký tự.`}
              value={moi}
              onChange={(e) => setMoi(e.target.value)}
            />
          </div>
          <div className="rong">
            <O
              ten="Nhập lại mật khẩu mới"
              type="password"
              autoComplete="new-password"
              required
              value={lai}
              onChange={(e) => setLai(e.target.value)}
            />
          </div>
        </Form>
      </div>
    </main>
  );
}
