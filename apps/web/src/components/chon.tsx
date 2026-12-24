'use client';

/** Ô chọn bản ghi tìm trên máy chủ (khách hàng, người liên hệ) và chọn nhân viên. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, lay } from '../lib/api';
import { useGhi, useNhanVien, useQuyen, useTre } from '../lib/hooks';
import { LoiHop, O, OChon } from './ui';

/**
 * Hợp đồng ghi nhầm hai dấu `::` (K18) còn máy chủ nhận một dấu. Sửa `openapi.yaml` xong thì dòng này
 * báo lỗi kiểu: gọi thẳng đường dẫn rồi bỏ hằng này.
 */
const DUONG_THEM_NHANH = '/v1/referrers:quick' as '/v1/referrers::quick';

/** Ô nằm trong form cha: Enter không được gửi cả form. */
const chanEnter = (e: { key: string; preventDefault: () => void }) => {
  if (e.key === 'Enter') e.preventDefault();
};

interface LuaChon {
  ma: string;
  nhan: string;
}

function TimChon({
  ten,
  giaTri,
  nhanHienTai,
  doi,
  required,
  q,
  datQ,
  ket,
}: {
  ten: string;
  giaTri: string;
  nhanHienTai?: string | null;
  doi: (id: string) => void;
  required?: boolean;
  q: string;
  datQ: (v: string) => void;
  ket: LuaChon[];
}) {
  const [nhanDaChon, setNhanDaChon] = useState(nhanHienTai ?? '');
  const co = ket.some((l) => l.ma === giaTri);
  const luaChon =
    giaTri && !co ? [{ ma: giaTri, nhan: nhanDaChon || nhanHienTai || 'Đang chọn' }, ...ket] : ket;
  return (
    <>
      <O
        ten={`Tìm ${ten.toLowerCase()}`}
        type="search"
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault();
        }}
        placeholder="Gõ tên, mã, SĐT hoặc MST"
        value={q}
        onChange={(e) => datQ(e.target.value)}
      />
      <OChon
        ten={ten}
        required={required}
        trong="— Chưa chọn —"
        luaChon={luaChon}
        value={giaTri}
        onChange={(e) => {
          setNhanDaChon(luaChon.find((l) => l.ma === e.target.value)?.nhan ?? '');
          doi(e.target.value);
        }}
      />
    </>
  );
}

export function ChonKhach({
  ten = 'Khách hàng',
  ...p
}: {
  ten?: string;
  giaTri: string;
  nhanHienTai?: string | null;
  doi: (id: string) => void;
  required?: boolean;
}) {
  const [q, setQ] = useState('');
  const tre = useTre(q.trim());
  const kq = useQuery({
    queryKey: ['customers', 'chon', tre],
    queryFn: () =>
      lay(api.GET('/v1/customers', { params: { query: { q: tre || undefined, limit: 20 } } })),
  });
  return (
    <TimChon
      {...p}
      ten={ten}
      q={q}
      datQ={setQ}
      ket={kq.data?.rows.map((r) => ({ ma: r.id, nhan: `${r.code} · ${r.ten_dn ?? ''}` })) ?? []}
    />
  );
}

export function ChonLienHe(p: {
  giaTri: string;
  nhanHienTai?: string | null;
  doi: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const tre = useTre(q.trim());
  const kq = useQuery({
    queryKey: ['contacts', 'chon', tre],
    queryFn: () =>
      lay(api.GET('/v1/contacts', { params: { query: { q: tre || undefined, limit: 20 } } })),
  });
  return (
    <TimChon
      {...p}
      ten="Người liên hệ"
      q={q}
      datQ={setQ}
      ket={
        kq.data?.rows.map((r) => ({
          ma: r.id,
          nhan: [r.ho_ten, r.sdt].filter(Boolean).join(' · ') || r.code,
        })) ?? []
      }
    />
  );
}

export function ChonNhanVien({
  ten,
  giaTri,
  doi,
  trong = '— Chưa giao —',
  required,
}: {
  ten: string;
  giaTri: string;
  doi: (id: string) => void;
  trong?: string;
  required?: boolean;
}) {
  const ds = useNhanVien();
  const luaChon = ds.map((u) => ({ ma: u.id, nhan: u.ho_ten }));
  // Người đang giữ có thể đã nghỉ và không còn trong danh sách: vẫn giữ giá trị.
  if (giaTri && ds.length && !ds.some((u) => u.id === giaTri)) {
    luaChon.unshift({ ma: giaTri, nhan: 'Người đang giữ' });
  }
  return (
    <OChon
      ten={ten}
      trong={trong}
      required={required}
      luaChon={luaChon}
      value={giaTri}
      onChange={(e) => doi(e.target.value)}
    />
  );
}

/** Đối tác cho ô chọn; người đã ngừng chỉ hiện khi đang được chọn. */
export function ChonDoiTac({
  ten = 'Đối tác',
  giaTri,
  doi,
  theo = 'code',
  trong = '— Không —',
  required,
  disabled,
}: {
  ten?: string;
  giaTri: string;
  doi: (v: string) => void;
  /** Giá trị lưu là mã đối tác (đơn, dịch vụ) hay uuid (tài khoản). */
  theo?: 'code' | 'id';
  trong?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const q = useQuery({
    queryKey: ['partners', 'options'],
    queryFn: () => lay(api.GET('/v1/partners/options')),
  });
  const luaChon = (q.data?.rows ?? [])
    .filter((d) => d.trang_thai !== 'ngung' || d[theo] === giaTri)
    .map((d) => ({ ma: d[theo], nhan: `${d.code} · ${d.ten_dt}` }));
  if (giaTri && !luaChon.some((l) => l.ma === giaTri)) {
    luaChon.unshift({ ma: giaTri, nhan: q.data ? giaTri : 'Đang chọn' });
  }
  return (
    <OChon
      ten={ten}
      trong={trong}
      required={required}
      disabled={disabled}
      luaChon={luaChon}
      goiY={q.error ? q.error.message : undefined}
      value={giaTri}
      onChange={(e) => doi(e.target.value)}
    />
  );
}

/** Giá trị là mã người giới thiệu (`GTxxxx`); nút "Thêm nhanh" tạo theo tên và SĐT (trùng SĐT thì chọn người đã có). */
export function ChonNguoiGioiThieu({
  ten = 'Người giới thiệu',
  giaTri,
  doi,
  trong = '— Không có —',
}: {
  ten?: string;
  giaTri: string;
  doi: (ma: string) => void;
  trong?: string;
}) {
  const coQuyen = useQuyen();
  const themDuoc = (['CO_HOI', 'DH_SUA', 'KH_SUA', 'HH_QL', 'HD_SUA'] as const).some((m) =>
    coQuyen(m),
  );
  const q = useQuery({
    queryKey: ['referrers', 'options'],
    queryFn: () => lay(api.GET('/v1/referrers/options')),
  });
  const [them, setThem] = useState(false);
  const [moi, setMoi] = useState({ ho_ten: '', sdt: '' });
  const [daCo, setDaCo] = useState('');
  const m = useGhi(
    (body: { ho_ten: string; sdt: string }, khoa) =>
      lay(
        api.POST(DUONG_THEM_NHANH, {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    (n) => {
      doi(n.code);
      setThem(false);
      setMoi({ ho_ten: '', sdt: '' });
      setDaCo(n.da_co ? `Số điện thoại đã có: chọn ${n.code} · ${n.ho_ten}.` : '');
    },
  );
  const luaChon = (q.data?.rows ?? [])
    .filter((n) => n.trang_thai !== 'ngung' || n.code === giaTri)
    .map((n) => ({ ma: n.code, nhan: [n.code, n.ho_ten, n.sdt].filter(Boolean).join(' · ') }));
  if (giaTri && !luaChon.some((l) => l.ma === giaTri)) {
    luaChon.unshift({ ma: giaTri, nhan: giaTri });
  }
  return (
    <>
      <OChon
        ten={ten}
        trong={trong}
        luaChon={luaChon}
        goiY={q.error ? q.error.message : daCo || undefined}
        value={giaTri}
        onChange={(e) => {
          setDaCo('');
          doi(e.target.value);
        }}
      />
      {!themDuoc ? null : them ? (
        <fieldset className="nhom-o rong">
          <legend>Thêm nhanh người giới thiệu</legend>
          <div className="nhom-luoi c2">
            <O
              ten="Họ tên người giới thiệu"
              value={moi.ho_ten}
              onChange={(e) => setMoi((x) => ({ ...x, ho_ten: e.target.value }))}
              onKeyDown={chanEnter}
            />
            <O
              ten="SĐT người giới thiệu"
              inputMode="tel"
              value={moi.sdt}
              onChange={(e) => setMoi((x) => ({ ...x, sdt: e.target.value }))}
              onKeyDown={chanEnter}
            />
          </div>
          <LoiHop loi={m.error} />
          <div className="nhom-nut">
            <button
              type="button"
              disabled={m.isPending || !moi.ho_ten.trim()}
              onClick={() => m.mutate({ ho_ten: moi.ho_ten.trim(), sdt: moi.sdt.trim() })}
            >
              Thêm
            </button>
            <button type="button" onClick={() => setThem(false)}>
              Bỏ
            </button>
          </div>
        </fieldset>
      ) : (
        <div className="o">
          <button type="button" onClick={() => setThem(true)}>
            Thêm người giới thiệu mới
          </button>
        </div>
      )}
    </>
  );
}
