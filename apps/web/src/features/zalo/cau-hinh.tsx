'use client';

/** Cài đặt → Zalo → cấu hình gửi (`CAIDAT`): cửa sổ, giữ kết nối, ZNS, nhắc nợ qua Zalo, bảng kênh. */
import { useState } from 'react';
import { Bang, LoiHop, O, OChon, OVan, The, ThongBaoTot, useXacNhan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  EMAIL_KENH,
  lyDoXacNhan,
  nhapTuCauHinh,
  taoPatch,
  ZNS_KENH,
  type NhapCauHinh,
} from './quy-tac';

type Dong = S['ZaloChannelRow'] & { id: string };

const dsLuaChon = (o: Record<string, string>) =>
  Object.entries(o).map(([ma, nhan]) => ({ ma, nhan }));

function Form({
  goc,
  xong,
  setXong,
}: {
  goc: S['ZaloConfig'];
  xong: boolean;
  setXong: (v: boolean) => void;
}) {
  const [n, setN] = useState<NhapCauHinh>(() => nhapTuCauHinh(goc));
  const [loiNhap, setLoiNhap] = useState<string | null>(null);
  const luu = useGhi(
    (patch: S['ZaloConfigPatch']) => lay(api.PATCH('/v1/integrations/zalo', { body: patch })),
    () => setXong(true),
  );
  const sua = (p: Partial<NhapCauHinh>) => {
    setN((x) => ({ ...x, ...p }));
    setXong(false);
  };
  const suaDong = (i: number, p: Partial<S['ZaloChannelRow']>) =>
    sua({ bang_kenh: n.bang_kenh.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const rows: Dong[] = n.bang_kenh.map((r) => ({ ...r, id: r.loai }));
  const so = (ten: string, k: 'so_ngay' | 'an_toan_gio' | 'uu_tien_sau', goiY?: string) => (
    <O
      ten={ten}
      goiY={goiY}
      inputMode="numeric"
      value={n[k]}
      onChange={(e) => sua({ [k]: e.target.value })}
    />
  );
  const xacNhan = useXacNhan();
  return (
    <>
      <form
        className="luoi-o"
        onSubmit={(e) => {
          e.preventDefault();
          const { patch, loi } = taoPatch(goc, n);
          setLoiNhap(loi);
          if (loi) return;
          if (!Object.keys(patch).length) {
            setXong(true);
            return;
          }
          xacNhan.hoi(lyDoXacNhan(goc, n), () => luu.mutate(patch));
        }}
      >
        {so('Cửa sổ tư vấn (ngày)', 'so_ngay', 'Từ 1 đến 30.')}
        {so('Giờ an toàn', 'an_toan_gio', 'Chừa lại cuối cửa sổ, từ 0 đến 72 giờ.')}
        {so('Số bước dự phòng tối đa', 'uu_tien_sau', 'Từ 1 đến 10.')}
        <label className="rong">
          <input
            type="checkbox"
            checked={n.giu_ket_noi}
            onChange={(e) => sua({ giu_ket_noi: e.target.checked })}
          />{' '}
          Giữ kết nối: nhắn khách trong khung giờ để cửa sổ tư vấn không đóng
        </label>
        <O
          ten="Giữ kết nối từ giờ"
          placeholder="08:00"
          value={n.gio_tu}
          onChange={(e) => sua({ gio_tu: e.target.value })}
        />
        <O
          ten="Giữ kết nối đến giờ"
          placeholder="20:00"
          value={n.gio_den}
          onChange={(e) => sua({ gio_den: e.target.value })}
        />
        <O
          ten="Mã mẫu ZNS"
          goiY="Để trống thì không dùng ZNS."
          value={n.zns_mau}
          onChange={(e) => sua({ zns_mau: e.target.value })}
        />
        <OVan
          ten="Dữ liệu mẫu ZNS"
          goiY="Mỗi dòng một cặp khóa=giá trị."
          value={n.zns_du_lieu}
          onChange={(e) => sua({ zns_du_lieu: e.target.value })}
        />
        <label className="rong">
          <input
            type="checkbox"
            checked={n.nhac_no_qua_zalo}
            onChange={(e) => sua({ nhac_no_qua_zalo: e.target.checked })}
          />{' '}
          Nhắc nợ qua Zalo (mặc định tắt; khách phải đã liên kết Zalo)
        </label>
        <div className="rong">
          <h3>Loại tin × kênh</h3>
          <Bang<Dong>
            moTa="Kênh gửi theo loại tin"
            rows={rows}
            cot={[
              { ten: 'Loại tin', o: (r) => `${r.ten}${r.nhom === 'dt' ? ' (đối tác)' : ''}` },
              {
                ten: 'Zalo',
                o: (r) => (
                  <input
                    type="checkbox"
                    aria-label={`Zalo cho ${r.ten}`}
                    checked={r.zalo}
                    onChange={(e) =>
                      suaDong(
                        rows.findIndex((x) => x.loai === r.loai),
                        { zalo: e.target.checked },
                      )
                    }
                  />
                ),
              },
              {
                ten: 'Email',
                o: (r) => (
                  <OChon
                    ten={`Email cho ${r.ten}`}
                    luaChon={dsLuaChon(EMAIL_KENH)}
                    value={r.email}
                    onChange={(e) =>
                      suaDong(
                        rows.findIndex((x) => x.loai === r.loai),
                        { email: e.target.value as Dong['email'] },
                      )
                    }
                  />
                ),
              },
              {
                ten: 'ZNS',
                o: (r) => (
                  <OChon
                    ten={`ZNS cho ${r.ten}`}
                    luaChon={dsLuaChon(ZNS_KENH)}
                    value={r.zns}
                    onChange={(e) =>
                      suaDong(
                        rows.findIndex((x) => x.loai === r.loai),
                        { zns: e.target.value as Dong['zns'] },
                      )
                    }
                  />
                ),
              },
            ]}
          />
        </div>
        <div className="rong">
          <LoiHop loi={luu.error ?? (loiNhap ? new Error(loiNhap) : null)} />
          {xong ? <ThongBaoTot>Đã lưu cấu hình gửi.</ThongBaoTot> : null}
          <div className="nhom-nut">
            <button type="submit" className="chinh" disabled={luu.isPending}>
              {luu.isPending ? 'Đang lưu…' : 'Lưu cấu hình'}
            </button>
          </div>
        </div>
      </form>
      {xacNhan.hop}
    </>
  );
}

export function CauHinhZalo({ cau }: { cau: S['ZaloConfig'] }) {
  const [xong, setXong] = useState(false);
  // Đổi `key` khi dữ liệu máy chủ đổi để form nạp lại bản đã lưu.
  return (
    <The ten="Cấu hình gửi">
      <Form key={JSON.stringify(cau)} goc={cau} xong={xong} setXong={setXong} />
    </The>
  );
}
