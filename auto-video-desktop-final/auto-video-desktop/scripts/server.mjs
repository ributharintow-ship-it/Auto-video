import 'dotenv/config';
import express from 'express';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runAutoVideoPipeline} from './pipeline.mjs';

function getSettingsPath(dataDir) {
  return resolve(dataDir, 'settings.json');
}

function loadSettings(dataDir) {
  const file = getSettingsPath(dataDir);
  if (existsSync(file)) {
    try {
      return JSON.parse(readFileSync(file, 'utf-8'));
    } catch {
      return {};
    }
  }
  return {};
}

function applySettingsToEnv(settings) {
  if (settings.geminiApiKey) process.env.GEMINI_API_KEY = settings.geminiApiKey;
  if (settings.geminiModel) process.env.GEMINI_MODEL = settings.geminiModel;
  if (typeof settings.pexelsApiKey === 'string') process.env.PEXELS_API_KEY = settings.pexelsApiKey;
  if (settings.ttsVoice) process.env.TTS_VOICE = settings.ttsVoice;
}

export function startServer({
  port = Number(process.env.PORT) || 3000,
  rootDir = process.cwd(),
  dataDir = process.env.APP_DATA_DIR || process.cwd(),
} = {}) {
  mkdirSync(dataDir, {recursive: true});
  applySettingsToEnv(loadSettings(dataDir));

  const app = express();
  app.use(express.json({limit: '2mb'}));
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.static(resolve(rootDir, 'public')));
  app.use('/out', express.static(resolve(rootDir, 'out')));

  let isBusy = false;

  // Endpoint pengaturan agar pelanggan desktop tidak perlu mengedit file .env
  app.get('/api/settings', (_req, res) => {
    const s = loadSettings(dataDir);
    res.json({
      hasGeminiKey: Boolean(s.geminiApiKey || (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here')),
      geminiModel: s.geminiModel || process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      hasPexelsKey: Boolean(s.pexelsApiKey || process.env.PEXELS_API_KEY),
      ttsVoice: s.ttsVoice || process.env.TTS_VOICE || 'id-ID-ArdiNeural',
    });
  });

  app.post('/api/settings', (req, res) => {
    const prev = loadSettings(dataDir);
    const next = {
      geminiApiKey:
        typeof req.body?.geminiApiKey === 'string' && req.body.geminiApiKey.trim()
          ? req.body.geminiApiKey.trim()
          : prev.geminiApiKey || '',
      geminiModel: String(req.body?.geminiModel || prev.geminiModel || 'gemini-2.5-flash').trim(),
      pexelsApiKey:
        typeof req.body?.pexelsApiKey === 'string'
          ? req.body.pexelsApiKey.trim()
          : prev.pexelsApiKey || '',
      ttsVoice: req.body?.ttsVoice === 'id-ID-GadisNeural' ? 'id-ID-GadisNeural' : 'id-ID-ArdiNeural',
    };
    writeFileSync(getSettingsPath(dataDir), JSON.stringify(next, null, 2), 'utf-8');
    applySettingsToEnv(next);
    res.json({ok: true, hasGeminiKey: Boolean(next.geminiApiKey)});
  });

  app.post('/api/generate', async (req, res) => {
    if (isBusy) {
      return res.status(409).json({error: 'Masih ada proses render video yang berjalan. Tunggu sebentar.'});
    }
    const topic = String(req.body?.topic || '').trim();
    const url = String(req.body?.url || '').trim();
    const articleText = String(req.body?.articleText || '').trim();
    const sourceName = String(req.body?.sourceName || '').trim();
    const format = req.body?.format === '16:9' ? '16:9' : '9:16';
    const voice = req.body?.voice === 'id-ID-GadisNeural' ? 'id-ID-GadisNeural' : 'id-ID-ArdiNeural';

    if (!topic && !url && !articleText) {
      return res.status(400).json({error: 'Isi judul/topik, tempel link berita, atau kirim teks artikel.'});
    }

    isBusy = true;
    const logs = [];
    try {
      const result = await runAutoVideoPipeline({
        topic,
        url,
        articleText,
        sourceName,
        format,
        voice,
        renderMp4: true,
        onStatus: (msg) => {
          console.log(msg);
          logs.push(msg);
        },
      });
      res.json({
        ok: true,
        title: result.job.title,
        sourceName: result.job.sourceName || null,
        scenes: result.job.scenes.length,
        ttsAvailable: result.ttsAvailable,
        videoUrl: result.videoUrl,
        logs,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : String(err),
        logs,
      });
    } finally {
      isBusy = false;
    }
  });

  return new Promise((resolvePromise) => {
    const server = app.listen(port, '127.0.0.1', () => {
      console.log(`Auto Video Studio server aktif di http://127.0.0.1:${port}`);
      resolvePromise(server);
    });
  });
}

const isDirect = process.argv[1] && process.argv[1].endsWith('server.mjs');
if (isDirect) {
  startServer();
}
