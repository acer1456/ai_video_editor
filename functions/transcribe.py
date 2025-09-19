#!/usr/bin/env python3
"""將輸入音影片檔轉成 WebVTT 字幕，stdout 輸出。

使用方式：
  python functions/transcribe.py --input /path/to/file

預期：
  1. 載入 ./functions/model/large-v3-turbo.pt (若不存在會提示)
  2. 使用 openai-whisper (或 faster-whisper)；此處示範 openai-whisper API。

依賴：
  pip install -U openai-whisper torch
  (Apple Silicon 可用: pip install torch --index-url https://download.pytorch.org/whl/cpu)

若想切換為 faster-whisper：
  pip install faster-whisper
  並改用 from faster_whisper import WhisperModel

注意：large-v3-turbo 是示例名稱，實務可改用 'large-v3' 或其他官方名稱；
      若使用自訂 .pt 模型權重路徑需確定與套件相容。
"""
import argparse
import sys
import os
import time

try:
    import whisper  # openai-whisper
except ImportError:
    print("ERROR: whisper 套件未安裝，請先 pip install -U openai-whisper", file=sys.stderr)
    sys.exit(1)


def sec_to_timestamp(sec: float) -> str:
    if sec < 0:
        sec = 0
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    ms = int(round((sec - int(sec)) * 1000))
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


def to_vtt(segments) -> str:
    lines = ["WEBVTT", ""]
    for i, seg in enumerate(segments, start=1):
        start = sec_to_timestamp(seg['start'])
        end = sec_to_timestamp(seg['end'])
        text = seg['text'].strip().replace('-->', '→')  # 避免干擾 VTT 語法
        lines.append(str(i))
        lines.append(f"{start} --> {end}")
        lines.append(text)
        lines.append("")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', required=True, help='輸入音訊或影片檔案')
    parser.add_argument('--model', default='./functions/model/large-v3-turbo.pt', help='模型路徑或名稱')
    parser.add_argument('--language', default='zh', help='語言 (e.g. zh, en)')
    parser.add_argument('--task', default='transcribe', choices=['transcribe', 'translate'])
    args = parser.parse_args()

    if not os.path.exists(args.input):
        print('ERROR: input file not found', file=sys.stderr)
        sys.exit(2)

    model_path = args.model

    # 嘗試按路徑載入；若不是現有檔案，當成官方名稱 (ex: 'large')
    if os.path.exists(model_path):
        print(f"# Loading local model: {model_path}", file=sys.stderr)
        model = whisper.load_model(model_path)
    else:
        print(f"# Loading named model: {model_path}", file=sys.stderr)
        model = whisper.load_model(model_path)

    t0 = time.time()
    result = model.transcribe(args.input, task=args.task, language=args.language)
    t1 = time.time()
    print(f"# Transcribe done in {t1 - t0:.2f}s", file=sys.stderr)

    segments_out = []
    for seg in result['segments']:
        segments_out.append({
            'start': float(seg['start']),
            'end': float(seg['end']),
            'text': seg['text']
        })

    vtt = to_vtt(segments_out)
    sys.stdout.write(vtt)


if __name__ == '__main__':
    main()
