import { chay } from './cli.js';

const ket_qua = chay(process.argv.slice(2));
console.error(ket_qua.thong_bao);
process.exitCode = ket_qua.ma_thoat;
