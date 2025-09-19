import express from 'express';
import multer from 'multer';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

// 健康檢查
app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/transcribe', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    // 建立暫存檔
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'whisper-'));
    const inputPath = path.join(tmpDir, req.file.originalname.replace(/[^a-zA-Z0-9_.-]/g,'_'));
    await fs.writeFile(inputPath, req.file.buffer);

    // 呼叫 python 腳本：python functions/transcribe.py --input <file>
    const py = spawn('python3', ['functions/transcribe.py', '--input', inputPath], { cwd: process.cwd() });

    let stdout = '';
    let stderr = '';
    py.stdout.on('data', d => stdout += d.toString());
    py.stderr.on('data', d => stderr += d.toString());

    py.on('close', code => {
      if (code !== 0) {
        console.error('Python transcribe failed', code, stderr);
        res.status(500).json({ error: 'Transcribe failed', detail: stderr });
      } else {
        // stdout 預期輸出 WebVTT
        res.type('text/vtt').send(stdout);
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API server listening on :${port}`));
