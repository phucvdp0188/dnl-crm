'use client';

/** Theo dõi nhập liệu phần mềm kế toán một tháng; khóa nhiều khách một lần, mở khóa bắt lý do. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  Bang,
  Form,
  HopThoai,
  Nhan,
  NutHop,
  O,
  OChon,
  OVan,
  Tai,
  The,
  ThongBaoTot,
  TieuDe,
  ThanhLoc,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonThang, TabBangViec, useThamSo } from './chung';
import { HopDuyet } from './duyet';
import { khoaDuoc, locKhoaSo, O_THANG, tenKy, TOI_DA_KHOA, type LocKhoaSo } from './quy-tac';

type Dong = S['PeriodLockRow'];

const tenKhach = (r: Dong) => r.ten_khach_hang ?? r.ma_khach_hang;

function MoKhoa({ r, ky, xong }: { r: Dong; ky: string; xong: (thongBao: string) => void }) {
  const [lyDo, setLyDo] = useState('');
  const m = useGhi((body: S['PeriodUnlock'], khoa) =>
    lay(
      api.POST('/v1/period-locks:unlock', {
        params: { header: { 'Idempotency-Key': khoa } },
        body,
      }),
    ),
  );
  return (
    <Form
      nut="Xác nhận mở khóa"
      dangGui={m.isPending}
      loi={m.error}
      onGui={() =>
        m.mutate(
          { khach_hang_id: r.khach_hang_id, ky, ly_do: lyDo.trim() },
          { onSuccess: () => xong(`Đã mở khóa sổ ${tenKy(ky)} của ${tenKhach(r)}.`) },
        )
      }
    >
      <p className="rong">Việc nhập liệu đã hoàn thành sẽ về Đang làm và người làm được báo.</p>
      <OVan
        ten="Lý do mở khóa"
        required
        maxLength={300}
        value={lyDo}
        onChange={(e) => setLyDo(e.target.value)}
      />
    </Form>
  );
}

interface KetQuaKhoa {
  tot: string;
  loi: string[];
}

function BangKhoaSo({ d }: { d: S['PeriodLockList'] }) {
  const [loc, setLoc] = useState<LocKhoaSo>({ q: '', st: '', nv: '' });
  const [chon, setChon] = useState<string[]>([]);
  const [viec, setViec] = useState<string | null>(null);
  const [kq, setKq] = useState<KetQuaKhoa | null>(null);
  const [hoi, setHoi] = useState(false);
  const rows = locKhoaSo(d.rows, loc);
  const chonDuoc = rows.filter(khoaDuoc).map((r) => r.khach_hang_id);
  // Chỉ gửi dòng đang thấy: đổi bộ lọc không khóa nhầm khách đã ẩn.
  const daChon = chon.filter((id) => chonDuoc.includes(id));
  const khoaSo = useGhi(
    (body: S['PeriodLock'], khoa) =>
      lay(
        api.POST('/v1/period-locks:lock', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    (r) => {
      setHoi(false);
      setChon([]);
      const ten = (id: string) => {
        const dong = d.rows.find((x) => x.khach_hang_id === id);
        return dong ? tenKhach(dong) : id;
      };
      setKq({
        tot: r.da_khoa.length ? `Đã khóa sổ ${r.da_khoa.length} khách.` : '',
        loi: r.loi.map((x) => `${ten(x.khach_hang_id)}: ${x.detail}`),
      });
    },
  );
  const nhanVien = [
    ...new Map(
      d.rows
        .filter((r) => r.nv_phu_trach)
        .map((r) => [r.nv_phu_trach!, r.ten_nv_phu_trach ?? r.nv_phu_trach!]),
    ),
  ].map(([ma, nhan]) => ({ ma, nhan }));
  const dem = (st: Dong['o']['st']) => d.rows.filter((r) => r.o.st === st).length;
  return (
    <>
      <ThanhLoc
        dang={[loc.st, loc.nv].filter(Boolean).length}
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
          ten="Trạng thái"
          trong="Tất cả"
          luaChon={Object.entries(O_THANG)
            .filter(([ma]) => dem(ma as Dong['o']['st']) > 0 || ma === loc.st)
            .map(([ma, x]) => ({ ma, nhan: `${x.nhan} (${dem(ma as Dong['o']['st'])})` }))}
          value={loc.st}
          onChange={(e) => setLoc({ ...loc, st: e.target.value })}
        />
        <OChon
          ten="Nhân viên phụ trách"
          trong="Tất cả"
          luaChon={nhanVien}
          value={loc.nv}
          onChange={(e) => setLoc({ ...loc, nv: e.target.value })}
        />
      </ThanhLoc>
      {kq?.tot ? <ThongBaoTot>{kq.tot}</ThongBaoTot> : null}
      {kq?.loi.length ? (
        <div role="alert" className="bao loi">
          Không khóa được {kq.loi.length} khách:
          <ul>
            {kq.loi.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <The>
        {d.duoc_khoa ? (
          <div className="nhom-nut">
            <button
              type="button"
              disabled={!chonDuoc.length}
              onClick={() => setChon(daChon.length ? [] : chonDuoc.slice(0, TOI_DA_KHOA))}
            >
              {daChon.length ? 'Bỏ chọn' : 'Chọn mọi dòng khóa được'}
            </button>
            <button
              type="button"
              className="chinh"
              disabled={!daChon.length || daChon.length > TOI_DA_KHOA}
              onClick={() => {
                setKq(null);
                khoaSo.reset();
                setHoi(true);
              }}
            >
              Khóa sổ ({daChon.length})
            </button>
          </div>
        ) : null}
        <HopThoai ten={`Khóa sổ ${tenKy(d.ky)}`} mo={hoi} dong={() => setHoi(false)}>
          <Form
            nut="Xác nhận khóa sổ"
            dangGui={khoaSo.isPending}
            loi={khoaSo.error}
            onGui={() =>
              khoaSo.mutate({
                items: daChon.map((khach_hang_id) => ({ khach_hang_id, ky: d.ky })),
              })
            }
            phu={
              <button type="button" onClick={() => setHoi(false)}>
                Thôi
              </button>
            }
          >
            <p className="rong">
              Xác nhận đã khóa sổ tháng {tenKy(d.ky)} trên phần mềm kế toán cho {daChon.length}{' '}
              khách?
            </p>
          </Form>
        </HopThoai>
        <Bang
          moTa={`Nhập liệu tháng ${tenKy(d.ky)}`}
          rong="Không có khách nào khớp bộ lọc."
          rows={rows.map((r) => ({ ...r, id: r.khach_hang_id }))}
          cot={[
            ...(d.duoc_khoa
              ? [
                  {
                    ten: 'Chọn',
                    o: (r: Dong) =>
                      !khoaDuoc(r) ? null : (
                        <input
                          type="checkbox"
                          // Tên khách không đặt vào `aria-label`: Sentry chép thuộc tính đó khi bấm.
                          aria-labelledby={`khoa-so-khach-${r.khach_hang_id}`}
                          checked={chon.includes(r.khach_hang_id)}
                          onChange={(e) =>
                            setChon((x) =>
                              e.target.checked
                                ? [...x, r.khach_hang_id]
                                : x.filter((id) => id !== r.khach_hang_id),
                            )
                          }
                        />
                      ),
                  },
                ]
              : []),
            {
              ten: 'Khách',
              o: (r) => (
                <>
                  <Link
                    id={`khoa-so-khach-${r.khach_hang_id}`}
                    href={`/customers/${r.khach_hang_id}`}
                  >
                    {tenKhach(r)}
                  </Link>
                  <br />
                  <small className="mo">{r.ma_khach_hang}</small>
                </>
              ),
            },
            { ten: 'Phụ trách', o: (r) => r.ten_nv_phu_trach ?? '—' },
            {
              ten: 'Trạng thái',
              o: (r) => (
                <>
                  <Nhan mau={O_THANG[r.o.st].mau}>{O_THANG[r.o.st].nhan}</Nhan>
                  {r.o.tre ? ' gửi trễ' : ''}
                  {r.o.tra_lai && r.o.st !== 'ret' ? ' đã bị trả lại' : ''}
                </>
              ),
            },
            {
              ten: 'Khóa / mở',
              o: (r) => {
                if (r.khoa?.trang_thai === 'da_khoa') {
                  return `${r.khoa.ten_nguoi_khoa ?? ''} khóa ${thoiDiem(r.khoa.ngay_khoa)}`;
                }
                if (r.khoa?.trang_thai === 'da_mo_khoa') {
                  return `${r.khoa.ten_nguoi_mo ?? ''} mở ${thoiDiem(r.khoa.ngay_mo)}: ${r.khoa.ly_do_mo ?? ''}`;
                }
                return '—';
              },
            },
            {
              ten: 'Thao tác',
              o: (r) => (
                <div className="nhom-nut">
                  {r.viec_id ? (
                    <button type="button" className="nut-viec" onClick={() => setViec(r.viec_id)}>
                      Mở {r.ma_viec}
                    </button>
                  ) : null}
                  {d.duoc_mo && r.khoa?.trang_thai === 'da_khoa' ? (
                    <NutHop nut="Mở khóa" ten={`Mở khóa sổ ${tenKy(d.ky)}: ${tenKhach(r)}`}>
                      {(dong) => (
                        <MoKhoa
                          r={r}
                          ky={d.ky}
                          xong={(tot) => {
                            dong();
                            setKq({ tot, loi: [] });
                          }}
                        />
                      )}
                    </NutHop>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      </The>
      <HopDuyet viecId={viec} dong={() => setViec(null)} />
    </>
  );
}

export function TrangKhoaSo() {
  const { ky, dat } = useThamSo();
  const q = useQuery({
    queryKey: ['period-locks', ky],
    queryFn: () => lay(api.GET('/v1/period-locks', { params: { query: { ky: ky || undefined } } })),
  });
  return (
    <>
      <TieuDe
        ten="Nhập liệu và khóa sổ"
        phu={q.data ? `Tháng ${tenKy(q.data.ky)}` : 'Mặc định là tháng trước'}
      />
      <TabBangViec />
      <div className="loc">
        <ChonThang ky={ky || (q.data?.ky ?? '')} doi={(v) => dat({ ky: v })} />
      </div>
      <Tai q={q}>{(d) => <BangKhoaSo key={d.ky} d={d} />}</Tai>
    </>
  );
}
