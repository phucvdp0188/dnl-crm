'use client';

/**
 * Mẫu văn bản (báo giá, hợp đồng, phụ lục…): xem cho người có `HD_XEM`, thêm sửa xóa cho `CAIDAT`.
 * Cú pháp giữ như hệ cũ (`# ## ###`, `{{Bien}}`, `[BANG_DICH_VU]`…); ô "Kiểm tra" gọi máy chủ.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bang,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  TieuDe,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { TabCaiDat } from './chung';

function tuMau(r?: S['DocumentTemplate']) {
  return {
    ten_mau: r?.ten_mau ?? '',
    loai_vb: r?.loai_vb ?? 'hop_dong',
    ap_dung: r?.ap_dung ?? '',
    mac_dinh: r?.mac_dinh ?? false,
    kich_hoat: r?.kich_hoat ?? true,
    noi_dung: r?.noi_dung ?? '',
  };
}

function KiemTra({ noiDung }: { noiDung: string }) {
  const [kq, setKq] = useState<S['DocumentTemplateCheck'] | null>(null);
  const m = useGhi(
    (nd: string) => lay(api.POST('/v1/document-templates:check', { body: { noi_dung: nd } })),
    setKq,
  );
  return (
    <div className="rong">
      <button
        type="button"
        disabled={m.isPending || !noiDung.trim()}
        onClick={() => m.mutate(noiDung)}
      >
        Kiểm tra mẫu
      </button>
      <LoiHop loi={m.error} />
      {kq ? (
        <div role="status">
          {kq.loi.length ? (
            <ul className="bao xau">
              {kq.loi.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : (
            <p className="bao tot">Mẫu hợp lệ. Biến dùng: {kq.bien.join(', ') || 'không có'}.</p>
          )}
          {kq.canh_bao.length ? (
            <ul>
              {kq.canh_bao.map((c) => (
                <li key={c}>Cảnh báo: {c}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function FormMau({ r, xong }: { r?: S['DocumentTemplate']; xong: () => void }) {
  const [goc] = useState(() => tuMau(r));
  const [v, setV] = useState(goc);
  const [version, setVersion] = useState(r?.version ?? 0);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi((body: S['DocumentTemplateUpdate'], khoa) => {
    if (r) {
      return lay(
        api.PATCH('/v1/document-templates/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      );
    }
    return lay(
      api.POST('/v1/document-templates', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: body as S['DocumentTemplateCreate'],
      }),
    );
  }, xong);
  const body = (x: typeof v): S['DocumentTemplateCreate'] => ({
    ten_mau: x.ten_mau.trim(),
    loai_vb: x.loai_vb,
    ap_dung: x.ap_dung.trim() ? x.ap_dung.trim() : null,
    mac_dinh: x.mac_dinh,
    kich_hoat: x.kich_hoat,
    noi_dung: x.noi_dung,
  });
  return (
    <Form
      nut="Lưu mẫu"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      phu={
        r ? (
          <XungDotPhienBan
            loi={m.error}
            moi={r.version}
            dangDung={version}
            dung={() => {
              setVersion(r.version);
              m.reset();
            }}
          />
        ) : null
      }
      onGui={() => {
        if (!v.ten_mau.trim() || !v.noi_dung.trim()) {
          return setLoiWeb(new Error('Nhập tên mẫu và nội dung.'));
        }
        setLoiWeb(null);
        const gui = r ? thayDoi(body(v), body(goc)) : body(v);
        if (!Object.keys(gui).length) return xong();
        m.mutate(gui);
      }}
    >
      <O
        ten="Tên mẫu"
        required
        maxLength={200}
        value={v.ten_mau}
        onChange={(e) => setV((x) => ({ ...x, ten_mau: e.target.value }))}
      />
      <OChon
        ten="Loại văn bản"
        luaChon={luaChon('LOAI_VB')}
        value={v.loai_vb}
        onChange={(e) => setV((x) => ({ ...x, loai_vb: e.target.value }))}
      />
      <O
        ten="Áp dụng cho"
        maxLength={300}
        value={v.ap_dung}
        onChange={(e) => setV((x) => ({ ...x, ap_dung: e.target.value }))}
        goiY="Ví dụ: doanh nghiệp, hộ kinh doanh dự kiến, cá nhân. Mỗi loại và nhóm có một mẫu mặc định."
      />
      <label>
        <input
          type="checkbox"
          checked={v.mac_dinh}
          onChange={(e) => setV((x) => ({ ...x, mac_dinh: e.target.checked }))}
        />{' '}
        Mẫu mặc định
      </label>
      <label>
        <input
          type="checkbox"
          checked={v.kich_hoat}
          onChange={(e) => setV((x) => ({ ...x, kich_hoat: e.target.checked }))}
        />{' '}
        Đang dùng
      </label>
      <OVan
        ten="Nội dung mẫu"
        required
        rows={14}
        maxLength={45000}
        value={v.noi_dung}
        onChange={(e) => setV((x) => ({ ...x, noi_dung: e.target.value }))}
        goiY="Đổi mẫu không làm đổi văn bản đã lập: văn bản giữ bản chụp mẫu lúc lập."
      />
      <KiemTra noiDung={v.noi_dung} />
    </Form>
  );
}

function SuaMau({ id, xong }: { id: string; xong: () => void }) {
  const q = useQuery({
    queryKey: ['document-templates', 'chi-tiet', id],
    queryFn: () => lay(api.GET('/v1/document-templates/{id}', { params: { path: { id } } })),
  });
  return <Tai q={q}>{(r) => <FormMau r={r} xong={xong} />}</Tai>;
}

function ThaoTac({ r }: { r: S['DocumentTemplate'] }) {
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/document-templates/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa mẫu ${r.ten_mau}`}>
        {(dong) => <SuaMau id={r.id} xong={dong} />}
      </NutHop>
      <NutHop nut="Xóa" ten={`Xóa mẫu ${r.ten_mau}`} nguyHiem>
        {(dong) => (
          <Form
            nut="Xóa mẫu"
            dangGui={xoa.isPending}
            loi={xoa.error}
            onGui={() => xoa.mutate(undefined, { onSuccess: dong })}
          >
            <p className="rong">Văn bản đã lập từ mẫu này vẫn giữ nguyên nội dung đã chụp.</p>
          </Form>
        )}
      </NutHop>
    </div>
  );
}

export function TrangMauVanBan() {
  const sua = useQuyen()('CAIDAT');
  const [loai, setLoai] = useState('');
  const q = useQuery({
    queryKey: ['document-templates', loai],
    queryFn: () =>
      lay(
        api.GET('/v1/document-templates', {
          params: { query: { loai_vb: loai || undefined, tat_ca: 'true' } },
        }),
      ),
  });
  return (
    <>
      <TieuDe
        ten="Mẫu văn bản"
        phu="Mẫu hợp đồng, báo giá, phụ lục… Đổi mẫu là sửa dữ liệu, không cần sửa mã."
      >
        {sua ? (
          <NutHop nut="Thêm mẫu" ten="Thêm mẫu văn bản" chinh>
            {(dong) => <FormMau xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCaiDat />
      <div className="loc">
        <OChon
          ten="Loại văn bản"
          trong="Tất cả"
          luaChon={luaChon('LOAI_VB')}
          value={loai}
          onChange={(e) => setLoai(e.target.value)}
        />
      </div>
      <Tai q={q}>
        {(d) => (
          <The>
            <Bang
              moTa="Mẫu văn bản"
              rows={d.rows}
              rong="Chưa có mẫu văn bản. Mẫu thật do chủ dự án cung cấp rồi nạp vào."
              cot={[
                { ten: 'Tên mẫu', o: (r) => r.ten_mau },
                { ten: 'Loại', o: (r) => nhan('LOAI_VB', r.loai_vb) },
                { ten: 'Áp dụng', o: (r) => r.ap_dung ?? '—' },
                {
                  ten: 'Trạng thái',
                  o: (r) => (
                    <>
                      {r.mac_dinh ? <Nhan mau="tot">Mặc định</Nhan> : null}{' '}
                      {r.kich_hoat ? null : <Nhan mau="xau">Ngừng dùng</Nhan>}
                    </>
                  ),
                },
                ...(sua
                  ? [{ ten: 'Thao tác', o: (r: S['DocumentTemplate']) => <ThaoTac r={r} /> }]
                  : []),
              ]}
            />
          </The>
        )}
      </Tai>
    </>
  );
}
