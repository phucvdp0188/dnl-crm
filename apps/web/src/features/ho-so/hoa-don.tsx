'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NutXuat } from '../../components/nut-xuat';
import { Bang, LoiHop, NutHop, O, The, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import { bangPhang, tenTepXuat } from '../../lib/xuat';
import { thangTruoc } from '../cong-no/quy-tac';
import { KY_THANG } from './quy-tac';

const TOI_DA_MOT_LAN = 200;

/** Khách đang hợp tác có phí bậc thang mà chưa có số liệu hóa đơn của kỳ; ghi "không phát sinh" hàng loạt. */
export function TabHoaDon() {
  const sua = useQuyen()('HS_SUA');
  const [ky, setKy] = useState(() => thangTruoc(homNay()));
  const [chon, setChon] = useState<Set<string>>(new Set());
  const [tim, setTim] = useState('');
  const hopLe = KY_THANG.test(ky);
  const q = useQuery({
    queryKey: ['monthly-invoices', 'missing', ky],
    enabled: hopLe,
    queryFn: () => lay(api.GET('/v1/monthly-invoices/missing', { params: { query: { ky } } })),
  });
  const tatCa = q.data?.rows ?? [];
  const tuKhoa = tim.trim().toLocaleLowerCase('vi');
  const rows = tuKhoa
    ? tatCa.filter((r) =>
        `${r.khach_hang_code} ${r.ten_khach_hang ?? ''} ${r.mst ?? ''}`
          .toLocaleLowerCase('vi')
          .includes(tuKhoa),
      )
    : tatCa;
  const dangChon = rows.filter((r) => chon.has(r.khach_hang_id));
  const bat = (id: string, b: boolean) =>
    setChon((s) => {
      const n = new Set(s);
      if (b) n.add(id);
      else n.delete(id);
      return n;
    });
  return (
    <>
      <div className="nhom-nut">
        <NutXuat
          dung={async () => {
            const d = await lay(
              api.GET('/v1/monthly-invoices/missing', { params: { query: { ky } } }),
            );
            return {
              tep: tenTepXuat('khach-chua-nhap-hoa-don'),
              trang: [
                bangPhang(
                  `Chưa nhập ${ky}`,
                  ['Mã khách', 'Khách', 'MST', 'NV phụ trách'],
                  d.rows.map((r) => [
                    r.khach_hang_code,
                    r.ten_khach_hang ?? '',
                    r.mst ?? '',
                    r.ten_nv_phu_trach ?? '',
                  ]),
                ),
              ],
            };
          }}
        />
      </div>
      <div className="loc">
        <O
          ten="Tháng"
          type="month"
          value={ky}
          onChange={(e) => {
            setKy(e.target.value);
            setChon(new Set());
          }}
        />
        <O ten="Tìm" type="search" value={tim} onChange={(e) => setTim(e.target.value)} />
      </div>
      <The ten="Khách chưa nhập hóa đơn tháng">
        {!hopLe ? <p className="mo">Chọn tháng cần kiểm tra.</p> : null}
        <LoiHop loi={q.error} />
        {hopLe && q.data ? (
          <p role="status">
            {tatCa.length
              ? `${tatCa.length} khách chưa có số liệu hóa đơn tháng ${ky}.`
              : `Mọi khách đều đã có số liệu hóa đơn tháng ${ky}.`}
          </p>
        ) : null}
        {/* chon.size: giữ hộp thoại mở khi danh sách làm mới rỗng sau khi ghi xong */}
        {sua && (rows.length || chon.size) ? (
          <div className="nhom-nut">
            <button
              type="button"
              onClick={() =>
                setChon((s) => {
                  const n = new Set(s);
                  const du = rows.every((r) => n.has(r.khach_hang_id));
                  for (const r of rows) {
                    if (du) n.delete(r.khach_hang_id);
                    else n.add(r.khach_hang_id);
                  }
                  return n;
                })
              }
            >
              {rows.every((r) => chon.has(r.khach_hang_id)) ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
            <NutHop
              nut={`Đánh dấu không phát sinh (${dangChon.length})`}
              ten="Đánh dấu không phát sinh"
            >
              {(dong) => (
                <XacNhan
                  ky={ky}
                  ids={dangChon.map((r) => r.khach_hang_id)}
                  xong={() => {
                    setChon(new Set());
                    dong();
                  }}
                />
              )}
            </NutHop>
          </div>
        ) : null}
        {q.isPending && hopLe ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Khách chưa nhập hóa đơn tháng"
            rows={rows.map((r) => ({ ...r, id: r.khach_hang_id }))}
            rong="Không có khách nào."
            cot={[
              ...(sua
                ? [
                    {
                      ten: 'Chọn',
                      o: (r: { id: string; khach_hang_code: string }) => (
                        <input
                          type="checkbox"
                          aria-label={`Chọn ${r.khach_hang_code}`}
                          checked={chon.has(r.id)}
                          onChange={(e) => bat(r.id, e.target.checked)}
                        />
                      ),
                    },
                  ]
                : []),
              { ten: 'Mã', o: (r) => r.khach_hang_code },
              { ten: 'Khách', o: (r) => r.ten_khach_hang ?? '—' },
              { ten: 'MST', o: (r) => r.mst ?? '—' },
              { ten: 'NV phụ trách', o: (r) => r.ten_nv_phu_trach ?? '—' },
            ]}
          />
        )}
      </The>
    </>
  );
}

function XacNhan({ ky, ids: idsVao, xong }: { ky: string; ids: string[]; xong: () => void }) {
  // Chụp danh sách lúc mở: sau khi ghi, danh sách bên ngoài làm mới và mất các khách vừa ghi.
  const [ids] = useState(idsVao);
  const [da, setDa] = useState<{ chon: number; ghi: number } | null>(null);
  const m = useGhi(
    async (_: void, khoa) => {
      let ghi = 0;
      // API nhận tối đa 200 khách mỗi lần; khóa riêng cho từng lô.
      for (let i = 0; i < ids.length; i += TOI_DA_MOT_LAN) {
        const kq = await lay(
          api.POST('/v1/monthly-invoices:mark-none', {
            params: { header: { 'Idempotency-Key': `${khoa}-${i / TOI_DA_MOT_LAN}` } },
            body: { ky, khach_hang_ids: ids.slice(i, i + TOI_DA_MOT_LAN) },
          }),
        );
        ghi += kq.so_khach;
      }
      return ghi;
    },
    (ghi) => setDa({ chon: ids.length, ghi }),
  );
  if (da)
    return (
      <div>
        <ThongBaoTot>
          Đã ghi “không phát sinh” tháng {ky} cho {da.ghi} khách
          {da.ghi < da.chon ? `; ${da.chon - da.ghi} khách đã có số liệu nên bỏ qua` : ''}. Công nợ
          của các khách này đã được tính lại.
        </ThongBaoTot>
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={xong}>
            Đóng
          </button>
        </div>
      </div>
    );
  return (
    <div>
      <p>
        Ghi tháng {ky} là không phát sinh hóa đơn cho {ids.length} khách rồi tính lại công nợ của
        họ. Khách đã có số liệu của tháng này sẽ được bỏ qua.
      </p>
      <LoiHop loi={m.error} />
      <div className="nhom-nut">
        <button
          type="button"
          className="chinh"
          disabled={m.isPending || !ids.length}
          onClick={() => m.mutate()}
        >
          {m.isPending ? 'Đang ghi…' : `Ghi cho ${ids.length} khách`}
        </button>
      </div>
    </div>
  );
}
