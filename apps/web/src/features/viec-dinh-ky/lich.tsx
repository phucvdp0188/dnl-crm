'use client';

/** Lịch nghĩa vụ năm: hạn do API tính (đã lùi ngày nghỉ), dấu rà soát căn cứ, thêm sửa xóa. */
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { NutXuat } from '../../components/nut-xuat';
import { api, khop, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { tenTepXuat } from '../../lib/xuat';
import { thayDoi } from '../../lib/thay-doi';
import { OTick, TabViecDinhKy } from './chung';
import { bangXuatHan, bangXuatLichNam } from './xuat';
import {
  bodyLich,
  cacHan,
  congNgay,
  hanTrongKhoang,
  khoangThang,
  kiemLich,
  lyDoHan,
  namCan,
  ngayThang,
  timLich,
  tuLich,
  type FormLichNghiaVu,
  type HanViec,
} from './quy-tac';

type Dong = S['ComplianceCalendar']['rows'][number];

function FormLich({ r, xong }: { r?: Dong; xong: () => void }) {
  const [goc] = useState(() => tuLich(r));
  const [version, setVersion] = useState(r?.version ?? 0);
  const [v, setV] = useState(goc);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat =
    <K extends keyof FormLichNghiaVu>(k: K) =>
    (e: { target: { value: string } }) =>
      setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi((body: S['ComplianceItemUpdate'], khoa) => {
    if (r) {
      return lay(
        api.PATCH('/v1/compliance-calendar/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      );
    }
    return lay(
      api.POST('/v1/compliance-calendar', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: body as S['ComplianceItemCreate'],
      }),
    );
  }, xong);
  return (
    <Form
      nut="Lưu"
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
        const l = kiemLich(v);
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        const body = r ? thayDoi(bodyLich(v), bodyLich(goc)) : bodyLich(v);
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      <O ten="Tên việc" required maxLength={300} value={v.ten_viec} onChange={dat('ten_viec')} />
      <OChon ten="Loại" luaChon={luaChon('LOAI_LICH')} value={v.loai} onChange={dat('loai')} />
      <OChon
        ten="Chu kỳ"
        luaChon={luaChon('CHU_KY_LICH')}
        value={v.chu_ky}
        onChange={dat('chu_ky')}
      />
      <OChon
        ten="Mảng"
        trong="—"
        luaChon={luaChon('MANG_LICH')}
        value={v.mang}
        onChange={dat('mang')}
      />
      <O
        ten="Tháng hạn"
        value={v.thang}
        onChange={dat('thang')}
        goiY="Ví dụ 1, 4, 7, 10. Để trống thì theo chu kỳ."
      />
      <O
        ten="Ngày hạn"
        required
        value={v.ngay}
        onChange={dat('ngay')}
        goiY='Ví dụ 20, hoặc "cuối". Mỗi tháng một ngày khác nhau thì ghi 5, 10.'
      />
      <O
        ten="Áp dụng từ năm"
        type="number"
        min={2000}
        max={2100}
        value={v.nam_tu}
        onChange={dat('nam_tu')}
      />
      <O
        ten="Đến năm"
        type="number"
        min={2000}
        max={2100}
        value={v.nam_den}
        onChange={dat('nam_den')}
      />
      <OTick
        ten="Không lùi hạn khi trùng ngày nghỉ"
        chon={v.khong_lui}
        doi={(khong_lui) => setV((x) => ({ ...x, khong_lui }))}
      />
      <O ten="Đối tượng áp dụng" maxLength={500} value={v.ap_dung} onChange={dat('ap_dung')} />
      <O
        ten="Văn bản căn cứ"
        required={v.loai === 'phap_luat'}
        maxLength={1000}
        value={v.can_cu}
        onChange={dat('can_cu')}
        goiY={r ? 'Đổi văn bản căn cứ thì dòng này phải rà soát lại.' : undefined}
      />
      <O ten="Link tham khảo" type="url" value={v.link} onChange={dat('link')} />
      <O ten="Phụ trách" maxLength={200} value={v.phu_trach} onChange={dat('phu_trach')} />
      <O ten="Thứ tự hiển thị" type="number" min={0} value={v.thu_tu} onChange={dat('thu_tu')} />
      <OVan ten="Hướng dẫn" maxLength={4000} value={v.huong_dan} onChange={dat('huong_dan')} />
    </Form>
  );
}

function ThaoTac({ r }: { r: Dong }) {
  const raSoat = useGhi((huy: boolean, khoa) =>
    lay(
      api.POST('/v1/compliance-calendar/{id}:review', {
        params: {
          path: { id: r.id },
          header: { 'Idempotency-Key': khoa, 'If-Match': khop(r.version) },
        },
        body: { huy },
      }),
    ),
  );
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/compliance-calendar/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  return (
    <div className="nhom-nut">
      <button
        type="button"
        disabled={raSoat.isPending}
        onClick={() => raSoat.mutate(!!r.ngay_ra_soat)}
      >
        {r.ngay_ra_soat ? 'Bỏ rà soát' : 'Đã rà soát'}
      </button>
      <NutHop nut="Sửa" ten={`Sửa ${r.code}`}>
        {(dong) => <FormLich r={r} xong={dong} />}
      </NutHop>
      <NutHop nut="Xóa" ten={`Xóa ${r.code}`} nguyHiem>
        {(dong) => (
          <Form
            nut="Xóa khỏi lịch"
            dangGui={xoa.isPending}
            loi={xoa.error}
            onGui={() => xoa.mutate(undefined, { onSuccess: dong })}
          >
            <p className="rong">
              Xóa “{r.ten_viec}” khỏi lịch mọi năm và gỡ khỏi {r.mau.length} mẫu việc đang gắn.
            </p>
          </Form>
        )}
      </NutHop>
      {raSoat.error ? (
        <span role="alert" className="bao loi">
          {raSoat.error.message}
        </span>
      ) : null}
    </div>
  );
}

const CHE_DO = [
  { ma: 'nam', nhan: 'Bảng năm' },
  { ma: 'thang', nhan: 'Theo tháng' },
  { ma: 'sap', nhan: 'Sắp đến hạn 30 ngày' },
] as const;
type CheDo = (typeof CHE_DO)[number]['ma'];

function RaSoat({ r }: { r: Dong }) {
  return r.ngay_ra_soat ? (
    <Nhan mau="tot">
      Đã rà {ngay(r.ngay_ra_soat)}
      {r.ten_nguoi_ra_soat ? ` · ${r.ten_nguoi_ra_soat}` : ''}
    </Nhan>
  ) : (
    <Nhan mau="canh">Chưa rà soát</Nhan>
  );
}

const lich = (nam: number) => ({
  queryKey: ['compliance-calendar', nam],
  queryFn: () => lay(api.GET('/v1/compliance-calendar', { params: { query: { nam } } })),
});

const ngayLeTatCa = {
  queryKey: ['holidays', 'tat-ca'],
  queryFn: () => lay(api.GET('/v1/holidays')),
};

const banDoLe = (d?: S['HolidayList']) =>
  new Map(d?.rows.flatMap((r) => (r.ngay ? [[r.ngay, r.mo_ta ?? ''] as const] : [])));

/** Mô tả ngày lễ, để nói lý do lùi hạn bằng tên. */
function useTenNgayLe() {
  return banDoLe(useQuery(ngayLeTatCa).data);
}

/** Mỗi hạn một dòng: chế độ "Theo tháng" và "Sắp đến hạn". */
function BangHan({
  moTa,
  tu,
  den,
  loc,
}: {
  moTa: string;
  tu: string;
  den: string;
  loc: (rows: Dong[]) => Dong[];
}) {
  const cac = useQueries({ queries: namCan(tu, den).map(lich) });
  const tenLe = useTenNgayLe();
  const loi = cac.find((c) => c.error)?.error;
  if (loi) return <LoiHop loi={loi} />;
  if (cac.some((c) => !c.data)) {
    return (
      <p className="mo" role="status">
        Đang tải…
      </p>
    );
  }
  const ngayLe = new Set(cac.flatMap((c) => c.data!.ngay_le));
  const rows = hanTrongKhoang(cacHan(cac.flatMap((c) => loc(c.data!.rows))), tu, den);
  return (
    <The>
      <Bang
        moTa={moTa}
        rows={rows}
        rong="Không có hạn nào khớp."
        cot={[
          { ten: 'Hạn áp dụng', o: (x: HanViec) => <b>{ngay(x.han)}</b> },
          { ten: 'Hạn gốc', o: (x) => ngay(x.goc) },
          { ten: 'Lý do', o: (x) => lyDoHan(x, ngayLe, tenLe) ?? '—' },
          {
            ten: 'Việc',
            o: (x) => (
              <>
                {x.viec.ten_viec}
                <div className="mo">
                  {[x.viec.code, nhan('LOAI_LICH', x.viec.loai)].join(' · ')}
                </div>
              </>
            ),
          },
          { ten: 'Rà soát', o: (x) => <RaSoat r={x.viec} /> },
        ]}
      />
    </The>
  );
}

function BangNam({ nam, loc }: { nam: number; loc: (rows: Dong[]) => Dong[] }) {
  const suaDuoc = useQuyen()('LICH_SUA');
  const q = useQuery(lich(nam));
  const tenLe = useTenNgayLe();
  return (
    <Tai q={q}>
      {(d) => {
        const rows = loc(d.rows);
        const ngayLe = new Set(d.ngay_le);
        const soChuaRa = d.rows.filter((r) => !r.ngay_ra_soat).length;
        return (
          <The>
            {soChuaRa ? (
              <p role="note">
                <Nhan mau="canh">Chưa rà soát</Nhan> {soChuaRa}/{d.rows.length} dòng chưa ai rà căn
                cứ pháp lý: kiểm lại văn bản trước khi dựa vào hạn.
              </p>
            ) : null}
            <Bang
              moTa={`Lịch nghĩa vụ năm ${d.nam}`}
              rows={rows}
              rong="Không có việc nào khớp bộ lọc."
              cot={[
                {
                  ten: 'Việc',
                  o: (r) => (
                    <>
                      <b>{r.ten_viec}</b>
                      <div className="mo">
                        {[r.code, nhan('LOAI_LICH', r.loai), r.mang && nhan('MANG_LICH', r.mang)]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      {r.ap_dung ? <div className="mo">Áp dụng: {r.ap_dung}</div> : null}
                      {r.mau.length ? (
                        <div className="mo">Mẫu việc: {r.mau.map((m) => m.code).join(', ')}</div>
                      ) : null}
                    </>
                  ),
                },
                {
                  ten: `Hạn năm ${d.nam}`,
                  o: (r) => (
                    <ul className="ds-han">
                      {r.han.map((h) => {
                        const lyDo = lyDoHan({ ...h, viec: r }, ngayLe, tenLe);
                        return (
                          <li key={`${h.thang}-${h.han}`}>
                            {ngayThang(h.han)}
                            {h.lui ? (
                              <small className="mo"> (lùi từ {ngayThang(h.goc)})</small>
                            ) : null}
                            {lyDo ? <small className="mo ly-do">{lyDo}</small> : null}
                          </li>
                        );
                      })}
                    </ul>
                  ),
                },
                {
                  ten: 'Căn cứ và rà soát',
                  o: (r) => (
                    <>
                      <div>
                        {r.link ? (
                          <a href={r.link} target="_blank" rel="noreferrer">
                            {r.can_cu ?? 'Tài liệu'}
                          </a>
                        ) : (
                          (r.can_cu ?? '—')
                        )}
                      </div>
                      <RaSoat r={r} />
                    </>
                  ),
                },
                ...(suaDuoc ? [{ ten: 'Thao tác', o: (r: Dong) => <ThaoTac r={r} /> }] : []),
              ]}
            />
          </The>
        );
      }}
    </Tai>
  );
}

export function LichNghiaVu() {
  const coQuyen = useQuyen();
  const suaDuoc = coQuyen('LICH_SUA');
  const hom = homNay();
  const namNay = Number(hom.slice(0, 4));
  const [cheDo, setCheDo] = useState<CheDo>('nam');
  const [nam, setNam] = useState(namNay);
  const [thang, setThang] = useState(Number(hom.slice(5, 7)));
  const [tim, setTim] = useState('');
  const [loai, setLoai] = useState('');
  const [mang, setMang] = useState('');
  const [chuaRa, setChuaRa] = useState(false);
  const loc = (rows: Dong[]) =>
    timLich(rows, tim).filter(
      (r) =>
        (!loai || r.loai === loai) && (!mang || r.mang === mang) && (!chuaRa || !r.ngay_ra_soat),
    );
  const [tu, den] = cheDo === 'sap' ? [hom, congNgay(hom, 30)] : khoangThang(nam, thang);
  const pham =
    cheDo === 'sap'
      ? `Hạn từ ${ngay(tu)} đến ${ngay(den)}`
      : cheDo === 'thang'
        ? `Hạn tháng ${thang}/${nam}`
        : `Cả năm ${nam}`;
  const dieuKien = [
    pham,
    loai && `loại ${nhan('LOAI_LICH', loai)}`,
    mang && `mảng ${nhan('MANG_LICH', mang)}`,
    tim.trim() && `tìm “${tim.trim()}”`,
    chuaRa && 'chỉ dòng chưa rà soát',
  ].filter(Boolean);
  // Lấy bằng đúng truy vấn, bộ lọc của màn đang xem (đã có trong bộ đệm nếu màn tải xong).
  const qc = useQueryClient();
  const xuat = async () => {
    const tep = tenTepXuat('lich-nghia-vu');
    if (cheDo === 'nam') {
      const d = await qc.fetchQuery(lich(nam));
      return { tep, trang: [bangXuatLichNam(d.nam, loc(d.rows))] };
    }
    const [le, ...cac] = await Promise.all([
      qc.fetchQuery(ngayLeTatCa),
      ...namCan(tu, den).map((n) => qc.fetchQuery(lich(n))),
    ]);
    const ds = hanTrongKhoang(cacHan(cac.flatMap((c) => loc(c.rows))), tu, den);
    const ngayLe = new Set(cac.flatMap((c) => c.ngay_le));
    return { tep, trang: [bangXuatHan(ds, ngayLe, banDoLe(le))] };
  };
  return (
    <>
      <TieuDe ten="Lịch nghĩa vụ năm" phu="Hạn đã lùi khỏi thứ Bảy, Chủ nhật và ngày lễ.">
        <button type="button" onClick={() => window.print()}>
          In
        </button>
        <NutXuat dung={xuat} />
        {suaDuoc ? (
          <NutHop nut="Thêm việc vào lịch" chinh>
            {(dong) => <FormLich xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabViecDinhKy />
      <div className="tab" role="group" aria-label="Chế độ xem">
        {CHE_DO.map((c) => (
          <button
            key={c.ma}
            type="button"
            aria-pressed={cheDo === c.ma}
            onClick={() => setCheDo(c.ma)}
          >
            {c.nhan}
          </button>
        ))}
      </div>
      <div className="loc">
        <O
          ten="Tìm việc, văn bản"
          type="search"
          value={tim}
          onChange={(e) => setTim(e.target.value)}
        />
        {cheDo !== 'sap' ? (
          <OChon
            ten="Năm"
            luaChon={[-1, 0, 1, 2].map((d) => ({
              ma: String(namNay + d),
              nhan: String(namNay + d),
            }))}
            value={String(nam)}
            onChange={(e) => setNam(Number(e.target.value))}
          />
        ) : null}
        {cheDo === 'thang' ? (
          <OChon
            ten="Tháng"
            luaChon={Array.from({ length: 12 }, (_, i) => ({
              ma: String(i + 1),
              nhan: `Tháng ${i + 1}`,
            }))}
            value={String(thang)}
            onChange={(e) => setThang(Number(e.target.value))}
          />
        ) : null}
        <OChon
          ten="Loại"
          trong="Tất cả"
          luaChon={luaChon('LOAI_LICH')}
          value={loai}
          onChange={(e) => setLoai(e.target.value)}
        />
        <OChon
          ten="Mảng"
          trong="Tất cả"
          luaChon={luaChon('MANG_LICH')}
          value={mang}
          onChange={(e) => setMang(e.target.value)}
        />
        <OTick ten="Chỉ dòng chưa rà soát" chon={chuaRa} doi={setChuaRa} />
      </div>
      <p className="chi-in">{dieuKien.join(' · ')}</p>
      {cheDo === 'nam' ? (
        <BangNam nam={nam} loc={loc} />
      ) : (
        <BangHan moTa={pham} tu={tu} den={den} loc={loc} />
      )}
    </>
  );
}
