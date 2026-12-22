'use client';

/** Thẻ "Email khách" trong chi tiết công việc (`CV_SUA`, việc có khách). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { HopThoai, LoiHop, O, OVan, Tai, The, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useGhi } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { banNhap, bodyGui, ketQuaGui, lyDoKhoaGui, type SuaNhap } from './quy-tac';

function LichSu({ ds }: { ds: S['TaskEmailLog'][] }) {
  if (!ds.length) return <p className="mo">Chưa gửi lần nào.</p>;
  return (
    <>
      <h3>Lịch sử gửi</h3>
      <ul className="ds">
        {ds.map((l) => (
          <li key={l.id}>
            <div>
              <b>{l.tieu_de ?? '(không tiêu đề)'}</b>
              <div className="mo">
                {[
                  thoiDiem(l.luc),
                  l.lan_gui ? `lần ${l.lan_gui}` : '',
                  l.kieu,
                  l.nguoi_gui ?? 'Hệ thống',
                  l.gui_toi,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <div>{l.ket_qua}</div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Soan({ id, tt }: { id: string; tt: S['TaskEmailStatus'] }) {
  const [sua, setSua] = useState<SuaNhap>({});
  const [hoi, setHoi] = useState(false);
  const v = banNhap(tt, sua);
  const gui = useGhi(
    (body: S['TaskEmailSend'], khoa) =>
      lay(
        api.POST('/v1/tasks/{id}/customer-email:send', {
          params: { path: { id }, header: { 'Idempotency-Key': khoa } },
          body,
        }),
      ),
    (kq) => {
      setHoi(false);
      // Hàng rào chặn thì giữ nguyên phần đã soạn.
      if (kq.ok) setSua({});
    },
  );
  const khoa = lyDoKhoaGui(tt, v.noi_dung);
  const kq = gui.data ? ketQuaGui(gui.data) : null;
  const dat = (k: keyof SuaNhap) => (e: { target: { value: string } }) => {
    setSua((x) => ({ ...x, [k]: e.target.value }));
    gui.reset();
  };
  const goi = (xac_nhan: boolean) =>
    gui.mutate(bodyGui(v, xac_nhan), {
      // Người khác vừa gửi trước: hỏi xác nhận như khi đã biết từ đầu.
      onError: (loi) => setHoi(loi.code === 'can_xac_nhan'),
    });
  return (
    <>
      <p className="mo">
        Đã gửi {tt.da_gui}/{tt.toi_da} lần trong tháng
        {tt.han_muc_con_lai === null ? '' : ` · hạn mức hôm nay còn ${tt.han_muc_con_lai}`}.
        {tt.co_mau ? '' : ' Mẫu việc chưa có nội dung email, đang dùng khung mặc định.'}
      </p>
      {tt.canh_bao ? <p className="bao canh">{tt.canh_bao}</p> : null}
      <form
        className="luoi-o"
        onSubmit={(e) => {
          e.preventDefault();
          if (khoa) return;
          if (tt.da_gui > 0) {
            gui.reset();
            setHoi(true);
          } else goi(false);
        }}
      >
        <O
          ten="Gửi tới"
          goiY="Nhiều địa chỉ cách nhau bằng dấu phẩy, tối đa 10. Để trống thì dùng địa chỉ của khách."
          maxLength={500}
          value={v.den}
          onChange={dat('den')}
        />
        <O
          ten="Tiêu đề email"
          required
          maxLength={250}
          value={v.tieu_de}
          onChange={dat('tieu_de')}
        />
        <OVan
          ten="Nội dung email"
          required
          rows={10}
          maxLength={8000}
          value={v.noi_dung}
          onChange={dat('noi_dung')}
        />
        <div className="rong">
          {khoa ? (
            <p className="bao canh" id={`khoa-${id}`}>
              {khoa}
            </p>
          ) : null}
          {hoi ? null : <LoiHop loi={gui.error} />}
          {kq ? (
            kq.tot ? (
              <ThongBaoTot>{kq.cau}</ThongBaoTot>
            ) : (
              <LoiHop loi={new Error(kq.cau)} />
            )
          ) : null}
          <div className="nhom-nut">
            <button
              type="submit"
              className="chinh"
              disabled={gui.isPending || !!khoa}
              aria-describedby={khoa ? `khoa-${id}` : undefined}
            >
              {gui.isPending ? 'Đang gửi…' : 'Gửi email'}
            </button>
            {Object.keys(sua).length ? (
              <button
                type="button"
                onClick={() => {
                  setSua({});
                  gui.reset();
                }}
              >
                Lấy lại bản nháp
              </button>
            ) : null}
          </div>
        </div>
      </form>
      <HopThoai ten="Gửi lại email cho khách" mo={hoi} dong={() => setHoi(false)}>
        <p className={tt.gan_day || tt.vuot ? 'bao loi' : undefined}>
          {tt.canh_bao || 'Tháng này đã gửi thư cho khách về việc này.'}
        </p>
        <LoiHop loi={gui.error?.code === 'can_xac_nhan' ? null : gui.error} />
        <div className="nhom-nut">
          <button
            type="button"
            className="chinh"
            disabled={gui.isPending || !!khoa}
            onClick={() => goi(true)}
          >
            {gui.isPending ? 'Đang gửi…' : `Gửi lần ${tt.lan_tiep}`}
          </button>
          <button type="button" onClick={() => setHoi(false)}>
            Không gửi
          </button>
        </div>
      </HopThoai>
    </>
  );
}

export function EmailKhach({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['task-emails', 'viec', id],
    queryFn: () => lay(api.GET('/v1/tasks/{id}/customer-email', { params: { path: { id } } })),
  });
  return (
    <The ten="Email khách">
      <Tai q={q}>
        {(tt) => (
          <>
            <Soan id={id} tt={tt} />
            <LichSu ds={tt.lich_su} />
          </>
        )}
      </Tai>
    </The>
  );
}
