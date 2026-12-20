# Wi-Fi QR Join

Alat statis untuk memindai QR Wi-Fi dan menyambungkan laptop Windows ke jaringan itu. Semua berjalan di komputer ini: kamera, pembaca QR, dan skrip koneksi. Tidak perlu internet.

Browser tidak bisa mengganti jaringan Wi-Fi sendiri. Setelah QR terbaca, halaman ini membuat file `.cmd`. Jalankan file itu supaya Windows menambahkan profil jaringan dan bergabung.

## Cara menjalankan

1. Buka folder ini.
2. Klik dua kali `start.bat`.
3. Browser akan membuka [http://127.0.0.1:8765/](http://127.0.0.1:8765/).
4. Izinkan akses kamera jika diminta.

Biarkan jendela `start.bat` tetap terbuka selama memindai. Tutup jendela itu untuk menghentikan server lokal.

Kamera browser hanya aktif di alamat lokal seperti `http://127.0.0.1`. Membuka `index.html` langsung dari folder biasanya memblokir kamera.

`start.bat` memakai Python jika tersedia. Jika Python tidak ada, skrip itu menjalankan `serve.ps1`.

## Cara menyambung ke Wi-Fi

1. Klik **Start camera**.
2. Arahkan kamera laptop ke QR Wi-Fi di ponsel, stiker router, atau cetakan.
3. Periksa nama jaringan, jenis keamanan, dan kata sandi.
4. Klik **Download connect script**.
5. Jalankan file `.cmd` yang terunduh. Windows akan menambahkan jaringan lalu mencoba menyambung.

Jika kamera tidak bisa dipakai:

- unggah foto QR lewat **Upload QR image**, atau
- tempel teks QR, misalnya `WIFI:T:WPA;S:NamaJaringan;P:kata-sandi;;`, lalu klik **Read pasted text**.

## Yang didukung

- QR Wi-Fi standar yang diawali `WIFI:`
- Jaringan terbuka, WEP, WPA/WPA2, dan WPA3
- SSID tersembunyi
- Karakter khusus pada nama atau kata sandi yang di-escape sesuai format QR Wi-Fi

Yang belum didukung: QR enterprise / 802.1X dan kode Wi-Fi Easy Connect yang diawali `DPP:`.

## File di folder ini

| File | Fungsi |
| --- | --- |
| `index.html` | Halaman pemindai |
| `styles.css` | Tampilan halaman |
| `app.js` | Kamera, unggah gambar, dan unduhan skrip |
| `wifi.js` | Pembaca teks QR Wi-Fi dan pembuat profil Windows |
| `start.bat` | Menyalakan server lokal dan membuka browser |
| `serve.ps1` | Server lokal cadangan jika Python tidak ada |
| `vendor/jsQR.js` | Pustaka pembaca QR yang disimpan lokal |
| `vendor/LICENSE-jsQR.txt` | Lisensi Apache-2.0 untuk jsQR |

## Catatan

- Data QR tidak dikirim ke internet.
- Kata sandi Wi-Fi tampil di halaman dan ikut tertulis di skrip `.cmd`. Hapus file unduhan itu setelah laptop tersambung.
- Windows mungkin meminta konfirmasi saat file `.cmd` dijalankan.
- Jika port `8765` sedang dipakai, tutup proses lama atau jalankan `serve.ps1`, yang akan mencari port lokal lain.
