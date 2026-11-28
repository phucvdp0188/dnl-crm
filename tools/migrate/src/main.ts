import { chay } from './chay.js';

const ket_qua = await chay(process.argv.slice(2));
if (ket_qua.ma_thoat === 0) console.log(ket_qua.thong_bao);
else console.error(ket_qua.thong_bao);
process.exitCode = ket_qua.ma_thoat;
