import React, { useEffect, useRef, useState, useMemo } from "react";
import { motion } from "framer-motion"; // 未來可用於動畫
import { Play, Pause, Scissors, Upload, Download, Captions, Wand2, Save, Loader2 } from "lucide-react";

function toTimeString(sec) {
  if (!Number.isFinite(sec)) return "00:00.000";
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ms = Math.floor((s % 1) * 1000);
  const ss = Math.floor(s % 60);
  const pad = (n, l = 2) => String(n).padStart(l, "0");
  return (h > 0 ? `${pad(h)}:` : "") + `${pad(m)}:${pad(ss)}.${pad(ms, 3)}`;
}

function vttFromCues(cues) {
  const header = "WEBVTT\n\n";
  const body = cues
    .sort((a, b) => a.start - b.start)
    .map((c, i) => {
      const t = (v) => {
        const h = Math.floor(v / 3600);
        const m = Math.floor((v % 3600) / 60);
        const s = Math.floor(v % 60);
        const ms = Math.round((v % 1) * 1000);
        const pad = (n, l = 2) => String(n).padStart(l, "0");
        return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
      };
      return `${i + 1}\n${t(c.start)} --> ${t(c.end)}\n${c.text}\n`;
    })
    .join("\n");
  return header + body;
}

function parseVTT(vttText) {
  const lines = vttText.split(/\r?\n/);
  const cues = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line || /^WEBVTT/i.test(line)) { i++; continue; }
    let idxLine = line;
    if (/^\d+$/.test(idxLine)) { i++; idxLine = lines[i]?.trim() || ""; }
    const m = idxLine.match(/(\d{2}:\d{02}:\d{02}\.\d{3})\s*-->\s*(\d{2}:\d{02}:\d{02}\.\d{3})/);
    if (!m) { i++; continue; }
    const [_, s, e] = m;
    i++;
    const textLines = [];
    while (i < lines.length && lines[i].trim() !== "") {
      textLines.push(lines[i]);
      i++;
    }
    const toSec = (t) => {
      const [hh, mm, rest] = t.split(":");
      const [ss, ms] = rest.split(".");
      return parseInt(hh)*3600 + parseInt(mm)*60 + parseInt(ss) + parseInt(ms)/1000;
    };
    cues.push({ id: crypto.randomUUID(), start: toSec(s), end: toSec(e), text: textLines.join("\n") });
    i++;
  }
  return cues;
}

export default function WhisperVideoEditor() {
  const videoRef = useRef(null);
  const trackRef = useRef(null);
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState("");
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [cues, setCues] = useState([]);
  const [loadingSTT, setLoadingSTT] = useState(false);
  const [segments, setSegments] = useState([]);

  // 新增：計算目前時間應顯示的字幕 (多行合併)
  const activeCues = useMemo(() => {
    if (!cues.length) return [];
    return cues.filter(c => currentTime >= c.start && currentTime <= c.end).sort((a,b)=>a.start-b.start);
  }, [cues, currentTime]);

  function onPickFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const u = URL.createObjectURL(f);
    setFile(f);
    setUrl(u);
    setCues([]);
    setSegments([]);
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play(); setPlaying(true); }
    else { v.pause(); setPlaying(false); }
  }

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onLoaded = () => setDuration(v.duration || 0);
    const onTime = () => setCurrentTime(v.currentTime || 0);
    v.addEventListener("loadedmetadata", onLoaded);
    v.addEventListener("timeupdate", onTime);
    return () => {
      v.removeEventListener("loadedmetadata", onLoaded);
      v.removeEventListener("timeupdate", onTime);
    };
  }, [url]);

  useEffect(() => {
    if (!trackRef.current) return;
    const blob = new Blob([vttFromCues(cues)], { type: "text/vtt" });
    const u = URL.createObjectURL(blob);
    trackRef.current.src = u;
    return () => URL.revokeObjectURL(u);
  }, [cues]);

  async function transcribe() {
    if (!file) return;
    setLoadingSTT(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/transcribe", { method: "POST", body: fd });
      if (!res.ok) throw new Error(`Transcribe failed: ${res.status}`);
      const vttText = await res.text();
      const parsed = parseVTT(vttText);
      setCues(parsed);
    } catch (err) {
      console.error(err);
      alert("轉字幕失敗，請檢查後端 /api/transcribe。");
    } finally {
      setLoadingSTT(false);
    }
  }

  const progress = duration ? currentTime / duration : 0;

  function addSegmentAroundCursor() {
    const span = 5;
    const s = Math.max(0, currentTime - span);
    const e = Math.min(duration, currentTime + span);
    setSegments((arr) => [...arr, { id: crypto.randomUUID(), start: s, end: e, enabled: true }]);
  }
  function updateSegment(id, patch) {
    setSegments((arr) => arr.map(s => s.id === id ? { ...s, ...patch } : s));
  }
  function removeSegment(id) {
    setSegments((arr) => arr.filter(s => s.id !== id));
  }

  function exportVTT() {
    const blob = new Blob([vttFromCues(cues)], { type: "text/vtt" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (file?.name?.replace(/\.[^.]+$/, "") || "subtitles") + ".vtt";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function exportBurnedWebM() {
    if (!videoRef.current) return;
    const v = videoRef.current;
    if (!url) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth || 1280;
    canvas.height = v.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    const stream = canvas.captureStream();
    const srcStream = v.captureStream ? v.captureStream() : null;
    if (srcStream) {
      const audioTracks = srcStream.getAudioTracks();
      if (audioTracks.length) stream.addTrack(audioTracks[0]);
    }
    const mr = new MediaRecorder(stream, { mimeType: "video/webm" });
    const chunks = [];
    mr.ondataavailable = (e) => chunks.push(e.data);
    let rafId;
    function draw() {
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const t = v.currentTime;
      const active = cues.filter(c => t >= c.start && t <= c.end);
      if (active.length) {
        const text = active.map(a => a.text).join("\n");
        const pad = 16;
        ctx.font = "bold 36px system-ui, -apple-system, Segoe UI, Roboto";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        const lines = text.split(/\n/);
        const lineHeight = 44;
        const blockHeight = lineHeight * lines.length + pad*2;
        const y = canvas.height - 40;
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = "black";
        ctx.fillRect(0, y - blockHeight, canvas.width, blockHeight);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "white";
        lines.forEach((l, i) => {
          ctx.fillText(l, canvas.width/2, y - pad - (lines.length-1-i)*lineHeight);
        });
      }
      rafId = requestAnimationFrame(draw);
    }
    mr.start(250);
    v.currentTime = 0;
    await v.play();
    draw();
    await new Promise((res) => {
      const onEnded = () => { v.removeEventListener("ended", onEnded); res(); };
      v.addEventListener("ended", onEnded);
    });
    cancelAnimationFrame(rafId);
    mr.stop();
    const blob = await new Promise((res) => {
      mr.onstop = () => res(new Blob(chunks, { type: "video/webm" }));
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (file?.name?.replace(/\.[^.]+$/, "") || "output") + "_burned.webm";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function Timeline() {
    const barRef = useRef(null);
    function seek(e) {
      const rect = barRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const ratio = Math.min(1, Math.max(0, x / rect.width));
      if (videoRef.current) videoRef.current.currentTime = ratio * duration;
    }
    return (
      <div className="w-full select-none">
        <div className="relative h-4 bg-gray-200 rounded-full cursor-pointer" ref={barRef} onMouseDown={seek}>
          <div className="absolute top-0 left-0 h-4 bg-gray-400 rounded-full" style={{ width: `${(duration? (currentTime / duration):0)*100}%` }} />
          {segments.map((s) => (
            <div key={s.id}
                 className={`absolute top-0 h-4 ${s.enabled?"bg-green-400":"bg-gray-300"} opacity-70 rounded`}
                 style={{ left: `${(s.start/duration)*100}%`, width: `${((s.end-s.start)/duration)*100}%` }}
            />
          ))}
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>{toTimeString(0)}</span>
            <span>{toTimeString(currentTime)}</span>
          <span>{toTimeString(duration)}</span>
        </div>
      </div>
    );
  }

  function SubtitleEditor() {
    function updateCue(id, patch) { setCues((arr) => arr.map(c => c.id === id ? { ...c, ...patch } : c)); }
    function addCueAtNow() {
      const s = Math.max(0, currentTime - 1);
      const e = Math.min(duration, currentTime + 2);
      setCues((arr) => [...arr, { id: crypto.randomUUID(), start: s, end: e, text: "新字幕" }]);
    }
    return (
      <div className="h-full overflow-y-auto space-y-3 pr-1">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-600">字幕共 {cues.length} 筆</div>
          <button onClick={addCueAtNow} className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 text-sm">+ 新增</button>
        </div>
        {cues.sort((a,b)=>a.start-b.start).map((c) => (
          <div key={c.id} className="p-3 bg-white rounded-2xl shadow-sm border">
            <div className="grid grid-cols-2 gap-2 mb-2">
              <label className="text-xs text-gray-500">開始
                <input type="number" step="0.001" value={c.start}
                  onChange={(e)=>updateCue(c.id,{start:parseFloat(e.target.value)||0})}
                  className="w-full mt-1 px-2 py-1 border rounded"/>
              </label>
              <label className="text-xs text-gray-500">結束
                <input type="number" step="0.001" value={c.end}
                  onChange={(e)=>updateCue(c.id,{end:parseFloat(e.target.value)||0})}
                  className="w-full mt-1 px-2 py-1 border rounded"/>
              </label>
            </div>
            <textarea value={c.text} onChange={(e)=>updateCue(c.id,{text:e.target.value})}
              className="w-full h-24 p-2 border rounded resize-y"/>
            <div className="mt-2 flex gap-2">
              <button onClick={()=>{ if(videoRef.current) videoRef.current.currentTime=c.start; }}
                className="px-2 py-1 text-sm rounded bg-gray-100 hover:bg-gray-200">跳到開始</button>
              <button onClick={()=>{ if(videoRef.current) videoRef.current.currentTime=c.end; }}
                className="px-2 py-1 text-sm rounded bg-gray-100 hover:bg-gray-200">跳到結束</button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto p-4 md:p-8">
        <header className="flex items-center justify-between mb-4">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Whisper 影片剪輯器</h1>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border rounded-2xl shadow-sm cursor-pointer hover:bg-gray-50">
              <Upload className="w-4 h-4"/>
              <span>匯入影片</span>
              <input type="file" accept="video/*" onChange={onPickFile} className="hidden" />
            </label>
            <button onClick={transcribe} disabled={!file || loadingSTT}
              className="inline-flex items-center gap-2 px-3 py-2 bg-black text-white rounded-2xl shadow hover:opacity-90 disabled:opacity-40">
              {loadingSTT? <Loader2 className="w-4 h-4 animate-spin"/> : <Wand2 className="w-4 h-4"/>}
              產生字幕（Whisper）
            </button>
            <button onClick={exportVTT} disabled={!cues.length}
              className="inline-flex items-center gap-2 px-3 py-2 bg-white border rounded-2xl shadow-sm hover:bg-gray-50">
              <Save className="w-4 h-4"/> 匯出VTT
            </button>
            <button onClick={exportBurnedWebM} disabled={!url}
              className="inline-flex items-center gap-2 px-3 py-2 bg-white border rounded-2xl shadow-sm hover:bg-gray-50">
              <Download className="w-4 h-4"/> 匯出燒錄字幕 WebM
            </button>
          </div>
        </header>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl shadow border overflow-hidden">
            <div className="relative">
              {url ? (
                <video ref={videoRef} src={url} className="w-full bg-black" controls playsInline />
              ) : (
                <div className="aspect-video flex items-center justify-center text-gray-400">尚未匯入影片</div>
              )}
              {cues.length > 0 && (
                <div className="absolute left-0 right-0 top-2 flex justify-center pointer-events-none">
                  <div className="px-3 py-1 bg-black/50 text-white rounded-xl text-xs inline-flex items-center gap-1">
                    <Captions className="w-3 h-3"/> 已載入 {cues.length} 則字幕
                  </div>
                </div>
              )}
              {url && (
                <track ref={trackRef} kind="subtitles" srcLang="zh" label="Auto (Whisper)" default />
              )}
              {/* 新增：自訂即時字幕 overlay (獨立於原生 track，立即反映編輯狀態) */}
              {activeCues.length > 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-end p-6">
                  <div className="w-full flex justify-center">
                    <div className="max-w-3xl w-full text-center text-white text-lg font-semibold leading-snug drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                      {activeCues.map(c => (
                        <div key={c.id} className="mb-2 last:mb-0 whitespace-pre-wrap">
                          {c.text.split(/\n/).map((line,i)=>(<div key={i}>{line}</div>))}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 border-t">
              <div className="flex items-center gap-3 mb-3">
                <button onClick={togglePlay} disabled={!url}
                  className="inline-flex items-center gap-2 px-3 py-2 bg-black text-white rounded-2xl shadow disabled:opacity-40">
                  {playing ? <Pause className="w-4 h-4"/> : <Play className="w-4 h-4"/>}
                  {playing ? "暫停" : "播放"}
                </button>
                <button onClick={addSegmentAroundCursor} disabled={!url}
                  className="inline-flex items-center gap-2 px-3 py-2 bg-white border rounded-2xl shadow-sm hover:bg-gray-50">
                  <Scissors className="w-4 h-4"/> 在目前位置新增剪輯段
                </button>
                <div className="ml-auto text-sm text-gray-600">目前時間：{toTimeString(currentTime)}</div>
              </div>
              <Timeline />
            </div>
            {segments.length > 0 && (
              <div className="p-4 border-t">
                <h3 className="font-medium mb-3">剪輯段</h3>
                <div className="space-y-3">
                  {segments.map((s) => (
                    <div key={s.id} className="p-3 bg-gray-50 rounded-xl border flex items-center gap-3">
                      <label className="text-xs text-gray-500">啟用
                        <input type="checkbox" className="ml-2" checked={s.enabled}
                          onChange={(e)=>updateSegment(s.id,{enabled:e.target.checked})}/>
                      </label>
                      <label className="text-xs text-gray-500">開始
                        <input type="number" step="0.001" value={s.start}
                          onChange={(e)=>updateSegment(s.id,{start:parseFloat(e.target.value)||0})}
                          className="ml-2 w-28 px-2 py-1 border rounded"/>
                      </label>
                      <label className="text-xs text-gray-500">結束
                        <input type="number" step="0.001" value={s.end}
                          onChange={(e)=>updateSegment(s.id,{end:parseFloat(e.target.value)||0})}
                          className="ml-2 w-28 px-2 py-1 border rounded"/>
                      </label>
                      <div className="text-xs text-gray-500">長度 {toTimeString(Math.max(0, s.end - s.start))}</div>
                      <div className="ml-auto flex gap-2">
                        <button onClick={()=>{ if(videoRef.current) videoRef.current.currentTime=s.start; }} className="px-2 py-1 text-sm rounded bg-white border">跳到開始</button>
                        <button onClick={()=>removeSegment(s.id)} className="px-2 py-1 text-sm rounded bg-white border">刪除</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="bg-white rounded-2xl shadow border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Captions className="w-4 h-4"/>
              <h3 className="font-medium">字幕編輯</h3>
            </div>
            <SubtitleEditor />
          </div>
        </div>
        <section className="mt-8 text-sm text-gray-600 space-y-2">
          <h2 className="font-medium text-gray-800">使用說明</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>按「匯入影片」載入檔案，接著可直接播放。</li>
            <li>按「產生字幕（Whisper）」會把影片檔 POST 到 <code>/api/transcribe</code>，伺服器請回傳 WebVTT 文字。</li>
            <li>字幕可在右側面板編輯，會即時反映到播放字幕與匯出。</li>
            <li>時間軸可新增多段剪輯區間（目前示範為標記，實際裁切請於匯出階段處理）。</li>
            <li>「匯出VTT」可取得軟字幕；「匯出燒錄字幕 WebM」會以 Canvas+MediaRecorder 將字幕燒進影像（示範等級）。</li>
          </ul>
          <p className="text-xs">實務建議：使用 <code>@ffmpeg/ffmpeg</code> 於匯出階段實作真正「剪輯（裁切＋接續）」與「封裝字幕（MKV/MP4）」；本範例已預留 cues/segments 資料結構，便於串接。</p>
        </section>
      </div>
    </div>
  );
}
