'use client';

/** Nhật ký thay đổi (`/v1/audit-log`, chỉ Admin, chỉ đọc): ai đổi gì, lúc nào, trước và sau. */
import { useState } from 'react';
import {
  Bang,
  LocNhanh,
  LoiHop,
  NutHop,
  O,
  TaiThem,
  The,
  ThanhLoc,
  TieuDe,
} from '../../components/ui';
import { api, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useDanhSach, useMe, useTre } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';
import { khacBiet, LOC_NHAT_KY, mocNgay } from './quy-tac';

type Dong = S['AuditLogEntry'];

function ChiTiet({
  r,
}: {
  r: Pick<
    Dong,
    'actor_name' | 'at' | 'action' | 'entity' | 'entity_id' | 'ip' | 'before' | 'after'
  >;
}) {
  const ds = khacBiet(r.before, r.after);
  return (
    <div className="luoi-o">
      <p className="mo">
        {r.actor_name} · {thoiDiem(r.at)} · {r.action}
        {r.ip ? ` · IP ${r.ip}` : ''}
      </p>
      <p className="mo">Đối tượng: {[r.entity, r.entity_id].filter(Boolean).join(' · ') || '—'}</p>
      {ds.length ? (
        <Bang
          moTa="Trường thay đổi"
          rows={ds.map((d) => ({ id: d.truong, ...d }))}
          cot={[
            { ten: 'Trường', o: (d) => d.truong },
            { ten: 'Trước', o: (d) => <code>{d.truoc}</code> },
            { ten: 'Sau', o: (d) => <code>{d.sau}</code> },
          ]}
        />
      ) : (
        <p className="mo">Không có chi tiết trước và sau cho dòng này.</p>
      )}
    </div>
  );
}

function NoiDung() {
  const [loai, setLoai] = useState('');
  const [entity, setEntity] = useState('');
  const [entityId, setEntityId] = useState('');
  const [actor, setActor] = useState('');
  const [tu, setTu] = useState('');
  const [den, setDen] = useState('');
  const e = useTre(entity.trim());
  const eid = useTre(entityId.trim());
  const a = useTre(actor.trim());
  const ds = useDanhSach(['audit-log', loai, e, eid, a, tu, den], (cursor) =>
    lay(
      api.GET('/v1/audit-log', {
        params: {
          query: {
            action: loai || undefined,
            entity: e || undefined,
            entity_id: eid || undefined,
            actor: a || undefined,
            tu: mocNgay(tu, false),
            den: mocNgay(den, true),
            cursor,
          },
        },
      }),
    ),
  );
  return (
    <>
      <LocNhanh
        ten="Loại thay đổi"
        luaChon={LOC_NHAT_KY.map((l) => ({ ma: l.ma, nhan: l.nhan }))}
        value={loai}
        doi={setLoai}
      />
      <ThanhLoc
        dang={[entity, entityId, actor, tu, den].filter(Boolean).length}
        tim={
          <O
            ten="Người làm (tên đầy đủ)"
            type="search"
            value={actor}
            onChange={(x) => setActor(x.target.value)}
          />
        }
      >
        <O ten="Bảng dữ liệu" value={entity} onChange={(x) => setEntity(x.target.value)} />
        <O ten="Mã bản ghi" value={entityId} onChange={(x) => setEntityId(x.target.value)} />
        <O ten="Từ ngày" type="date" value={tu} onChange={(x) => setTu(x.target.value)} />
        <O ten="Đến ngày" type="date" value={den} onChange={(x) => setDen(x.target.value)} />
      </ThanhLoc>
      <The>
        <LoiHop loi={ds.error} />
        {ds.isPending ? (
          <p role="status">Đang tải…</p>
        ) : (
          <Bang
            moTa="Nhật ký thay đổi"
            rows={ds.rows.map((r) => ({ ...r, id: String(r.id) }))}
            rong="Không có dòng nhật ký nào khớp."
            cot={[
              { ten: 'Lúc', o: (r) => thoiDiem(r.at) },
              { ten: 'Người làm', o: (r) => r.actor_name },
              { ten: 'Hành động', o: (r) => r.action },
              {
                ten: 'Đối tượng',
                o: (r) => [r.entity, r.entity_id].filter(Boolean).join(' · ') || '—',
              },
              {
                ten: 'Chi tiết',
                o: (r) => (
                  <NutHop nut="Xem" ten={`Chi tiết nhật ký ${r.id}`}>
                    {() => <ChiTiet r={r} />}
                  </NutHop>
                ),
              },
            ]}
          />
        )}
        <TaiThem q={ds} />
      </The>
    </>
  );
}

export function TrangNhatKy() {
  const laAdmin = useMe().vai_tro.code === 'AD';
  return (
    <>
      <TieuDe
        ten="Nhật ký"
        phu="Ai đổi gì, lúc nào. Chỉ Admin xem; chỉ đọc, không sửa hay xóa được."
      />
      <TabCaiDat />
      {laAdmin ? <NoiDung /> : <KhongCoQuyen viec="xem nhật ký" />}
    </>
  );
}
