'use client';

/** Tab Trao đổi của hồ sơ khách (`TD_GUI`, trong phạm vi): xem tin và trả lời qua Zalo hoặc email. */
import { useState } from 'react';
import { LoiHop, Nhan, OVan, Tai, TaiThem, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useGhi, useMe, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import {
  gui_duoc,
  KENH_TRAO_DOI,
  NOI_DUNG_DA_XOA,
  TOI_DA_TIN,
  tomTatKetQua,
  TRANG_THAI_GUI,
} from './quy-tac';

type Tin = S['Conversation'];

export function useXemTraoDoi() {
  const me = useMe();
  return useQuyen()('TD_GUI') && me.actor_type === 'staff';
}

function TraLoi({ khachId }: { khachId: string }) {
  const [noiDung, setNoiDung] = useState('');
  const [kq, setKq] = useState<string | null>(null);
  const gui = useGhi(
    (v: string, khoa) =>
      lay(
        api.POST('/v1/customers/{id}/conversations', {
          params: { path: { id: khachId }, header: { 'Idempotency-Key': khoa } },
          body: { noi_dung: v.trim() },
        }),
      ),
    (r) => {
      setNoiDung('');
      setKq(tomTatKetQua(r));
    },
  );
  return (
    <form
      className="luoi-o"
      onSubmit={(e) => {
        e.preventDefault();
        if (gui_duoc(noiDung)) gui.mutate(noiDung);
      }}
    >
      <OVan
        ten="Trả lời khách"
        value={noiDung}
        maxLength={TOI_DA_TIN}
        goiY={`Gửi qua Zalo khi cửa sổ tư vấn còn mở, nếu không thì qua email. Còn ${TOI_DA_TIN - noiDung.length} ký tự.`}
        onChange={(e) => {
          setNoiDung(e.target.value);
          setKq(null);
        }}
      />
      <div className="rong">
        <LoiHop loi={gui.error} />
        {kq ? <ThongBaoTot>{kq}</ThongBaoTot> : null}
        <div className="nhom-nut">
          <button type="submit" className="chinh" disabled={gui.isPending || !gui_duoc(noiDung)}>
            {gui.isPending ? 'Đang gửi…' : 'Gửi'}
          </button>
        </div>
      </div>
    </form>
  );
}

function Dong({ t }: { t: Tin }) {
  const tt = t.gui ? TRANG_THAI_GUI[t.gui.trang_thai] : null;
  const cua_khach = t.ben_gui === 'khach';
  return (
    <li
      className="the"
      style={{
        marginLeft: cua_khach ? 0 : 'auto',
        marginRight: cua_khach ? 'auto' : 0,
        maxWidth: '36rem',
        width: '100%',
      }}
    >
      <p className="mo">
        {cua_khach ? 'Khách' : 'Nhân viên'} · {KENH_TRAO_DOI[t.kenh]} · {thoiDiem(t.luc)} · {t.code}
      </p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {t.noi_dung ?? <em>{NOI_DUNG_DA_XOA}</em>}
      </p>
      {tt ? <Nhan mau={tt.mau}>{tt.nhan}</Nhan> : null}
    </li>
  );
}

export function TraoDoiKhach({ khachId }: { khachId: string }) {
  const q = useDanhSach<Tin>(['customers', khachId, 'conversations'], (cursor) =>
    lay(
      api.GET('/v1/customers/{id}/conversations', {
        params: { path: { id: khachId }, query: { cursor } },
      }),
    ),
  );
  return (
    <>
      <TraLoi khachId={khachId} />
      <Tai q={q}>
        {() =>
          q.rows.length ? (
            <>
              <ul style={{ display: 'grid', gap: '0.75rem', padding: 0, listStyle: 'none' }}>
                {q.rows.map((t) => (
                  <Dong key={t.id} t={t} />
                ))}
              </ul>
              <TaiThem q={q} />
            </>
          ) : (
            <p className="mo">Chưa có trao đổi nào với khách này.</p>
          )
        }
      </Tai>
    </>
  );
}
