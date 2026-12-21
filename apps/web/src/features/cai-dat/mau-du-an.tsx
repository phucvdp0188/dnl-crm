'use client';

/**
 * Mẫu dự án (`CH_MauDuAn`, S53): các bước sinh ra khi tạo dự án theo loại. Sửa mẫu không đổi dự án đã tạo.
 * `sau_buoc` ("2,3") là thứ tự các bước phải xong trước; web kiểm bằng đúng hàm của API (`kiem_sau_buoc`).
 */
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
import { hoacNull, luaChon, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';
import { buocDangCho, kiemSauBuoc, nhomMauDuAn, thuTuMoi, type BuocMau } from './quy-tac';

interface FormMau {
  loai_da: string;
  thu_tu: string;
  ten_viec: string;
  danh_muc: string;
  bat_dau_sau: string;
  so_ngay: string;
  sau_buoc: string;
  cong_doan_kpi: string;
  giao_cho: string;
  loai_bc: string;
  checklist: string;
  kich_hoat: boolean;
}

const tuMau = (r: BuocMau | undefined, loai: string, thu_tu: number): FormMau => ({
  loai_da: r?.loai_da ?? loai,
  thu_tu: String(r?.thu_tu ?? thu_tu),
  ten_viec: r?.ten_viec ?? '',
  danh_muc: r?.danh_muc ?? '',
  bat_dau_sau: r?.bat_dau_sau == null ? '' : String(r.bat_dau_sau),
  so_ngay: r?.so_ngay == null ? '' : String(r.so_ngay),
  sau_buoc: r?.sau_buoc ?? '',
  cong_doan_kpi: r?.cong_doan_kpi ?? '',
  giao_cho: r?.giao_cho ?? '',
  loai_bc: r?.loai_bc ?? '',
  checklist: (r?.checklist ?? []).join('\n'),
  kich_hoat: r?.kich_hoat ?? true,
});

const so = (s: string) => (s.trim() === '' ? null : Number(s));

function bodyMau(f: FormMau) {
  const ds = f.checklist
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  return {
    ten_viec: f.ten_viec.trim(),
    danh_muc: hoacNull(f.danh_muc),
    bat_dau_sau: so(f.bat_dau_sau),
    so_ngay: so(f.so_ngay),
    sau_buoc: hoacNull(f.sau_buoc.replace(/\s+/g, '')),
    cong_doan_kpi: (f.cong_doan_kpi || null) as S['ProjectTemplateUpdate']['cong_doan_kpi'],
    giao_cho: hoacNull(f.giao_cho),
    loai_bc: hoacNull(f.loai_bc),
    checklist: ds.length ? ds : null,
    kich_hoat: f.kich_hoat,
    thu_tu: Number(f.thu_tu),
  };
}

function kiemForm(f: FormMau, r: BuocMau | undefined, cungLoai: readonly BuocMau[]) {
  if (!f.loai_da.trim()) return 'Nhập loại dự án.';
  if (!f.ten_viec.trim()) return 'Nhập tên việc.';
  if (!/^[1-9]\d*$/.test(f.thu_tu.trim())) return 'Thứ tự bước phải là số nguyên từ 1.';
  for (const [ten, gt, min] of [
    ['Bắt đầu sau (ngày)', f.bat_dau_sau, 0],
    ['Số ngày', f.so_ngay, 1],
  ] as const) {
    if (gt.trim() !== '' && !(/^\d+$/.test(gt.trim()) && Number(gt) >= min)) {
      return `${ten}: nhập số nguyên từ ${min}.`;
    }
  }
  const thu_tu = Number(f.thu_tu);
  if (cungLoai.some((b) => b.id !== r?.id && b.thu_tu === thu_tu)) {
    return `Đã có bước số ${thu_tu} trong loại dự án này.`;
  }
  return kiemSauBuoc(
    { thu_tu, sau_buoc: f.sau_buoc.trim() || null },
    cungLoai.filter((b) => b.id !== r?.id),
  );
}

function FormBuoc({
  r,
  loai,
  cungLoai,
  xong,
}: {
  r?: BuocMau;
  /** Loại cố định (thêm bước vào loại có sẵn); bỏ trống là thêm loại dự án mới. */
  loai?: string;
  cungLoai: readonly BuocMau[];
  xong: () => void;
}) {
  const [goc] = useState(() => tuMau(r, loai ?? '', thuTuMoi(cungLoai)));
  const [v, setV] = useState(goc);
  const [version, setVersion] = useState(r?.version ?? 0);
  const [loi, setLoi] = useState<string | null>(null);
  const dat = (k: keyof FormMau) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const m = useGhi((body: Record<string, unknown>, khoa) => {
    if (r) {
      return lay(
        api.PATCH('/v1/project-templates/{id}', {
          params: { path: { id: r.id }, header: { 'If-Match': khop(version) } },
          body: body as S['ProjectTemplateUpdate'],
        }),
      );
    }
    return lay(
      api.POST('/v1/project-templates', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: body as S['ProjectTemplateCreate'],
      }),
    );
  }, xong);
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={loi ? new Error(loi) : m.error}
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
        const l = kiemForm(v, r, loai || r ? cungLoai : []);
        setLoi(l);
        if (l) return;
        const moi = bodyMau(v);
        if (r) {
          const gui = thayDoi(moi, bodyMau(goc));
          if (!Object.keys(gui).length) return xong();
          return m.mutate(gui);
        }
        m.mutate({ ...moi, loai_da: v.loai_da.trim() });
      }}
    >
      {r || loai ? (
        <p className="rong mo">
          Loại dự án: <strong>{r?.loai_da ?? loai}</strong>. Sửa mẫu không đổi dự án đã tạo.
        </p>
      ) : (
        <O ten="Loại dự án" required maxLength={200} value={v.loai_da} onChange={dat('loai_da')} />
      )}
      <O ten="Thứ tự bước" required inputMode="numeric" value={v.thu_tu} onChange={dat('thu_tu')} />
      <O ten="Tên việc" required maxLength={300} value={v.ten_viec} onChange={dat('ten_viec')} />
      <O ten="Danh mục" maxLength={100} value={v.danh_muc} onChange={dat('danh_muc')} />
      <O
        ten="Bắt đầu sau (ngày)"
        inputMode="numeric"
        value={v.bat_dau_sau}
        onChange={dat('bat_dau_sau')}
      />
      <O ten="Số ngày làm" inputMode="numeric" value={v.so_ngay} onChange={dat('so_ngay')} />
      <O
        ten="Làm sau bước"
        goiY="Số thứ tự các bước phải xong trước, cách nhau dấu phẩy (ví dụ 1,2). Chỉ bước có thật cùng loại, không vòng."
        value={v.sau_buoc}
        onChange={dat('sau_buoc')}
      />
      <OChon
        ten="Công đoạn tính KPI"
        trong="— Không chọn —"
        luaChon={luaChon('CONG_DOAN')}
        value={v.cong_doan_kpi}
        onChange={dat('cong_doan_kpi')}
      />
      <OChon
        ten="Giao cho"
        trong="— Không chọn —"
        luaChon={luaChon('GIAO_CHO')}
        value={v.giao_cho}
        onChange={dat('giao_cho')}
      />
      <O ten="Loại báo cáo" maxLength={200} value={v.loai_bc} onChange={dat('loai_bc')} />
      <OVan ten="Checklist (mỗi dòng một mục)" value={v.checklist} onChange={dat('checklist')} />
      <label className="tick">
        <input
          type="checkbox"
          checked={v.kich_hoat}
          onChange={(e) => setV((x) => ({ ...x, kich_hoat: e.target.checked }))}
        />{' '}
        Đang dùng (bỏ chọn là ngừng bước này)
      </label>
    </Form>
  );
}

function ThaoTac({ r, cungLoai }: { r: BuocMau; cungLoai: readonly BuocMau[] }) {
  const cho = buocDangCho(r, cungLoai);
  const xoa = useGhi(() =>
    lay(
      api.DELETE('/v1/project-templates/{id}', {
        params: { path: { id: r.id }, header: { 'If-Match': khop(r.version) } },
      }),
    ),
  );
  const ten = `${r.loai_da} bước ${r.thu_tu}`;
  return (
    <div className="nhom-nut">
      <NutHop nut="Sửa" ten={`Sửa ${ten}`}>
        {(dong) => <FormBuoc r={r} cungLoai={cungLoai} xong={dong} />}
      </NutHop>
      <NutHop nut="Xóa" ten={`Xóa ${ten}`} nguyHiem>
        {(dong) => (
          <Form
            nut="Xóa bước"
            dangGui={xoa.isPending}
            voHieu={cho.length > 0}
            loi={xoa.error}
            onGui={() => xoa.mutate(undefined, { onSuccess: dong })}
          >
            <p className="rong">
              Xóa bước “{r.ten_viec}” khỏi mẫu? Dự án đã tạo không đổi.
              {cho.length ? (
                <>
                  {' '}
                  <strong>Chưa xóa được:</strong> bước {cho.map((b) => b.thu_tu).join(', ')} đang
                  chờ bước này. Sửa cột “Làm sau bước” của các bước đó trước.
                </>
              ) : null}
            </p>
          </Form>
        )}
      </NutHop>
    </div>
  );
}

export function TrangMauDuAn() {
  const sua = useQuyen()('CAIDAT');
  const q = useQuery({
    queryKey: ['project-templates', 'all'],
    queryFn: () => lay(api.GET('/v1/project-templates/all')),
    enabled: sua,
  });
  return (
    <>
      <TieuDe
        ten="Mẫu dự án"
        phu="Các bước được sinh ra khi tạo dự án. Sửa mẫu không đổi dự án đã tạo."
      >
        {sua && q.data ? (
          <NutHop nut="Thêm loại dự án" ten="Thêm loại dự án" chinh>
            {(dong) => <FormBuoc cungLoai={[]} xong={dong} />}
          </NutHop>
        ) : null}
      </TieuDe>
      <TabCaiDat />
      {!sua ? (
        <KhongCoQuyen viec="quản lý mẫu dự án" />
      ) : (
        <Tai q={q}>
          {(d) =>
            d.rows.length ? (
              <>
                {nhomMauDuAn(d.rows).map((g) => (
                  <The key={g.loai_da} ten={g.loai_da}>
                    <Bang
                      moTa={`Các bước của loại dự án ${g.loai_da}`}
                      rows={g.buoc}
                      cot={[
                        { ten: 'Bước', so: true, o: (r) => r.thu_tu },
                        { ten: 'Việc', o: (r) => r.ten_viec },
                        { ten: 'Sau bước', o: (r) => r.sau_buoc ?? '—' },
                        { ten: 'Sau (ngày)', so: true, o: (r) => r.bat_dau_sau ?? '—' },
                        { ten: 'Số ngày', so: true, o: (r) => r.so_ngay ?? '—' },
                        { ten: 'Giao cho', o: (r) => nhan('GIAO_CHO', r.giao_cho) },
                        {
                          ten: 'Trạng thái',
                          o: (r) =>
                            r.kich_hoat ? <Nhan mau="tot">Đang dùng</Nhan> : <Nhan>Ngừng</Nhan>,
                        },
                        { ten: 'Thao tác', o: (r) => <ThaoTac r={r} cungLoai={g.buoc} /> },
                      ]}
                    />
                    <div className="nhom-nut">
                      <NutHop nut="Thêm bước" ten={`Thêm bước vào ${g.loai_da}`}>
                        {(dong) => <FormBuoc loai={g.loai_da} cungLoai={g.buoc} xong={dong} />}
                      </NutHop>
                    </div>
                  </The>
                ))}
              </>
            ) : (
              <p className="mo">Chưa có mẫu dự án nào.</p>
            )
          }
        </Tai>
      )}
    </>
  );
}
