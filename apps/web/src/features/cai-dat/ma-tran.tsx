'use client';

/**
 * Ma trận quyền theo vai trò. Admin sửa từng ô (hiệu lực ngay, có nhật ký `role.quyen`); người khác chỉ xem.
 * Luật cứng nằm ở `@dnl/domain` `kiem_sua_ma_tran` (ADR-004, bổ sung S53); web khóa những ô chắc chắn bị
 * từ chối và hiện lý do, API vẫn kiểm lại.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { khong_dau } from '../../components/tim-nhanh-loc';
import { HopThoai, LoiHop, O, Tai, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';
import { khacMacDinh, lyDoKhoaO, viLoiMaTran } from './quy-tac';

type Ma = S['PermissionMatrix'];
type Quyen = Ma['quyen'][number];
type VaiTro = Ma['vai_tro'][number];

const PHAM_VI: Record<VaiTro['pham_vi'], string> = {
  tat_ca: 'Toàn công ty',
  cay_quan_ly: 'Nhóm mình quản lý',
  ban_than: 'Của mình',
  khach_hang: 'Khách của mình',
  khong: 'Không',
};

interface DoiO {
  q: Quyen;
  v: VaiTro;
  co: boolean;
}

function HopXacNhan({ cho, dong }: { cho: DoiO | null; dong: () => void }) {
  const m = useGhi(
    (d: DoiO) =>
      lay(
        api.PUT('/v1/permission-matrix/{ma}/{vai_tro}', {
          params: { path: { ma: d.q.ma, vai_tro: d.v.ma as 'NV' } },
          body: { co: d.co },
        }),
      ),
    dong,
  );
  return (
    <HopThoai
      ten="Xác nhận đổi quyền"
      mo={cho !== null}
      dong={() => {
        m.reset();
        dong();
      }}
    >
      {cho ? (
        <div className="luoi-o">
          <p>
            {cho.co ? 'Cấp' : 'Thu'} quyền <strong>{cho.q.ma}</strong> ({cho.q.mo_ta}){' '}
            {cho.co ? 'cho' : 'của'} vai trò <strong>{cho.v.ten}</strong>?
          </p>
          <p className="mo">
            Có hiệu lực ngay cho mọi tài khoản thuộc vai trò này, kể cả người đang đăng nhập (từ lần
            gọi kế tiếp). Mọi thay đổi được ghi nhật ký.
          </p>
          <LoiHop loi={viLoiMaTran(m.error)} />
          <div className="nhom-nut">
            <button
              type="button"
              className={cho.co ? 'chinh' : 'nguy-hiem'}
              disabled={m.isPending}
              onClick={() => m.mutate(cho)}
            >
              {m.isPending ? 'Đang gửi…' : cho.co ? 'Cấp quyền' : 'Thu quyền'}
            </button>
            <button type="button" onClick={dong}>
              Hủy
            </button>
          </div>
        </div>
      ) : null}
    </HopThoai>
  );
}

function GhiChuSua() {
  return (
    <The ten="Khi sửa ma trận">
      <ul className="mo">
        <li>
          <strong>ND_QL</strong> (quản lý tài khoản) và <strong>CAIDAT</strong> (cài đặt) chỉ thuộc
          Admin: không cấp lẻ cho vai trò khác, cũng không cấp riêng theo tài khoản.
        </li>
        <li>
          Admin luôn giữ hai quyền đó để không tự khóa mình; hai quyền này là đủ để khôi phục mọi
          quyền khác.
        </li>
        <li>Nhà cung cấp luôn không có quyền nào; khách chỉ nhận các quyền mặc định của khách.</li>
        <li>
          Ô có dấu <span aria-hidden="true">●</span> đang khác ma trận mặc định. Đổi có hiệu lực
          ngay và được ghi nhật ký (xem ở trang Nhật ký).
        </li>
        <li>
          Riêng quyền <strong>KH_PHI</strong> (sửa mức phí khách) còn cấp được theo từng tài khoản ở
          trang chi tiết người dùng.
        </li>
      </ul>
    </The>
  );
}

function NoiDung({ sua }: { sua: boolean }) {
  const [tim, setTim] = useState('');
  const [cho, setCho] = useState<DoiO | null>(null);
  const q = useQuery({
    queryKey: ['permission-matrix'],
    queryFn: () => lay(api.GET('/v1/permission-matrix')),
  });
  return (
    <>
      {sua ? <GhiChuSua /> : null}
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
                          {d.vai_tro.map((v) => {
                            const co = x.vai_tro.includes(v.ma);
                            const lech = khacMacDinh(x, v.ma);
                            const lyDo = sua ? lyDoKhoaO(x, v.ma, co) : null;
                            return (
                              <td key={v.ma}>
                                {sua ? (
                                  <label>
                                    <input
                                      type="checkbox"
                                      checked={co}
                                      disabled={lyDo !== null}
                                      title={lyDo ?? undefined}
                                      aria-label={`${x.ma} cho ${v.ten}${lyDo ? ` (khóa: ${lyDo})` : ''}`}
                                      onChange={() => setCho({ q: x, v, co: !co })}
                                    />
                                    {lech ? (
                                      <span title="Khác ma trận mặc định">
                                        <span aria-hidden="true"> ●</span>
                                        <span className="an"> khác mặc định</span>
                                      </span>
                                    ) : null}
                                  </label>
                                ) : co ? (
                                  'Có'
                                ) : (
                                  <>
                                    <span aria-hidden="true">—</span>
                                    <span className="an">Không</span>
                                  </>
                                )}
                              </td>
                            );
                          })}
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
      <HopXacNhan cho={cho} dong={() => setCho(null)} />
    </>
  );
}

export function TrangMaTranQuyen() {
  const coQuyen = useQuyen();
  const laAdmin = useMe().vai_tro.code === 'AD';
  return (
    <>
      <TieuDe
        ten="Ma trận quyền"
        phu={
          laAdmin
            ? 'Chỉ Admin sửa. Đổi có hiệu lực ngay và được ghi nhật ký.'
            : 'Chỉ xem. Muốn đổi thì liên hệ người quản trị hệ thống.'
        }
      />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung sua={laAdmin} /> : <KhongCoQuyen viec="xem ma trận quyền" />}
    </>
  );
}
