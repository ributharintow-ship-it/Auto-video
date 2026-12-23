import 'dotenv/config';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createWriteStream, existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {GoogleGenAI, Type} from '@google/genai';
import {MsEdgeTTS, OUTPUT_FORMAT} from 'msedge-tts';
import ffprobeStatic from 'ffprobe-static';

const execFileAsync = promisify(execFile);

const SYSTEM_INSTRUCTION = `Kamu adalah scriptwriter & sutradara video pendek Indonesia (Reels, TikTok, Shorts, YouTube).
Ubah topik atau isi artikel berita pengguna menjadi JSON naskah video yang menarik, akurat sesuai isi artikel, ringkas, dan natural untuk dibacakan voice-over.

Aturan wajib:
- Output HANYA JSON valid sesuai schema.
- Jangan mengarang fakta baru jika sumbernya adalah artikel berita.
- Buat 4 sampai 5 scene: pembuka (hook) -> fakta/poin inti -> penutup (CTA).
- "headline": maksimal 4-6 kata untuk ditampilkan besar di layar.
- "narration": 1-2 kalimat bahasa Indonesia lisan yang enak didengar (sekitar 10-18 kata per scene).
- "visualQuery": 2-4 kata kunci bahasa Inggris untuk mencari foto/video stok Pexels.`;

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {type: Type.STRING},
    accentColor: {type: Type.STRING},
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          headline: {type: Type.STRING},
          narration: {type: Type.STRING},
          visualQuery: {type: Type.STRING},
        },
        required: ['headline', 'narration', 'visualQuery'],
      },
    },
  },
  required: ['title', 'accentColor', 'scenes'],
};

function decodeHtmlEntities(str) {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractReadableText(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ');

  const articleMatch = cleaned.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const body = articleMatch ? articleMatch[1] : cleaned;

  const paragraphs = [];
  const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = pRegex.exec(body)) !== null) {
    const plain = decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    if (plain.length >= 45) paragraphs.push(plain);
  }

  let text = paragraphs.join('\n\n');
  if (text.length < 150) {
    text = decodeHtmlEntities(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }

  return {title, text: text.slice(0, 6000)};
}

export async function fetchArticleFromUrl(rawUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new Error('Format link berita tidak valid. Awali dengan https://');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('Link berita harus memakai http:// atau https://');
  }

  const res = await fetch(parsedUrl.toString(), {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
    },
  });

  if (!res.ok) {
    throw new Error(`Situs berita menolak akses (HTTP ${res.status}). Coba salin teks beritanya secara manual.`);
  }

  const html = await res.text();
  const {title, text} = extractReadableText(html);
  if (!text || text.length < 100) {
    throw new Error('Isi artikel terlalu pendek atau terproteksi paywall/JS.');
  }

  const sourceName = parsedUrl.hostname.replace(/^www\./i, '');
  return {title: title || sourceName, text, sourceName};
}

async function generateScript(promptText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new Error('GEMINI_API_KEY belum diisi. Klik "⚙ Pengaturan" untuk mengisinya.');
  }
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const ai = new GoogleGenAI({apiKey});

  const res = await ai.models.generateContent({
    model,
    contents: promptText,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema,
      temperature: 0.6,
    },
  });

  if (!res.text) throw new Error('Respons Gemini kosong.');
  const parsed = JSON.parse(res.text);
  if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
    throw new Error('Gemini tidak mengembalikan daftar scene.');
  }
  return parsed;
}

async function getAudioDurationSec(filePath) {
  const bin = ffprobeStatic?.path || 'ffprobe';
  try {
    const {stdout} = await execFileAsync(bin, [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const dur = parseFloat(stdout.trim());
    return Number.isFinite(dur) && dur > 0.5 ? dur : 4.0;
  } catch {
    return 4.0;
  }
}

async function synthesizeWithMsEdgeTTS(text, outMp3Path, voice) {
  const safeText = escapeXml(text);
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const tts = new MsEdgeTTS();
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const {audioStream} = tts.toStream(safeText);
      await new Promise((resolvePromise, rejectPromise) => {
        const ws = createWriteStream(outMp3Path);
        audioStream.on('error', rejectPromise);
        ws.on('error', rejectPromise);
        ws.on('finish', resolvePromise);
        audioStream.pipe(ws);
      });
      const dur = await getAudioDurationSec(outMp3Path);
      return {ok: true, durationSec: Number((dur + 0.4).toFixed(2))};
    } catch (err) {
      if (attempt === maxAttempts) {
        console.warn('TTS gagal:', err instanceof Error ? err.message : err);
        const words = text.split(/\s+/).filter(Boolean).length;
        return {ok: false, durationSec: Math.max(3.0, Number((words / 2.4 + 0.8).toFixed(2)))};
      }
      await new Promise((r) => setTimeout(r, 1200 * attempt));
    }
  }
  return {ok: false, durationSec: 4.0};
}

async function tryFetchPexelsPhoto(query, outPath, format) {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return false;
  const orientation = format === '9:16' ? 'portrait' : 'landscape';
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&orientation=${orientation}&per_page=1`;
  try {
    const res = await fetch(url, {headers: {Authorization: key}});
    if (!res.ok) return false;
    const data = await res.json();
    const src = data?.photos?.[0]?.src?.large2x || data?.photos?.[0]?.src?.large;
    if (!src) return false;
    const imgRes = await fetch(src);
    if (!imgRes.ok) return false;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    writeFileSync(outPath, buf);
    return true;
  } catch {
    return false;
  }
}

export async function runAutoVideoPipeline({
  topic = '',
  url = '',
  articleText = '',
  sourceName = '',
  format = '9:16',
  voice = process.env.TTS_VOICE || 'id-ID-ArdiNeural',
  renderMp4 = true,
  onStatus = (msg) => console.log(msg),
}) {
  const root = process.env.APP_ROOT || process.cwd();
  const genDir = resolve(root, 'public/generated');
  const outDir = resolve(root, 'out');
  if (existsSync(genDir)) rmSync(genDir, {recursive: true, force: true});
  mkdirSync(genDir, {recursive: true});
  mkdirSync(outDir, {recursive: true});

  let finalTitle = topic;
  let finalSource = sourceName;
  let promptText = '';

  if (url) {
    onStatus(`1/5 Mengambil isi berita dari ${url}...`);
    const article = await fetchArticleFromUrl(url);
    finalTitle = topic || article.title;
    finalSource = sourceName || article.sourceName;
    promptText = `Ringkas artikel berita berikut dari "${finalSource}" menjadi video pendek:\n\nJudul: ${article.title}\n\nIsi Artikel:\n${article.text}`;
  } else if (articleText) {
    onStatus('1/5 Membaca teks berita yang dikirim...');
    finalTitle = topic || 'Ringkasan Berita';
    promptText = `Ringkas teks berita berikut menjadi video pendek:\n\n${articleText.slice(0, 6000)}`;
  } else {
    onStatus('1/5 Menyiapkan topik video...');
    promptText = `Judul / topik video: "${topic}"`;
  }

  onStatus('2/5 Menyusun naskah & scene dengan Gemini AI...');
  const script = await generateScript(promptText);

  const scenes = [];
  let ttsAvailable = true;

  for (let i = 0; i < script.scenes.length; i++) {
    const raw = script.scenes[i];
    onStatus(`3/5 Membuat voice-over & media scene ${i + 1}/${script.scenes.length}...`);

    const mp3Name = `scene-${i}.mp3`;
    const mp3Path = resolve(genDir, mp3Name);
    const tts = await synthesizeWithMsEdgeTTS(raw.narration, mp3Path, voice);
    if (!tts.ok) ttsAvailable = false;

    const imgName = `scene-${i}.jpg`;
    const imgPath = resolve(genDir, imgName);
    const gotPhoto = await tryFetchPexelsPhoto(raw.visualQuery, imgPath, format);

    scenes.push({
      id: i,
      headline: raw.headline,
      narration: raw.narration,
      visualQuery: raw.visualQuery,
      durationSec: tts.durationSec,
      ...(tts.ok ? {audioFile: `generated/${mp3Name}`} : {}),
      ...(gotPhoto ? {mediaFile: `generated/${imgName}`, mediaType: 'image'} : {mediaType: 'none'}),
    });
  }

  if (!ttsAvailable) {
    onStatus('Info: Salah satu audio narator gagal dibuat (cek koneksi internet).');
  }

  const job = {
    title: script.title || finalTitle,
    format,
    fps: 30,
    accentColor: script.accentColor || '#22C55E',
    ...(finalSource ? {sourceName: finalSource} : {}),
    scenes,
  };

  const jobPath = resolve(root, 'src/data/job.json');
  mkdirSync(resolve(root, 'src/data'), {recursive: true});
  writeFileSync(jobPath, JSON.stringify(job, null, 2), 'utf-8');

  let mp4Path = null;
  if (renderMp4) {
    const compId = format === '16:9' ? 'YouTubeAuto' : 'ShortAuto';
    const fileName = format === '16:9' ? 'video-16x9.mp4' : 'video-9x16.mp4';
    mp4Path = resolve(outDir, fileName);
    onStatus(`4/5 Merender MP4 (${format}) dengan Remotion...`);
    await execFileAsync(
      process.platform === 'win32' ? 'npx.cmd' : 'npx',
      ['remotion', 'render', 'src/index.ts', compId, mp4Path],
      {cwd: root}
    );
    onStatus(`5/5 Selesai! File MP4 siap: out/${fileName}`);
  } else {
    onStatus('Selesai menyusun aset! Jalankan "npm run studio" untuk preview.');
  }

  return {
    job,
    ttsAvailable,
    videoUrl: mp4Path ? `/out/${format === '16:9' ? 'video-16x9.mp4' : 'video-9x16.mp4'}` : null,
  };
}

const isDirect = process.argv[1] && process.argv[1].endsWith('pipeline.mjs');
if (isDirect) {
  const args = process.argv.slice(2);
  let topic = '';
  let url = '';
  let format = '9:16';
  let noRender = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--format' && (args[i + 1] === '9:16' || args[i + 1] === '16:9')) {
      format = args[++i];
    } else if (args[i] === '--url' && args[i + 1]) {
      url = args[++i];
    } else if (args[i] === '--no-render') {
      noRender = true;
    } else if (!args[i].startsWith('--')) {
      topic = args[i];
    }
  }
  if (!topic && !url) topic = '3 Tips Fokus Kerja Tanpa Distraksi';
  runAutoVideoPipeline({topic, url, format, renderMp4: !noRender}).catch((err) => {
    console.error('Gagal menjalankan pipeline:', err.message || err);
    process.exit(1);
  });
}
