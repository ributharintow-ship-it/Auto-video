# Mesin Video Otomatis (Topik & Link Berita → MP4)

Project siap jalan untuk mengubah **Topik** atau **Link Berita (URL)** menjadi video **MP4 bersuara** otomatis (Reels, TikTok, Shorts `9:16` atau YouTube `16:9`).

Alur kerja otomatisnya:
1. **Ekstrak Berita (jika input URL):** Mengambil judul, isi artikel, dan domain sumber (otomatis ditampilkan sebagai badge `Sumber: domain.com` di video).
2. **Gemini API (gratis):** Meringkas artikel/topik menjadi 4–5 scene naskah voice-over bahasa Indonesia + keyword visual.
3. **`edge-tts` (gratis):** Membuat file audio narator MP3 (`id-ID-ArdiNeural` / `id-ID-GadisNeural`).
4. **Pexels API (opsional, gratis):** Mengambil foto background sesuai keyword tiap scene dan memberi efek zoom *Ken Burns*.
5. **Remotion:** Menggabungkan gambar, animasi teks, subtitle otomatis, badge sumber, dan suara menjadi file **`.mp4`**.

## 1. Persiapan Awal

- **Node.js** (LTS 20+)
- **Python 3** + `edge-tts` (opsional, untuk suara narator otomatis):
  ```bash
  pip install edge-tts
  ```
- **FFmpeg** (agar durasi audio MP3 terbaca presisi oleh `ffprobe`).

## 2. Install & Jalankan

```bash
cd auto-video-machine
npm install
cp .env.example .env
```
*(Di Windows gunakan `copy .env.example .env`)*

Isi `GEMINI_API_KEY` (wajib, gratis dari https://aistudio.google.com/apikey) dan opsional `PEXELS_API_KEY` (gratis dari https://www.pexels.com/api/).

```bash
npm start
```
Buka **http://localhost:3000** → pilih tab **Dari Link Berita** atau **Dari Topik** → klik **Buat Video MP4 Otomatis**.

## 3. Contoh via Terminal (Opsional)

```bash
# Dari Link Berita
npm run make -- --url "https://contoh-berita.com/artikel" --format 9:16

# Dari Topik
npm run make -- "3 kesalahan pemula saat jualan online" --format 9:16
```
