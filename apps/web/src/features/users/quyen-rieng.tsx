'use client';

/** Quyền cấp riêng của một tài khoản (chỉ Admin): quyền vai trò + cấp thêm − thu hồi. */
import { useQuery } from '@tanstack/react-query';
import { LoiHop, Nhan, OChon, Tai, The } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';

type Quyen = S['UserPermissions']['rows'][number];

const GHI_DE = [
  { ma: 'cap', nhan: 'Cấp thêm' },
  { ma: 'thu_hoi', nhan: 'Thu hồi' },
];

function DongQuyen({ userId, q }: { userId: string; q: Quyen }) {
  const m = useGhi((hieu_luc: Quyen['ghi_de']) =>
    lay(
      api.PUT('/v1/user-accounts/{id}/permissions/{ma}', {
        params: { path: { id: userId, ma: q.ma } },
        body: { hieu_luc },
      }),
    ),
  );
  return (
    <div className="luoi-o">
      <p className="rong">
        <strong>{q.ma}</strong> · {q.mo_ta}{' '}
        {q.hieu_luc ? <Nhan mau="tot">Đang có quyền</Nhan> : <Nhan>Không có quyền</Nhan>}
      </p>
      <OChon
        ten={`Quyền ${q.ma}`}
        trong={`Theo vai trò (${q.theo_vai_tro ? 'có' : 'không'})`}
        luaChon={GHI_DE}
        value={q.ghi_de ?? ''}
        disabled={m.isPending}
        onChange={(e) => m.mutate((e.target.value || null) as Quyen['ghi_de'])}
      />
      <LoiHop loi={m.error} />
    </div>
  );
}

export function TheQuyenRieng({ userId }: { userId: string }) {
  const q = useQuery({
    queryKey: ['user-accounts', userId, 'permissions'],
    queryFn: () =>
      lay(api.GET('/v1/user-accounts/{id}/permissions', { params: { path: { id: userId } } })),
  });
  return (
    <The ten="Quyền cấp riêng">
      <p className="mo">
        Đổi ở đây có hiệu lực ngay trên máy chủ; người đang đăng nhập tải lại trang để màn hình cập
        nhật.
      </p>
      <Tai q={q}>
        {(d) => (
          <>
            {d.rows.map((r) => (
              <DongQuyen key={r.ma} userId={userId} q={r} />
            ))}
          </>
        )}
      </Tai>
    </The>
  );
}
