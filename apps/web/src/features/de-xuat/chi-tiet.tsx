'use client';

/** Một đề xuất: biểu mẫu, các cấp duyệt, chứng từ liên quan, tệp và trao đổi. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { DsMoiFile, DsTep, OTep } from '../../components/tep';
import { TraoDoi } from '../../components/trao-doi';
import {
  CacTruong,
  Nhan,
  SoChinh,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  Truong,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, thoiDiem, tien } from '../../lib/dinh-dang';
import { useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { hienGiaTri, KET_QUA_CAP, TRANG_THAI } from './quy-tac';
import { ThaoTac } from './thao-tac';

type Phieu = S['InternalRequest'];

const MAU_KQ = {
  '': 'chinh',
  duyet: 'tot',
  tu_choi: 'xau',
  tra_ve: 'canh',
  bo_qua: 'thuong',
} as const;

function CapDuyet({ p }: { p: Phieu }) {
  return (
    <The ten={p.che_do === 'song_song' ? 'Cấp duyệt (song song)' : 'Cấp duyệt'}>
      {p.buoc.length ? (
        <ol className="ds" aria-label="Các cấp duyệt">
          {p.buoc.map((b, i) => (
            <li key={i}>
              <strong>{b.ten}</strong> <Nhan mau={MAU_KQ[b.kq]}>{KET_QUA_CAP[b.kq]}</Nhan>
              <div className="mo">
                {b.by
                  ? `${b.ten_by ?? '—'}${b.at ? ` · ${thoiDiem(b.at)}` : ''}`
                  : b.ten_nguoi.join(', ') || '—'}
              </div>
              {b.gc ? <div style={{ overflowWrap: 'anywhere' }}>{b.gc}</div> : null}
              {b.chuyen_tiep.map((c, j) => (
                <div key={j} className="mo">
                  Chuyển tiếp: {c.ten_from ?? '—'} → {c.ten_to ?? '—'} · {thoiDiem(c.at)}
                  {c.gc ? ` · ${c.gc}` : ''}
                </div>
              ))}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mo">Không cần cấp duyệt nào.</p>
      )}
    </The>
  );
}

/** Công nợ chi hộ, phiếu thu chi, tạm ứng sinh ra hoặc gắn với đề xuất. */
function LienQuan({ p }: { p: Phieu }) {
  const coQuyen = useQuyen();
  const co = p.cong_no || p.phieu_chi || p.phieu_thu || p.tam_ung || p.con_du_tam_ung !== null;
  if (!co) return null;
  const phieu = (v: S['RequestVoucher'] | null) =>
    v ? (
      <>
        {coQuyen('CN_XEM') ? <Link href="/cash-entries">{v.code}</Link> : v.code} ·{' '}
        {tien(v.so_tien)}
        {v.ngay_tt ? ` · ${ngay(v.ngay_tt)}` : ''}
      </>
    ) : null;
  return (
    <The ten="Chi tiền và công nợ">
      <CacTruong anThieu>
        <Truong ten="Công nợ chi hộ">
          {p.cong_no ? (
            <>
              {p.cong_no.code} · {tien(p.cong_no.so_tien)} · đã thu {tien(p.cong_no.da_thu)}, còn{' '}
              {tien(p.cong_no.con_lai)}
            </>
          ) : null}
        </Truong>
        <Truong ten="Phiếu chi">{phieu(p.phieu_chi)}</Truong>
        <Truong ten="Phiếu thu hoàn ứng">{phieu(p.phieu_thu)}</Truong>
        <Truong ten="Tạm ứng">
          {p.tam_ung ? (
            <>
              <Link href={`/requests/${p.tam_ung.id}`}>{p.tam_ung.code}</Link> ·{' '}
              {tien(p.tam_ung.so_tien)}
            </>
          ) : null}
        </Truong>
        <Truong ten="Đã trừ vào tạm ứng">{p.so_tru_tam_ung ? tien(p.so_tru_tam_ung) : null}</Truong>
        <Truong ten="Đã thu lại tạm ứng thừa">
          {p.so_thu_tam_ung ? tien(p.so_thu_tam_ung) : null}
        </Truong>
        <Truong ten="Tạm ứng còn dư">
          {p.con_du_tam_ung !== null ? tien(p.con_du_tam_ung) : null}
        </Truong>
      </CacTruong>
    </The>
  );
}

function ChungTu({ p }: { p: Phieu }) {
  const coQuyen = useQuyen();
  return (
    <The ten="Chứng từ đính kèm">
      <DsMoiFile loai="de_xuat" doiTuongId={p.id} dangDung={[]} />
      {coQuyen('DX_TAO') ? (
        <OTep
          ten="Chứng từ"
          loai="de_xuat"
          doiTuongId={p.id}
          chiTai
          giaTri=""
          doi={() => undefined}
        />
      ) : null}
    </The>
  );
}

export function ChiTietDeXuat({ id, moiGui }: { id: string; moiGui?: boolean }) {
  const q = useQuery({
    queryKey: ['requests', id],
    queryFn: () => lay(api.GET('/v1/requests/{id}', { params: { path: { id } } })),
  });
  return (
    <Tai q={q}>
      {(p) => (
        <>
          <TieuDe
            ten={p.tieu_de}
            phu={`${p.code} · ${p.ten_loai} · ${p.ten_nguoi_tao ?? '—'} gửi ${thoiDiem(p.ngay_gui)}`}
            ve={{ href: '/requests', nhan: 'Đề xuất nội bộ' }}
          />
          {moiGui ? (
            <ThongBaoTot>Đã gửi đề xuất. Có thể đính chứng từ bên dưới.</ThongBaoTot>
          ) : null}
          <SoChinh
            ds={[
              {
                ten: 'Trạng thái',
                gia_tri: TRANG_THAI[p.trang_thai].nhan,
                mau: TRANG_THAI[p.trang_thai].mau === 'xau' ? 'xau' : undefined,
              },
              { ten: 'Số tiền', gia_tri: p.so_tien ? tien(p.so_tien) : '—' },
              { ten: 'Đang chờ', gia_tri: p.ten_nguoi_duyet.join(', ') || '—' },
            ]}
          />
          <ThaoTac p={p} />
          <The ten="Nội dung">
            <CacTruong anThieu>
              {p.loai.truong.map((f) => (
                <Truong key={f.k} ten={f.t}>
                  {hienGiaTri(f, p.du_lieu, p.du_lieu_ten)}
                </Truong>
              ))}
              <Truong ten="Ghi chú">{p.ghi_chu}</Truong>
              <Truong ten="Đính kèm khi gửi">
                {p.file_dinh_kem ? (
                  <DsTep loai="de_xuat" doiTuongId={p.id} ds={[p.file_dinh_kem]} />
                ) : null}
              </Truong>
            </CacTruong>
          </The>
          <CapDuyet p={p} />
          <LienQuan p={p} />
          <ChungTu p={p} />
          <TraoDoi loai="de_xuat" id={p.id} />
        </>
      )}
    </Tai>
  );
}
