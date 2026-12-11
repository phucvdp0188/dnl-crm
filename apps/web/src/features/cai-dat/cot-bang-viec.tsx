'use client';

/**
 * Nhóm điểm và cột của Bảng việc. Mỗi lần lưu là một bản có hiệu lực từ tháng đã chọn; `PUT` gửi toàn bộ
 * cấu hình, `If-Match` là phiên bản đang áp dụng cho đúng tháng đó.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Bang, Form, Nhan, O, OChon, Tai, The, TieuDe } from '../../components/ui';
import { api, khop, lay } from '../../lib/api';
import { thoiDiem } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { ChonThang, KhongCoQuyen, kyNay } from '../bang-viec/chung';
import { tenKy } from '../bang-viec/quy-tac';
import { ChonNhieu, OTick } from '../viec-dinh-ky/chung';
import { TabCaiDat } from './chung';
import {
  banKeTiep,
  bodyCauHinh,
  docPhanTram,
  laNhomGoc,
  maMoi,
  tongTrongSo,
  type CauHinh,
} from './quy-tac';

type Nhom = S['WorkBoardGroup'];
type Cot = S['WorkBoardColumn'];

function FormCauHinh({ d, tuKy }: { d: S['WorkBoardConfig']; tuKy: string }) {
  const [v, setV] = useState<CauHinh>(() => ({ w_cl: d.w_cl, nhom: d.nhom, cot: d.cot }));
  const [daLuu, setDaLuu] = useState(false);
  const [version, setVersion] = useState(d.version);
  const m = useGhi(
    (body: S['WorkBoardConfigInput']) =>
      lay(
        api.PUT('/v1/work-board/config/{tu_ky}', {
          params: { path: { tu_ky: tuKy }, header: { 'If-Match': khop(version) } },
          body,
        }),
      ),
    (kq) => {
      const moi = kq as S['WorkBoardConfig'];
      setV({ w_cl: moi.w_cl, nhom: moi.nhom, cot: moi.cot });
      setVersion(moi.version);
      setDaLuu(true);
    },
  );
  const sua = (f: (x: CauHinh) => CauHinh) => {
    setDaLuu(false);
    setV(f);
  };
  const suaNhom = (id: string, moi: Partial<Nhom>) =>
    sua((x) => ({ ...x, nhom: x.nhom.map((g) => (g.id === id ? { ...g, ...moi } : g)) }));
  const suaCot = (id: string, moi: Partial<Cot>) =>
    sua((x) => ({ ...x, cot: x.cot.map((c) => (c.id === id ? { ...c, ...moi } : c)) }));
  const tong = tongTrongSo(v);
  const xungDot = m.error?.code === 'version_conflict';
  const tenMau = d.mau.map((x) => ({
    ma: x.ma,
    nhan: `${x.ma} · ${x.ten_viec}${x.kich_hoat ? '' : ' (đã tắt)'}`,
  }));
  return (
    <Form
      nut={`Lưu cấu hình từ tháng ${tenKy(tuKy)}`}
      dangGui={m.isPending}
      loi={m.error}
      phu={
        <>
          {xungDot ? (
            <div role="note">
              <p className="mo">
                Đã có người lưu cấu hình trước bạn. Lấy bản mới thì phần bạn đang sửa bị bỏ.
              </p>
              <button
                type="button"
                disabled={d.version === version}
                onClick={() => {
                  setV({ w_cl: d.w_cl, nhom: d.nhom, cot: d.cot });
                  setVersion(d.version);
                  m.reset();
                }}
              >
                Dùng bản mới nhất
              </button>
            </div>
          ) : null}
          {daLuu ? (
            <span role="status" className="bao tot">
              Đã lưu cấu hình.
            </span>
          ) : null}
        </>
      }
      onGui={() => m.mutate(bodyCauHinh(v))}
    >
      <fieldset className="rong">
        <legend>Nhóm điểm</legend>
        <p>
          <Nhan mau={tong === 100 ? 'tot' : 'xau'}>Tổng trọng số {tong}%</Nhan>{' '}
          <span className="mo">Nhóm đang bật cộng Chất lượng phải đúng 100%.</span>
        </p>
        <div className="luoi-o">
          <O
            ten="Trọng số Chất lượng (%)"
            inputMode="numeric"
            value={String(v.w_cl)}
            onChange={(e) => sua((x) => ({ ...x, w_cl: docPhanTram(e.target.value) }))}
          />
        </div>
        {v.nhom.map((g) => (
          <fieldset key={g.id} className="dong-cau-hinh" aria-label={`Nhóm ${g.ten || g.id}`}>
            <O
              ten="Tên nhóm"
              required
              maxLength={60}
              value={g.ten}
              onChange={(e) => suaNhom(g.id, { ten: e.target.value })}
            />
            <O
              ten="Trọng số (%)"
              inputMode="numeric"
              value={String(g.w)}
              onChange={(e) => suaNhom(g.id, { w: docPhanTram(e.target.value) })}
            />
            <OTick ten="Bật" chon={g.bat} doi={(bat) => suaNhom(g.id, { bat })} />
            {laNhomGoc(g.id) ? (
              <span className="mo">Nhóm gốc</span>
            ) : (
              <button
                type="button"
                className="nguy-hiem"
                disabled={v.cot.some((c) => c.nhom === g.id)}
                title={v.cot.some((c) => c.nhom === g.id) ? 'Còn cột thuộc nhóm này' : undefined}
                onClick={() => sua((x) => ({ ...x, nhom: x.nhom.filter((y) => y.id !== g.id) }))}
              >
                Xóa nhóm
              </button>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          onClick={() =>
            sua((x) => ({
              ...x,
              nhom: [
                ...x.nhom,
                {
                  id: maMoi(
                    'n',
                    x.nhom.map((g) => g.id),
                  ),
                  ten: '',
                  w: 0,
                  bat: true,
                },
              ],
            }))
          }
        >
          Thêm nhóm
        </button>
      </fieldset>
      <fieldset className="rong">
        <legend>Cột</legend>
        {v.cot.map((c) => (
          <fieldset key={c.id} className="dong-cau-hinh" aria-label={`Cột ${c.ten || c.id}`}>
            <O
              ten="Tên cột"
              required
              maxLength={150}
              value={c.ten}
              onChange={(e) => suaCot(c.id, { ten: e.target.value })}
            />
            <OChon
              ten="Thuộc nhóm"
              luaChon={v.nhom.map((g) => ({ ma: g.id, nhan: g.ten || g.id }))}
              value={c.nhom}
              onChange={(e) => suaCot(c.id, { nhom: e.target.value })}
            />
            <OTick ten="Bật" chon={c.bat} doi={(bat) => suaCot(c.id, { bat })} />
            <OTick ten="Tính điểm" chon={c.kpi} doi={(kpi) => suaCot(c.id, { kpi })} />
            {c.loai === 'mau' ? (
              <>
                <OTick ten="Phải duyệt" chon={c.duyet} doi={(duyet) => suaCot(c.id, { duyet })} />
                <button
                  type="button"
                  className="nguy-hiem"
                  onClick={() => sua((x) => ({ ...x, cot: x.cot.filter((y) => y.id !== c.id) }))}
                >
                  Xóa cột
                </button>
                <ChonNhieu
                  ten={`Mẫu việc của cột ${c.ten || 'mới'}`}
                  luaChon={tenMau}
                  chon={c.mau}
                  doi={(mau) => suaCot(c.id, { mau })}
                />
              </>
            ) : (
              <span className="mo">Cột gốc</span>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          onClick={() =>
            sua((x) => ({
              ...x,
              cot: [
                ...x.cot,
                {
                  id: maMoi(
                    'c',
                    x.cot.map((c) => c.id),
                  ),
                  ten: '',
                  nhom: x.nhom[0]!.id,
                  loai: 'mau',
                  bat: true,
                  kpi: true,
                  duyet: false,
                  mau: [],
                },
              ],
            }))
          }
        >
          Thêm cột
        </button>
      </fieldset>
    </Form>
  );
}

function NoiDung() {
  const [chon, setChon] = useState('');
  const tuKy = chon || kyNay();
  const q = useQuery({
    queryKey: ['work-board-config', tuKy],
    queryFn: () => lay(api.GET('/v1/work-board/config', { params: { query: { ky: tuKy } } })),
  });
  return (
    <>
      <div className="loc">
        <ChonThang ky={tuKy} doi={setChon} />
      </div>
      <Tai q={q}>
        {(d) => {
          if (tuKy < d.sua_tu_ky) {
            return (
              <p role="alert" className="bao loi">
                Chỉ đổi cấu hình từ tháng {tenKy(d.sua_tu_ky)} trở đi để điểm tháng đã qua không
                đổi.
              </p>
            );
          }
          const keTiep = banKeTiep(d.cac_ban, tuKy);
          return (
            <>
              <The ten={`Áp dụng từ tháng ${tenKy(tuKy)}`}>
                <p role="note">
                  Bản lưu áp dụng từ tháng {tenKy(tuKy)}{' '}
                  {keTiep
                    ? `đến trước bản kế tiếp (tháng ${tenKy(keTiep)}).`
                    : 'cho tới khi có bản mới hơn.'}{' '}
                  {d.tu_ky
                    ? `Đang hiện bản lưu từ tháng ${tenKy(d.tu_ky)}.`
                    : 'Đang hiện cấu hình mặc định, chưa ai lưu.'}
                </p>
                <FormCauHinh key={tuKy} d={d} tuKy={tuKy} />
              </The>
              <The ten="Các bản đã lưu">
                <Bang
                  moTa="Các bản cấu hình đã lưu"
                  rows={d.cac_ban.map((b) => ({ ...b, id: b.tu_ky }))}
                  rong="Chưa lưu bản nào."
                  cot={[
                    { ten: 'Từ tháng', o: (b) => tenKy(b.tu_ky) },
                    { ten: 'Người lưu', o: (b) => b.ten_nguoi_tao ?? '—' },
                    { ten: 'Lúc', o: (b) => thoiDiem(b.tao_luc) },
                  ]}
                />
              </The>
            </>
          );
        }}
      </Tai>
    </>
  );
}

export function TrangCotBangViec() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Cột Bảng việc" phu="Nhóm điểm, trọng số và cột của ma trận tháng." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <KhongCoQuyen viec="cấu hình Bảng việc" />}
    </>
  );
}
