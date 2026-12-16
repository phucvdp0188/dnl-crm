'use client';

/** Hồ sơ chứng từ khách phải nộp theo tháng. */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useId, useState, type Dispatch, type SetStateAction } from 'react';
import { ChonKhach } from '../../components/chon';
import { DsTep, OTep, PhienBan } from '../../components/tep';
import {
  Bang,
  Form,
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  TaiThem,
  The,
  TieuDe,
  XungDotPhienBan,
  type MauNhan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { homNay, luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { thangTruoc } from '../cong-no/quy-tac';
import { TabViecDinhKy } from './chung';
import {
  bodyChungTu,
  doiFileChungTu,
  kiemChungTu,
  tachDong,
  tuChungTu,
  type FormChungTu,
} from './quy-tac';

type Dong = S['DocumentChecklist'];

const MAU: Record<S['TrangThaiChungTu'], MauNhan> = {
  chua_nhan: 'canh',
  da_nhan: 'tot',
  thieu: 'xau',
  khong_phat_sinh: 'thuong',
};

function OTrangThai({
  v,
  setV,
  id,
}: {
  v: FormChungTu;
  setV: Dispatch<SetStateAction<FormChungTu>>;
  /** Id mục đang sửa; mục đang thêm chưa có nên chưa tải được file. */
  id?: string;
}) {
  const dat = (m: Partial<FormChungTu>) => setV((x) => ({ ...x, ...m }));
  return (
    <>
      <OChon
        ten="Tình trạng"
        luaChon={luaChon('TT_CT')}
        value={v.trang_thai}
        onChange={(e) => dat({ trang_thai: e.target.value as S['TrangThaiChungTu'] })}
      />
      <O
        ten="Ngày nhận"
        type="date"
        value={v.ngay_nhan}
        onChange={(e) => dat({ ngay_nhan: e.target.value })}
        goiY="Chọn Đã nhận mà để trống thì ghi hôm nay."
      />
      <OTep
        ten="Link file (mỗi dòng một link)"
        loai="chung_tu"
        doiTuongId={id}
        giaTri={v.link_file}
        doi={(sua) => setV((x) => doiFileChungTu(x, sua(x.link_file)))}
      />
      <OVan
        ten="Ghi chú"
        maxLength={4000}
        value={v.ghi_chu}
        onChange={(e) => dat({ ghi_chu: e.target.value })}
      />
    </>
  );
}

function FormSua({ r, xong }: { r: Dong; xong: () => void }) {
  const [goc] = useState(() => tuChungTu(r));
  const [version, setVersion] = useState(r.version);
  const [v, setV] = useState(goc);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['DocumentChecklistUpdate']) =>
      lay(
        api.PATCH('/v1/document-checklists/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={r.version}
          dangDung={version}
          dung={() => {
            setVersion(r.version);
            m.reset();
          }}
        />
      }
      onGui={() => {
        const l = kiemChungTu(v);
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        const body = thayDoi(bodyChungTu(v), bodyChungTu(goc));
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      <OTrangThai v={v} setV={setV} id={r.id} />
    </Form>
  );
}

export function FormThem({
  kyMacDinh,
  khachMacDinh,
  loaiDaCo,
  xong,
}: {
  kyMacDinh: string;
  khachMacDinh: string;
  loaiDaCo: string[];
  xong: () => void;
}) {
  const goiY = useId();
  const [khach, setKhach] = useState(khachMacDinh);
  const [ky, setKy] = useState(kyMacDinh);
  const [loai, setLoai] = useState('');
  const [v, setV] = useState(() => tuChungTu());
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const m = useGhi(
    (body: S['DocumentChecklistCreate'], khoa) =>
      lay(
        api.POST('/v1/document-checklists', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  return (
    <Form
      nut="Thêm mục"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = kiemChungTu(v);
        setLoiWeb(l ? new Error(l) : null);
        if (l) return;
        m.mutate({ khach_hang_id: khach, ky, loai_chung_tu: loai.trim(), ...bodyChungTu(v) });
      }}
    >
      <ChonKhach giaTri={khach} doi={setKhach} required />
      <O ten="Kỳ" type="month" required value={ky} onChange={(e) => setKy(e.target.value)} />
      <O
        ten="Loại chứng từ"
        required
        maxLength={200}
        list={goiY}
        value={loai}
        onChange={(e) => setLoai(e.target.value)}
        goiY="Phải có trong danh mục loại chứng từ."
      />
      <datalist id={goiY}>
        {loaiDaCo.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <OTrangThai v={v} setV={setV} />
    </Form>
  );
}

function ThaoTac({ r }: { r: Dong }) {
  const daNhan = useGhi(() =>
    lay(
      api.PATCH('/v1/document-checklists/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
        body: { trang_thai: 'da_nhan' },
      }),
    ),
  );
  if (r.luu_tru) return <span className="mo">Đã lưu trữ</span>;
  const ten = `${r.loai_chung_tu} · ${r.ma_khach_hang ?? ''} · ${r.ky}`;
  return (
    <div className="nhom-nut">
      {r.trang_thai === 'da_nhan' ? null : (
        <button type="button" disabled={daNhan.isPending} onClick={() => daNhan.mutate()}>
          Đã nhận
        </button>
      )}
      <NutHop nut="Cập nhật" ten={ten}>
        {(dong) => <FormSua r={r} xong={dong} />}
      </NutHop>
      <LoiHop loi={daNhan.error} />
    </div>
  );
}

export function DanhSachChungTu() {
  const coQuyen = useQuyen();
  const suaDuoc = coQuyen('HS_SUA');
  const khachUrl = useSearchParams().get('khach_hang_id') ?? '';
  // Chứng từ được sinh cho tháng trước. Mở từ trang khách thì xem mọi kỳ.
  const [ky, setKy] = useState(() => (khachUrl ? '' : thangTruoc(homNay())));
  const [khach, setKhach] = useState(khachUrl);
  const [tt, setTt] = useState('');
  const ds = useDanhSach(['document-checklists', ky, khach, tt], (cursor) =>
    lay(
      api.GET('/v1/document-checklists', {
        params: {
          query: {
            ky: ky || undefined,
            khach_hang_id: khach || undefined,
            trang_thai: (tt || undefined) as S['TrangThaiChungTu'] | undefined,
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <TieuDe ten="Chứng từ theo kỳ" phu="Chứng từ khách phải nộp mỗi tháng.">
        <Link className="nut" href="/document-receipts">
          Nhận nhanh
        </Link>
        {suaDuoc ? (
          <NutHop nut="Thêm mục chứng từ" chinh>
            {(dong) => (
              <FormThem
                kyMacDinh={ky || thangTruoc(homNay())}
                khachMacDinh={khach}
                loaiDaCo={[...new Set(ds.rows.map((r) => r.loai_chung_tu))].sort()}
                xong={dong}
              />
            )}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabViecDinhKy />
      <div className="loc">
        <O
          ten="Kỳ"
          type="month"
          value={ky}
          onChange={(e) => setKy(e.target.value)}
          goiY="Để trống: mọi kỳ chưa lưu trữ."
        />
        <ChonKhach giaTri={khach} doi={setKhach} />
        <OChon
          ten="Tình trạng"
          trong="Tất cả"
          luaChon={luaChon('TT_CT')}
          value={tt}
          onChange={(e) => setTt(e.target.value)}
        />
      </div>
      <LoiHop loi={ds.error} />
      <The>
        {ds.data ? (
          <>
            <Bang
              moTa="Hồ sơ chứng từ"
              rows={ds.rows}
              rong="Không có mục chứng từ nào khớp bộ lọc."
              cot={[
                {
                  ten: 'Khách',
                  o: (r) => (
                    <Link href={`/customers/${r.khach_hang_id}`}>
                      {r.ma_khach_hang} · {r.ten_khach_hang ?? ''}
                    </Link>
                  ),
                },
                { ten: 'Kỳ', o: (r) => r.ky },
                { ten: 'Loại chứng từ', o: (r) => r.loai_chung_tu },
                {
                  ten: 'Tình trạng',
                  o: (r) => (
                    <Nhan mau={r.trang_thai ? MAU[r.trang_thai] : 'thuong'}>
                      {nhan('TT_CT', r.trang_thai)}
                    </Nhan>
                  ),
                },
                { ten: 'Ngày nhận', o: (r) => ngay(r.ngay_nhan) },
                {
                  ten: 'File và ghi chú',
                  o: (r) => (
                    <>
                      {r.link_file ? (
                        <DsTep
                          loai="chung_tu"
                          doiTuongId={r.id}
                          ds={tachDong(r.link_file)}
                          tenLink={(i) => `File ${i + 1}`}
                        />
                      ) : null}
                      {r.link_file || r.trang_thai !== 'chua_nhan' ? (
                        <PhienBan
                          ten={`${r.loai_chung_tu} · ${r.ma_khach_hang ?? ''} · ${r.ky}`}
                          loai="chung_tu"
                          doiTuongId={r.id}
                          dangDung={tachDong(r.link_file ?? '')}
                        />
                      ) : null}
                      {r.ghi_chu ? <div className="mo">{r.ghi_chu}</div> : null}
                    </>
                  ),
                },
                { ten: 'Người cập nhật', o: (r) => r.ten_nguoi_cap_nhat ?? '—' },
                ...(suaDuoc ? [{ ten: 'Thao tác', o: (r: Dong) => <ThaoTac r={r} /> }] : []),
              ]}
            />
            <TaiThem q={ds} />
          </>
        ) : ds.error ? null : (
          <p className="mo" role="status">
            Đang tải…
          </p>
        )}
      </The>
    </>
  );
}
