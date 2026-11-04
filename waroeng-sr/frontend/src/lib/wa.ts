import { rp, orderNo, STATUS_LABEL, PAY_LABEL, METHOD_LABEL, TYPE_LABEL, RES_STATUS_LABEL, type Order, type Reservation } from './store';

// Template chat WhatsApp. *teks* = tebal di WhatsApp.
export const waLink = (phone: string, text?: string) => `https://wa.me/${phone}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
const statusUrl = (o: Order) => `${window.location.origin}/status/${o.token}`;
const items = (o: Order) => o.items.map((it) => `• ${it.name} x${it.qty} = ${rp(it.price * it.qty)}`).join('\n');

export const waUmum = () =>
  'Halo *Waroeng SR & Tengkleng Djowo Mbah Sum*,\nsaya ingin bertanya tentang menu / pemesanan.\n\nNama: \nPertanyaan: ';

export const waPaket = () =>
  'Halo *Waroeng SR*,\nsaya ingin bertanya tentang *Paket Panggang / Hantaran*.\n\nNama: \nTanggal acara: \nJumlah ekor / paket: \nAmbil di resto / dikirim: ';

export const waWisata = (paket: string) =>
  `Halo *Waroeng SR*,\nsaya tertarik dengan paket wisata off road *${paket}*.\n\nNama: \nTanggal rencana: \nJumlah orang: \nMohon info ketersediaannya. Terima kasih.`;

export const waReservasiTanya = () =>
  'Halo *Waroeng SR*,\nsaya ingin bertanya tentang *reservasi meja*.\n\nNama: \nTanggal & jam: \nJumlah orang: ';

// Pelanggan -> resto
export const waTanyaPesanan = (o: Order) =>
  `Halo *Waroeng SR*,\nsaya ingin menanyakan pesanan saya.\n\n*No. Pesanan:* #${orderNo(o)}\n*Nama:* ${o.name}\n*Tipe:* ${TYPE_LABEL[o.type]}\n*Total:* ${rp(o.total)}\n*Status:* ${STATUS_LABEL[o.status]} · ${PAY_LABEL[o.payStatus]}\n\nPertanyaan: `;

export const waBatalPesanan = (o: Order) =>
  `Halo *Waroeng SR*,\nsaya ingin *membatalkan pesanan* berikut:\n\n*No. Pesanan:* #${orderNo(o)}\n*Nama:* ${o.name}\n*Total:* ${rp(o.total)} (${PAY_LABEL[o.payStatus]})\n\nAlasan: \nMohon info pengembalian dananya. Terima kasih.`;

export const waTanyaReservasi = (r: Reservation) =>
  `Halo *Waroeng SR*,\nsaya ingin menanyakan reservasi saya.\n\n*Kode:* ${r.code}\n*Nama:* ${r.name}\n*Jadwal:* ${r.date} pukul ${r.time}\n*Jumlah:* ${r.people} orang\n*Status:* ${RES_STATUS_LABEL[r.status]}\n\nPertanyaan: `;

// Admin -> pelanggan
export const waKabariPesanan = (o: Order) => {
  const jam = o.pickupConfirmed ?? o.pickupTime;
  const lines = [
    `Halo Kak *${o.name}*,`,
    `terima kasih sudah memesan di *Waroeng SR*.`,
    '',
    `*No. Pesanan:* #${orderNo(o)}`,
    `*Tipe:* ${TYPE_LABEL[o.type]}${o.date ? ` · ${o.date}` : ''}`,
    items(o),
    ...(o.discount > 0 ? [`Promo: -${rp(o.discount)}`] : []),
    ...(o.shippingFee !== null && o.courier ? [`Ongkir (${o.courier}): ${rp(o.shippingFee)}`] : []),
    `*Total: ${rp(o.total)}*`,
    `*Pembayaran:* ${METHOD_LABEL[o.payment]} · ${PAY_LABEL[o.payStatus]}`,
    `*Status:* ${STATUS_LABEL[o.status]}`,
    `*Jam ambil/tiba:* ${jam}`,
  ];
  if (o.status === 'menunggu' && o.payment === 'qris' && o.payStatus !== 'lunas') lines.push('', 'Silakan bayar lewat QRIS sesuai total dan unggah bukti di tautan di bawah.');
  if (o.status === 'selesai') lines.push('', 'Pesanan sudah *siap*. Silakan diambil, tunjukkan nomor pesanan ke kasir ya.');
  if (o.status === 'dibatalkan') lines.push('', `Mohon maaf, pesanan dibatalkan.${o.cancelReason ? ` Alasan: ${o.cancelReason}` : ''}`);
  lines.push('', `Cek status: ${statusUrl(o)}`, '', 'Salam hangat,', '*Waroeng SR & Tengkleng Djowo Mbah Sum*');
  return lines.join('\n');
};

export const waKabariReservasi = (r: Reservation, holdMinutes: number) => {
  const head = `Halo Kak *${r.name}*,\nberikut info reservasi Anda di *Waroeng SR*:\n\n*Kode:* ${r.code}\n*Jadwal:* ${r.date} pukul ${r.time} WIB\n*Jumlah:* ${r.people} orang\n`;
  const body = r.status === 'dikonfirmasi'
    ? `*Status: DIKONFIRMASI*\n\nMeja kami tahan sampai ${holdMinutes} menit dari jam reservasi. Kabari kami bila ada perubahan.`
    : r.status === 'ditolak'
      ? `*Status: Belum dapat kami terima*${r.rejectReason ? `\nAlasan: ${r.rejectReason}` : ''}\n\nSilakan pilih jadwal lain, kami siap membantu.`
      : `*Status: ${RES_STATUS_LABEL[r.status]}*`;
  return `${head}${body}\n\nCek status: ${window.location.origin}/status?reservasi=${r.code}\n\nSalam hangat,\n*Waroeng SR & Tengkleng Djowo Mbah Sum*`;
};
