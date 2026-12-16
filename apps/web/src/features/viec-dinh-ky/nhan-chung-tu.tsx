'use client';

/**
 * Nhận chứng từ nhanh (menu 05): chọn khách và kỳ, đánh dấu mục đã nhận, chụp hoặc chọn tệp, lưu một lần,
 * tùy chọn báo khách; bên dưới là lịch sử từng lần nhận. Dùng được trên điện thoại.
 */
import { SO_TEP_MOI_LAN_NHAN } from '@dnl/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { NHAN_FILE, NutTep } from '../../components/tep';
import {
  LoiHop,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  TaiThem,
  The,
  ThongBaoTot,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { homNay, thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useQuyen } from '../../lib/hooks';
import { taoKhoaGhi } from '../../lib/khoa-ghi';
import type { S } from '../../lib/kieu';
import { coTep, taiTep } from '../../lib/tai-len';
import { tenKy } from '../bang-viec/quy-tac';
import { thangTruoc } from '../cong-no/quy-tac';
import { TabViecDinhKy } from './chung';
import { FormThem } from './chung-tu';
import { BAO, chonTep, duocBao, lyDoBao, NGUON } from './nhan-quy-tac';

type Lan = S['DocumentReceipt'];
type HoSo = S['DocumentChecklist'];
type Chon = 'da_nhan' | 'thieu';

interface Tep {
  khoa: string;
  hoSoId: string;
  file: File;
  id?: string;
  loi?: Error;
}

const taoBao = (r: Lan) => {
  if (r.bao.trang_thai === 'khong_yeu_cau') return 'Không báo khách.';
  const lyDo = lyDoBao(r.bao.ly_do);
  return `${BAO[r.bao.trang_thai].nhan}.${lyDo ? ` ${lyDo}` : ''}`;
};

/** Nút chụp hoặc chọn tệp: ô file ẩn nhưng vẫn nhận bàn phím. */
function NutChonTep({
  nhan,
  chup,
  doi,
}: {
  nhan: string;
  chup?: boolean;
  doi: (f: File[]) => void;
}) {
  return (
    <label className="nut nut-tep">
      {nhan}
      <input
        type="file"
        className="an"
        // `capture` mở thẳng camera sau trên điện thoại.
        {...(chup
          ? { accept: 'image/jpeg,image/png', capture: 'environment' as const }
          : { accept: NHAN_FILE, multiple: true })}
        onChange={(e) => {
          const f = [...(e.target.files ?? [])];
          e.target.value = ''; // chọn lại đúng tệp đó vẫn được
          if (f.length) doi(f);
        }}
      />
    </label>
  );
}

function FormNhan({
  khach,
  ky,
  hoSo,
  xong,
}: {
  khach: string;
  ky: string;
  hoSo: HoSo[];
  xong: (r: Lan) => void;
}) {
  const coQuyen = useQuyen();
  const id = useId();
  const [chon, setChon] = useState<Record<string, Chon | ''>>({});
  const [tep, setTep] = useState<Tep[]>([]);
  const [loiChon, setLoiChon] = useState<string[]>([]);
  const [nguon, setNguon] = useState<Lan['nguon']>('truc_tiep');
  const [ghiChu, setGhiChu] = useState('');
  const [bao, setBao] = useState(false);
  // Gửi lại đúng nội dung (mất phản hồi, bấm hai lần) giữ cùng mã lần nhận nên không tạo trùng.
  const [maLan] = useState(() => taoKhoaGhi());
  const m = useGhi(
    (body: Omit<S['DocumentReceiptCreate'], 'ma_lan'>, khoa) =>
      lay(
        api.POST('/v1/document-receipts', {
          params: { header: { 'Idempotency-Key': khoa } },
          body: { ...body, ma_lan: maLan.cho(body) },
        }),
      ),
    (r) => {
      maLan.xong();
      xong(r);
    },
  );

  const sua = (khoa: string, moi: Partial<Tep>) =>
    setTep((ds) => ds.map((t) => (t.khoa === khoa ? { ...t, ...moi } : t)));
  async function tai(t: Tep) {
    sua(t.khoa, { loi: undefined });
    try {
      const f = await taiTep({
        loai: 'chung_tu',
        doiTuongId: t.hoSoId,
        file: t.file,
        khoa: t.khoa,
      });
      sua(t.khoa, { id: f.id });
    } catch (e) {
      sua(t.khoa, { loi: e as Error });
    }
  }
  function them(hoSoId: string, files: File[]) {
    const { nhan, loi } = chonTep(files, tep.length);
    setLoiChon(loi);
    if (!nhan.length) return;
    const moi = nhan.map((file) => ({ khoa: crypto.randomUUID(), hoSoId, file }));
    setTep((ds) => [...ds, ...moi]);
    setChon((c) => ({ ...c, [hoSoId]: c[hoSoId] || 'da_nhan' }));
    for (const t of moi) void tai(t);
  }

  const muc = hoSo.filter((h) => chon[h.id]);
  const chuaXong = tep.some((t) => !t.id);
  const coDaNhan = muc.some((h) => chon[h.id] === 'da_nhan');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (chuaXong || !muc.length) return;
        m.mutate({
          khach_hang_id: khach,
          ky,
          nguon,
          muc: muc.map((h) => ({
            ho_so_id: h.id,
            trang_thai: chon[h.id] as Chon,
            tep_ids: tep.filter((t) => t.hoSoId === h.id).map((t) => t.id!),
          })),
          ghi_chu: ghiChu.trim() || null,
          bao_khach: bao && coDaNhan,
        });
      }}
    >
      <p className="mo" role="status">
        Đã chọn {tep.length}/{SO_TEP_MOI_LAN_NHAN} tệp, tối đa 20 MB mỗi tệp.
      </p>
      {loiChon.length ? (
        <ul role="alert" className="bao loi">
          {loiChon.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      ) : null}
      {hoSo.map((h) => (
        <fieldset key={h.id} className="muc-nhan">
          <legend>{h.loai_chung_tu}</legend>
          <OChon
            ten={`Lần này: ${h.loai_chung_tu}`}
            trong="Không ghi"
            luaChon={[
              { ma: 'da_nhan', nhan: 'Đã nhận' },
              { ma: 'thieu', nhan: 'Còn thiếu' },
            ]}
            value={chon[h.id] ?? ''}
            onChange={(e) => setChon((c) => ({ ...c, [h.id]: e.target.value as Chon | '' }))}
          />
          {h.trang_thai === 'da_nhan' ? <small className="mo">Đã từng nhận.</small> : null}
          <div className="nhom-nut">
            <NutChonTep nhan="Chụp ảnh" chup doi={(f) => them(h.id, f)} />
            <NutChonTep nhan="Chọn tệp" doi={(f) => them(h.id, f)} />
          </div>
          <ul className="ds-tep">
            {tep
              .filter((t) => t.hoSoId === h.id)
              .map((t) => (
                <li key={t.khoa}>
                  <span id={`${id}-${t.khoa}`}>
                    {t.file.name} <small className="mo">{coTep(t.file.size)}</small>
                  </span>{' '}
                  {t.loi ? (
                    <p role="alert" className="bao loi">
                      {t.loi.message}
                    </p>
                  ) : (
                    <small role="status">{t.id ? 'Đã tải lên' : 'Đang tải…'}</small>
                  )}
                  <div className="nhom-nut">
                    {t.loi && t.loi.name !== 'LoiNghiepVu' ? (
                      <button type="button" onClick={() => void tai(t)}>
                        Thử lại
                      </button>
                    ) : null}
                    {t.id || t.loi ? (
                      <button
                        type="button"
                        aria-describedby={`${id}-${t.khoa}`}
                        onClick={() => setTep((ds) => ds.filter((x) => x.khoa !== t.khoa))}
                      >
                        Bỏ
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
          </ul>
        </fieldset>
      ))}
      <div className="luoi-o">
        <OChon
          ten="Nguồn nhận"
          luaChon={Object.entries(NGUON).map(([ma, nhan]) => ({ ma, nhan }))}
          value={nguon}
          onChange={(e) => setNguon(e.target.value as Lan['nguon'])}
        />
        <OVan
          ten="Ghi chú"
          maxLength={4000}
          value={ghiChu}
          onChange={(e) => setGhiChu(e.target.value)}
        />
      </div>
      {coQuyen('TD_GUI') ? (
        <label className="o-tick">
          <input type="checkbox" checked={bao} onChange={(e) => setBao(e.target.checked)} /> Báo
          khách đã nhận (email)
        </label>
      ) : null}
      <LoiHop loi={m.error} />
      <div className="nhom-nut">
        <button type="submit" className="chinh" disabled={m.isPending || chuaXong || !muc.length}>
          {m.isPending ? 'Đang lưu…' : 'Lưu lần nhận'}
        </button>
      </div>
    </form>
  );
}

function Nhap({ khach, ky }: { khach: string; ky: string }) {
  const [daLuu, setDaLuu] = useState<Lan | null>(null);
  // Đổi số sau mỗi lần lưu để form trở về trống.
  const [lan, setLan] = useState(0);
  const q = useQuery({
    queryKey: ['document-checklists', 'nhan', khach, ky],
    queryFn: () =>
      lay(
        api.GET('/v1/document-checklists', {
          params: { query: { khach_hang_id: khach, ky, limit: 100 } },
        }),
      ),
  });
  const hoSo = q.data?.rows.filter((h) => !h.luu_tru) ?? [];
  return (
    <The ten={`Nhận chứng từ kỳ ${tenKy(ky)}`}>
      {daLuu ? (
        <ThongBaoTot>
          Đã lưu lần nhận {daLuu.code}. {taoBao(daLuu)}
        </ThongBaoTot>
      ) : null}
      <LoiHop loi={q.error} />
      {q.error ? (
        <button type="button" onClick={() => void q.refetch()}>
          Thử lại
        </button>
      ) : null}
      {hoSo.length ? (
        <FormNhan
          key={lan}
          khach={khach}
          ky={ky}
          hoSo={hoSo}
          xong={(r) => {
            setDaLuu(r);
            setLan((n) => n + 1);
          }}
        />
      ) : q.data ? (
        <p className="mo">Khách chưa có mục chứng từ cho kỳ này.</p>
      ) : null}
      {q.data ? (
        <NutHop nut="Thêm mục chứng từ">
          {(dong) => (
            <FormThem
              kyMacDinh={ky}
              khachMacDinh={khach}
              loaiDaCo={[...new Set(hoSo.map((h) => h.loai_chung_tu))].sort()}
              xong={dong}
            />
          )}
        </NutHop>
      ) : null}
    </The>
  );
}

function MotLan({ r }: { r: Lan }) {
  const coQuyen = useQuyen();
  const m = useGhi((id: string, khoa) =>
    lay(
      api.POST('/v1/document-receipts/{id}:notify', {
        params: { path: { id }, header: { 'Idempotency-Key': khoa } },
      }),
    ),
  );
  const lyDo = lyDoBao(r.bao.ly_do);
  return (
    <li className="mot-lan">
      <div>
        <strong>{r.code}</strong> ·{' '}
        <Link href={`/customers/${r.khach_hang_id}`}>
          {r.ma_khach_hang} · {r.ten_khach_hang ?? ''}
        </Link>{' '}
        · kỳ {tenKy(r.ky)}
      </div>
      <div className="mo">
        {thoiDiem(r.nhan_luc)} · {NGUON[r.nguon]} · {r.ten_nguoi_nhan ?? '—'}
      </div>
      <ul className="ds-tep">
        {r.muc.map((x) => (
          <li key={x.ho_so_id}>
            {x.loai_chung_tu}
            {x.trang_thai === 'thieu' ? ' (còn thiếu)' : ''}
            {x.tep.map((t) => (
              <span key={t.id}>
                {' · '}
                <NutTep id={t.id} ten={t.ten_file} />
              </span>
            ))}
          </li>
        ))}
      </ul>
      {r.ghi_chu ? <div>{r.ghi_chu}</div> : null}
      <div className="nhom-nut">
        <Nhan mau={BAO[r.bao.trang_thai].mau}>{BAO[r.bao.trang_thai].nhan}</Nhan>
        {r.bao.luc ? <span className="mo">{thoiDiem(r.bao.luc)}</span> : null}
        {lyDo ? <span className="mo">{lyDo}</span> : null}
        {coQuyen('HS_SUA', 'TD_GUI') && duocBao(r) ? (
          <button type="button" disabled={m.isPending} onClick={() => m.mutate(r.id)}>
            {r.bao.trang_thai === 'khong_yeu_cau' ? 'Báo khách' : 'Báo lại'}
          </button>
        ) : null}
      </div>
      <LoiHop loi={m.error} />
    </li>
  );
}

function LichSu({ khach }: { khach: string }) {
  const [ky, setKy] = useState('');
  const ds = useDanhSach(['document-receipts', khach, ky], (cursor) =>
    lay(
      api.GET('/v1/document-receipts', {
        params: {
          query: { khach_hang_id: khach || undefined, ky: ky || undefined, cursor },
        },
      }),
    ),
  );
  return (
    <The ten="Lịch sử các lần nhận">
      <div className="loc">
        <O
          ten="Lọc kỳ"
          type="month"
          value={ky}
          onChange={(e) => setKy(e.target.value)}
          goiY="Để trống: mọi kỳ."
        />
      </div>
      <LoiHop loi={ds.error} />
      {ds.data ? (
        ds.rows.length ? (
          <>
            <ul className="ds-lan">
              {ds.rows.map((r) => (
                <MotLan key={r.id} r={r} />
              ))}
            </ul>
            <TaiThem q={ds} />
          </>
        ) : (
          <p className="mo">Chưa có lần nhận nào.</p>
        )
      ) : ds.error ? null : (
        <p className="mo" role="status">
          Đang tải…
        </p>
      )}
    </The>
  );
}

export function TrangNhanChungTu() {
  const coQuyen = useQuyen();
  const [khach, setKhach] = useState(useSearchParams().get('khach_hang_id') ?? '');
  // Chứng từ được sinh cho tháng trước.
  const [ky, setKy] = useState(() => thangTruoc(homNay()));
  return (
    <>
      <TieuDe ten="Nhận chứng từ" phu="Nhận nhiều tệp một lần, lưu và báo khách." />
      <TabViecDinhKy />
      <div className="loc">
        <ChonKhach giaTri={khach} doi={setKhach} />
        <O ten="Kỳ" type="month" value={ky} onChange={(e) => setKy(e.target.value)} />
      </div>
      {!coQuyen('HS_SUA') ? null : khach && ky ? (
        // Đổi khách hoặc kỳ thì bỏ các tệp đã chọn.
        <Nhap key={`${khach}/${ky}`} khach={khach} ky={ky} />
      ) : (
        <p className="mo">Chọn khách và kỳ để nhận chứng từ.</p>
      )}
      <LichSu khach={khach} />
    </>
  );
}
