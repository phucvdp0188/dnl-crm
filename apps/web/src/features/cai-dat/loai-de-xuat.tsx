'use client';

/** Loại đề xuất: biểu mẫu và cấp duyệt (`/v1/request-types`, `CAIDAT`). API không xóa, chỉ ngừng dùng. */
import { MA_QUYEN, MA_VAI_TRO, MO_TA_QUYEN, VAI_TRO } from '@dnl/domain';
import { useState } from 'react';
import {
  Bang,
  Form,
  HopThoai,
  Nhan,
  O,
  OChon,
  OVan,
  Tai,
  The,
  TieuDe,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { hoacNull } from '../../lib/dinh-dang';
import { useGhi, useNhanVien, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { KhongCoQuyen } from '../bang-viec/chung';
import { useLoaiDeXuat } from '../de-xuat/danh-sach';
import {
  gopNguoiDuyet,
  maTruong,
  NHOM_LOAI,
  tachNguoiDuyet,
  type KieuNguoiDuyet,
  type NhomLoai,
  type Truong,
} from '../de-xuat/quy-tac';
import { TabCaiDat } from './chung';

type Loai = S['RequestType'];

const KIEU_TRUONG: Record<Truong['type'], string> = {
  text: 'Chữ một dòng',
  textarea: 'Đoạn văn',
  number: 'Số',
  money: 'Số tiền',
  date: 'Ngày',
  select: 'Lựa chọn',
  kh: 'Khách hàng',
  user: 'Nhân viên',
};

const KIEU_DUYET: Record<KieuNguoiDuyet, string> = {
  QLTT: 'Quản lý trực tiếp',
  QLTT2: 'Cấp trên của quản lý trực tiếp',
  ROLE: 'Mọi người thuộc vai trò',
  PERM: 'Mọi người có quyền',
  ND: 'Người cụ thể',
};

interface TruongSoan extends Truong {
  /** Trường mới chưa gửi máy chủ: mã còn đổi theo nhãn. */
  moi?: boolean;
  khoa: string;
}
interface CapSoan {
  ten: string;
  ai: string;
  khoa: string;
}

const tuLoai = (l?: Loai) => ({
  ten_loai: l?.ten_loai ?? '',
  nhom: (l?.nhom ?? 'khac') as NhomLoai,
  icon: l?.icon ?? '',
  mo_ta: l?.mo_ta ?? '',
  thu_tu: l?.thu_tu === null || l?.thu_tu === undefined ? '' : String(l.thu_tu),
  che_do: (l?.che_do ?? 'noi_tiep') as Loai['che_do'],
  chi_ho: l?.chi_ho ?? false,
  can_chi: l?.can_chi ?? false,
  vai_tam_ung: (l?.vai_tam_ung ?? '') as string,
  kich_hoat: l?.kich_hoat ?? true,
  truong: (l?.truong ?? []).map((f): TruongSoan => ({ ...f, khoa: f.k })),
  luong_duyet: (l?.luong_duyet ?? [{ ten: '', ai: 'QLTT' }]).map((c, i): CapSoan => ({
    ...c,
    khoa: `c${i}`,
  })),
});

type GiaTri = ReturnType<typeof tuLoai>;

function thanhBody(v: GiaTri): S['RequestTypeCreate'] {
  return {
    ten_loai: v.ten_loai.trim(),
    nhom: v.nhom,
    icon: hoacNull(v.icon),
    mo_ta: hoacNull(v.mo_ta),
    thu_tu: v.thu_tu === '' ? null : Number(v.thu_tu),
    che_do: v.che_do,
    chi_ho: v.chi_ho,
    can_chi: v.can_chi,
    vai_tam_ung: (v.vai_tam_ung || null) as Loai['vai_tam_ung'],
    kich_hoat: v.kich_hoat,
    // Thứ tự khóa cố định để so với bản gốc không báo đổi giả.
    truong: v.truong.map((f) => ({
      k: f.k,
      t: f.t.trim(),
      type: f.type,
      ...(f.req ? { req: true } : {}),
      ...(f.type === 'select' && f.opts?.trim() ? { opts: f.opts.trim() } : {}),
      ...(f.ph?.trim() ? { ph: f.ph.trim() } : {}),
    })),
    luong_duyet: v.luong_duyet.map((c) => ({ ten: c.ten.trim(), ai: c.ai })),
  };
}

const doiCho = <T,>(ds: T[], i: number, j: number): T[] => {
  if (j < 0 || j >= ds.length) return ds;
  const moi = [...ds];
  [moi[i], moi[j]] = [moi[j]!, moi[i]!];
  return moi;
};

function NutDong({
  ten,
  i,
  so,
  doi,
  bo,
}: {
  ten: string;
  i: number;
  so: number;
  doi: (j: number) => void;
  bo: () => void;
}) {
  return (
    <div className="nhom-nut rong">
      <button type="button" disabled={i === 0} onClick={() => doi(i - 1)}>
        Lên
      </button>
      <button type="button" disabled={i === so - 1} onClick={() => doi(i + 1)}>
        Xuống
      </button>
      <button type="button" disabled={so === 1} onClick={bo}>
        Bỏ {ten}
      </button>
    </div>
  );
}

function SoanTruong({
  ds,
  doi,
}: {
  ds: TruongSoan[];
  doi: (sua: (cu: TruongSoan[]) => TruongSoan[]) => void;
}) {
  const sua = (i: number, p: Partial<TruongSoan>) =>
    doi((cu) => cu.map((f, j) => (j === i ? { ...f, ...p } : f)));
  const maKhac = (i: number) => ds.filter((_, j) => j !== i).map((f) => f.k);
  return (
    <>
      {ds.map((f, i) => (
        <fieldset key={f.khoa} className="nhom-o rong">
          <legend>Trường {i + 1}</legend>
          <div className="nhom-luoi c2">
            <O
              ten="Nhãn trường"
              required
              maxLength={100}
              value={f.t}
              onChange={(e) =>
                sua(i, {
                  t: e.target.value,
                  ...(f.moi ? { k: maTruong(e.target.value, maKhac(i)) } : {}),
                })
              }
            />
            <O
              ten="Mã trường"
              required
              maxLength={40}
              pattern="[A-Za-z][A-Za-z0-9_]*"
              readOnly={!f.moi}
              value={f.k}
              goiY={f.moi ? 'Số tiền dùng SoTien, khách hàng dùng MaKH.' : undefined}
              onChange={(e) => sua(i, { k: e.target.value })}
            />
            <OChon
              ten="Kiểu"
              luaChon={Object.entries(KIEU_TRUONG).map(([ma, nhan]) => ({ ma, nhan }))}
              value={f.type}
              onChange={(e) => sua(i, { type: e.target.value as Truong['type'] })}
            />
            <label>
              <input
                type="checkbox"
                checked={!!f.req}
                onChange={(e) => sua(i, { req: e.target.checked })}
              />{' '}
              Bắt buộc
            </label>
            {f.type === 'select' ? (
              <OVan
                ten="Các lựa chọn (mỗi dòng một)"
                required
                maxLength={2000}
                value={f.opts ?? ''}
                onChange={(e) => sua(i, { opts: e.target.value })}
              />
            ) : null}
            <O
              ten="Gợi ý trong ô"
              maxLength={100}
              value={f.ph ?? ''}
              onChange={(e) => sua(i, { ph: e.target.value })}
            />
            <NutDong
              ten="trường"
              i={i}
              so={ds.length}
              doi={(j) => doi((cu) => doiCho(cu, i, j))}
              bo={() => doi((cu) => cu.filter((_, j) => j !== i))}
            />
          </div>
        </fieldset>
      ))}
      <div className="rong">
        <button
          type="button"
          disabled={ds.length >= 30}
          onClick={() =>
            doi((cu) => [
              ...cu,
              { k: '', t: '', type: 'text', moi: true, khoa: crypto.randomUUID() },
            ])
          }
        >
          Thêm trường
        </button>
      </div>
    </>
  );
}

function SoanCap({ ds, doi }: { ds: CapSoan[]; doi: (sua: (cu: CapSoan[]) => CapSoan[]) => void }) {
  const nhanVien = useNhanVien();
  const sua = (i: number, p: Partial<CapSoan>) =>
    doi((cu) => cu.map((c, j) => (j === i ? { ...c, ...p } : c)));
  return (
    <>
      {ds.map((c, i) => {
        const { kieu, ma } = tachNguoiDuyet(c.ai);
        const chon = ma ? ma.split(',') : [];
        return (
          <fieldset key={c.khoa} className="nhom-o rong">
            <legend>Cấp duyệt {i + 1}</legend>
            <div className="nhom-luoi c2">
              <O
                ten="Tên cấp"
                maxLength={100}
                value={c.ten}
                goiY="Để trống thì lấy theo người duyệt."
                onChange={(e) => sua(i, { ten: e.target.value })}
              />
              <OChon
                ten="Người duyệt"
                luaChon={Object.entries(KIEU_DUYET).map(([m, nhan]) => ({ ma: m, nhan }))}
                value={kieu}
                onChange={(e) => {
                  const k = e.target.value as KieuNguoiDuyet;
                  const macDinh = k === 'ROLE' ? 'QL' : k === 'PERM' ? 'DX_CHI' : '';
                  sua(i, { ai: gopNguoiDuyet(k, macDinh) });
                }}
              />
              {kieu === 'ROLE' ? (
                <OChon
                  ten="Vai trò"
                  luaChon={MA_VAI_TRO.filter((r) => r !== 'KH' && r !== 'NCC').map((r) => ({
                    ma: r,
                    nhan: VAI_TRO[r],
                  }))}
                  value={ma}
                  onChange={(e) => sua(i, { ai: gopNguoiDuyet('ROLE', e.target.value) })}
                />
              ) : null}
              {kieu === 'PERM' ? (
                <OChon
                  ten="Quyền"
                  luaChon={MA_QUYEN.map((q) => ({ ma: q, nhan: `${q} · ${MO_TA_QUYEN[q]}` }))}
                  value={ma}
                  onChange={(e) => sua(i, { ai: gopNguoiDuyet('PERM', e.target.value) })}
                />
              ) : null}
              {kieu === 'ND' ? (
                <div className="rong" role="group" aria-label="Chọn người duyệt">
                  <div style={{ maxHeight: 160, overflowY: 'auto' }}>
                    {nhanVien.map((u) => (
                      <label key={u.id} style={{ display: 'block' }}>
                        <input
                          type="checkbox"
                          checked={chon.includes(u.id)}
                          onChange={(e) =>
                            sua(i, {
                              ai: gopNguoiDuyet(
                                'ND',
                                (e.target.checked
                                  ? [...chon, u.id]
                                  : chon.filter((x) => x !== u.id)
                                ).join(','),
                              ),
                            })
                          }
                        />{' '}
                        {u.ho_ten}
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
              <NutDong
                ten="cấp"
                i={i}
                so={ds.length}
                doi={(j) => doi((cu) => doiCho(cu, i, j))}
                bo={() => doi((cu) => cu.filter((_, j) => j !== i))}
              />
            </div>
          </fieldset>
        );
      })}
      <div className="rong">
        <button
          type="button"
          disabled={ds.length >= 6}
          onClick={() => doi((cu) => [...cu, { ten: '', ai: 'QLTT', khoa: crypto.randomUUID() }])}
        >
          Thêm cấp duyệt
        </button>
      </div>
    </>
  );
}

function FormLoai({ loai, xong }: { loai?: Loai; xong: () => void }) {
  const [goc, setGoc] = useState(loai);
  const [v, setV] = useState(() => tuLoai(loai));
  const [loiWeb, setLoiWeb] = useState<Error | null>(null);
  const dat = <K extends keyof GiaTri>(k: K, x: GiaTri[K]) => setV((c) => ({ ...c, [k]: x }));
  const m = useGhi(
    (body: S['RequestTypeCreate'], khoa) => {
      if (!goc) {
        return lay(
          api.POST('/v1/request-types', {
            params: { header: { 'Idempotency-Key': khoa } },
            body,
          }),
        );
      }
      return lay(
        api.PATCH('/v1/request-types/{id}', {
          params: { path: { id: goc.id }, header: { 'If-Match': khop(goc.version) } },
          body: thayDoi(body, thanhBody(tuLoai(goc))),
        }),
      );
    },
    () => xong(),
  );
  return (
    <Form
      nut={goc ? 'Lưu loại đề xuất' : 'Thêm loại đề xuất'}
      dangGui={m.isPending}
      loi={loiWeb ?? m.error}
      onGui={() => {
        const l = !v.truong.length
          ? 'Thêm ít nhất một trường.'
          : v.luong_duyet.some((c) => tachNguoiDuyet(c.ai).kieu === 'ND' && c.ai === 'ND:')
            ? 'Chọn người duyệt cho cấp "Người cụ thể".'
            : null;
        setLoiWeb(l ? new Error(l) : null);
        if (!l) m.mutate(thanhBody(v));
      }}
    >
      <O
        ten="Tên loại"
        required
        maxLength={100}
        value={v.ten_loai}
        onChange={(e) => dat('ten_loai', e.target.value)}
      />
      <OChon
        ten="Nhóm"
        luaChon={Object.entries(NHOM_LOAI).map(([ma, nhan]) => ({ ma, nhan }))}
        value={v.nhom}
        onChange={(e) => dat('nhom', e.target.value as NhomLoai)}
      />
      <O
        ten="Biểu tượng"
        maxLength={10}
        value={v.icon}
        onChange={(e) => dat('icon', e.target.value)}
      />
      <O
        ten="Thứ tự"
        type="number"
        min={0}
        max={999}
        value={v.thu_tu}
        onChange={(e) => dat('thu_tu', e.target.value)}
      />
      <OVan
        ten="Mô tả"
        maxLength={500}
        value={v.mo_ta}
        onChange={(e) => dat('mo_ta', e.target.value)}
      />
      <SoanTruong ds={v.truong} doi={(sua) => setV((c) => ({ ...c, truong: sua(c.truong) }))} />
      <OChon
        ten="Cách duyệt"
        luaChon={[
          { ma: 'noi_tiep', nhan: 'Lần lượt từng cấp' },
          { ma: 'song_song', nhan: 'Các cấp duyệt song song' },
        ]}
        value={v.che_do}
        onChange={(e) => dat('che_do', e.target.value as Loai['che_do'])}
      />
      <OChon
        ten="Tạm ứng, hoàn ứng"
        trong="Không"
        luaChon={[
          { ma: 'tam_ung', nhan: 'Là phiếu tạm ứng' },
          { ma: 'hoan_ung', nhan: 'Là phiếu hoàn ứng' },
        ]}
        value={v.vai_tam_ung}
        onChange={(e) => dat('vai_tam_ung', e.target.value)}
      />
      <SoanCap
        ds={v.luong_duyet}
        doi={(sua) => setV((c) => ({ ...c, luong_duyet: sua(c.luong_duyet) }))}
      />
      <label>
        <input
          type="checkbox"
          checked={v.can_chi}
          onChange={(e) => dat('can_chi', e.target.checked)}
        />{' '}
        Cần chi tiền sau khi duyệt
      </label>
      <label>
        <input
          type="checkbox"
          checked={v.chi_ho}
          onChange={(e) => dat('chi_ho', e.target.checked)}
        />{' '}
        Chi hộ khách (ghi công nợ)
      </label>
      <label>
        <input
          type="checkbox"
          checked={v.kich_hoat}
          onChange={(e) => dat('kich_hoat', e.target.checked)}
        />{' '}
        Đang dùng
      </label>
      {goc && loai ? (
        <XungDotPhienBan
          loi={m.error}
          moi={loai.version}
          dangDung={goc.version}
          dung={() => {
            // Trường người dùng không đổi lấy giá trị mới của máy chủ.
            const cu = tuLoai(goc);
            const moi = tuLoai(loai);
            setV(
              (c) =>
                Object.fromEntries(
                  (Object.keys(c) as (keyof GiaTri)[]).map((k) => [
                    k,
                    JSON.stringify(c[k]) === JSON.stringify(cu[k]) ? moi[k] : c[k],
                  ]),
                ) as GiaTri,
            );
            setGoc(loai);
          }}
        />
      ) : null}
    </Form>
  );
}

function DanhSach() {
  const q = useLoaiDeXuat();
  /** `''`: thêm mới. */
  const [sua, setSua] = useState<string | null>(null);
  return (
    <Tai q={q}>
      {({ rows }) => {
        const loai = rows.find((l) => l.id === sua);
        return (
          <The
            ten="Danh sách loại"
            hanhDong={
              <button type="button" className="chinh" onClick={() => setSua('')}>
                Thêm loại
              </button>
            }
          >
            <Bang
              moTa="Loại đề xuất"
              rows={rows}
              cot={[
                {
                  ten: 'Loại',
                  o: (l) => (
                    <button type="button" className="lien-ket" onClick={() => setSua(l.id)}>
                      {l.ten_loai}
                    </button>
                  ),
                },
                { ten: 'Nhóm', o: (l) => NHOM_LOAI[l.nhom] },
                { ten: 'Số trường', so: true, o: (l) => l.truong.length },
                {
                  ten: 'Cấp duyệt',
                  o: (l) =>
                    l.luong_duyet
                      .map((c) => c.ten || KIEU_DUYET[tachNguoiDuyet(c.ai).kieu])
                      .join(' → '),
                },
                {
                  ten: 'Trạng thái',
                  o: (l) => (
                    <Nhan mau={l.kich_hoat ? 'tot' : 'thuong'}>
                      {l.kich_hoat ? 'Đang dùng' : 'Đã ngừng'}
                    </Nhan>
                  ),
                },
              ]}
            />
            <HopThoai
              ten={loai ? `Sửa loại: ${loai.ten_loai}` : 'Thêm loại đề xuất'}
              mo={sua !== null}
              dong={() => setSua(null)}
            >
              <FormLoai key={sua ?? ''} loai={loai} xong={() => setSua(null)} />
            </HopThoai>
          </The>
        );
      }}
    </Tai>
  );
}

export function TrangLoaiDeXuat() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Loại đề xuất" phu="Biểu mẫu và cấp duyệt. Phiếu đã gửi không đổi theo." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <DanhSach /> : <KhongCoQuyen viec="cài đặt loại đề xuất" />}
    </>
  );
}
