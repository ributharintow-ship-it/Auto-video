# Auto Video Studio — Installer Desktop Final (100% Tanpa Python)

Sudah dirapikan menggunakan **`msedge-tts`** (Node.js) dan **`ffprobe-static`** sehingga pelanggan **tidak perlu install Python, `edge-tts`, FFmpeg, atau mengedit file `.env`**.

Alur pelanggan setelah install `.exe` / `.dmg`:
1. Buka **Auto Video Studio**.
2. Sekali saja: klik **⚙ Pengaturan** → isi **Gemini API Key** gratis dari Google AI Studio.
3. Tempel **Link Berita** atau **Topik** → klik **Buat Video MP4 Otomatis** → **Simpan MP4** (lengkap dengan suara narator Indonesia `Ardi` / `Gadis`!).

## Cara Build Installer `.exe` (Windows)

```bash
cd auto-video-desktop
npm install
npm run dist:win
```
Hasil installer `.exe` muncul di folder `dist/`.

## Cara Build `.exe` & `.dmg` Otomatis via GitHub Actions

1. Upload isi folder `auto-video-desktop` ke repository GitHub.
2. Buka tab **Actions** → pilih **Build Desktop Installers** → klik **Run workflow**.
3. Setelah selesai, unduh installer `.exe` (Windows) dan `.dmg` (macOS) dari bagian **Artifacts**.
