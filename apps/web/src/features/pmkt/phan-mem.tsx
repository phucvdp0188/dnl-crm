'use client';

/** Tab Phần mềm & phân quyền của khách: xem, khai báo và sửa (`HS_SUA`). */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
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
  ThanhLoc,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { luaChon, ngay, nhan } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { ChonNhieu, OTick } from '../viec-dinh-ky/chung';
import { XuatVaIn } from './chung';
import {
  bodyPhanMem,
  docChiTiet,
  locKhach,
  luaChonNhanVien,
  NGUON_HAN,
  PHAN_QUYEN,
  tuPhanMem,
  type FormPhanMem,
} from './quy-tac';
import { bangPhanMem } from './xuat';

type Dong = S['AccountingSoftwareRow'];

function ChonTaiKhoan({
  v,
  dat,
  linhVuc,
}: {
  v: FormPhanMem;
  dat: (m: Partial<FormPhanMem>) => void;
  linhVuc: string | null;
}) {
  const q = useQuery({
    queryKey: ['accounting-accounts', v.che_do_kt],
    queryFn: () =>
      lay(
        api.GET('/v1/accounting-software/accounts', {
          params: { query: { che_do_kt: v.che_do_kt } },
        }),
      ),
    enabled: !!v.che_do_kt,
  });
  if (!v.che_do_kt) return <p className="rong mo">Chọn chế độ kế toán để khai báo tài khoản.</p>;
  return (
    <Tai q={q}>
      {({ rows, mau }) => {
        const ten = new Map(rows.map((t) => [t.so_hieu, `${t.so_hieu} · ${t.ten ?? ''}`]));
        // Mẫu của đúng lĩnh vực khách lên trước; không có thì hiện mọi mẫu.
        const hop = mau.filter((m) => m.linh_vuc === linhVuc);
        return (
          <>
            <div className="rong nhom-nut">
              {(hop.length ? hop : mau).map((m, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => dat({ tai_khoan: m.tai_khoan, tk_doi_chieu: m.tk_doi_chieu })}
                >
                  Dùng mẫu {m.linh_vuc ?? 'chung'}
                </button>
              ))}
            </div>
            <ChonNhieu
              ten="Tài khoản sử dụng"
              luaChon={rows.map((t) => ({ ma: t.so_hieu, nhan: ten.get(t.so_hieu)! }))}
              chon={v.tai_khoan}
              doi={(tai_khoan) => dat({ tai_khoan })}
            />
            {v.tai_khoan.length ? (
              <ChonNhieu
                ten="Tài khoản phải đối chiếu"
                luaChon={v.tai_khoan.map((t) => ({ ma: t, nhan: ten.get(t) ?? t }))}
                chon={v.tk_doi_chieu}
                doi={(tk_doi_chieu) => dat({ tk_doi_chieu })}
              />
            ) : null}
          </>
        );
      }}
    </Tai>
  );
}

function FormKhaiBao({ r, xong }: { r: Dong; xong: () => void }) {
  const [goc] = useState(() => tuPhanMem(r.thong_tin));
  const [version, setVersion] = useState(r.thong_tin?.version ?? 0);
  const [v, setV] = useState(goc);
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = (m: Partial<FormPhanMem>) => setV((x) => ({ ...x, ...m }));
  const id = r.thong_tin?.id;
  const m = useGhi((body: S['AccountingSoftwarePatch'], khoa) => {
    if (id) {
      return lay(
        api.PATCH('/v1/accounting-software/{id}', {
          params: { path: { id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      );
    }
    return lay(
      api.POST('/v1/accounting-software', {
        params: { header: { 'Idempotency-Key': khoa } },
        body: { ...body, khach_hang_id: r.khach_hang_id, phan_mem: body.phan_mem ?? null },
      }),
    );
  }, xong);
  const oChon = (ten: string, k: keyof FormPhanMem, ds: { ma: string; nhan: string }[]) => (
    <OChon
      ten={ten}
      trong="—"
      luaChon={ds}
      value={v[k] as string}
      onChange={(e) => dat({ [k]: e.target.value })}
    />
  );
  return (
    <Form
      nut="Lưu"
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      phu={
        <XungDotPhienBan
          loi={m.error}
          moi={r.thong_tin?.version ?? 0}
          dangDung={version}
          dung={() => {
            setVersion(r.thong_tin?.version ?? 0);
            m.reset();
          }}
        />
      }
      onGui={() => {
        const ct = docChiTiet(v.tk_chi_tiet);
        setLoiWeb('loi' in ct ? new Error(ct.loi) : null);
        if ('loi' in ct) return;
        const moi = bodyPhanMem(v);
        if (!id) return m.mutate(moi);
        const body = thayDoi(moi, bodyPhanMem(goc));
        if (!Object.keys(body).length) return xong();
        m.mutate(body);
      }}
    >
      <OChon
        ten="Phần mềm"
        trong="—"
        required
        luaChon={luaChon('PHAN_MEM_KT')}
        value={v.phan_mem}
        onChange={(e) => dat({ phan_mem: e.target.value })}
      />
      {oChon('Hình thức', 'hinh_thuc', luaChon('HINH_THUC_PM'))}
      <O
        ten="Tên cơ sở dữ liệu"
        maxLength={200}
        value={v.ten_csdl}
        onChange={(e) => dat({ ten_csdl: e.target.value })}
      />
      <O
        ten="Hạn bản quyền"
        type="date"
        value={v.han_ban_quyen}
        onChange={(e) => dat({ han_ban_quyen: e.target.value })}
        goiY="Để trống: lấy theo dịch vụ có hạn của khách."
      />
      {PHAN_QUYEN.map((p) => (
        <OChon
          key={p.cot}
          ten={p.nhan}
          trong="—"
          luaChon={luaChon('TT_PQ')}
          value={v[p.cot]}
          onChange={(e) => dat({ [p.cot]: e.target.value })}
        />
      ))}
      <O
        ten="Ngày sao lưu gần nhất"
        type="date"
        value={v.ngay_sao_luu}
        onChange={(e) => dat({ ngay_sao_luu: e.target.value })}
      />
      {oChon('Chế độ kế toán', 'che_do_kt', luaChon('CHE_DO_KT'))}
      <ChonTaiKhoan v={v} dat={dat} linhVuc={r.linh_vuc} />
      <OVan
        ten="Tài khoản chi tiết (mỗi dòng “số: tên”)"
        value={v.tk_chi_tiet}
        onChange={(e) => dat({ tk_chi_tiet: e.target.value })}
      />
      <OVan
        ten="Ghi chú"
        maxLength={4000}
        value={v.ghi_chu}
        onChange={(e) => dat({ ghi_chu: e.target.value })}
        goiY="Không ghi tài khoản đăng nhập, mật khẩu."
      />
    </Form>
  );
}

function BangPhanMem({ rows: tatCa }: { rows: Dong[] }) {
  const suaDuoc = useQuyen()('HS_SUA');
  const [loc, setLoc] = useState({ q: '', nv: '' });
  const [canhBao, setCanhBao] = useState(false);
  const rows = locKhach(tatCa, loc, (r) => r.nv_phu_trach).filter(
    (r) => !canhBao || r.canh_bao.length,
  );
  return (
    <>
      <ThanhLoc
        dang={[loc.nv, canhBao].filter(Boolean).length}
        tim={
          <O
            ten="Tìm khách"
            type="search"
            value={loc.q}
            onChange={(e) => setLoc({ ...loc, q: e.target.value })}
          />
        }
      >
        <OChon
          ten="Nhân viên phụ trách"
          trong="Tất cả"
          luaChon={luaChonNhanVien(tatCa, (r) => [r.nv_phu_trach, r.ten_nv_phu_trach])}
          value={loc.nv}
          onChange={(e) => setLoc({ ...loc, nv: e.target.value })}
        />
        <OTick ten="Chỉ khách có cảnh báo" chon={canhBao} doi={setCanhBao} />
      </ThanhLoc>
      <XuatVaIn man="phan-mem-ke-toan" trang={() => bangPhanMem(rows)} />
      <p className="chi-in">
        Phần mềm và phân quyền · {rows.length}/{tatCa.length} khách
      </p>
      <The>
        <Bang
          moTa="Phần mềm kế toán và phân quyền"
          rong="Không có khách nào khớp bộ lọc."
          rows={rows.map((r) => ({ ...r, id: r.khach_hang_id }))}
          cot={[
            {
              ten: 'Khách',
              o: (r) => (
                <>
                  <Link href={`/customers/${r.khach_hang_id}`}>{r.ten_khach_hang}</Link>
                  <br />
                  <small className="mo">{r.ma_khach_hang}</small>
                </>
              ),
            },
            { ten: 'Phụ trách', o: (r) => r.ten_nv_phu_trach ?? '—' },
            {
              ten: 'Phần mềm',
              o: (r) => {
                const t = r.thong_tin;
                if (!t) return '—';
                return [
                  nhan('PHAN_MEM_KT', t.phan_mem),
                  t.hinh_thuc ? nhan('HINH_THUC_PM', t.hinh_thuc) : '',
                  t.ten_csdl ?? '',
                ]
                  .filter(Boolean)
                  .join(' · ');
              },
            },
            {
              ten: 'Hạn bản quyền',
              o: (r) =>
                r.han_ban_quyen_hieu_luc
                  ? `${ngay(r.han_ban_quyen_hieu_luc)} (${NGUON_HAN[r.nguon_han_ban_quyen ?? ''] ?? ''})`
                  : '—',
            },
            {
              ten: 'Chế độ · sao lưu',
              o: (r) =>
                `${nhan('CHE_DO_KT', r.thong_tin?.che_do_kt)} · ${ngay(r.thong_tin?.ngay_sao_luu)}`,
            },
            {
              ten: 'Cảnh báo',
              o: (r) =>
                r.canh_bao.length ? (
                  <ul className="ds-tep">
                    {r.canh_bao.map((c) => (
                      <li key={c}>
                        <Nhan mau="canh">{c}</Nhan>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Nhan mau="tot">Đủ</Nhan>
                ),
            },
            ...(suaDuoc
              ? [
                  {
                    ten: 'Thao tác',
                    o: (r: Dong) => (
                      <NutHop
                        nut={r.thong_tin ? 'Sửa' : 'Khai báo'}
                        ten={`Phần mềm: ${r.ten_khach_hang}`}
                      >
                        {(dong) => <FormKhaiBao r={r} xong={dong} />}
                      </NutHop>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </The>
    </>
  );
}

export function TabPhanMem() {
  const q = useQuery({
    queryKey: ['accounting-software'],
    queryFn: () => lay(api.GET('/v1/accounting-software')),
  });
  return <Tai q={q}>{(d) => <BangPhanMem rows={d.rows} />}</Tai>;
}
