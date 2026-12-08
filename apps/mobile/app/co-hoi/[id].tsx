import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { api } from '../../src/lib/he-thong';
import { hoacGach, ngay, nhan, thoiDiem, tien } from '../../src/lib/dinh-dang';
import { DANH_SACH_HINH_THUC, mucCuaDoiTuong, moTaThaoTac } from '../../src/lib/cho-dong-bo';
import { useGhi, useHangDoi, useMe } from '../../src/lib/hooks';
import { lay } from '../../src/lib/loi-api';
import { Chip, DaiDongBo, HangChip, KetQuaGhi, OVan, useKetQuaGhi } from '../../src/ui/ghi';
import { ChiTiet, Dong, Muc, Nhan, NutChu, The, TieuDeThe } from '../../src/ui/khung';
import { useTheme } from '../../src/ui/theme';

const GIAI_DOAN = ['moi', 'tu_van', 'bao_gia', 'dam_phan', 'thang', 'thua'] as const;
const NGAY = /^\d{4}-\d{2}-\d{2}$/;

/** Chi tiết cơ hội: xem, ghi hoạt động, đổi giai đoạn (qua hàng đợi ghi, dùng được khi mất mạng). */
export default function ChiTietCoHoi() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, f } = useTheme();
  const q = useQuery({
    queryKey: ['co-hoi', 'chi-tiet', id],
    queryFn: () => lay(api.GET('/v1/leads/{id}', { params: { path: { id } } })),
  });
  const me = useMe();
  const { ghi, dang } = useGhi();
  const { tb, dat } = useKetQuaGhi();
  const { cuaToi } = useHangDoi();
  const dangCho = mucCuaDoiTuong(cuaToi, `co_hoi:${id}`);
  const duocSua = me.permissions.includes('CO_HOI');
  const [hinhThuc, setHinhThuc] = useState('ghi_chu');
  const [noiDung, setNoiDung] = useState('');
  const [ngayHen, setNgayHen] = useState('');
  const [lyDo, setLyDo] = useState('');
  const [chonThua, setChonThua] = useState(false);
  const loiNgay = ngayHen.trim() !== '' && !NGAY.test(ngayHen.trim());
  const d = q.data;
  const ch = d?.co_hoi;
  return (
    <ChiTiet q={q} testID="chi-tiet-co-hoi">
      {d && ch ? (
        <>
          <DaiDongBo />
          {dangCho.map((m) => (
            <Text key={m.id} style={{ color: c.warn, fontSize: f.sm }}>
              Chờ đồng bộ: {moTaThaoTac(m.thao_tac)}
            </Text>
          ))}
          <KetQuaGhi tb={tb} />
          <The>
            <TieuDeThe chu={ch.ten_ch ?? ch.code} />
            <Nhan chu={nhan('GD_CH', ch.giai_doan)} />
            <Dong nhan="Mã" gia_tri={ch.code} />
            <Dong nhan="Khách / DN" gia_tri={hoacGach(ch.ten_dn ?? ch.ten_dn_moi)} />
            <Dong nhan="Dịch vụ" gia_tri={hoacGach(ch.ten_dich_vu.join(', '))} />
            <Dong nhan="Giá trị dự kiến" gia_tri={tien(ch.gia_tri_du_kien)} />
            <Dong nhan="Phụ trách" gia_tri={hoacGach(ch.ten_nguoi_phu_trach)} />
            <Dong nhan="Chốt dự kiến" gia_tri={ngay(ch.ngay_du_kien_chot)} />
            <Dong nhan="Hẹn tiếp" gia_tri={ngay(ch.ngay_hen_tiep)} />
            {ch.ly_do_thua ? <Dong nhan="Lý do thua" gia_tri={ch.ly_do_thua} /> : null}
          </The>
          {ch.ghi_chu ? (
            <Muc tieu_de="Ghi chú">
              <Text style={{ color: c.ink, fontSize: f.md }}>{ch.ghi_chu}</Text>
            </Muc>
          ) : null}
          {d.lien_he ? (
            <Muc tieu_de="Người liên hệ">
              <The>
                <TieuDeThe chu={hoacGach(d.lien_he.ho_ten)} />
                <Dong nhan="Điện thoại" gia_tri={hoacGach(d.lien_he.sdt)} />
                <Dong nhan="Email" gia_tri={hoacGach(d.lien_he.email)} />
                <Dong nhan="Chức danh" gia_tri={hoacGach(d.lien_he.chuc_danh)} />
              </The>
            </Muc>
          ) : null}
          {duocSua ? (
            <Muc tieu_de="Đổi giai đoạn">
              <HangChip>
                {GIAI_DOAN.filter((x) => x !== ch.giai_doan).map((x) => (
                  <Chip
                    key={x}
                    testID={`chip-giai-doan-${x}`}
                    chu={nhan('GD_CH', x)}
                    chon={x === 'thua' && chonThua}
                    tat={dang}
                    onPress={() => {
                      if (x === 'thua') {
                        setChonThua((v) => !v);
                        return;
                      }
                      setChonThua(false);
                      void ghi({ loai: 'doi_giai_doan', id: ch.id, giai_doan: x }).then(dat);
                    }}
                  />
                ))}
              </HangChip>
              {chonThua ? (
                <>
                  <OVan
                    testID="o-ly-do-thua"
                    nhan="Lý do thua (bắt buộc)"
                    gia_tri={lyDo}
                    onChange={setLyDo}
                    nhieuDong
                  />
                  <NutChu
                    testID="nut-xac-nhan-thua"
                    nhan="Xác nhận thua"
                    dangLam={dang}
                    onPress={() => {
                      if (!lyDo.trim()) {
                        dat({ kq: 'loi', thong_diep: 'Hãy nhập lý do thua.', xung_dot: false });
                        return;
                      }
                      void ghi({
                        loai: 'doi_giai_doan',
                        id: ch.id,
                        giai_doan: 'thua',
                        ly_do: lyDo.trim(),
                      }).then((kq) => {
                        dat(kq);
                        if (kq.kq === 'xong' || kq.kq === 'cho') {
                          setLyDo('');
                          setChonThua(false);
                        }
                      });
                    }}
                  />
                </>
              ) : null}
            </Muc>
          ) : null}
          {duocSua ? (
            <Muc tieu_de="Ghi hoạt động">
              <HangChip>
                {DANH_SACH_HINH_THUC.map((h) => (
                  <Chip
                    key={h.ma}
                    testID={`chip-hinh-thuc-${h.ma}`}
                    chu={h.ten}
                    chon={hinhThuc === h.ma}
                    onPress={() => setHinhThuc(h.ma)}
                  />
                ))}
              </HangChip>
              <OVan
                testID="o-noi-dung-hoat-dong"
                nhan="Nội dung"
                gia_tri={noiDung}
                onChange={setNoiDung}
                nhieuDong
              />
              <OVan
                testID="o-ngay-hen"
                nhan="Hẹn tiếp (yyyy-MM-dd, bỏ trống nếu không đổi)"
                gia_tri={ngayHen}
                onChange={setNgayHen}
                placeholder="2026-12-31"
              />
              {loiNgay ? (
                <Text style={{ color: c.bad, fontSize: f.sm }}>Ngày phải có dạng yyyy-MM-dd.</Text>
              ) : null}
              <NutChu
                testID="nut-ghi-hoat-dong"
                nhan="Lưu hoạt động"
                dangLam={dang}
                onPress={() => {
                  if (!noiDung.trim() || loiNgay) {
                    dat({
                      kq: 'loi',
                      thong_diep: loiNgay ? 'Ngày hẹn không hợp lệ.' : 'Hãy nhập nội dung.',
                      xung_dot: false,
                    });
                    return;
                  }
                  void ghi({
                    loai: 'ghi_hoat_dong',
                    id: ch.id,
                    hinh_thuc: hinhThuc,
                    noi_dung: noiDung.trim(),
                    ...(ngayHen.trim() ? { ngay_hen_tiep: ngayHen.trim() } : {}),
                  }).then((kq) => {
                    dat(kq);
                    if (kq.kq === 'xong' || kq.kq === 'cho') {
                      setNoiDung('');
                      setNgayHen('');
                    }
                  });
                }}
              />
            </Muc>
          ) : null}
          <Muc tieu_de={`Hoạt động (${d.hoat_dong.length})`}>
            {d.hoat_dong.length === 0 ? (
              <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>Chưa có hoạt động.</Text>
            ) : (
              d.hoat_dong.map((h) => (
                <The key={h.id}>
                  <Text style={{ color: c.ink, fontSize: f.md, fontWeight: '600' }}>
                    {hoacGach(h.loai)} · {thoiDiem(h.thoi_gian)}
                  </Text>
                  <Text style={{ color: c.ink, fontSize: f.md }}>{hoacGach(h.noi_dung)}</Text>
                  <Text style={{ color: c.ink, opacity: 0.6, fontSize: f.sm }}>
                    {hoacGach(h.ten_nguoi_thuc_hien)}
                    {h.ngay_hen_tiep ? ` · Hẹn tiếp ${ngay(h.ngay_hen_tiep)}` : ''}
                  </Text>
                </The>
              ))
            )}
          </Muc>
          <Muc tieu_de={`Báo giá (${d.bao_gia.length})`}>
            {d.bao_gia.length === 0 ? (
              <Text style={{ color: c.ink, opacity: 0.7, fontSize: f.md }}>Chưa có báo giá.</Text>
            ) : (
              d.bao_gia.map((b) => (
                <The key={b.id}>
                  <Text style={{ color: c.ink, fontSize: f.md, fontWeight: '600' }}>{b.code}</Text>
                  <Dong nhan="Trạng thái" gia_tri={nhan('TT_BG', b.trang_thai)} />
                  <Dong nhan="Tổng tiền" gia_tri={tien(b.tong_tien)} />
                  <Dong nhan="Ngày lập" gia_tri={ngay(b.ngay_lap)} />
                </The>
              ))
            )}
          </Muc>
        </>
      ) : null}
    </ChiTiet>
  );
}
