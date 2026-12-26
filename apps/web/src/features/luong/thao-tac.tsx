'use client';

/** Nút trên phiếu lương. Hiện theo `quyen` API trả; chốt, chi, tính lại, mở chốt đều hỏi lại. */
import { useState } from 'react';
import { O, OChon, OVan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NutXacNhan } from './chung';
import { thangVn, tienCoDau, viecTrenPhieu } from './quy-tac';

type Phieu = S['PaySheet'];
const duong = (p: Phieu) => ({ nv: p.nhan_vien.id, ky: p.ky });

function NutChot({ p, thangChuaHet }: { p: Phieu; thangChuaHet: boolean }) {
  const [choThangNay, setCho] = useState(false);
  const m = useGhi((body: S['PayCloseRequest'], khoa) =>
    lay(
      api.POST('/v1/pay-sheets:close', { params: { header: { 'Idempotency-Key': khoa } }, body }),
    ),
  );
  return (
    <NutXacNhan
      nut="Chốt bảng"
      dongY="Chốt"
      chinh
      loi={m.error}
      dangGui={m.isPending}
      voHieu={thangChuaHet && !choThangNay}
      moLai={() => {
        m.reset();
        setCho(false);
      }}
      gui={(xong) =>
        m.mutate(
          {
            ky: p.ky,
            nhan_vien_id: p.nhan_vien.id,
            ...(thangChuaHet ? { cho_thang_nay: true } : {}),
          },
          { onSuccess: xong },
        )
      }
    >
      <p className="rong">
        Chốt bảng tháng {thangVn(p.ky)} của {p.nhan_vien.ho_ten}. Bảng đã chốt là bản chụp, không tự
        tính lại.
      </p>
      {thangChuaHet ? (
        <label className="o-tick rong">
          <input type="checkbox" checked={choThangNay} onChange={(e) => setCho(e.target.checked)} />{' '}
          Tháng chưa hết, vẫn chốt
        </label>
      ) : null}
    </NutXacNhan>
  );
}

function NutChi({ p, dot }: { p: Phieu; dot: 1 | 2 }) {
  const [ngayChi, setNgay] = useState(homNay);
  const [hinhThuc, setHinhThuc] = useState<'chuyen_khoan' | 'tien_mat'>('chuyen_khoan');
  const [ghiSo, setGhiSo] = useState(true);
  const m = useGhi((body: S['PayPayRequest'], khoa) =>
    lay(
      api.POST('/v1/pay-sheets/{nv}/{ky}:pay', {
        params: { path: duong(p), header: { 'Idempotency-Key': khoa } },
        body,
      }),
    ),
  );
  const soTien = dot === 1 ? p.phieu.tong.dot1 : p.phieu.tong.dot2;
  return (
    <NutXacNhan
      nut={`Chi đợt ${dot}`}
      dongY="Xác nhận chi"
      chinh
      loi={m.error}
      dangGui={m.isPending}
      moLai={() => m.reset()}
      gui={(xong) =>
        m.mutate(
          { dot, ngay: ngayChi, hinh_thuc: hinhThuc, ghi_so_quy: ghiSo },
          { onSuccess: xong },
        )
      }
    >
      <p className="rong">
        Chi đợt {dot} tháng {thangVn(p.ky)} cho {p.nhan_vien.ho_ten}:{' '}
        <strong>{tien(soTien)}</strong>. Việc này không mở chốt lại được.
      </p>
      <O
        ten="Ngày chi"
        type="date"
        required
        value={ngayChi}
        max={homNay()}
        onChange={(e) => setNgay(e.target.value)}
      />
      <OChon
        ten="Hình thức"
        luaChon={[
          { ma: 'chuyen_khoan', nhan: 'Chuyển khoản' },
          { ma: 'tien_mat', nhan: 'Tiền mặt' },
        ]}
        value={hinhThuc}
        onChange={(e) => setHinhThuc(e.target.value as typeof hinhThuc)}
      />
      <label className="o-tick rong">
        <input type="checkbox" checked={ghiSo} onChange={(e) => setGhiSo(e.target.checked)} /> Ghi
        phiếu chi vào sổ thu chi
      </label>
    </NutXacNhan>
  );
}

interface Dong {
  khoa: number;
  ten: string;
  so_tien: string;
  dot: string;
  ly_do: string;
}

function NutDieuChinh({ p }: { p: Phieu }) {
  const [ds, setDs] = useState<Dong[]>([]);
  const m = useGhi((body: S['PayAdjustRequest'], khoa) =>
    lay(
      api.POST('/v1/pay-sheets/{nv}/{ky}:adjust', {
        params: { path: duong(p), header: { 'Idempotency-Key': khoa } },
        body,
      }),
    ),
  );
  const dongTrong = (khoa: number): Dong => ({ khoa, ten: '', so_tien: '', dot: '1', ly_do: '' });
  const dat = (khoa: number, moi: Partial<Dong>) =>
    setDs((c) => c.map((d) => (d.khoa === khoa ? { ...d, ...moi } : d)));
  const sai = ds.some((d) => !d.ten.trim() || !tienCoDau(d.so_tien));
  return (
    <NutXacNhan
      nut="Điều chỉnh"
      ten="Điều chỉnh bảng đã chốt"
      dongY="Lưu điều chỉnh"
      loi={m.error}
      dangGui={m.isPending}
      voHieu={sai}
      moLai={() => {
        m.reset();
        const cu = p.phieu.dieu_chinh.map((d, i) => ({
          khoa: i,
          ten: d.ten,
          so_tien: String(d.so_tien),
          dot: String(d.dot),
          ly_do: d.ly_do ?? '',
        }));
        setDs(cu.length ? cu : [dongTrong(0)]);
      }}
      gui={(xong) =>
        m.mutate(
          {
            dong: ds.map((d) => ({
              ten: d.ten.trim(),
              so_tien: tienCoDau(d.so_tien)!,
              dot: d.dot === '2' ? 2 : 1,
              ly_do: d.ly_do.trim(),
            })),
          },
          { onSuccess: xong },
        )
      }
    >
      <p className="mo rong">
        Số âm là khoản trừ. Danh sách này thay toàn bộ điều chỉnh cũ, bảng được tính lại.
      </p>
      {ds.map((d, i) => (
        <fieldset key={d.khoa} className="nhom-o rong">
          <legend>Khoản {i + 1}</legend>
          <div className="nhom-luoi c2">
            <O
              ten="Tên khoản"
              required
              maxLength={120}
              value={d.ten}
              onChange={(e) => dat(d.khoa, { ten: e.target.value })}
            />
            <O
              ten="Số tiền (₫)"
              required
              inputMode="text"
              value={d.so_tien}
              onChange={(e) => dat(d.khoa, { so_tien: e.target.value })}
            />
            <OChon
              ten="Đợt chi"
              luaChon={[
                { ma: '1', nhan: 'Đợt 1' },
                { ma: '2', nhan: 'Đợt 2' },
              ]}
              value={d.dot}
              onChange={(e) => dat(d.khoa, { dot: e.target.value })}
            />
            <O
              ten="Lý do"
              maxLength={300}
              value={d.ly_do}
              onChange={(e) => dat(d.khoa, { ly_do: e.target.value })}
            />
          </div>
          <button type="button" onClick={() => setDs((c) => c.filter((x) => x.khoa !== d.khoa))}>
            Bỏ khoản này
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        disabled={ds.length >= 30}
        onClick={() => setDs((c) => [...c, dongTrong(Math.max(-1, ...c.map((x) => x.khoa)) + 1)])}
      >
        Thêm khoản
      </button>
    </NutXacNhan>
  );
}

function NutPhuCap({ p }: { p: Phieu }) {
  const bang = p.phieu.phuong_phap === '3p' ? p.phieu : p.phieu.thu_3p;
  const [muc, setMuc] = useState<Record<string, string>>({});
  const m = useGhi((body: S['PayAllowanceRequest']) =>
    lay(api.PUT('/v1/pay-allowances', { body })),
  );
  if (!bang?.phu_cap_tat_ca.length) return null;
  const gia = (s: string) => (s.trim() ? tienCoDau(s) : null);
  const sai = Object.values(muc).some((s) => s.trim() && (gia(s) === null || gia(s)! < 0));
  return (
    <NutXacNhan
      nut="Phụ cấp riêng"
      ten="Phụ cấp riêng của nhân viên"
      dongY="Lưu phụ cấp"
      loi={m.error}
      dangGui={m.isPending}
      voHieu={sai}
      moLai={() => {
        m.reset();
        setMuc(
          Object.fromEntries(
            bang.phu_cap_tat_ca.map((r) => [r.ma, r.muc === r.muc_chung ? '' : String(r.muc)]),
          ),
        );
      }}
      gui={(xong) =>
        m.mutate(
          {
            nhan_vien_id: p.nhan_vien.id,
            ky: p.ky,
            muc: Object.fromEntries(Object.entries(muc).map(([k, v]) => [k, gia(v)])),
          },
          { onSuccess: xong },
        )
      }
    >
      <p className="mo rong">Để trống là theo mức chung. Áp dụng từ chế độ lương đang hiệu lực.</p>
      {bang.phu_cap_tat_ca.map((r) => (
        <O
          key={r.ma}
          ten={r.ten}
          goiY={`Mức chung ${tien(r.muc_chung)}`}
          inputMode="numeric"
          value={muc[r.ma] ?? ''}
          onChange={(e) => setMuc((c) => ({ ...c, [r.ma]: e.target.value }))}
        />
      ))}
    </NutXacNhan>
  );
}

export function ThaoTacPhieu({ p, homNayApi }: { p: Phieu; homNayApi: string }) {
  const v = viecTrenPhieu(p);
  const [ghiChu, setGhiChu] = useState('');
  const path = duong(p);
  const xacNhan = useGhi((body: S['PayConfirmRequest'], khoa) =>
    lay(
      api.POST('/v1/pay-sheets/{nv}/{ky}:confirm', {
        params: { path, header: { 'Idempotency-Key': khoa } },
        body,
      }),
    ),
  );
  const tinhLai = useGhi((_: void, khoa) =>
    lay(
      api.POST('/v1/pay-sheets/{nv}/{ky}:recalculate', {
        params: { path, header: { 'Idempotency-Key': khoa } },
      }),
    ),
  );
  const moChot = useGhi((_: void, khoa) =>
    lay(
      api.POST('/v1/pay-sheets/{nv}/{ky}:reopen', {
        params: { path, header: { 'Idempotency-Key': khoa } },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      {v.chot ? <NutChot p={p} thangChuaHet={p.ky >= homNayApi.slice(0, 7)} /> : null}
      {v.xacNhan ? (
        <NutXacNhan
          nut="Xác nhận bảng"
          dongY="Tôi xác nhận"
          chinh
          loi={xacNhan.error}
          dangGui={xacNhan.isPending}
          moLai={() => xacNhan.reset()}
          gui={(xong) =>
            xacNhan.mutate(ghiChu.trim() ? { ghi_chu: ghiChu.trim() } : {}, { onSuccess: xong })
          }
        >
          <p className="rong">Xác nhận số liệu bảng tháng {thangVn(p.ky)} là đúng.</p>
          <OVan
            ten="Ghi chú"
            maxLength={500}
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
          />
        </NutXacNhan>
      ) : null}
      {v.chi.map((dot) => (
        <NutChi key={dot} p={p} dot={dot} />
      ))}
      {v.dieuChinh ? <NutDieuChinh p={p} /> : null}
      {v.phuCap ? <NutPhuCap p={p} /> : null}
      {v.tinhLai ? (
        <NutXacNhan
          nut="Tính lại"
          loi={tinhLai.error}
          dangGui={tinhLai.isPending}
          moLai={() => tinhLai.reset()}
          gui={(xong) => tinhLai.mutate(undefined, { onSuccess: xong })}
        >
          <p className="rong">Tính lại bản chụp từ dữ liệu hiện tại. Số tiền có thể thay đổi.</p>
        </NutXacNhan>
      ) : null}
      {v.moChot ? (
        <NutXacNhan
          nut="Mở chốt"
          nguyHiem
          loi={moChot.error}
          dangGui={moChot.isPending}
          moLai={() => moChot.reset()}
          gui={(xong) => moChot.mutate(undefined, { onSuccess: xong })}
        >
          <p className="rong">Bỏ bản chốt tháng {thangVn(p.ky)}; phải chốt lại từ đầu.</p>
        </NutXacNhan>
      ) : null}
    </div>
  );
}
