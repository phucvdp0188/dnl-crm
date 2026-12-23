'use client';

/** Thông tin công ty in trên văn bản, PDF và email (`/v1/settings/company`, `CAIDAT`). */
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ChangeEvent } from 'react';
import { Form, O, Tai, The, ThongBaoTot, TieuDe } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';
import { CANH_LOGO, kichThuocThuNho, LOGO_TOI_DA_GUI, loiOCongTy, truongDaDoi } from './quy-tac';

type ThongTin = S['CompanyProfile'];
type Truong = Exclude<keyof ThongTin, 'logo'>;

/** Thu nhỏ ảnh đến khi data URL đủ nhỏ để gửi; `null` = vẫn quá lớn. */
async function docLogo(file: File): Promise<string | null> {
  const anh = await createImageBitmap(file);
  const loai = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  for (const canh of CANH_LOGO) {
    const { rong, cao } = kichThuocThuNho(anh.width, anh.height, canh);
    const khung = document.createElement('canvas');
    khung.width = rong;
    khung.height = cao;
    khung.getContext('2d')!.drawImage(anh, 0, 0, rong, cao);
    const url = khung.toDataURL(loai, 0.85);
    if (url.length <= LOGO_TOI_DA_GUI) return url;
  }
  return null;
}

function Logo({ giaTri, doi }: { giaTri: string; doi: (v: string) => void }) {
  const id = useId();
  const [loi, setLoi] = useState('');
  async function chon(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setLoi('');
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      setLoi('Chỉ nhận ảnh PNG hoặc JPEG.');
    } else {
      try {
        const url = await docLogo(file);
        if (url) doi(url);
        else setLoi('Ảnh vẫn quá lớn sau khi thu nhỏ. Hãy chọn ảnh đơn giản hơn.');
      } catch {
        setLoi('Không đọc được ảnh này.');
      }
    }
    input.value = '';
  }
  return (
    <div className="o rong">
      <label htmlFor={id}>Logo</label>
      {giaTri.startsWith('data:image/') ? (
        <div className="nhom-nut">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL, không qua tối ưu ảnh */}
          <img src={giaTri} alt="Logo đang dùng" style={{ maxWidth: 200, maxHeight: 80 }} />
          <button type="button" onClick={() => doi('')}>
            Xóa logo
          </button>
        </div>
      ) : null}
      <input
        id={id}
        type="file"
        accept="image/png,image/jpeg"
        aria-describedby={`${id}-gy`}
        onChange={(e) => void chon(e)}
      />
      <small id={`${id}-gy`} className="mo">
        In ở đầu báo giá, đề nghị thanh toán, đối chiếu công nợ. Ảnh PNG hoặc JPEG, tự thu nhỏ trước
        khi lưu.
      </small>
      {loi ? (
        <p role="alert" className="bao loi">
          {loi}
        </p>
      ) : null}
    </div>
  );
}

const O_CONG_TY: readonly { k: Truong; ten: string; goiY?: string; rong?: boolean }[] = [
  { k: 'ten', ten: 'Tên công ty', rong: true },
  {
    k: 'viet_tat',
    ten: 'Tên viết tắt',
    goiY: 'Dùng trong tiêu đề email, số hợp đồng và mã liên kết Zalo. Đổi thì mã đã phát không còn khớp.',
  },
  { k: 'mst', ten: 'Mã số thuế' },
  { k: 'dia_chi', ten: 'Địa chỉ', rong: true },
  { k: 'sdt', ten: 'Điện thoại' },
  { k: 'email', ten: 'Email' },
  { k: 'website', ten: 'Website' },
  { k: 'nguoi_dai_dien', ten: 'Người đại diện' },
  { k: 'chuc_vu_dai_dien', ten: 'Chức vụ người đại diện' },
  { k: 'dia_danh', ten: 'Địa danh ký văn bản', goiY: 'Để trống thì ghi TP. Hồ Chí Minh.' },
  {
    k: 'mau_thuong_hieu',
    ten: 'Màu thương hiệu',
    goiY: 'Dạng #RRGGBB; để trống dùng màu mặc định.',
  },
];

const O_DIEU_KHOAN: typeof O_CONG_TY = [
  {
    k: 'han_thanh_toan_ngay',
    ten: 'Hạn thanh toán (ngày trong tháng)',
    goiY: 'Cũng là hạn của phí định kỳ lập từ sau khi lưu; để trống là ngày 10.',
  },
  { k: 'han_nop_chung_tu', ten: 'Hạn nộp chứng từ (ngày trong tháng)' },
  { k: 'tam_ung_phan_tram', ten: 'Tạm ứng (%)', goiY: 'Để trống là 50%; 0 là trả một lần.' },
  { k: 'phat_vi_pham_phan_tram', ten: 'Phạt vi phạm (%)', goiY: 'Để trống là 8%.' },
];

function FormCongTy({ c }: { c: ThongTin }) {
  const [goc, setGoc] = useState(c);
  const [v, setV] = useState(c);
  const [daLuu, setDaLuu] = useState(false);
  const m = useGhi(
    (body: S['CompanyProfilePatch']) => lay(api.PATCH('/v1/settings/company', { body })),
    (kq) => {
      setGoc(kq);
      setV(kq);
      setDaLuu(true);
    },
  );
  const doi = truongDaDoi(goc, v);
  const coLoi = Object.entries(doi).some(([k, gt]) => loiOCongTy(k, gt ?? ''));
  const dat = (k: keyof ThongTin, gt: string) => {
    setV((x) => ({ ...x, [k]: gt }));
    setDaLuu(false);
  };
  const oNhap = ({ k, ten, goiY, rong }: (typeof O_CONG_TY)[number]) => (
    <O
      key={k}
      ten={ten}
      rong={rong}
      goiY={(v[k] !== goc[k] ? loiOCongTy(k, v[k]) : undefined) ?? goiY}
      inputMode={k.endsWith('_ngay') || k.endsWith('_phan_tram') ? 'numeric' : undefined}
      value={v[k]}
      onChange={(e) => dat(k, e.target.value)}
    />
  );
  return (
    <Form
      nut="Lưu thông tin"
      dangGui={m.isPending}
      voHieu={coLoi || Object.keys(doi).length === 0}
      loi={m.error}
      onGui={() => {
        setDaLuu(false);
        m.mutate(doi);
      }}
      phu={daLuu ? <ThongBaoTot>Đã lưu thông tin công ty.</ThongBaoTot> : null}
    >
      <p className="mo rong" role="note">
        Để trống một ô là xóa giá trị. Số tài khoản và ngân hàng ở trang Tài khoản nhận tiền.
      </p>
      {O_CONG_TY.map(oNhap)}
      <Logo giaTri={v.logo} doi={(gt) => dat('logo', gt)} />
      <h2 className="rong">Điều khoản in trên văn bản</h2>
      {O_DIEU_KHOAN.map(oNhap)}
    </Form>
  );
}

function NoiDung() {
  const q = useQuery({
    queryKey: ['settings', 'company'],
    // Không giữ đệm: form chép giá trị một lần nên mỗi lần mở phải tải bản mới.
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/company')),
  });
  return (
    <Tai q={q}>
      {(c) => (
        <The>
          <FormCongTy c={c} />
        </The>
      )}
    </Tai>
  );
}

export function TrangThongTinCongTy() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe
        ten="Thông tin công ty"
        phu="In trên báo giá, hợp đồng, đề nghị thanh toán và email."
      />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? <NoiDung /> : <KhongCoQuyen viec="sửa thông tin công ty" />}
    </>
  );
}
