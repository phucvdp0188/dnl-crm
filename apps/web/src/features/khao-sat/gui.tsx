'use client';

/** Gửi tay một phiếu khảo sát (`POST /v1/surveys`): email, hoặc lấy link để gửi Zalo tay. */
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ChonKhach } from '../../components/chon';
import { Form, NutHop, OChon, ThongBaoTot } from '../../components/ui';
import { api, lay } from '../../lib/api';
import { luaChon } from '../../lib/dinh-dang';
import { useGhi, useQuyen } from '../../lib/hooks';
import type { S } from '../../lib/kieu';
import { NoiDungMau } from '../cong-no/chung';

const KENH = [
  { ma: 'email', nhan: 'Email' },
  { ma: 'link', nhan: 'Lấy link (gửi Zalo tay)' },
];

function FormGui({ khach }: { khach?: { id: string; nhan: string } }) {
  const coQuyen = useQuyen();
  const [khachId, setKhachId] = useState(khach?.id ?? '');
  const [loai, setLoai] = useState<S['SurveyKind']>('dinh_ky');
  const [duAn, setDuAn] = useState('');
  const [kenh, setKenh] = useState<S['SurveySend']['kenh']>('email');
  const chonDuAn = loai === 'sau_ho_so' && coQuyen('DA_XEM') && !!khachId;
  const dsDuAn = useQuery({
    queryKey: ['projects', 'khao-sat', khachId],
    enabled: chonDuAn,
    queryFn: () =>
      lay(
        api.GET('/v1/projects', {
          params: { query: { khach_hang_id: khachId, trang_thai: 'hoan_thanh', limit: 100 } },
        }),
      ),
  });
  const m = useGhi((body: S['SurveySend'], khoa) =>
    lay(api.POST('/v1/surveys', { params: { header: { 'Idempotency-Key': khoa } }, body })),
  );
  const than = (k: S['SurveySend']['kenh']): S['SurveySend'] => ({
    khach_hang_id: khachId,
    loai,
    kenh: k,
    ...(chonDuAn && duAn ? { du_an_id: duAn } : {}),
  });

  if (m.data) {
    const { survey, link, tin_nhan } = m.data;
    return (
      <>
        <ThongBaoTot>
          {survey.kenh === 'email'
            ? `Đã xếp thư mời gửi khách (phiếu ${survey.code}).`
            : `Đã tạo phiếu ${survey.code}.`}
        </ThongBaoTot>
        {link && tin_nhan ? (
          <NoiDungMau link={link} tenLink="Link khảo sát" noiDung={tin_nhan} />
        ) : null}
        <p>
          <Link href={`/surveys/${survey.id}`}>Mở phiếu {survey.code}</Link>
          {survey.kenh === 'link' && !link ? ' để lấy link.' : ''}
        </p>
      </>
    );
  }
  return (
    <Form
      nut={kenh === 'email' ? 'Gửi email' : 'Tạo phiếu và lấy link'}
      dangGui={m.isPending}
      voHieu={!khachId}
      loi={m.error}
      onGui={() => m.mutate(than(kenh))}
      phu={
        m.error?.code === 'khong_gui_duoc_email' ? (
          <button
            type="button"
            disabled={m.isPending}
            onClick={() => {
              setKenh('link');
              m.mutate(than('link'));
            }}
          >
            Lấy link thay vì gửi email
          </button>
        ) : null
      }
    >
      {khach ? (
        <p className="rong">
          Khách hàng: <strong>{khach.nhan}</strong>
        </p>
      ) : (
        <ChonKhach
          required
          giaTri={khachId}
          doi={(id) => {
            setKhachId(id);
            setDuAn('');
          }}
        />
      )}
      <OChon
        ten="Loại khảo sát"
        luaChon={luaChon('LOAI_KS')}
        value={loai}
        onChange={(e) => setLoai(e.target.value as S['SurveyKind'])}
      />
      {chonDuAn ? (
        <OChon
          ten="Hồ sơ / dự án đã hoàn thành"
          trong="— Không gắn —"
          goiY={dsDuAn.error?.message}
          luaChon={(dsDuAn.data?.rows ?? []).map((d) => ({
            ma: d.id,
            nhan: `${d.code} · ${d.ten_da ?? ''}`,
          }))}
          value={duAn}
          onChange={(e) => setDuAn(e.target.value)}
        />
      ) : null}
      <OChon
        ten="Gửi qua"
        luaChon={KENH}
        value={kenh}
        onChange={(e) => setKenh(e.target.value as S['SurveySend']['kenh'])}
      />
    </Form>
  );
}

export function NutGuiKhaoSat({
  nut = 'Gửi khảo sát',
  chinh,
  khach,
}: {
  nut?: string;
  chinh?: boolean;
  khach?: { id: string; nhan: string };
}) {
  return (
    <NutHop nut={nut} ten="Gửi khảo sát hài lòng" chinh={chinh}>
      {() => <FormGui khach={khach} />}
    </NutHop>
  );
}
