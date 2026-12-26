'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bang,
  Form,
  LoiHop,
  NutHop,
  O,
  OChon,
  OVan,
  The,
  ThongBaoTot,
  TrangThai,
} from '../../components/ui';
import { api, API_URL, lay, phien } from '../../lib/api';
import { homNay, luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { docPdf, moPdf } from '../../lib/tai-tep';
import { vanBanKhoa, vanBanSuaDuoc } from './quy-tac';

type Vb = S['DocumentListItem'];

/** Xem PDF dựng từ bản chụp của văn bản (API dựng khi gọi, không lưu kho). */
function NutPdf({ id, ten }: { id: string; ten: string }) {
  const [loi, setLoi] = useState<Error | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setLoi(null);
          void moPdf(
            () => docPdf(() => phien.fetch(new Request(`${API_URL}/v1/documents/${id}/pdf`))),
            `${ten}.pdf`,
          ).catch((e: Error) => setLoi(e));
        }}
      >
        Xem PDF
      </button>
      <LoiHop loi={loi} />
    </>
  );
}

/** Một hành động đổi trạng thái (gửi, tạo bản mới, ký) có `If-Match` và `Idempotency-Key`. */
function HanhDongVb({ vb, viec, nhanNut }: { vb: Vb; viec: 'send' | 'revise'; nhanNut: string }) {
  const m = useGhi((_: void, khoa) => {
    const params = {
      path: { id: vb.id },
      header: { 'Idempotency-Key': khoa, 'If-Match': `"${vb.version}"` },
    };
    return viec === 'send'
      ? lay(api.POST('/v1/documents/{id}:send', { params }))
      : lay(api.POST('/v1/documents/{id}:revise', { params }));
  });
  return (
    <>
      <button type="button" disabled={m.isPending} onClick={() => m.mutate()}>
        {nhanNut}
      </button>
      <LoiHop loi={m.error} />
    </>
  );
}

function FormKy({ vb, xong }: { vb: Vb; xong: () => void }) {
  const [ngayKy, setNgayKy] = useState(homNay());
  const [link, setLink] = useState('');
  const m = useGhi(
    (body: S['DocumentSign'], khoa) =>
      lay(
        api.POST('/v1/documents/{id}:sign', {
          params: {
            path: { id: vb.id },
            header: { 'Idempotency-Key': khoa, 'If-Match': `"${vb.version}"` },
          },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Xác nhận đã ký"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate({ ngay_ky: ngayKy || undefined, link_ban_ky: link.trim() ? link.trim() : null })
      }
    >
      <p className="rong" role="note">
        Văn bản đã ký bị khóa, không ai mở lại được (kể cả Admin). Muốn đổi nội dung phải lập phụ
        lục.
      </p>
      <O ten="Ngày ký" type="date" value={ngayKy} onChange={(e) => setNgayKy(e.target.value)} />
      <O
        ten="Link bản đã ký (tep:…)"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        goiY="Không bắt buộc."
      />
    </Form>
  );
}

/** Khối mẫu chưa vẽ được, mã QR không in được: người lập cần biết trước khi gửi. */
function CanhBaoVb({ ds }: { ds: string[] | undefined }) {
  if (!ds?.length) return null;
  return (
    <div className="bao canh rong" role="alert">
      Văn bản còn thiếu, kiểm tra PDF trước khi gửi:
      <ul>
        {ds.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

function FormTaoVb({ h, xong }: { h: S['Contract']; xong: () => void }) {
  const [loai, setLoai] = useState('hop_dong');
  const [mau, setMau] = useState('');
  const [tieuDe, setTieuDe] = useState('');
  const mauQ = useQuery({
    queryKey: ['document-templates', loai],
    queryFn: () => lay(api.GET('/v1/document-templates', { params: { query: { loai_vb: loai } } })),
  });
  const [canhBao, setCanhBao] = useState<string[]>([]);
  const m = useGhi(
    (body: S['DocumentCreate'], khoa) =>
      lay(api.POST('/v1/documents', { params: { header: { 'Idempotency-Key': khoa } }, body })),
    (vb) => {
      if (vb.canh_bao.length) setCanhBao(vb.canh_bao);
      else xong();
    },
  );
  const mauDangDung = (mauQ.data?.rows ?? []).filter((x) => x.kich_hoat);
  if (canhBao.length) {
    return (
      <>
        <p role="status">Đã lập văn bản.</p>
        <CanhBaoVb ds={canhBao} />
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={xong}>
            Đóng
          </button>
        </div>
      </>
    );
  }
  return (
    <Form
      nut="Lập văn bản"
      dangGui={m.isPending}
      loi={m.error ?? (mauQ.error as Error | null)}
      onGui={() =>
        m.mutate({
          loai_vb: loai,
          hop_dong_id: h.id,
          ...(mau ? { mau_id: mau } : {}),
          ...(tieuDe.trim() ? { tieu_de: tieuDe.trim() } : {}),
        })
      }
    >
      <OChon
        ten="Loại văn bản"
        luaChon={luaChon('LOAI_VB')}
        value={loai}
        onChange={(e) => {
          setLoai(e.target.value);
          setMau('');
        }}
      />
      <OChon
        ten="Mẫu"
        trong="Mẫu mặc định của loại này"
        luaChon={mauDangDung.map((x) => ({
          ma: x.id,
          nhan: `${x.ten_mau}${x.ap_dung ? ` (${x.ap_dung})` : ''}${x.mac_dinh ? ' · mặc định' : ''}`,
        }))}
        value={mau}
        onChange={(e) => setMau(e.target.value)}
      />
      <O ten="Tiêu đề" value={tieuDe} onChange={(e) => setTieuDe(e.target.value)} />
      {!mauQ.isPending && !mauDangDung.length ? (
        <p className="rong" role="note">
          Chưa có mẫu cho loại này. Thêm mẫu ở Cài đặt → Mẫu văn bản.
        </p>
      ) : null}
    </Form>
  );
}

function FormSuaVb({ vb, xong }: { vb: Vb; xong: () => void }) {
  const [tieuDe, setTieuDe] = useState(vb.tieu_de ?? '');
  const [bien, setBien] = useState('');
  const chiTiet = useQuery({
    queryKey: ['documents', 'chi-tiet', vb.id, vb.version],
    queryFn: () => lay(api.GET('/v1/documents/{id}', { params: { path: { id: vb.id } } })),
  });
  const m = useGhi(
    (body: S['DocumentUpdate']) =>
      lay(
        api.PATCH('/v1/documents/{id}', {
          params: { path: { id: vb.id }, header: { 'If-Match': `"${vb.version}"` } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu văn bản"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() => {
        const body: S['DocumentUpdate'] = { tieu_de: tieuDe.trim() ? tieuDe.trim() : null };
        const kv: Record<string, string> = {};
        for (const dong of bien.split('\n')) {
          const i = dong.indexOf('=');
          if (i > 0) kv[dong.slice(0, i).trim()] = dong.slice(i + 1).trim();
        }
        if (Object.keys(kv).length) body.bien = kv;
        m.mutate(body);
      }}
    >
      <CanhBaoVb ds={chiTiet.data?.canh_bao} />
      <O ten="Tiêu đề" value={tieuDe} onChange={(e) => setTieuDe(e.target.value)} />
      <OVan
        ten="Điền hoặc ghi đè biến (mỗi dòng Tên=Giá trị)"
        value={bien}
        onChange={(e) => setBien(e.target.value)}
        goiY="Ví dụ: SoTaiKhoan=0123456789. Để trống thì giữ nguyên."
      />
    </Form>
  );
}

/** Văn bản sinh từ mẫu của một hợp đồng. Đã ký thì khóa: chỉ xem và tải PDF. */
export function TabVanBan({ h }: { h: S['Contract'] }) {
  const coQuyen = useQuyen();
  const sua = coQuyen('HD_SUA');
  const q = useQuery({
    queryKey: ['documents', 'hop_dong', h.id],
    queryFn: () =>
      lay(
        api.GET('/v1/documents', {
          params: { query: { hop_dong_id: h.id, ca_phien_ban: 'true' } },
        }),
      ),
  });
  return (
    <The
      ten="Văn bản hợp đồng"
      hanhDong={
        sua ? (
          <NutHop nut="Lập văn bản từ mẫu" ten="Lập văn bản từ mẫu">
            {(dong) => <FormTaoVb h={h} xong={dong} />}
          </NutHop>
        ) : undefined
      }
    >
      <LoiHop loi={q.error} />
      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : (
        <Bang
          moTa="Văn bản của hợp đồng"
          rong="Chưa có văn bản nào được lập từ mẫu."
          rows={q.data?.rows ?? []}
          cot={[
            {
              ten: 'Văn bản',
              o: (r) => `${r.tieu_de ?? nhan('LOAI_VB', r.loai_vb)} (bản ${r.phien_ban})`,
            },
            { ten: 'Mẫu', o: (r) => r.mau_ten ?? '—' },
            {
              ten: 'Trạng thái',
              o: (r) => (
                <>
                  <TrangThai ma={r.trang_thai} nhan={nhan('TT_VB', r.trang_thai)} />
                  {vanBanKhoa(r) ? ' · khóa' : ''}
                </>
              ),
            },
            { ten: 'Ngày gửi', o: (r) => ngay(r.ngay_gui) },
            { ten: 'Ngày ký', o: (r) => ngay(r.ngay_ky) },
            {
              ten: 'Thao tác',
              o: (r) => (
                <span className="nhom-nut">
                  <NutPdf id={r.id} ten={r.code} />
                  {sua && vanBanSuaDuoc(r) ? (
                    <>
                      <NutHop nut="Sửa" ten="Sửa văn bản">
                        {(dong) => <FormSuaVb vb={r} xong={dong} />}
                      </NutHop>
                      <HanhDongVb vb={r} viec="send" nhanNut="Đánh dấu đã gửi" />
                      <NutHop nut="Đã ký" ten="Ghi nhận đã ký">
                        {(dong) => <FormKy vb={r} xong={dong} />}
                      </NutHop>
                    </>
                  ) : null}
                  {sua && r.trang_thai === 'da_gui' ? (
                    <>
                      <HanhDongVb vb={r} viec="revise" nhanNut="Tạo bản mới" />
                      <NutHop nut="Đã ký" ten="Ghi nhận đã ký">
                        {(dong) => <FormKy vb={r} xong={dong} />}
                      </NutHop>
                    </>
                  ) : null}
                  {vanBanKhoa(r) ? <span className="mo">Đã ký: sửa bằng phụ lục</span> : null}
                </span>
              ),
            },
          ]}
        />
      )}
      <p className="mo">
        Gửi ở đây chỉ đổi trạng thái; tải PDF rồi gửi khách bằng kênh của bạn. Hệ thống không tự gửi
        email hay Zalo.
      </p>
    </The>
  );
}

function FormPhuLuc({ h, xong }: { h: S['Contract']; xong: () => void }) {
  const [v, setV] = useState({
    tieu_de: '',
    noi_dung: '',
    hieu_luc_tu: '',
    den_ngay_moi: '',
    gia_tri_them: '',
  });
  const dat = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['AddendumCreate'], khoa) =>
      lay(
        api.POST('/v1/contracts/{id}/addenda', {
          params: { path: { id: h.id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lập phụ lục"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        if (!v.tieu_de.trim()) return setLoiWeb(new Error('Nhập tiêu đề phụ lục.'));
        const them = v.gia_tri_them.replace(/\D/g, '');
        setLoiWeb(null);
        m.mutate({
          tieu_de: v.tieu_de.trim(),
          ...(v.noi_dung.trim() ? { noi_dung: v.noi_dung.trim() } : {}),
          ...(v.hieu_luc_tu ? { hieu_luc_tu: v.hieu_luc_tu } : {}),
          ...(v.den_ngay_moi ? { den_ngay_moi: v.den_ngay_moi } : {}),
          ...(them ? { gia_tri_them: Number(them) } : {}),
        });
      }}
    >
      <O ten="Tiêu đề" required value={v.tieu_de} onChange={dat('tieu_de')} />
      <O ten="Hiệu lực từ" type="date" value={v.hieu_luc_tu} onChange={dat('hieu_luc_tu')} />
      <O
        ten="Gia hạn đến ngày"
        type="date"
        value={v.den_ngay_moi}
        onChange={dat('den_ngay_moi')}
        goiY="Khi ký phụ lục, ngày hết hạn hợp đồng đổi theo."
      />
      <O
        ten="Giá trị thêm (₫)"
        inputMode="numeric"
        value={v.gia_tri_them}
        onChange={dat('gia_tri_them')}
        goiY="Khi ký phụ lục, cộng vào giá trị hợp đồng."
      />
      <OVan ten="Nội dung" value={v.noi_dung} onChange={dat('noi_dung')} />
    </Form>
  );
}

function KyPhuLuc({ pl }: { pl: S['Addendum'] }) {
  const m = useGhi((_: void, khoa) =>
    lay(
      api.POST('/v1/addenda/{id}:sign', {
        params: {
          path: { id: pl.id },
          header: { 'Idempotency-Key': khoa, 'If-Match': `"${pl.version}"` },
        },
        body: { ngay_ky: homNay() },
      }),
    ),
  );
  return (
    <>
      <button type="button" disabled={m.isPending} onClick={() => m.mutate()}>
        Ký phụ lục
      </button>
      <LoiHop loi={m.error} />
    </>
  );
}

/** Phụ lục: đường duy nhất đổi hợp đồng đã ký. */
export function TabPhuLuc({ h }: { h: S['Contract'] }) {
  const coQuyen = useQuyen();
  const sua = coQuyen('HD_SUA');
  const q = useQuery({
    queryKey: ['addenda', h.id],
    queryFn: () => lay(api.GET('/v1/contracts/{id}/addenda', { params: { path: { id: h.id } } })),
  });
  const duocLap = h.trang_thai !== 'nhap' && h.trang_thai !== 'thanh_ly';
  return (
    <The
      ten="Phụ lục"
      hanhDong={
        sua && duocLap ? (
          <NutHop nut="Lập phụ lục" ten="Lập phụ lục hợp đồng">
            {(dong) => <FormPhuLuc h={h} xong={dong} />}
          </NutHop>
        ) : undefined
      }
    >
      <LoiHop loi={q.error} />
      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : (
        <Bang
          moTa="Phụ lục của hợp đồng"
          rong="Hợp đồng chưa có phụ lục."
          rows={q.data?.rows ?? []}
          cot={[
            { ten: 'Số', o: (r) => r.so_pl },
            { ten: 'Tiêu đề', o: (r) => r.tieu_de },
            { ten: 'Hiệu lực từ', o: (r) => ngay(r.hieu_luc_tu) },
            { ten: 'Gia hạn đến', o: (r) => ngay(r.den_ngay_moi) },
            {
              ten: 'Giá trị thêm',
              so: true,
              o: (r) => (r.gia_tri_them ? r.gia_tri_them.toLocaleString('vi-VN') : '—'),
            },
            {
              ten: 'Trạng thái',
              o: (r) => (r.trang_thai === 'da_ky' ? `Đã ký ${ngay(r.ngay_ky)}` : 'Nháp'),
            },
            {
              ten: 'Thao tác',
              o: (r) => (sua && r.trang_thai === 'nhap' ? <KyPhuLuc pl={r} /> : null),
            },
          ]}
        />
      )}
      {duocLap ? null : (
        <ThongBaoTot>Hợp đồng phải được kích hoạt trước khi lập phụ lục.</ThongBaoTot>
      )}
    </The>
  );
}
