'use client';

/** Ô tải file, danh sách file/link và danh sách phiên bản của một bản ghi (ADR-003). */
import { DUOI_TEP } from '@dnl/domain';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { api, lay } from '../lib/api';
import { thoiDiem } from '../lib/dinh-dang';
import { useQuyen } from '../lib/hooks';
import {
  coTep,
  gopTep,
  idTep,
  laTep,
  moTep,
  QUYEN_TAI,
  tachTep,
  taiTep,
  type LoaiTep,
} from '../lib/tai-len';
import { LoiHop, Nhan, NutHop, O, OVan, Tai, useGiuForm } from './ui';

// Kèm loại MIME của ảnh để điện thoại cho chọn chụp bằng camera.
export const NHAN_FILE = [
  ...Object.keys(DUOI_TEP).map((d) => `.${d}`),
  'image/jpeg',
  'image/png',
].join();

const khoaDs = (loai: LoaiTep, id: string) => ['files', loai, id];

function useDsTep(loai: LoaiTep, id: string | undefined, bat: boolean) {
  return useQuery({
    queryKey: khoaDs(loai, id ?? ''),
    queryFn: () => lay(api.GET('/v1/files', { params: { query: { loai, doi_tuong_id: id! } } })),
    enabled: bat && !!id,
  });
}

/** Tên file bấm được; mỗi lần bấm xin một URL mới (kiểm quyền lại ở máy chủ). */
export function NutTep({ id, ten }: { id: string; ten: string }) {
  const [loi, setLoi] = useState<Error | null>(null);
  return (
    <>
      <button
        type="button"
        className="lien-ket"
        onClick={() => {
          setLoi(null);
          moTep(id).catch(setLoi);
        }}
      >
        {ten}
      </button>
      <LoiHop loi={loi} />
    </>
  );
}

const TEN_CHUA_RO = 'File đã tải lên';

/**
 * Giá trị trường link của một bản ghi: `tep:` thành tên file, link http(s) cũ giữ nguyên là link, chữ
 * khác (dữ liệu cũ, kể cả `javascript:`) chỉ là chữ.
 */
export function DsTep({
  loai,
  doiTuongId,
  ds,
  tenLink,
}: {
  loai: LoaiTep;
  doiTuongId: string;
  ds: readonly string[];
  tenLink?: (thuTu: number) => string;
}) {
  const q = useDsTep(loai, doiTuongId, ds.some(laTep));
  if (!ds.length) return <>—</>;
  const ten = new Map(q.data?.rows.map((f) => [f.id, f.ten_file]));
  return (
    <ul className="ds-tep">
      {ds.map((l, i) => (
        <li key={`${i}-${l}`}>
          {laTep(l) ? (
            <NutTep id={idTep(l)} ten={ten.get(idTep(l)) ?? TEN_CHUA_RO} />
          ) : /^https?:\/\//i.test(l) ? (
            <a href={l} target="_blank" rel="noopener noreferrer">
              {tenLink?.(i) ?? l}
            </a>
          ) : (
            l
          )}
        </li>
      ))}
    </ul>
  );
}

/** Mọi bản đã tải của bản ghi, kể cả bản đã bỏ khỏi trường: không bản nào bị ghi đè hay xóa. */
export function DsMoiFile({
  loai,
  doiTuongId,
  dangDung,
}: {
  loai: LoaiTep;
  doiTuongId: string;
  dangDung: readonly string[];
}) {
  const q = useDsTep(loai, doiTuongId, true);
  const dung = new Set(dangDung.filter(laTep).map(idTep));
  return (
    <Tai q={q}>
      {({ rows }) =>
        rows.length ? (
          <ul className="ds-tep">
            {rows.map((f) => (
              <li key={f.id}>
                <NutTep id={f.id} ten={f.ten_file} />{' '}
                {dung.has(f.id) ? <Nhan mau="tot">Đang dùng</Nhan> : null}
                <div className="mo">
                  {coTep(f.kich_thuoc)} · {f.ten_nguoi_tai ?? '—'} · {thoiDiem(f.tai_luc)}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mo">Chưa có file nào được tải lên.</p>
        )
      }
    </Tai>
  );
}

export function PhienBan({
  ten,
  ...p
}: {
  ten: string;
  loai: LoaiTep;
  doiTuongId: string;
  dangDung: readonly string[];
}) {
  return (
    <NutHop nut="Các phiên bản" ten={`Phiên bản file: ${ten}`}>
      {() => <DsMoiFile {...p} />}
    </NutHop>
  );
}

interface Muc {
  khoa: string;
  file: File;
  loi: Error | null;
}

/**
 * Ô nhập file của một trường link: chọn file để tải lên, hoặc dán link như cũ. Giá trị vẫn là chuỗi
 * nhiều dòng. `doi` nhận hàm sửa để hai file tải xong cùng lúc không ghi đè nhau.
 */
export function OTep({
  ten,
  loai,
  doiTuongId,
  giaTri,
  doi,
  mot,
  required,
  sai,
  goiY,
  chiTai,
}: {
  ten: string;
  loai: LoaiTep;
  /** Bỏ trống: bản ghi chưa tạo nên chưa tải được file. */
  doiTuongId?: string;
  giaTri: string;
  doi: (sua: (cu: string) => string) => void;
  /** Trường chỉ giữ một file hoặc một link. */
  mot?: boolean;
  required?: boolean;
  sai?: boolean;
  goiY?: string;
  /** Chỉ có ô tải: file không gắn vào trường nào, xem ở danh sách file của bản ghi. */
  chiTai?: boolean;
}) {
  const id = useId();
  const qc = useQueryClient();
  const coQuyen = useQuyen();
  const duocTai = coQuyen(QUYEN_TAI[loai]);
  const [muc, setMuc] = useState<Muc[]>([]);
  useGiuForm(muc.length > 0);
  const { tep, link } = tachTep(giaTri);
  const q = useDsTep(loai, doiTuongId, tep.length > 0);
  const tenCua = new Map(q.data?.rows.map((f) => [f.id, f.ten_file]));

  const datLoi = (khoa: string, loi: Error | null) =>
    setMuc((ds) => ds.map((m) => (m.khoa === khoa ? { ...m, loi } : m)));
  const boMuc = (khoa: string) => setMuc((ds) => ds.filter((m) => m.khoa !== khoa));

  async function tai(m: Muc) {
    datLoi(m.khoa, null);
    try {
      const f = await taiTep({ loai, doiTuongId: doiTuongId!, file: m.file, khoa: m.khoa });
      await qc.invalidateQueries({ queryKey: khoaDs(loai, doiTuongId!) });
      doi((cu) =>
        mot ? f.tham_chieu : gopTep([...tachTep(cu).tep, f.tham_chieu], tachTep(cu).link),
      );
      boMuc(m.khoa);
    } catch (e) {
      datLoi(m.khoa, e as Error);
    }
  }

  const goi = mot ? 'Dán một link (http hoặc https) hoặc tải file lên.' : undefined;
  const chung = {
    ten,
    value: link,
    'aria-invalid': sai ? (true as const) : undefined,
    goiY: goiY ?? goi ?? 'Mỗi dòng một link (http hoặc https).',
  };
  return (
    <div className="rong o-tai">
      {chiTai ? null : mot && tep.length ? (
        <strong>{ten}</strong>
      ) : mot ? (
        <O {...chung} required={required} onChange={(e) => doi(() => e.target.value)} />
      ) : (
        <OVan
          {...chung}
          required={required}
          onChange={(e) => doi((cu) => gopTep(tachTep(cu).tep, e.target.value))}
        />
      )}
      {tep.length ? (
        <ul className="ds-tep" aria-label={`File của ${ten}`}>
          {tep.map((t) => {
            const tenFile = tenCua.get(idTep(t)) ?? TEN_CHUA_RO;
            return (
              <li key={t} className="nhom-nut">
                <span id={`${id}-${idTep(t)}`}>
                  <NutTep id={idTep(t)} ten={tenFile} />
                </span>
                <button
                  type="button"
                  // Tên file không đặt vào `aria-label`: Sentry chép thuộc tính đó khi bấm.
                  aria-describedby={`${id}-${idTep(t)}`}
                  onClick={() =>
                    doi((cu) =>
                      gopTep(
                        tachTep(cu).tep.filter((x) => x !== t),
                        tachTep(cu).link,
                      ),
                    )
                  }
                >
                  Bỏ
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {!duocTai ? null : !doiTuongId ? (
        <small className="mo">Muốn tải file: lưu bản ghi trước, rồi mở lại để tải.</small>
      ) : (
        <div className="o">
          <label htmlFor={id}>Tải file cho “{ten}”</label>
          <input
            id={id}
            type="file"
            accept={NHAN_FILE}
            multiple={!mot}
            onChange={(e) => {
              const moi = [...(e.target.files ?? [])].map((file) => ({
                khoa: crypto.randomUUID(),
                file,
                loi: null,
              }));
              e.target.value = ''; // chọn lại đúng file đó vẫn được
              setMuc((ds) => (mot ? moi : [...ds, ...moi]));
              for (const m of moi) void tai(m);
            }}
          />
          <small className="mo">
            Tối đa 20 MB mỗi file.{chiTai ? '' : ' File gắn vào bản ghi khi bạn bấm lưu.'}
          </small>
        </div>
      )}
      {muc.length ? (
        <ul className="ds-tep">
          {muc.map((m) => (
            <li key={m.khoa}>
              {m.loi ? (
                <>
                  <p role="alert" className="bao loi">
                    {m.file.name}: {m.loi.message}
                  </p>
                  <div className="nhom-nut">
                    {/* Sai loại hoặc quá cỡ (LoiNghiepVu) thì thử lại cũng vậy. */}
                    {m.loi.name === 'LoiNghiepVu' ? null : (
                      <button type="button" onClick={() => void tai(m)}>
                        Thử lại
                      </button>
                    )}
                    <button type="button" onClick={() => boMuc(m.khoa)}>
                      Không tải file này
                    </button>
                  </div>
                </>
              ) : (
                <span role="status">Đang tải {m.file.name}…</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
