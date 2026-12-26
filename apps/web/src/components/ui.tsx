'use client';

import Link from 'next/link';
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export function TieuDe({
  ten,
  phu,
  ve,
  children,
}: {
  ten: string;
  phu?: string;
  /** Nút quay lại danh sách ở trang chi tiết. */
  ve?: { href: string; nhan: string };
  children?: ReactNode;
}) {
  useEffect(() => {
    document.title = `${ten} · DNL CRM`;
  }, [ten]);
  return (
    <header className="tieu-de">
      <div>
        {ve ? (
          <Link className="ve" href={ve.href}>
            ← {ve.nhan}
          </Link>
        ) : null}
        <h1>{ten}</h1>
        {phu ? <p className="mo">{phu}</p> : null}
      </div>
      {children ? <div className="nhom-nut">{children}</div> : null}
    </header>
  );
}

export function The({
  ten,
  children,
  hanhDong,
}: {
  ten?: string;
  children: ReactNode;
  hanhDong?: ReactNode;
}) {
  const id = useId();
  return (
    <section className="the" aria-labelledby={ten ? id : undefined}>
      {ten ? (
        <div className="the-dau">
          <h2 id={id}>{ten}</h2>
          {hanhDong}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function LoiHop({ loi }: { loi: Error | null | undefined }) {
  return loi ? (
    <p role="alert" className="bao loi">
      {loi.message}
    </p>
  ) : null;
}

export function ThongBaoTot({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="bao tot">
      {children}
    </p>
  );
}

/** Trạng thái tải của một truy vấn: đang tải, lỗi, hoặc nội dung. */
export function Tai<T>({
  q,
  children,
}: {
  q: { data: T | undefined; error: Error | null; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error) {
    return (
      <div>
        <LoiHop loi={q.error} />
        <button type="button" onClick={() => void q.refetch()}>
          Thử lại
        </button>
      </div>
    );
  }
  return (
    <p className="mo" role="status">
      Đang tải…
    </p>
  );
}

export type MauNhan = 'thuong' | 'tot' | 'canh' | 'xau' | 'chinh';

export function Nhan({ mau = 'thuong', children }: { mau?: MauNhan; children: ReactNode }) {
  return <span className={`nhan ${mau}`}>{children}</span>;
}

const MAU_TRANG_THAI: Record<string, MauNhan> = {
  hoan_thanh: 'tot',
  thang: 'tot',
  chap_nhan: 'tot',
  khach_dong_y: 'tot',
  khach_dong_y_dung: 'tot',
  da_ban_giao: 'tot',
  da_thanh_toan: 'tot',
  hieu_luc: 'tot',
  yeu_cau_sua: 'canh',
  cho_khach: 'canh',
  cho_khach_bo_sung: 'canh',
  cho_ho_so: 'canh',
  can_bo_sung_ho_so: 'canh',
  vuong_mac: 'canh',
  tam_dung: 'canh',
  thanh_toan_mot_phan: 'canh',
  sap_het_han: 'canh',
  thua: 'xau',
  tu_choi: 'xau',
  khach_khong_dung: 'xau',
  khong_nhan_duoc: 'xau',
  huy: 'xau',
  het_hieu_luc: 'xau',
  het_han: 'xau',
  da_gui: 'chinh',
  dang_lam: 'chinh',
  dang_thuc_hien: 'chinh',
  dang_xu_ly: 'chinh',
};

export function TrangThai({ ma, nhan }: { ma: string | null | undefined; nhan: string }) {
  return <Nhan mau={MAU_TRANG_THAI[ma ?? '']}>{nhan}</Nhan>;
}

export interface Cot<T> {
  ten: string;
  o: (r: T) => ReactNode;
  so?: boolean;
}

/** Cột mã (mã phiếu, số hợp đồng…): liên kết trong cột này vẽ thành nhãn. */
const laCotMa = (ten: string) => /^(Mã|Số (hợp đồng|hóa đơn|HĐ)$)/.test(ten);

/** Bấm vào chỗ trống của dòng thì mở liên kết đầu tiên của dòng; ô nhập, nút, liên kết giữ nguyên việc của chúng. */
function moLienKetCuaDong(e: MouseEvent<HTMLTableRowElement>) {
  if ((e.target as HTMLElement).closest('a,button,input,select,textarea,label,summary')) return;
  e.currentTarget.querySelector<HTMLAnchorElement>('a[href]')?.click();
}

/** Bảng trên màn rộng; dưới 760px mỗi dòng thành một thẻ có nhãn cột. */
export function Bang<T extends { id: string }>({
  moTa,
  cot,
  rows,
  rong = 'Chưa có dữ liệu.',
  toiDa,
}: {
  moTa: string;
  cot: Cot<T>[];
  rows: T[];
  rong?: string;
  /** Chỉ hiện chừng này dòng, còn lại sau nút "Xem thêm". */
  toiDa?: number;
}) {
  const [het, setHet] = useState(false);
  const [khung, setKhung] = useState<HTMLDivElement | null>(null);
  // Chỉ dính tiêu đề khi bảng vừa khung: bảng rộng hơn phải giữ cuộn ngang. Đo thật vì bề rộng tùy phông và dữ liệu.
  const [vua, setVua] = useState(false);
  useEffect(() => {
    const bang = khung?.querySelector('table');
    if (!khung || !bang) return;
    const do_ = new ResizeObserver(() => setVua(bang.offsetWidth <= khung.clientWidth));
    do_.observe(khung);
    do_.observe(bang);
    return () => do_.disconnect();
  }, [khung]);
  if (!rows.length) return <p className="mo">{rong}</p>;
  return (
    <div className={vua ? 'bang-khung vua' : 'bang-khung'} ref={setKhung}>
      <table className="bang">
        <caption className="an">{moTa}</caption>
        <thead>
          <tr>
            {cot.map((c) => (
              <th key={c.ten} scope="col" data-cot={c.ten} className={c.so ? 'so' : undefined}>
                {c.ten}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(toiDa && !het ? rows.slice(0, toiDa) : rows).map((r) => (
            <tr key={r.id} onClick={moLienKetCuaDong}>
              {cot.map((c) => (
                <td
                  key={c.ten}
                  data-cot={c.ten}
                  className={c.so ? 'so' : laCotMa(c.ten) ? 'ma' : undefined}
                >
                  {c.o(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {toiDa && rows.length > toiDa ? (
        <button type="button" className="xem-them" onClick={() => setHet((x) => !x)}>
          {het ? 'Thu gọn' : `Xem thêm (${rows.length - toiDa})`}
        </button>
      ) : null}
    </div>
  );
}

/** Lọc nhanh bằng nút bấm, thay ô chọn cho bộ lọc chính của một danh sách. */
export function LocNhanh({
  ten,
  luaChon,
  value,
  doi,
  tatCa = true,
}: {
  ten: string;
  luaChon: { ma: string; nhan: string }[];
  value: string;
  doi: (ma: string) => void;
  /** Thêm nút "Tất cả" (giá trị rỗng) ở đầu. */
  tatCa?: boolean;
}) {
  return (
    <div className="loc-nhanh" role="group" aria-label={ten}>
      {(tatCa ? [{ ma: '', nhan: 'Tất cả' }, ...luaChon] : luaChon).map((l) => (
        <button key={l.ma} type="button" aria-pressed={value === l.ma} onClick={() => doi(l.ma)}>
          {l.nhan}
        </button>
      ))}
    </div>
  );
}

/**
 * Thanh lọc: ô tìm luôn hiện, các bộ lọc còn lại thu vào nút "Bộ lọc" trên điện thoại.
 * Màn rộng hiện tất cả như một lưới lọc thường. `dang` là số bộ lọc thu gọn đang có giá trị.
 */
export function ThanhLoc({
  tim,
  dang,
  children,
}: {
  tim?: ReactNode;
  dang: number;
  children: ReactNode;
}) {
  const [hien, setHien] = useState(false);
  const id = useId();
  return (
    <div className="loc">
      {tim}
      <button
        type="button"
        className="nut-loc"
        aria-expanded={hien}
        aria-controls={id}
        onClick={() => setHien((x) => !x)}
      >
        Bộ lọc{dang ? ` (${dang})` : ''}
      </button>
      <div id={id} className={hien ? 'loc-them hien' : 'loc-them'}>
        {children}
      </div>
    </div>
  );
}

export function TaiThem({
  q,
}: {
  q: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown };
}) {
  if (!q.hasNextPage) return null;
  return (
    <button type="button" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
      {q.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm'}
    </button>
  );
}

const trongTruong = (v: ReactNode) =>
  v === null || v === undefined || v === false || v === '' || v === '—';

/**
 * Lưới trường; trường trống gộp lại một dòng "Chưa có" để khỏi loãng mà vẫn biết còn thiếu gì.
 * Trang gửi khách dùng `anThieu`: khách không cần biết hồ sơ nội bộ còn thiếu gì.
 */
export function CacTruong({ children, anThieu }: { children: ReactNode; anThieu?: boolean }) {
  const thieu: string[] = [];
  const co = Children.toArray(children).filter((c) => {
    if (!isValidElement<{ ten: string; children?: ReactNode }>(c) || c.type !== Truong) return true;
    if (!trongTruong(c.props.children)) return true;
    thieu.push(c.props.ten);
    return false;
  });
  return (
    <>
      <dl className="truong">{co}</dl>
      {thieu.length && !anThieu ? <p className="mo chua-co">Chưa có: {thieu.join(', ')}.</p> : null}
    </>
  );
}

export function Truong({ ten, children }: { ten: string; children: ReactNode }) {
  return (
    <div>
      <dt>{ten}</dt>
      <dd>{trongTruong(children) ? '—' : children}</dd>
    </div>
  );
}

/** Vài con số quan trọng nhất của một bản ghi, ngay dưới đầu trang. */
export function SoChinh({
  ds,
}: {
  ds: { ten: string; gia_tri: ReactNode; mau?: 'xau' | 'tot' }[];
}) {
  return (
    <dl className="so-ct" aria-label="Số chính">
      {ds.map((s) => (
        <div key={s.ten} className={s.mau}>
          <dt>{s.ten}</dt>
          <dd>{s.gia_tri}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Thanh quy trình, chỉ để xem. `hien` bằng số bước là đã xong hết. */
export function Buoc({ cac, hien, ngoai }: { cac: string[]; hien: number; ngoai?: string | null }) {
  return (
    <div className="buoc">
      <ol aria-label="Các bước">
        {cac.map((b, i) => (
          <li
            key={b}
            className={i < hien ? 'xong' : i === hien ? 'dang' : undefined}
            aria-current={i === hien ? 'step' : undefined}
          >
            <span aria-hidden="true">{i < hien ? '✓' : i + 1}</span>
            {b}
          </li>
        ))}
      </ol>
      {ngoai ? <Nhan mau="canh">{ngoai}</Nhan> : null}
    </div>
  );
}

type Chung = { ten: string; goiY?: string };

export function O({
  ten,
  goiY,
  tien,
  rong,
  hai,
  className,
  ...p
}: Chung &
  InputHTMLAttributes<HTMLInputElement> & { tien?: boolean; rong?: boolean; hai?: boolean }) {
  const id = useId();
  return (
    <div className={rong ? 'o rong' : hai ? 'o hai' : 'o'}>
      <label htmlFor={id}>
        {ten}
        {p.required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={id}
        aria-describedby={goiY ? `${id}-gy` : undefined}
        className={tien ? `tien ${className ?? ''}`.trim() : className}
        {...p}
      />
      {goiY ? (
        <small id={`${id}-gy`} className="mo">
          {goiY}
        </small>
      ) : null}
    </div>
  );
}

export function OChon({
  ten,
  goiY,
  luaChon,
  trong,
  ...p
}: Chung &
  SelectHTMLAttributes<HTMLSelectElement> & {
    luaChon: { ma: string; nhan: string }[];
    /** Nhãn của lựa chọn để trống; bỏ qua thì bắt buộc chọn. */
    trong?: string;
  }) {
  const id = useId();
  return (
    <div className="o">
      <label htmlFor={id}>
        {ten}
        {p.required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <select id={id} {...p}>
        {trong !== undefined ? <option value="">{trong}</option> : null}
        {luaChon.map((l) => (
          <option key={l.ma} value={l.ma}>
            {l.nhan}
          </option>
        ))}
      </select>
      {goiY ? <small className="mo">{goiY}</small> : null}
    </div>
  );
}

export function OVan({
  ten,
  goiY,
  nua,
  ...p
}: Chung & TextareaHTMLAttributes<HTMLTextAreaElement> & { nua?: boolean }) {
  const id = useId();
  return (
    <div className={nua ? 'o' : 'o rong'}>
      <label htmlFor={id}>
        {ten}
        {p.required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <textarea id={id} rows={3} {...p} />
      {goiY ? <small className="mo">{goiY}</small> : null}
    </div>
  );
}

/** Một nhóm trường có tiêu đề; xếp 2 hoặc 3 cột, dưới 760px một cột. Đặt trực tiếp trong `Form`. */
export function Nhom({
  ten,
  cot = 2,
  children,
}: {
  ten: string;
  cot?: 2 | 3;
  children: ReactNode;
}) {
  return (
    <fieldset className="nhom-o">
      <legend>{ten}</legend>
      <div className={`nhom-luoi c${cot}`}>{children}</div>
    </fieldset>
  );
}

/**
 * Nhóm ít dùng, gấp lại. `mo` đúng thì tự mở (có ô bắt buộc, đã có giá trị…) để ô lỗi không bị giấu.
 * Nội dung vẫn nằm trong DOM khi gấp nên giá trị đã nhập được giữ.
 */
export function Gap({
  ten,
  ghiChu,
  mo = false,
  children,
}: {
  ten: string;
  ghiChu?: string;
  mo?: boolean;
  children: ReactNode;
}) {
  const [dangMo, setDangMo] = useState(mo);
  const [moTruoc, setMoTruoc] = useState(mo);
  if (mo !== moTruoc) {
    setMoTruoc(mo);
    if (mo) setDangMo(true);
  }
  return (
    <details className="gap-o" open={dangMo} onToggle={(e) => setDangMo(e.currentTarget.open)}>
      <summary>
        <span>{ten}</span>
        {ghiChu ? <small className="mo">{ghiChu}</small> : null}
      </summary>
      <div className="nhom-luoi c2">{children}</div>
    </details>
  );
}

/** Ô tải file giữ nút gửi của `Form` khóa khi còn file chưa tải xong; trả về hàm nhả. */
const GiuForm = createContext<(() => () => void) | null>(null);

export function useGiuForm(giu: boolean) {
  const f = useContext(GiuForm);
  useEffect(() => (giu && f ? f() : undefined), [giu, f]);
}

export function Form({
  onGui,
  nut,
  dangGui,
  voHieu,
  loi,
  children,
  phu,
}: {
  onGui: () => void;
  nut: string;
  dangGui?: boolean;
  /** Khóa nút mà không đổi chữ trên nút (ví dụ chưa tick xác nhận). */
  voHieu?: boolean;
  loi?: Error | null;
  children: ReactNode;
  phu?: ReactNode;
}) {
  const [dangGiu, setDangGiu] = useState(0);
  const giu = useCallback(() => {
    setDangGiu((n) => n + 1);
    return () => setDangGiu((n) => n - 1);
  }, []);
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!dangGiu) onGui();
      }}
    >
      <GiuForm.Provider value={giu}>
        <div className="luoi-o">{children}</div>
      </GiuForm.Provider>
      <LoiHop loi={loi} />
      <div className="nhom-nut">
        <button type="submit" className="chinh" disabled={dangGui || voHieu || dangGiu > 0}>
          {dangGui ? 'Đang gửi…' : nut}
        </button>
        {phu}
      </div>
    </form>
  );
}

/** Hộp thoại dùng `<dialog>`: giữ focus bên trong, phím Esc đóng. */
export function HopThoai({
  ten,
  mo,
  dong,
  children,
}: {
  ten: string;
  mo: boolean;
  dong: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (mo && !d.open) d.showModal();
    if (!mo && d.open) d.close();
  }, [mo]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      // React cho `close` nổi theo cây: đóng hộp lồng bên trong không được đóng luôn hộp này.
      onClose={(e) => {
        if (e.target === e.currentTarget) dong();
      }}
    >
      {mo ? (
        <>
          <div className="the-dau hop-dau">
            <h2 id={id}>{ten}</h2>
            <button type="button" onClick={dong} aria-label="Đóng">
              ✕
            </button>
          </div>
          <div className="hop-than">{children}</div>
        </>
      ) : null}
    </dialog>
  );
}

/**
 * Hỏi lại trước một việc khó rút lại (bật gửi thư, bật job). `hoi` chạy ngay khi không có gì phải hỏi;
 * nơi gọi đặt `hop` ngoài `<form>`.
 */
export function useXacNhan() {
  const [cho, setCho] = useState<{ lyDo: string[]; lam: () => void } | null>(null);
  const dong = () => setCho(null);
  return {
    hoi(lyDo: string[], lam: () => void) {
      if (lyDo.length) setCho({ lyDo, lam });
      else lam();
    },
    hop: (
      <HopThoai ten="Xác nhận bật" mo={!!cho} dong={dong}>
        {cho?.lyDo.map((l) => (
          <p key={l}>{l}</p>
        ))}
        <div className="nhom-nut">
          <button
            type="button"
            className="chinh"
            onClick={() => {
              cho?.lam();
              dong();
            }}
          >
            Xác nhận bật
          </button>
          <button type="button" onClick={dong}>
            Thôi
          </button>
        </div>
      </HopThoai>
    ),
  };
}

/** Nút mở hộp thoại; nội dung nhận hàm đóng. */
export function NutHop({
  nut,
  ten = nut,
  chinh,
  nguyHiem,
  children,
}: {
  nut: string;
  ten?: string;
  chinh?: boolean;
  nguyHiem?: boolean;
  children: (dong: () => void) => ReactNode;
}) {
  const [mo, setMo] = useState(false);
  return (
    <>
      <button
        type="button"
        className={chinh ? 'chinh' : nguyHiem ? 'nguy-hiem' : undefined}
        onClick={() => setMo(true)}
      >
        {nut}
      </button>
      <HopThoai ten={ten} mo={mo} dong={() => setMo(false)}>
        {children(() => setMo(false))}
      </HopThoai>
    </>
  );
}

/**
 * Khi PATCH bị 409 (người khác vừa sửa): hướng dẫn và nút lấy phiên bản mới mà vẫn giữ phần đã nhập.
 * `moi` là version của bản ghi mới tải (cha truy vấn lại sau 409), `dangDung` là version form đang giữ.
 * Gửi lại chỉ có các trường người dùng đã đổi, nên không ghi đè trường họ không đụng tới.
 */
export function XungDotPhienBan({
  loi,
  moi,
  dangDung,
  dung,
}: {
  loi: { status: number; code: string } | null | undefined;
  moi: number;
  dangDung: number;
  dung: () => void;
}) {
  if (!loi || loi.status !== 409 || loi.code !== 'version_conflict') return null;
  return (
    <div className="rong" role="note">
      <p className="mo">
        Đã có người sửa bản ghi này trước bạn. Phần bạn đã nhập vẫn còn nguyên: lấy bản mới rồi bấm
        Lưu lại (chỉ các trường bạn đã đổi được gửi; trường người kia vừa sửa mà bạn không đổi thì
        giữ nguyên).
      </p>
      <button type="button" disabled={moi === dangDung} onClick={dung}>
        {moi === dangDung ? 'Đang tải bản mới…' : 'Dùng bản mới nhất, giữ phần đã nhập'}
      </button>
    </div>
  );
}
