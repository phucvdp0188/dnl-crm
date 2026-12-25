'use client';

/** Cài đặt → Việc tự động (`CAIDAT`): công tắc các bước của `jobs:daily` và trạng thái các đường gửi cho khách. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { LoiHop, Nhan, Tai, The, TieuDe, useXacNhan } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { KhongCoQuyen } from '../bang-viec/chung';
import { TabCaiDat } from './chung';

type Truong = keyof S['JobSwitches'];

const HE_CU = 'Tắt bước tương ứng trên hệ cũ trước, để hai hệ không cùng làm.';

const CONG_TAC: Record<Truong, { nhan: string; mo: string; hoi: string }> = {
  lap_phi: {
    nhan: 'Lập phí tháng',
    mo: 'Lập dòng công nợ phí dịch vụ của tháng trước.',
    hoi: `Bật lập phí: lần chạy kế tiếp sẽ tạo công nợ cho khách. ${HE_CU}`,
  },
  sinh_viec: {
    nhan: 'Sinh việc định kỳ',
    mo: 'Sinh công việc và chứng từ cần nhận theo mẫu việc định kỳ.',
    hoi: `Bật sinh việc: lần chạy kế tiếp sẽ tạo công việc cho nhân viên. ${HE_CU}`,
  },
  nhac_bao_cao: {
    nhan: 'Nhắc báo cáo phải nộp',
    mo: 'Thông báo trong app cho người phụ trách.',
    hoi: `Bật nhắc báo cáo: nhân viên sẽ nhận thông báo trong app. ${HE_CU}`,
  },
  nhac_gia_han: {
    nhan: 'Nhắc gia hạn chữ ký số, dịch vụ',
    mo: 'Tạo việc và thông báo trong app khi sắp đến hạn.',
    hoi: `Bật nhắc gia hạn: nhân viên sẽ nhận việc và thông báo. ${HE_CU}`,
  },
  nhac_hddt: {
    nhan: 'Nhắc mua thêm hóa đơn điện tử',
    mo: 'Khách còn dưới 50 số thì tạo việc và thông báo trong app.',
    hoi: `Bật nhắc hóa đơn điện tử: nhân viên sẽ nhận việc và thông báo. ${HE_CU}`,
  },
  nhac_bao_cao_nv: {
    nhan: 'Nhắc nhân viên nộp báo cáo trong app',
    mo: 'Chỉ tạo thông báo trong app.',
    hoi: 'Bật nhắc nộp báo cáo công việc: nhân viên sẽ nhận thông báo trong app.',
  },
};

const TAT_CA = Object.keys(CONG_TAC) as Truong[];

/** Công tắc lưu ngay khi bấm; bật thì hỏi lại, tắt thì không. */
export function CongTacJob({ truong = TAT_CA }: { truong?: Truong[] }) {
  const q = useQuery({
    queryKey: ['settings', 'jobs'],
    queryFn: () => lay(api.GET('/v1/settings/jobs')),
  });
  const m = useGhi((body: S['JobSwitchesPatch']) => lay(api.PATCH('/v1/settings/jobs', { body })));
  const xacNhan = useXacNhan();
  return (
    <>
      <Tai q={q}>
        {(c) => (
          <>
            {truong.map((t) => (
              <div key={t}>
                <label className="o-tick">
                  <input
                    type="checkbox"
                    checked={c[t]}
                    disabled={m.isPending}
                    onChange={(e) => {
                      const bat = e.target.checked;
                      xacNhan.hoi(bat ? [CONG_TAC[t].hoi] : [], () => m.mutate({ [t]: bat }));
                    }}
                  />{' '}
                  {CONG_TAC[t].nhan}
                </label>
                <p className="mo">{CONG_TAC[t].mo} Không gửi thư cho khách.</p>
              </div>
            ))}
          </>
        )}
      </Tai>
      <LoiHop loi={m.error} />
      {xacNhan.hop}
    </>
  );
}

function DongGui({
  ten,
  mo,
  href,
  q,
}: {
  ten: string;
  mo: string;
  href: string;
  q: { data?: boolean; isPending: boolean; error: Error | null };
}) {
  return (
    <li>
      <Link href={href}>{ten}</Link>{' '}
      {q.error ? (
        <LoiHop loi={q.error} />
      ) : q.isPending ? (
        <span className="mo">Đang tải…</span>
      ) : (
        <Nhan>{q.data ? 'Đang bật' : 'Đang tắt'}</Nhan>
      )}
      <div className="mo">{mo}</div>
    </li>
  );
}

function GuiChoKhach() {
  const nhacNo = useQuery({
    queryKey: ['settings', 'dunning'],
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/dunning')),
    select: (c) => c.bat,
  });
  const ruiRo = useQuery({
    queryKey: ['settings', 'debt-risk'],
    gcTime: 0,
    queryFn: () => lay(api.GET('/v1/settings/debt-risk')),
    select: (c) => c.bat && c.gui_tb,
  });
  const emailCv = useQuery({
    queryKey: ['task-emails', 'cai-dat'],
    queryFn: () => lay(api.GET('/v1/settings/task-emails')),
    select: (c) => c.tu_dong,
  });
  const zalo = useQuery({
    queryKey: ['zalo', 'trang-thai-gui'],
    queryFn: () => lay(api.GET('/v1/integrations/zalo')),
    select: (c) => !!c.cau_hinh?.giu_ket_noi,
  });
  return (
    <The ten="Việc tự động có gửi cho khách">
      <p className="mo">
        Bật, tắt ở màn riêng của từng việc. Chỉ gửi thật khi máy chủ đã bật cổng email hoặc Zalo.
      </p>
      <ul className="ds">
        <DongGui
          ten="Nhắc nợ"
          mo="Gửi thư nhắc nợ theo mốc quá hạn. Cấu hình bằng nút “Nhắc tự động” trên màn Nhắc nợ."
          href="/dunning"
          q={nhacNo}
        />
        <DongGui
          ten="Thông báo nợ khi rủi ro lên mức"
          mo="Thư cho khách từ hồ sơ rủi ro nợ phí."
          href="/debt-risk"
          q={ruiRo}
        />
        <DongGui
          ten="Email theo công việc"
          mo="Gửi thư theo mẫu việc đặt chế độ Tự động."
          href="/settings/task-emails"
          q={emailCv}
        />
        <DongGui
          ten="Giữ kết nối Zalo"
          mo="Nhắn khách để cửa sổ tư vấn không đóng."
          href="/settings/zalo"
          q={zalo}
        />
      </ul>
    </The>
  );
}

export function TrangViecTuDong() {
  const coQuyen = useQuyen();
  return (
    <>
      <TieuDe ten="Việc tự động" phu="Các bước chạy cùng việc nền hằng ngày của máy chủ." />
      <TabCaiDat />
      {coQuyen('CAIDAT') ? (
        <>
          <The ten="Việc nội bộ">
            <p className="mo">Đổi công tắc có hiệu lực từ lần chạy kế tiếp.</p>
            <CongTacJob />
          </The>
          <GuiChoKhach />
        </>
      ) : (
        <KhongCoQuyen viec="cấu hình việc tự động" />
      )}
    </>
  );
}
