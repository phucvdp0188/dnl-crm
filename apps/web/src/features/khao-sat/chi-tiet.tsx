'use client';

/** Một phiếu khảo sát: đánh giá của khách, lấy link gửi tay, ghi cách xử lý điểm thấp. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  CacTruong,
  Form,
  LoiHop,
  Nhan,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
  XungDotPhienBan,
} from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NoiDungMau } from '../cong-no/chung';
import { duocLayLink, duocXuLy, MAU_KS, sao } from './quy-tac';

function LayLink({ p }: { p: S['Survey'] }) {
  // Chỉ gọi khi bấm: mỗi lần lấy link đều vào nhật ký. Không giữ link trong bộ nhớ đệm.
  const m = useGhi(
    () => lay(api.POST('/v1/surveys/{id}:link', { params: { path: { id: p.id } } })),
    undefined,
    { khongGiu: true },
  );
  return (
    <The ten="Gửi tay cho khách">
      <p className="mo">Mỗi lần lấy link đều được ghi vào nhật ký.</p>
      <LoiHop loi={m.error} />
      {m.data ? (
        <NoiDungMau link={m.data.link} tenLink="Link khảo sát" noiDung={m.data.tin_nhan} />
      ) : (
        <button type="button" disabled={m.isPending} onClick={() => m.mutate()}>
          {m.isPending ? 'Đang lấy…' : 'Lấy link'}
        </button>
      )}
    </The>
  );
}

function XuLy({ p }: { p: S['Survey'] }) {
  const [version, setVersion] = useState(p.version);
  const [xuLy, setXuLy] = useState(p.xu_ly ?? '');
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['SurveyResolve']) =>
      lay(
        api.POST('/v1/surveys/{id}:resolve', {
          params: { path: { id: p.id }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    (kq) => {
      setVersion(kq.version);
      setDaLuu(true);
    },
  );
  return (
    <The ten="Xử lý">
      <XungDotPhienBan
        loi={m.error}
        moi={p.version}
        dangDung={version}
        dung={() => {
          setVersion(p.version);
          m.reset();
        }}
      />
      <Form
        nut="Ghi xử lý"
        dangGui={m.isPending}
        voHieu={!xuLy.trim()}
        loi={m.error}
        onGui={() => {
          setDaLuu(false);
          m.mutate({ xu_ly: xuLy.trim() });
        }}
        phu={daLuu ? <ThongBaoTot>Đã lưu cách xử lý.</ThongBaoTot> : null}
      >
        <OVan
          ten="Cách đã xử lý / kết quả liên hệ khách"
          required
          maxLength={1000}
          value={xuLy}
          onChange={(e) => {
            setXuLy(e.target.value);
            setDaLuu(false);
          }}
        />
      </Form>
    </The>
  );
}

export function ChiTietKhaoSat({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['surveys', id],
    queryFn: () => lay(api.GET('/v1/surveys/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(p) => (
        <>
          <TieuDe
            ten={`Khảo sát ${p.code}`}
            phu={p.ten_khach ?? p.khach_hang_code}
            ve={{ href: '/surveys', nhan: 'Khảo sát hài lòng' }}
          />
          <The ten="Phiếu">
            <p>
              <Nhan mau={MAU_KS[p.trang_thai]}>{nhan('TT_KS', p.trang_thai)}</Nhan>
            </p>
            <CacTruong anThieu>
              <Truong ten="Khách hàng">
                <Link href={`/customers/${p.khach_hang_id}`}>
                  {p.khach_hang_code} · {p.ten_khach ?? ''}
                </Link>
              </Truong>
              <Truong ten="Loại">{nhan('LOAI_KS', p.loai)}</Truong>
              <Truong ten="Hồ sơ">{p.loai === 'sau_ho_so' ? p.nguon : null}</Truong>
              <Truong ten="Gửi lúc">{thoiDiem(p.ngay_gui)}</Truong>
              <Truong ten="Kênh">{p.kenh ? nhan('KENH_KS', p.kenh) : null}</Truong>
              <Truong ten="Người gửi">{p.tu_dong ? 'Tự động' : p.ten_nguoi_gui}</Truong>
              <Truong ten="Hạn trả lời">{p.het_han ? ngay(p.het_han) : null}</Truong>
              <Truong ten="Người phụ trách">{p.ten_nv}</Truong>
            </CacTruong>
          </The>
          {p.diem ? (
            <The ten="Đánh giá của khách">
              <CacTruong anThieu>
                <Truong ten="Mức hài lòng chung">{sao(p.diem)}</Truong>
                <Truong ten="Giới thiệu (0–10)">{p.nps === null ? null : String(p.nps)}</Truong>
                {Object.entries(p.tieu_chi).map(([ten, diem]) => (
                  <Truong key={ten} ten={ten}>
                    {sao(diem)}
                  </Truong>
                ))}
                <Truong ten="Góp ý">{p.y_kien}</Truong>
                <Truong ten="Người đánh giá">{p.nguoi_tra_loi}</Truong>
                <Truong ten="Trả lời lúc">{thoiDiem(p.luc_tra_loi)}</Truong>
                <Truong ten="Đã xử lý bởi">
                  {p.ngay_xu_ly ? `${p.ten_nguoi_xu_ly ?? '—'} · ${thoiDiem(p.ngay_xu_ly)}` : null}
                </Truong>
              </CacTruong>
            </The>
          ) : null}
          {duocLayLink(p) ? <LayLink p={p} /> : null}
          {duocXuLy(p) ? <XuLy p={p} /> : null}
        </>
      )}
    </Tai>
  );
}
