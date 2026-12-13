// Tách riêng khỏi `giao-dien.ts`: layout là Server Component, không được kéo theo hook của React.
export const KHOA_GIAO_DIEN = 'dnl-giao-dien';

/** Chạy trong `<head>` trước khi vẽ, để trang không chớp mẫu chính rồi mới đổi. */
export const KHOI_DONG_GIAO_DIEN = `try{if(localStorage.getItem('${KHOA_GIAO_DIEN}')==='gh')document.documentElement.dataset.giaoDien='gh'}catch(e){}`;
