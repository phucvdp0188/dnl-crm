'use client';

/** Ô chọn bản ghi tìm trên máy chủ (khách hàng, người liên hệ) và chọn nhân viên. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, lay } from '../lib/api';
import { useNhanVien, useTre } from '../lib/hooks';
import { O, OChon } from './ui';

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
