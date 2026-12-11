'use client';

/** Ma trận quyền theo vai trò, chỉ xem. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { khong_dau } from '../../components/tim-nhanh-loc';
import { O, Tai, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';

const PHAM_VI: Record<S['PermissionMatrix']['vai_tro'][number]['pham_vi'], string> = {
  tat_ca: 'Toàn công ty',
  cay_quan_ly: 'Nhóm mình quản lý',
  ban_than: 'Của mình',
  khach_hang: 'Khách của mình',
  khong: 'Không',
};

function NoiDung() {
  const [tim, setTim] = useState('');
  const q = useQuery({
    queryKey: ['permission-matrix'],
    queryFn: () => lay(api.GET('/v1/permission-matrix')),
  });
  return (
    <>
      <div className="loc">
        <O ten="Tìm quyền" type="search" value={tim} onChange={(e) => setTim(e.target.value)} />
      </div>
      <Tai q={q}>
        {(d) => {
          const k = khong_dau(tim);
          const quyen = d.quyen.filter((x) => !k || khong_dau(`${x.ma} ${x.mo_ta}`).includes(k));
          return (
            <The>
              {quyen.length ? (
                // Vùng cuộn ngang phải tới được bằng bàn phím.
                <div
                  className="bang-khung"
                  role="region"
                  aria-label="Ma trận quyền theo vai trò"
                  tabIndex={0}
                >
                  <table className="ma-tran">
                    <caption className="an">Quyền của từng vai trò</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="khach">
                          Quyền
                        </th>
                        {d.vai_tro.map((v) => (
                          <th key={v.ma} scope="col">
                            {v.ten}
                            <small className="mo">{PHAM_VI[v.pham_vi]}</small>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {quyen.map((x) => (
                        <tr key={x.ma}>
                          <th scope="row" className="khach">
                            {x.mo_ta}
                            <small className="mo">{x.ma}</small>
                          </th>
                          {d.vai_tro.map((v) => (
                            <td key={v.ma}>
                              {x.vai_tro.includes(v.ma) ? (
                                'Có'
                              ) : (
                                <>
                                  <span aria-hidden="true">—</span>
                                  <span className="an">Không</span>
                                </>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mo">Không có quyền nào khớp.</p>
              )}
            </The>
          );
        }}
      </Tai>
    </>
  );
}

export function TrangMaTranQuyen() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Ma trận quyền" phu="Chỉ xem. Muốn đổi thì liên hệ người quản trị hệ thống." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <KhongCoQuyen viec="xem ma trận quyền" />}
    </>
  );
}
