const TRANG =
  /^(leads|contacts|customers|quotes|orders|projects|tasks|contracts)(\/[0-9a-f-]{36})?$/;

/** `link` của thông báo (`orders/<id>`) → đường dẫn trong web. Dạng lạ thì bỏ qua. */
export function duongTuThongBao(link: string | null | undefined): string | null {
  const s = (link ?? '').replace(/^\//, '');
  return TRANG.test(s) ? `/${s}` : null;
}

/** Chỉ nhận đường dẫn nội bộ sau khi đăng nhập, tránh chuyển hướng ra ngoài. */
export function duongSauDangNhap(tiep: string | null): string {
  return tiep && /^\/(?![/\\])/.test(tiep) && !tiep.startsWith('/login') ? tiep : '/';
}
