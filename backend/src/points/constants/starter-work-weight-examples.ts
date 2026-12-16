import { CanonicalFunction, WorkWeight } from '@prisma/client';

export interface StarterWorkWeightExampleSeed {
  function: CanonicalFunction;
  weight: WorkWeight;
  roleTitleScope?: string | null;
  exampleText: string;
  hintNote?: string | null;
  sortOrder: number;
}

const RAW_STARTER_EXAMPLES: Array<{
  function: CanonicalFunction;
  weight: WorkWeight;
  roleTitleScope?: string;
  items: Array<[string, string?]>;
}> = [
  // =========================================================================
  // 1. ENGINEERING
  // =========================================================================
  {
    function: CanonicalFunction.Engineering,
    weight: WorkWeight.LOW,
    items: [
      ['Memperbaiki teks label tombol, pesan error, atau penamaan menu pada 1 halaman', 'Perubahan tampilan ringan tanpa mengubah alur data'],
      ['Memperbarui warna, jarak spasi, atau ukuran huruf kecil pada tampilan komponen', 'Cukup bukti tangkapan layar sebelum dan sesudah'],
      ['Menambahkan 1 validasi sederhana pada kolom formulir yang sudah ada', 'Misal batas minimal karakter atau format wajib diisi'],
      ['Menjawab pertanyaan teknis singkat atau memeriksa ulang pengaturan konfigurasi kecil', 'Selesai dalam sekali pengerjaan tanpa ubah alur utama'],
      ['Memperbarui dokumen catatan instalasi atau komentar penjelasan singkat pada kode', 'Dokumen diperbarui jelas dan mudah dipahami'],
    ],
  },
  {
    function: CanonicalFunction.Engineering,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Membangun 1 halaman formulir baru lengkap dengan validasi dan penyimpanan data', 'Ada tampilan layar, simpan data berhasil, dan lolos uji dasar'],
      ['Menambahkan fitur penyaringan, pencarian, dan pengurutan data pada 1 tabel halaman', 'Berjalan mulus di layar komputer maupun ponsel'],
      ['Memperbaiki bug logika pada 1 fitur yang sempat salah simpan atau salah hitung', 'Disertai penambahan skenario uji otomatis agar tidak terulang'],
      ['Membuat 1 endpoint laporan atau ekspor CSV sederhana dari tabel database yang ada', 'Format kolom rapi dan sesuai hak akses pengguna'],
      ['Melakukan pemeriksaan kode (code review) menyeluruh untuk 1 paket perubahan besar rekan tim', 'Memberikan catatan perbaikan konkret dan terverifikasi'],
    ],
  },
  {
    function: CanonicalFunction.Engineering,
    weight: WorkWeight.HIGH,
    items: [
      ['Membangun modul fitur baru yang menyambungkan perubahan skema database, backend, dan layar penuh', 'Lengkap dengan aturan hak akses dan unit test penuh'],
      ['Mengintegrasikan layanan pihak luar (pembayaran, pesan otomatis, atau penyimpanan berkas) beserta penanganan gangguan', 'Diujicoba skenario berhasil dan skenario gagal koneksi'],
      ['Memperbaiki masalah kinerja lambat pada halaman utama dengan menyederhanakan kueri database besar', 'Terukur waktu muat sebelum dan sesudah perbaikan'],
      ['Membangun alur persetujuan bertingkat atau penjadwal otomatis harian beserta catatan riwayat perubahan', 'Memastikan tidak ada proses ganda atau salah izin'],
      ['Menangani perbaikan error produksi yang memengaruhi beberapa fitur sekaligus hingga pulih penuh', 'Ada akar masalah jelas dan langkah pencegahan lanjutan'],
    ],
  },
  {
    function: CanonicalFunction.Engineering,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Merancang dan membangun arsitektur modul inti baru perusahaan dari nol hingga siap produksi', 'Menyentuh banyak modul dan memerlukan uji menyeluruh'],
      ['Melakukan migrasi struktur database besar pada data aktif tanpa kehilangan data maupun waktu henti', 'Lengkap dengan rencana cadangan dan verifikasi data lama'],
      ['Menangani insiden gangguan layanan utama klien/produksi berisiko tinggi sampai sistem normal kembali', 'Koordinasi cepat lintas tim dan bukti pemulihan lengkap'],
      ['Membangun ulang kerangka keamanan akses, otentikasi, dan perlindungan data sensitif seluruh sistem', 'Diverifikasi dengan pengujian hak akses ketat di semua rute'],
    ],
  },

  // =========================================================================
  // 2. QUALITY (QA)
  // =========================================================================
  {
    function: CanonicalFunction.Quality,
    weight: WorkWeight.LOW,
    items: [
      ['Memeriksa ulang 1 perbaikan tampilan kecil atau teks yang baru selesai dikerjakan tim teknis', 'Lampirkan tangkapan layar hasil verifikasi'],
      ['Membuat atau merapikan 3–5 butir skenario uji sederhana pada fitur kecil', 'Daftar langkah uji jelas dan mudah diikuti'],
      ['Mengonfirmasi ulang 1 laporan bug lama apakah masih muncul di lingkungan uji coba', 'Sertakan langkah pengulangan dan hasil uji'],
      ['Memperbarui status daftar uji harian setelah sesi pengecekan rutin', 'Seluruh hasil tercatat rapi'],
    ],
  },
  {
    function: CanonicalFunction.Quality,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Menjalankan pengujian fungsional penuh 1 modul fitur baru dari awal sampai akhir', 'Mencakup alur normal dan alur kesalahan input'],
      ['Menguji kesesuaian tampilan di ukuran layar laptop dan ponsel (uji responsif 1 halaman lengkap)', 'Sertakan bukti hasil uji di kedua ukuran layar'],
      ['Menulis paket skenario uji otomatis untuk 1 fitur alur kerja yang belum terlindungi tes', 'Semua skenario lulus stabil'],
      ['Membuat laporan temuan bug rinci lengkap dengan rekaman langkah, data uji, dan bukti gambar', 'Memudahkan programmer langsung menemukan akar masalah'],
    ],
  },
  {
    function: CanonicalFunction.Quality,
    weight: WorkWeight.HIGH,
    items: [
      ['Menjalankan uji menyeluruh (regresi penuh) seluruh alur utama sistem menjelang rilis versi baru', 'Mencakup hak akses tiap jabatan dan batas tanggal/jam'],
      ['Menyusun skenario uji resmi UAT untuk 1 paket perubahan besar lintas peran dan lintas divisi', 'Lengkap dengan data contoh uji dan ekspektasi hasil'],
      ['Melakukan uji keamanan hak akses antar peran dan antar divisi pada seluruh rute sensitif aplikasi', 'Memastikan tidak ada celah data bocor ke divisi lain'],
      ['Memverifikasi langsung perbaikan dari serangkaian bug kritis pasca-rilis hingga siap dipakai klien', 'Teruji di lingkungan simulasi nyata'],
    ],
  },
  {
    function: CanonicalFunction.Quality,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Memimpin verifikasi kesiapan peluncuran produksi penuh (Go-Live Sign-Off) seluruh modul sistem', 'Menjamin 0 bug kritis sebelum digunakan seluruh kantor/klien'],
      ['Mengawal langsung pengujian bersama klien (Client UAT) untuk sistem inti hingga berita acara disetujui', 'Semua catatan revisi klien terpantau hingga tuntas'],
      ['Merancang standar pengujian otomatis terpadu untuk seluruh aplikasi agar berjalan konsisten', 'Menekan angka kegagalan rilis berulang'],
    ],
  },

  // =========================================================================
  // 3. OPERATIONS & INFRASTRUCTURE
  // =========================================================================
  {
    function: CanonicalFunction.OperationsInfrastructure,
    weight: WorkWeight.LOW,
    items: [
      ['Membuat, mengaktifkan, atau mengatur ulang akses akun kerja standar 1 karyawan baru/lama', 'Bukti akun aktif dan hak akses sesuai permintaan'],
      ['Memasang kabel jaringan, merapikan perangkat meja kerja, atau memasang perangkat pendukung standar', 'Ada foto kondisi sebelum dan sesudah'],
      ['Mengecek rutin ketersediaan ruang penyimpanan cadangan atau kondisi jaringan harian kantor', 'Tercatat hasil pengecekan normal atau temuan'],
      ['Menangani kendala printer, mouse, atau perangkat ringan karyawan hingga bisa dipakai kembali', 'Konfirmasi dari pengguna terkait'],
    ],
  },
  {
    function: CanonicalFunction.OperationsInfrastructure,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Menyiapkan laptop kerja baru dari instalasi dasar hingga seluruh aplikasi kerja siap dipakai', 'Daftar periksa instalasi lengkap dan diserahkan ke karyawan'],
      ['Memperbaiki gangguan koneksi WiFi atau VPN pada satu area ruangan/pengguna hingga stabil', 'Teruji koneksi stabil kembali'],
      ['Memperbarui sertifikat keamanan domain atau pengaturan catatan DNS rutin tanpa memutus layanan', 'Terverifikasi aktif dengan aman'],
      ['Melakukan rilis pembaruan berkala aplikasi ke server uji coba atau produksi yang berjalan lancar', 'Layanan tetap normal pasca-rilis'],
    ],
  },
  {
    function: CanonicalFunction.OperationsInfrastructure,
    weight: WorkWeight.HIGH,
    items: [
      ['Menangani gangguan jaringan internet utama kantor atau server yang menghambat banyak divisi', 'Ada langkah pemulihan cepat dan catatan penyebab'],
      ['Menyiapkan lingkungan server produksi baru lengkap dengan keamanan akses, pemantauan, dan cadangan', 'Siap dipakai tim pengembang untuk rilis aplikasi'],
      ['Melakukan pemulihan dan verifikasi uji coba cadangan database penuh', 'Terbukti cadangan dapat dipulihkan utuh saat darurat'],
      ['Menata ulang jalur jaringan lokal (router/switch) dan pembagian akses aman antar ruangan kantor', 'Dilakukan tanpa mengganggu jam operasional inti'],
    ],
  },
  {
    function: CanonicalFunction.OperationsInfrastructure,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Memulihkan server produksi atau layanan utama klien yang mati total hingga beroperasi normal kembali', 'Koordinasi cepat dan penanganan tuntas berisiko tinggi'],
      ['Melakukan pemindahan server/hosting aplikasi utama perusahaan antar penyedia cloud tanpa kehilangan data', 'Teruji stabilitas setelah pemindahan'],
      ['Menangani insiden keamanan digital serius (dugaan peretasan/kebocoran akun utama) sampai aman penuh', 'Lengkap dengan penguncian akses dan laporan investigasi'],
    ],
  },

  // =========================================================================
  // 4. R&D
  // =========================================================================
  {
    function: CanonicalFunction.RnD,
    weight: WorkWeight.LOW,
    items: [
      ['Mencari referensi ringkas 1 pustaka atau pendekatan teknis kecil untuk membantu tim', 'Ringkasan kelebihan dan kekurangan singkat'],
      ['Memberikan masukan review ringan pada 1 tampilan desain atau alur fitur sederhana', 'Catatan poin perbaikan jelas'],
      ['Memperbarui dokumentasi daftar eksperimen atau catatan temuan singkat tim R&D', 'Tersimpan rapi untuk acuan tim'],
    ],
  },
  {
    function: CanonicalFunction.RnD,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Membuat prototipe cepat (bukti konsep) 1 ide fitur atau integrasi teknologi baru skala kecil', 'Bisa dijalankan dan didemokan hasilnya'],
      ['Membandingkan 2–3 pilihan layanan pihak luar dari sisi harga, batas pakai, dan kesesuaian kebutuhan', 'Hasil perbandingan tertulis dalam tabel siap diputuskan'],
      ['Mendampingi 1 anggota tim menyelesaikan kendala teknis yang buntu selama setengah hari kerja', 'Masalah terpecahkan dan terdokumentasi'],
    ],
  },
  {
    function: CanonicalFunction.RnD,
    weight: WorkWeight.HIGH,
    items: [
      ['Menyusun rancangan teknis lengkap beserta aturan alur data untuk modul sistem baru berisiko tinggi', 'Siap langsung dipakai tim pengembang tanpa ambigu'],
      ['Menyelesaikan investigasi akar masalah teknis rumit lintas sistem yang gagal dipecahkan berhari-hari', 'Solusi terbukti mengatasi masalah hingga tuntas'],
      ['Membangun model uji coba otomasi atau rekomendasi cerdas berbasis AI beserta uji ketepatannya', 'Ada hasil pengukuran tingkat ketepatan'],
    ],
  },
  {
    function: CanonicalFunction.RnD,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Merancang peta arsitektur teknologi utama produk strategis perusahaan untuk kebutuhan jangka panjang', 'Disetujui manajemen dan menjadi standar tim'],
      ['Memimpin riset dan pembangunan inti teknologi pembeda baru yang menentukan daya saing produk kantor', 'Berhasil diuji di skenario nyata perusahaan/klien'],
    ],
  },

  // =========================================================================
  // 5. DELIVERY
  // =========================================================================
  {
    function: CanonicalFunction.Delivery,
    weight: WorkWeight.LOW,
    items: [
      ['Menjadwalkan rapat rutin harian/mingguan atau mengirim notulen singkat rapat proyek', 'Notulen dan daftar tindak lanjut terbagikan'],
      ['Menindaklanjuti konfirmasi ringan ke 1 anggota tim terkait status tugas hari itu', 'Status terbaru tercatat rapi'],
      ['Memperbarui urutan daftar tugas harian dan catatan progres sederhana proyek berjalan', 'Terbarui di aplikasi kerja'],
    ],
  },
  {
    function: CanonicalFunction.Delivery,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Memimpin rapat pemetaan kebutuhan fitur (sprint/kick-off internal) dan memecah target menjadi daftar kerja jelas', 'Semua pihak memahami pembagian dan tenggatnya'],
      ['Mengawal penyelesaian kendala proyek lintas peran hingga target mingguan tetap aman tercapai', 'Tercatat langkah mitigasi dan penyelesaian'],
      ['Menyiapkan bahan demo perkembangan proyek dan mendampingi sesi demo bersama klien', 'Ada daftar umpan balik klien yang tersusun rapi'],
    ],
  },
  {
    function: CanonicalFunction.Delivery,
    weight: WorkWeight.HIGH,
    items: [
      ['Menyusun perencanaan jadwal lengkap proyek multi-divisi baru dari awal hingga serah terima beserta jalur risikonya', 'Disetujui pimpinan dan seluruh divisi terlibat'],
      ['Menegosiasikan ulang perubahan ruang lingkup (scope) atau jadwal penting langsung bersama pimpinan klien', 'Tercapai kesepakatan tertulis yang menjaga target tim'],
      ['Mengawal rangkaian pengujian penerimaan resmi klien (UAT) hingga seluruh daftar revisi tertutup tuntas', 'Berita acara serah terima ditandatangani'],
    ],
  },
  {
    function: CanonicalFunction.Delivery,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Menyelamatkan proyek kritis berisiko tinggi yang mengalami keterlambatan berat lintas divisi sampai kembali aman', 'Ada rencana pemulihan nyata dan target tercapai'],
      ['Mengawal peluncuran langsung (Go-Live) proyek strategis klien bernilai besar bersama seluruh pimpinan tim', 'Sistem aktif dipakai klien tanpa kendala besar'],
    ],
  },

  // =========================================================================
  // 6. BUSINESS DEVELOPMENT
  // =========================================================================
  {
    function: CanonicalFunction.BusinessDevelopment,
    weight: WorkWeight.LOW,
    items: [
      ['Mengirim pesan tindak lanjut rutin atau menyapa ulang calon mitra/klien yang sudah dihubungi sebelumnya', 'Bukti tangkapan layar komunikasi atau catatan hasil'],
      ['Mencari dan mendata 5–10 daftar kontak prospek baru ke buku daftar prospek tim', 'Data kontak tervalidasi lengkap'],
      ['Memperbarui status catatan perkembangan 1 peluang kerja sama yang sedang berjalan', 'Status dan rencana langkah berikutnya jelas'],
    ],
  },
  {
    function: CanonicalFunction.BusinessDevelopment,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Melaksanakan pertemuan perkenalan atau penjajakan awal dengan 1 calon mitra/klien potensial', 'Notulen kebutuhan klien dan jadwal tindak lanjut'],
      ['Menyusun dokumen profil kerja sama atau ringkasan penawaran awal yang disesuaikan kebutuhan prospek', 'Berkas siap kirim dan telah ditinjau'],
      ['Melakukan analisis singkat peluang pasar atau mitra baru untuk 1 bidang industri tertentu', 'Laporan ringkas berisi potensi dan saran langkah'],
    ],
  },
  {
    function: CanonicalFunction.BusinessDevelopment,
    weight: WorkWeight.HIGH,
    items: [
      ['Menyusun dokumen proposal kerja sama strategis lengkap beserta hitungan skema harga bersama tim terkait', 'Siap dipresentasikan ke direksi calon klien'],
      ['Memimpin negosiasi ketentuan komersial dan jadwal dengan calon mitra strategis hingga mendekati kesepakatan', 'Ada poin kesepakatan tertulis yang jelas'],
      ['Membangun skema kemitraan baru lintas perusahaan yang membuka jalur pemasukan berulang', 'Disetujui manajemen kedua belah pihak'],
    ],
  },
  {
    function: CanonicalFunction.BusinessDevelopment,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Menutup kesepakatan kontrak kerja sama strategis bernilai besar hingga penandatanganan resmi selesai', 'Kontrak sah ditandatangani dan serah terima ke tim Delivery'],
      ['Membuka dan mengamankan akun klien korporasi/instansi kunci baru melalui proses tender penuh', 'Lolos seluruh tahapan presentasi hingga pengumuman pemenang'],
    ],
  },

  // =========================================================================
  // 7. SALES ENABLEMENT & PRESALES
  // =========================================================================
  {
    function: CanonicalFunction.SalesEnablementPresales,
    weight: WorkWeight.LOW,
    items: [
      ['Merapikan 1–2 slide presentasi produk standar atau memperbarui daftar harga paket reguler', 'Dokumen diperbarui rapi dan terbagi ke tim'],
      ['Menjawab pertanyaan dasar calon klien terkait spesifikasi standar produk perusahaan', 'Tanggapan jelas dan sesuai brosur resmi'],
      ['Mengarsipkan rekaman demo atau tanya-jawab umum klien ke folder pengetahuan tim', 'Tersusun rapi menurut kategori produk'],
    ],
  },
  {
    function: CanonicalFunction.SalesEnablementPresales,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Menyiapkan bahan presentasi solusi dan alur demo langsung khusus menyesuaikan kebutuhan 1 calon klien', 'Siap dipakai saat rapat demo'],
      ['Memandu sesi demo produk interaktif bersama tim teknis/klien dan mencatat kebutuhan spesifiknya', 'Ada daftar pertanyaan teknis dan jawaban lanjutan'],
      ['Menghitung perkiraan komponen kebutuhan proyek bersama Delivery untuk penyusunan penawaran', 'Rincian lingkup kerja jelas dan realistis'],
    ],
  },
  {
    function: CanonicalFunction.SalesEnablementPresales,
    weight: WorkWeight.HIGH,
    items: [
      ['Menyusun dokumen teknis proposal tender lengkap (arsitektur solusi, jadwal, dan batasan layanan) lintas tim', 'Memenuhi seluruh syarat dokumen pengadaan klien'],
      ['Melakukan presentasi solusi teknis tingkat lanjut langsung di hadapan pimpinan/tim penguji calon klien besar', 'Semua keberatan teknis klien terjawab tuntas'],
      ['Membangun paket peragaan produk (demo sandbox) khusus skenario industri klien yang rumit', 'Dapat dicoba langsung tanpa error'],
    ],
  },
  {
    function: CanonicalFunction.SalesEnablementPresales,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Memimpin sisi solusi dan presentasi teknis pada tender proyek strategis bernilai besar hingga lolos tahap akhir', 'Menjadi penentu kelulusan penawaran perusahaan'],
      ['Menyusun buku pedoman penawaran dan standar nilai produk baru untuk seluruh tim komersial', 'Menjadi acuan resmi penjualan seluruh lini'],
    ],
  },

  // =========================================================================
  // 8. FINANCE
  // =========================================================================
  {
    function: CanonicalFunction.Finance,
    weight: WorkWeight.LOW,
    items: [
      ['Mengecek dan mencocokkan 1–3 bukti transaksi harian sederhana atau kwitansi operasional', 'Bukti lengkap dan nominal cocok'],
      ['Mencatat pemasukan/pengeluaran kas kecil harian ke buku pencatatan keuangan', 'Saldo kas cocok dengan bukti fisik'],
      ['Mengirim pengingat tagihan rutin ke klien dengan format surat standar perusahaan', 'Bukti pengiriman tersimpan'],
    ],
  },
  {
    function: CanonicalFunction.Finance,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Menerbitkan faktur tagihan (invoice) klien lengkap dengan faktur pajak standar dan pengecekan kontrak', 'Nominal, pajak, dan tanggal jatuh tempo akurat'],
      ['Menyusun rekap arus kas mingguan serta memverifikasi pengajuan penggantian biaya tim', 'Semua bukti lampiran lengkap dan dihitung tepat'],
      ['Melakukan pencocokan rekening koran bank harian dengan catatan pembukuan proyek', 'Seluruh transaksi selisih `0`'],
    ],
  },
  {
    function: CanonicalFunction.Finance,
    weight: WorkWeight.HIGH,
    items: [
      ['Menyelesaikan tutup buku keuangan bulanan dan rekonsiliasi menyeluruh seluruh pos anggaran divisi', 'Laporan laba rugi & arus kas bulanan tuntas tanpa selisih'],
      ['Menghitung, melaporkan, dan menyetor kewajiban pajak bulanan perusahaan tepat sebelum tenggat resmi', 'Bukti lapor dan bukti bayar sah terarsip'],
      ['Menyiapkan proyeksi anggaran kas 3 bulan ke depan dan evaluasi pembengkakan biaya proyek berjalan', 'Diserahkan lengkap untuk tinjauan Direksi'],
    ],
  },
  {
    function: CanonicalFunction.Finance,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Menyelesaikan penyusunan laporan keuangan tahunan dan mendampingi penuh proses audit eksternal/pajak', 'Seluruh temuan auditor terjawab lengkap dengan bukti'],
      ['Merancang ulang skema pengendalian anggaran dan penagihan perusahaan untuk menekan piutang macet', 'Disetujui Direksi dan diterapkan lintas divisi'],
    ],
  },

  // =========================================================================
  // 9. HRGA
  // =========================================================================
  {
    function: CanonicalFunction.HRGA,
    weight: WorkWeight.LOW,
    items: [
      ['Mencatat data cuti resmi, izin, atau dispensasi kerja karyawan ke sistem serta memeriksa suratnya', 'Data tanggal dan status surat tervalidasi'],
      ['Membuat surat keterangan kerja standar atau mengarsipkan berkas kepegawaian 1 karyawan', 'Dokumen bernomor surat resmi dan terarsip'],
      ['Mengatur pemesanan ATK rutin atau menangani perbaikan kecil sarana gedung (lampu/AC/meja)', 'Foto bukti selesai terpasang'],
    ],
  },
  {
    function: CanonicalFunction.HRGA,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Menyeleksi berkas lamaran, menjadwalkan, dan mendampingi sesi wawancara kandidat karyawan baru', 'Laporan penilaian hasil wawancara terdokumentasi'],
      ['Menyiapkan seluruh kelengkapan masuk karyawan baru (kontrak kerja, perkenalan aturan, & jadwal orientasi)', 'Checklist penerimaan karyawan tuntas 100%'],
      ['Mengelola proses pengadaan perangkat kerja kantor beserta pembandingan harga vendor', 'Minimal 2–3 pembanding harga sah sebelum ACC'],
    ],
  },
  {
    function: CanonicalFunction.HRGA,
    weight: WorkWeight.HIGH,
    items: [
      ['Menyusun dan meninjau draf perjanjian kontrak klien/vendor atau NDA lintas hukum perusahaan', 'Seluruh klausul hak, kewajiban, & risiko aman'],
      ['Melakukan audit kepatuhan pengisian laporan & pembinaan karyawan bermasalah lintas divisi bulanan', 'Catatan tindak lanjut dan berita acara lengkap'],
      ['Menghitung data penggajian bulanan beserta pencocokan kehadiran, lembur, dan potongan resmi', 'Data siap cair akurat 100% sebelum tanggal gajian'],
    ],
  },
  {
    function: CanonicalFunction.HRGA,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Menyelesaikan penyusunan peraturan perusahaan resmi atau penanganan sengketa ketenagakerjaan/kontrak besar', 'Memenuhi regulasi hukum dan disetujui Direksi'],
      ['Memimpin pembaruan struktur jabatan, penilaian performa menyeluruh, dan kesiapan audit hukum perusahaan', 'Selesai lintas seluruh divisi tepat waktu'],
    ],
  },

  // =========================================================================
  // 10. MANAGEMENT
  // =========================================================================
  {
    function: CanonicalFunction.Management,
    weight: WorkWeight.LOW,
    items: [
      ['Meninjau laporan progres harian tim serta menyetujui pengajuan rutin berisiko rendah', 'Respon tepat waktu dalam hari kerja'],
      ['Memberikan arahan singkat 1-on-1 untuk membuka keraguan teknis/operasional anggota tim', 'Tim langsung bisa lanjut bekerja'],
    ],
  },
  {
    function: CanonicalFunction.Management,
    weight: WorkWeight.MEDIUM,
    items: [
      ['Melakukan sesi pembinaan 1-on-1 mendalam bersama anggota tim yang mengalami penurunan ritme kerja', 'Ada catatan Coaching dan rencana perbaikan konkret'],
      ['Mengevaluasi pemerataan beban kerja mingguan divisi dan menyeimbangkan pembagian tugas antar anggota', 'Tidak ada anggota menumpuk beban berlebihan'],
    ],
  },
  {
    function: CanonicalFunction.Management,
    weight: WorkWeight.HIGH,
    items: [
      ['Menyelesaikan masalah hambatan lintas divisi yang sudah tertahan dan menyepakati aturan main bersama', 'Kendala terbuka dan proyek bergerak kembali'],
      ['Menyusun rencana target kerja kuartalan divisi beserta indikator capaiannya untuk disahkan pimpinan', 'Target terukur dan selaras tujuan perusahaan'],
    ],
  },
  {
    function: CanonicalFunction.Management,
    weight: WorkWeight.VERY_HIGH,
    items: [
      ['Menetapkan kebijakan operasional strategis perusahaan atau menyelamatkan hubungan dengan mitra/klien utama', 'Dampak langsung pada kelangsungan bisnis perusahaan'],
      ['Memimpin tinjauan performa perusahaan menyeluruh dan keputusan penyesuaian struktur/sumber daya utama', 'Terdokumentasi resmi dan dikomunikasikan jelas'],
    ],
  },
];

export const STARTER_WORK_WEIGHT_EXAMPLES: StarterWorkWeightExampleSeed[] = (() => {
  const list: StarterWorkWeightExampleSeed[] = [];
  for (const group of RAW_STARTER_EXAMPLES) {
    group.items.forEach(([exampleText, hintNote], index) => {
      list.push({
        function: group.function,
        weight: group.weight,
        roleTitleScope: group.roleTitleScope || null,
        exampleText,
        hintNote: hintNote || null,
        sortOrder: (index + 1) * 10,
      });
    });
  }
  return list;
})();
