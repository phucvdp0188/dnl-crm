import { tachNoiDung, type Manh } from './quy-tac';

const chu = (manh: Manh[]) =>
  manh.map((m, i) =>
    m.kieu === 'dam' ? (
      <strong key={i}>{m.chu}</strong>
    ) : m.kieu === 'nut' ? (
      <kbd key={i}>{m.chu}</kbd>
    ) : (
      m.chu
    ),
  );

/** Dựng nội dung bài thành phần tử React; không bao giờ chèn HTML thô. */
export function NoiDungBai({ noiDung }: { noiDung: string }) {
  return (
    <div className="bai-hd">
      {tachNoiDung(noiDung).map((k, i) => {
        if ('manh' in k) {
          const The = k.loai === 'tieu_de' ? 'h3' : 'p';
          return <The key={i}>{chu(k.manh)}</The>;
        }
        const DanhSach = k.loai === 'buoc' ? 'ol' : 'ul';
        return (
          <DanhSach key={i}>
            {k.dong.map((d, j) => (
              <li key={j}>{chu(d)}</li>
            ))}
          </DanhSach>
        );
      })}
    </div>
  );
}
