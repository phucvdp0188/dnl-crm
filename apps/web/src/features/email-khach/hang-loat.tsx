'use client';

/** Gửi email hàng loạt theo một mẫu việc (`CV_SUA`): nội dung lấy từ mẫu, tối đa 50 việc mỗi lần. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Bang, Form, HopThoai, OChon, Tai, The, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { ngay, nhan, thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { OTick } from '../viec-dinh-ky/chung';
import { mauCoEmail, TOI_DA_HANG_LOAT } from './quy-tac';

type Dong = S['TaskEmailBulkRow'];

function FormGui({ viec, xong, dong }: { viec: Dong[]; xong: () => void; dong: () => void }) {
  // Giữ danh sách lúc mở: danh sách tải lại sau khi gửi không làm mất tên trong kết quả.
  const [ds] = useState(viec);
  const [guiLai, setGuiLai] = useState(false);
  const daGui = ds.filter((v) => v.da_gui > 0).length;
  const gui = useGhi(
    (body: S['TaskEmailBulkSend'], khoa) =>
      lay(
        api.POST('/v1/task-emails:bulk-send', {
          params: { header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    xong,
  );
  const ten = new Map(ds.map((v) => [v.cong_viec_id, `${v.code} · ${v.ten_khach}`]));
  if (gui.data) {
    const kq = gui.data;
    const bang = (tieuDe: string, rows: S['TaskEmailSkip'][]) =>
      rows.length ? (
        <>
          <h3>{tieuDe}</h3>
          <Bang
            moTa={tieuDe}
            rows={rows.map((r) => ({ ...r, id: r.cong_viec_id }))}
            cot={[
              { ten: 'Công việc', o: (r) => ten.get(r.id) ?? r.id },
              { ten: 'Lý do', o: (r) => r.ly_do },
            ]}
          />
        </>
      ) : null;
    return (
      <div>
        <p role="status">
          Đã xếp <strong>{kq.da_xep}</strong> thư vào hàng đợi, bỏ qua {kq.bo_qua.length}, lỗi{' '}
          {kq.loi.length}.
        </p>
        {bang('Bỏ qua', kq.bo_qua)}
        {bang('Lỗi', kq.loi)}
        <div className="nhom-nut">
          <button type="button" className="chinh" onClick={dong}>
            Xong
          </button>
        </div>
      </div>
    );
  }
  return (
    <Form
      nut={`Gửi cho ${ds.length} việc`}
      dangGui={gui.isPending}
      voHieu={ds.length === 0 || ds.length > TOI_DA_HANG_LOAT}
      loi={gui.error}
      onGui={() =>
        gui.mutate({
          ids: ds.map((v) => v.cong_viec_id),
          xac_nhan: guiLai && daGui > 0,
        })
      }
    >
      <p className="rong">
        Thư gửi theo nội dung của mẫu việc tới địa chỉ của khách, không sửa được ở bước này.
      </p>
      {daGui ? (
        <div className="rong">
          <OTick
            ten={`Gửi lại cả ${daGui} việc đã gửi trong tháng`}
            chon={guiLai}
            doi={setGuiLai}
          />
          {guiLai ? null : <p className="mo">Không tick thì {daGui} việc đó được bỏ qua.</p>}
        </div>
      ) : null}
    </Form>
  );
}

function DanhSach({ d }: { d: S['TaskEmailBulkList'] }) {
  const [chon, setChon] = useState<Set<string>>(new Set());
  const [mo, setMo] = useState(false);
  const chonViec = d.rows.filter((r) => chon.has(r.cong_viec_id));
  const doi = (id: string) =>
    setChon((x) => {
      const y = new Set(x);
      if (!y.delete(id) && y.size < TOI_DA_HANG_LOAT) y.add(id);
      return y;
    });
  return (
    <The>
      <p className="mo">
        {d.rows.length} việc còn mở · tối đa {d.toi_da} lần mỗi tháng
        {d.han_muc_con_lai === null ? '' : ` · hạn mức hôm nay còn ${d.han_muc_con_lai}`}.
      </p>
      {d.bat_gui ? null : <p className="bao canh">Hệ thống chưa bật gửi email.</p>}
      {d.mau.co_noi_dung ? null : <p className="bao canh">Mẫu việc chưa có nội dung email.</p>}
      {d.rows.length ? (
        <div className="nhom-nut">
          <button
            type="button"
            onClick={() =>
              setChon(new Set(d.rows.slice(0, TOI_DA_HANG_LOAT).map((r) => r.cong_viec_id)))
            }
          >
            Chọn các dòng đang hiện
          </button>
          {chonViec.length ? (
            <>
              <button type="button" onClick={() => setChon(new Set())}>
                Bỏ chọn
              </button>
              <button
                type="button"
                className="chinh"
                disabled={!d.bat_gui || !d.mau.co_noi_dung}
                onClick={() => setMo(true)}
              >
                Gửi email ({chonViec.length})
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      <Bang
        moTa="Việc gửi được email"
        rong="Không có việc nào còn mở của mẫu này."
        rows={d.rows.map((r) => ({ ...r, id: r.cong_viec_id }))}
        cot={[
          {
            ten: 'Chọn',
            o: (r) => (
              <input
                type="checkbox"
                aria-label={`Chọn ${r.code}`}
                checked={chon.has(r.id)}
                onChange={() => doi(r.id)}
              />
            ),
          },
          { ten: 'Công việc', o: (r) => <Link href={`/tasks/${r.id}`}>{r.code}</Link> },
          {
            ten: 'Khách',
            o: (r) => <Link href={`/customers/${r.khach_hang_id}`}>{r.ten_khach}</Link>,
          },
          {
            ten: 'Email',
            o: (r) => (
              <span style={{ overflowWrap: 'anywhere' }}>{r.email || 'Chưa có email'}</span>
            ),
          },
          { ten: 'Hạn', o: (r) => ngay(r.han_xu_ly) },
          { ten: 'Trạng thái', o: (r) => (r.trang_thai ? nhan('TT_CV', r.trang_thai) : '—') },
          { ten: 'Người thực hiện', o: (r) => r.nguoi_thuc_hien ?? '—' },
          {
            ten: 'Đã gửi trong tháng',
            o: (r) => (r.da_gui ? `${r.da_gui} lần · ${thoiDiem(r.lan_cuoi)}` : '—'),
          },
        ]}
      />
      <HopThoai ten="Gửi email hàng loạt" mo={mo} dong={() => setMo(false)}>
        <FormGui viec={chonViec} xong={() => setChon(new Set())} dong={() => setMo(false)} />
      </HopThoai>
    </The>
  );
}

function NoiDung() {
  const [mau, setMau] = useState('');
  const [ky, setKy] = useState('');
  const dsMau = useQuery({
    queryKey: ['task-templates'],
    queryFn: () => lay(api.GET('/v1/task-templates')),
  });
  const q = useQuery({
    queryKey: ['task-emails', 'hang-loat', mau, ky],
    queryFn: () =>
      lay(
        api.GET('/v1/task-emails', {
          params: { query: { mau_id: mau, ky: ky || undefined } },
        }),
      ),
    enabled: !!mau,
  });
  return (
    <Tai q={dsMau}>
      {(m) => {
        const chonDuoc = mauCoEmail(m.rows);
        if (!chonDuoc.length) {
          return (
            <p>
              Chưa có mẫu việc nào bật gửi email. Người có quyền cài đặt thêm nội dung ở{' '}
              <Link href="/task-templates">Mẫu việc</Link>.
            </p>
          );
        }
        return (
          <>
            <div className="luoi-o">
              <OChon
                ten="Mẫu việc"
                trong="— Chọn —"
                luaChon={chonDuoc.map((x) => ({ ma: x.id, nhan: `${x.code} · ${x.ten_viec}` }))}
                value={mau}
                onChange={(e) => {
                  setMau(e.target.value);
                  setKy('');
                }}
              />
              {mau && q.data?.cac_ky.length ? (
                <OChon
                  ten="Kỳ"
                  luaChon={q.data.cac_ky.map((k) => ({ ma: k, nhan: k }))}
                  value={q.data.ky}
                  onChange={(e) => setKy(e.target.value)}
                />
              ) : null}
            </div>
            {/* Đổi mẫu hay kỳ thì bỏ chọn: không gửi cho dòng đang khuất khỏi màn hình. */}
            {mau ? <Tai q={q}>{(d) => <DanhSach key={`${mau}:${d.ky}`} d={d} />}</Tai> : null}
          </>
        );
      }}
    </Tai>
  );
}

export function GuiHangLoat() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe
        ten="Gửi email hàng loạt"
        phu="Theo một mẫu việc, tối đa 50 việc mỗi lần."
        ve={{ href: '/tasks', nhan: 'Danh sách công việc' }}
      />
      {coQuyen('CV_SUA') ? <NoiDung /> : <p className="mo">Bạn không có quyền xem trang này.</p>}
    </>
  );
}
