# Whisper 影片剪輯器 (Vite + React)

單檔原型，提供：
- 影片載入 / 播放
- Whisper 產生字幕 (mock `/api/transcribe`)
- 字幕即時編輯 / 動態載入到 `<track>`
- 多段剪輯區間標記 (資料結構 segments)
- 匯出 VTT
- Canvas+MediaRecorder 硬燒字幕導出 WebM (示範)

## 快速開始

```fish
# 安裝依賴
npm install

# 開發模式
npm run dev
```

瀏覽器開 http://localhost:5173

單檔原型，提供：
- 影片載入 / 播放
- Whisper 產生字幕 (可切換 mock 或後端 Python Whisper)
- 字幕即時編輯 / 動態載入到 `<track>`
- 多段剪輯區間標記 (資料結構 segments)
- 匯出 VTT
- Canvas+MediaRecorder 硬燒字幕導出 WebM (示範)

> 已加入後端 `Express + Python openai-whisper` 串接範例：`server.js` + `functions/transcribe.py`
2. 讓後端 `multipart/form-data` 接收 `file`，呼叫 Whisper，回傳 WebVTT 文字。
瀏覽器開 http://localhost:5173

## 啟動「真實 Whisper 後端」模式

前端現在已改為 **proxy 轉發到 3000**，請：

```fish
# 1) 安裝 Node 依賴 (若尚未安裝)
## 檔案結構

# 2) 安裝 Python 依賴 (建立虛擬環境建議，可用 venv / conda)
```
index.html
vite.config.js          # 含 mock /api/transcribe
src/
  main.jsx              # React 進入點

# 3) (可選) 放置模型檔至 functions/model/large-v3-turbo.pt
# 若未提供，whisper 會自動下載官方名稱模型 (ex: tiny, base, small, medium, large-v3)

# 4) 啟動前後端一起
  App.jsx
```

然後前端一樣開 http://localhost:5173 ，呼叫 `/api/transcribe` 會透過 Vite proxy -> `http://localhost:3000/api/transcribe`。

### 單獨啟動 API

```fish
  WhisperVideoEditor.jsx
  index.css             # Tailwind 入口

# 用 curl 測試 (fish)
postcss.config.js
```

### Python 腳本使用說明

`functions/transcribe.py`：

```bash
tailwind.config.js
```

參數：
- `--model` 預設 `./functions/model/large-v3-turbo.pt`，若檔案不存在，會當作模型名稱交給 whisper 下載。
- `--language` 可改 `en`、`ja`…
- `--task translate` 可直接英文翻譯。

輸出：標準輸出為 WebVTT 文字，stderr 會顯示時間與載入資訊。
```
## API 行為說明
前端 `fetch('/api/transcribe', { method: 'POST', body: FormData })`

後端 Express：
1. 使用 `multer` 讀取上傳檔案 (記憶體)
2. 寫入暫存檔案後呼叫 `python functions/transcribe.py --input <file>`
3. 取得 Python stdout (WebVTT) 回傳。錯誤則回傳 500 JSON。

你可以改成：
- 直接在 Node 端用 `faster-whisper` (需 python binding / 走子程序)；
- 或在雲端呼叫 OpenAI Whisper API，將回傳結果轉成 VTT；
- 或改成 SSE 逐句送回 (前端可做即時字幕出現)。
- `匯出燒錄字幕 WebM`: 以 Canvas 重繪 + MediaRecorder 錄影 (品質/效能受瀏覽器限制)

## 導入 ffmpeg (進階)
安裝：
```bash
npm i @ffmpeg/ffmpeg @ffmpeg/util
```
可在匯出流程：
1. 針對啟用的 segments 做裁切與 concat
2. 將 `cues` 轉 VTT 寫入 FS
3. `-i video -i subs.vtt -c copy output.mkv` (軟字幕) 或 `-vf subtitles=subs.vtt` (硬燒)
## 檔案結構 (更新後)
```
index.html
vite.config.js              # Vite + proxy /api -> 3000
server.js                   # Express API (/api/transcribe)
functions/
  transcribe.py             # Python whisper 呼叫腳本
  model/                    # 可放自訂 *.pt 模型
src/
  main.jsx
  App.jsx
  WhisperVideoEditor.jsx
  index.css
postcss.config.js
tailwind.config.js
``` 

## 導入 ffmpeg (進階)
- 拖曳調整 segment 邊界
## TODO 可延伸
- 字幕多選/批次調整
## 授權
教學與原型示例，請依實務需求調整。

---
如需：
1) SSE 即時字幕、2) faster-whisper GPU 部署、3) 片段裁切 concat、自動分段清理噪音 等功能，可再提出需求。
- 前端執行 whisper.cpp (WebAssembly / WebGPU)

## 授權
教學與原型示例，請依實務需求調整。
>>>>>>> f24e87c (first prototype)
