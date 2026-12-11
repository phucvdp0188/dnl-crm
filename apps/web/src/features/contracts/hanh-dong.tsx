'use client';

import { useState } from 'react';
import { OTep } from '../../components/tep';
import { Form, O, OChon, OVan, XungDotPhienBan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan, tien } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { bodySua, cauHienTaiThanhLy, kiemSua, kiemThanhLy, tuHopDong } from './quy-tac';

const khongPhaiNhap = (h: S['Contract']) => h.trang_thai !== 'nhap';

export function FormSuaHopDong({ h, xong }: { h: S['Contract']; xong: () => void }) {
  const [goc] = useState(() => tuHopDong(h));
  // Giữ version lúc mở: người khác sửa trong lúc này thì API trả 409.
  const [version, setVersion] = useState(h.version);
  const [v, setV] = useState(goc);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const khoa = khongPhaiNhap(h);
  const m = useGhi(
    (body: S['ContractUpdate']) =>
      lay(
        api.PATCH('/v1/contracts/{id}', {
          params: { path: { id: h.id }, header: { 'If-Match': `"${version}"` } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu hợp đồng"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={h.version}
          dangDung={version}
          dung={() => {
            setVersion(h.version);
            m.reset();
          }}
        />
      }
      onGui={() => {
        const l = kiemSua(v);
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        const body = bodySua(v, goc);
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      {khoa ? (
        <p className="mo rong">
          Hợp đồng đã qua Nháp: chỉ sửa được ghi chú và đường dẫn file. Các trường khác bị khóa.
        </p>
      ) : null}
      <O ten="Số hợp đồng" disabled={khoa} value={v.so_hd} onChange={dat('so_hd')} />
      <OChon
        ten="Loại hợp đồng"
        trong="—"
        disabled={khoa}
        luaChon={luaChon('LOAI_HD')}
        value={v.loai_hd}
        onChange={dat('loai_hd')}
      />
      <OChon
        ten="Mẫu văn bản"
        trong="—"
        disabled={khoa}
        luaChon={luaChon('MAU_VB_HOP_DONG')}
        value={v.mau_vb}
        onChange={dat('mau_vb')}
      />
      <O ten="Ngày ký" type="date" disabled={khoa} value={v.ngay_ky} onChange={dat('ngay_ky')} />
      <O ten="Từ ngày" type="date" disabled={khoa} value={v.tu_ngay} onChange={dat('tu_ngay')} />
      <O ten="Đến ngày" type="date" disabled={khoa} value={v.den_ngay} onChange={dat('den_ngay')} />
      <O
        ten="Giá trị (₫)"
        inputMode="numeric"
        disabled={khoa}
        value={v.gia_tri}
        onChange={dat('gia_tri')}
      />
      <O ten="Link file hợp đồng" value={v.link_file} onChange={dat('link_file')} />
      <OTep
        ten="Link bản đã ký"
        loai="hop_dong"
        doiTuongId={h.id}
        mot
        giaTri={v.link_ban_ky}
        doi={(sua) => setV((x) => ({ ...x, link_ban_ky: sua(x.link_ban_ky) }))}
      />
      <OVan ten="Xét rằng" disabled={khoa} value={v.xet_rang} onChange={dat('xet_rang')} />
      <OVan ten="Ghi chú" value={v.ghi_chu} onChange={dat('ghi_chu')} />
    </Form>
  );
}

export function XacNhanKichHoat({ h, xong }: { h: S['Contract']; xong: () => void }) {
  const [version] = useState(h.version);
  const m = useGhi(
    (_: void, khoa) =>
      lay(
        api.POST('/v1/contracts/{id}:activate', {
          params: {
            path: { id: h.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${version}"` },
          },
        }),
      ),
    xong,
  );
  return (
    <Form nut="Kích hoạt hợp đồng" dangGui={m.isPending} loi={m.error} onGui={() => m.mutate()}>
      <div className="rong">
        <p>
          Hợp đồng <strong>{h.so_hd ?? h.code}</strong> chuyển từ Nháp sang{' '}
          <strong>Hiệu lực</strong>. Sau đó chỉ còn sửa được ghi chú và đường dẫn file.
        </p>
        <p className="mo">
          Hệ thống kiểm: có khách hàng, số hợp đồng không trùng, ngày ký không ở tương lai, từ ngày
          và đến ngày hợp lệ (chưa quá hạn), có giá trị. Thiếu gì sẽ báo bên dưới.
        </p>
        <p className="mo">
          Hiện tại: ngày ký {ngay(h.ngay_ky)} · {ngay(h.tu_ngay)} → {ngay(h.den_ngay)} ·{' '}
          {tien(h.gia_tri)}
        </p>
      </div>
    </Form>
  );
}

export function FormThanhLy({ h, xong }: { h: S['Contract']; xong: () => void }) {
  const [version] = useState(h.version);
  const [v, setV] = useState({ ngay: homNay(), lyDo: '' });
  const [da, setDa] = useState(false);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['ContractLiquidate'], khoa) =>
      lay(
        api.POST('/v1/contracts/{id}:liquidate', {
          params: {
            path: { id: h.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${version}"` },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Thanh lý hợp đồng"
      dangGui={m.isPending}
      voHieu={!da}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemThanhLy(v, h.ngay_ky);
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        m.mutate({ ...(v.ngay ? { ngay_thanh_ly: v.ngay } : {}), ly_do: v.lyDo.trim() });
      }}
    >
      <div className="rong bao loi" role="note">
        <p>
          <strong>Khó hoàn tác.</strong> Hợp đồng <strong>{h.so_hd ?? h.code}</strong> sẽ chuyển
          sang Thanh lý, ghi ngày và lý do; web không có thao tác kích hoạt lại.
        </p>
        <p>
          Hợp đồng tạo từ báo giá có thể gồm cả dịch vụ định kỳ (ví dụ kế toán đang dùng): thanh lý
          là thanh lý cả hợp đồng.{' '}
          {cauHienTaiThanhLy(h.trang_thai, nhan('TT_HD', h.trang_thai), tien(h.gia_tri))}
        </p>
      </div>
      <O
        ten="Ngày thanh lý"
        type="date"
        value={v.ngay}
        onChange={(e) => setV((x) => ({ ...x, ngay: e.target.value }))}
        goiY="Để trống thì lấy hôm nay."
      />
      <OVan
        ten="Lý do thanh lý"
        required
        value={v.lyDo}
        onChange={(e) => setV((x) => ({ ...x, lyDo: e.target.value }))}
      />
      <label className="rong">
        <input type="checkbox" checked={da} onChange={(e) => setDa(e.target.checked)} />
        Tôi hiểu thanh lý khó hoàn tác
      </label>
    </Form>
  );
}
