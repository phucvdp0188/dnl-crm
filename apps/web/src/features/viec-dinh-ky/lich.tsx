'use client';

/** Lịch nghĩa vụ năm: hạn do API tính (đã lùi ngày nghỉ), dấu rà soát căn cứ, thêm sửa xóa. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bang,
  Form,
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
import { homNay, luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { OTick, TabViecDinhKy } from './chung';
import { bodyLich, kiemLich, ngayThang, tuLich, type FormLichNghiaVu } from './quy-tac';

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

export function LichNghiaVu() {
  const coQuyen = useQuyen();
  const suaDuoc = coQuyen('LICH_SUA');
  const namNay = Number(homNay().slice(0, 4));
  const [nam, setNam] = useState(namNay);
  const [loai, setLoai] = useState('');
  const [mang, setMang] = useState('');
  const [chuaRa, setChuaRa] = useState(false);
  const q = useQuery({
    queryKey: ['compliance-calendar', nam],
    queryFn: () => lay(api.GET('/v1/compliance-calendar', { params: { query: { nam } } })),
  });
  return (
    <>
      <TieuDe ten="Lịch nghĩa vụ năm" phu="Hạn đã lùi khỏi thứ Bảy, Chủ nhật và ngày lễ.">
        {suaDuoc ? (
          <NutHop nut="Thêm việc vào lịch" chinh>
            {(dong) => <FormLich xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabViecDinhKy />
      <div className="loc">
        <OChon
          ten="Năm"
          luaChon={[-1, 0, 1, 2].map((d) => ({ ma: String(namNay + d), nhan: String(namNay + d) }))}
          value={String(nam)}
          onChange={(e) => setNam(Number(e.target.value))}
        />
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
      <Tai q={q}>
        {(d) => {
          const rows = d.rows.filter(
            (r) =>
              (!loai || r.loai === loai) &&
              (!mang || r.mang === mang) &&
              (!chuaRa || !r.ngay_ra_soat),
          );
          const soChuaRa = d.rows.filter((r) => !r.ngay_ra_soat).length;
          return (
            <The>
              {soChuaRa ? (
                <p role="note">
                  <Nhan mau="canh">Chưa rà soát</Nhan> {soChuaRa}/{d.rows.length} dòng chưa ai rà
                  căn cứ pháp lý: kiểm lại văn bản trước khi dựa vào hạn.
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
                        {r.han.map((h) => (
                          <li key={`${h.thang}-${h.han}`}>
                            {ngayThang(h.han)}
                            {h.lui ? (
                              <small className="mo"> (lùi từ {ngayThang(h.goc)})</small>
                            ) : null}
                          </li>
                        ))}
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
                        {r.ngay_ra_soat ? (
                          <Nhan mau="tot">
                            Đã rà {ngay(r.ngay_ra_soat)}
                            {r.ten_nguoi_ra_soat ? ` · ${r.ten_nguoi_ra_soat}` : ''}
                          </Nhan>
                        ) : (
                          <Nhan mau="canh">Chưa rà soát</Nhan>
                        )}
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
    </>
  );
}
