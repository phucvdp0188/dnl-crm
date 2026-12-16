'use client';

/** Tab Tháng: theo dõi nhập liệu một tháng; khóa nhiều khách một lần, mở khóa bắt lý do. */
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
  ThanhLoc,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonThang, useThamSo } from '../bang-viec/chung';
import { HopDuyet } from '../bang-viec/duyet';
import { O_THANG, tenKy, TOI_DA_KHOA } from '../bang-viec/quy-tac';
import { HopLichSu, XuatVaIn, type OLichSu } from './chung';
import { demCo, locKhach, luaChonNhanVien } from './quy-tac';
import { bangThang } from './xuat';

type Dong = S['AccountingEntryRow'];

const tenKhach = (r: Dong) => r.ten_khach_hang || r.ma_khach_hang;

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

function BangThang({ d }: { d: S['AccountingEntryMonthly'] }) {
  const [loc, setLoc] = useState({ q: '', st: '', nv: '' });
  const [chon, setChon] = useState<string[]>([]);
  const [viec, setViec] = useState<string | null>(null);
  const [lichSu, setLichSu] = useState<OLichSu | null>(null);
  const [kq, setKq] = useState<KetQuaKhoa | null>(null);
  const [hoi, setHoi] = useState(false);
  const rows = locKhach(d.rows, loc, (r) => r.nhan_vien).filter(
    (r) => !loc.st || r.o.st === loc.st,
  );
  const chonDuoc = rows.filter((r) => r.duoc_khoa).map((r) => r.khach_hang_id);
  const coKhoa = d.rows.some((r) => r.duoc_khoa);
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
  const nhanVien = luaChonNhanVien(d.rows, (r) => [r.nhan_vien, r.ten_nhan_vien]);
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
      <XuatVaIn man="nhap-lieu-thang" trang={() => bangThang(d.ky, rows)} />
      <p className="chi-in">
        Nhập liệu tháng {tenKy(d.ky)} · {rows.length}/{d.rows.length} khách
      </p>
      <The>
        {coKhoa ? (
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
            ...(coKhoa
              ? [
                  {
                    ten: 'Chọn',
                    o: (r: Dong) =>
                      !r.duoc_khoa ? null : (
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
            { ten: 'Phụ trách', o: (r) => r.ten_nhan_vien ?? '—' },
            {
              ten: 'Trạng thái',
              o: (r) => (
                <>
                  <Nhan mau={O_THANG[r.o.st].mau}>{O_THANG[r.o.st].nhan}</Nhan>
                  {r.o.tre ? ' gửi trễ' : ''}
                  {r.o.so_lan_tra_lai && r.o.st !== 'ret' ? ' đã bị trả lại' : ''}
                  {r.o.cho_khoa_qua ? <Nhan mau="canh">Chờ khóa lâu</Nhan> : null}
                </>
              ),
            },
            { ten: 'Hạn', o: (r) => ngay(r.o.han) },
            {
              ten: 'Chứng từ',
              o: (r) =>
                r.chung_tu.tong ? (
                  <>
                    {r.chung_tu.da_nhan}/{r.chung_tu.tong}
                    {r.chung_tu.thieu.length ? (
                      <div className="mo">Thiếu: {r.chung_tu.thieu.join(', ')}</div>
                    ) : null}
                  </>
                ) : (
                  '—'
                ),
            },
            {
              ten: 'HĐ vào/ra',
              o: (r) => (r.hoa_don ? `${r.hoa_don.dau_vao}/${r.hoa_don.dau_ra}` : '—'),
            },
            { ten: 'Tiến độ', o: (r) => demCo(r.tien_do) },
            { ten: 'Đối chiếu TK', o: (r) => demCo(r.doi_chieu) },
            {
              ten: 'Khóa / mở',
              o: (r) => {
                if (r.khoa) {
                  return `${r.khoa.ten_nguoi_khoa ?? ''} khóa ${ngay(r.khoa.ngay)}`;
                }
                return r.ly_do_mo ? `Đã mở khóa: ${r.ly_do_mo}` : '—';
              },
            },
            {
              ten: 'Thao tác',
              o: (r) => (
                <div className="nhom-nut">
                  {r.o.viec_id ? (
                    <button type="button" className="nut-viec" onClick={() => setViec(r.o.viec_id)}>
                      Mở {r.o.ma_viec}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      setLichSu({ khachId: r.khach_hang_id, ten: tenKhach(r), ky: d.ky })
                    }
                  >
                    Lịch sử
                  </button>
                  {r.duoc_mo ? (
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
      <HopLichSu o={lichSu} dong={() => setLichSu(null)} />
    </>
  );
}

export function TabThang() {
  const { ky, dat } = useThamSo();
  const q = useQuery({
    queryKey: ['accounting-entry', 'monthly', ky],
    queryFn: () =>
      lay(api.GET('/v1/accounting-entry/monthly', { params: { query: { ky: ky || undefined } } })),
  });
  return (
    <>
      <div className="loc">
        <ChonThang ky={ky || (q.data?.ky ?? '')} doi={(v) => dat({ ky: v })} />
      </div>
      <Tai q={q}>{(d) => <BangThang key={d.ky} d={d} />}</Tai>
    </>
  );
}
