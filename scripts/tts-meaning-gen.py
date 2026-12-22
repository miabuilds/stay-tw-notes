#!/usr/bin/env python3
# 「用聽的背單字」也唸出母語意思（2026-12-21，回饋 #63）：單字意思 j/e/k 預錄成 mp3。
#   node scripts/dump-meanings.js > /tmp/m.json
#   GOOGLE_TTS_KEY=... python3 scripts/tts-meaning-gen.py /tmp/m.json [k|j|e ...] [--limit N] [--dry]
# 一次送 ~40 個意思（SSML <mark> 隔開）→ 用 timepoints 切成一個意思一檔，請求數約 1/40，不吃線上 /api/tts 的每分鐘額度。
# 檔名 m<lang>-<md5(lang:原文)[:12]>.mp3，放 stay-tw-audio/tts/，上 R2 用 audio-sync-r2.sh。
# 總表 scripts/mean-manifest.json：{"k": {"原文": "檔名"}, ...}；上線的是各語言一檔 audio/mean-<L>.json（listen.js 只抓用戶語言那份）。
#   新增單字後重跑：只產缺的；產完 audio-sync-r2.sh 上傳 .last-meaning-files.json 列的檔，listen.js 的 MEAN_V +1。
import json, os, sys, hashlib, base64, subprocess, time, urllib.request, wave, io, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("STW_AUDIO_DIR") or os.path.join(os.path.dirname(ROOT), "stay-tw-audio", "tts")
MANI = os.path.join(ROOT, "scripts", "mean-manifest.json")
KEY = os.environ.get("GOOGLE_TTS_KEY")
VOICE = {"j": ("ja-JP", "ja-JP-Neural2-B"), "e": ("en-US", "en-US-Neural2-F"), "k": ("ko-KR", "ko-KR-Neural2-A")}
RATE = 24000
MAXB = 3800          # SSML 上限 5000 bytes，留餘裕
GAP = 60.0 / float(os.environ.get("TTS_RPM", "20"))

args = [a for a in sys.argv[1:]]
DRY = "--dry" in args
LIMIT = int(args[args.index("--limit") + 1]) if "--limit" in args else 0
langs = [a for a in args[1:] if a in VOICE] or ["k", "j", "e"]
src = json.load(open(args[0], encoding="utf-8"))
mani = json.load(open(MANI, encoding="utf-8")) if os.path.exists(MANI) else {}


def fname(L, t):
    return "m" + L + "-" + hashlib.md5((L + ":" + t).encode()).hexdigest()[:12] + ".mp3"


def speakable(L, t):
    s = t.replace("～", "").replace("~", "")
    s = re.sub(r"[（(]", "、" if L == "j" else ", ", s)
    s = re.sub(r"[）)]", "", s)
    s = s.replace("・", "、").replace("；", "、" if L == "j" else ", ").replace(";", ",").replace("/", ", ")
    s = re.sub(r"\s+", " ", s).strip(" ,、")
    return s.replace("&", " and " if L == "e" else "、").replace("<", "").replace(">", "")


def synth(L, items):
    lang, name = VOICE[L]
    ssml = "<speak>" + "".join(f'<mark name="s{i}"/>{speakable(L, t)}<mark name="e{i}"/><break time="600ms"/>' for i, t in enumerate(items)) + "</speak>"
    body = json.dumps({"input": {"ssml": ssml}, "voice": {"languageCode": lang, "name": name},
                       "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": RATE},
                       "enableTimePointing": ["SSML_MARK"]}).encode()
    for tries in range(5):
        try:
            req = urllib.request.Request("https://texttospeech.googleapis.com/v1beta1/text:synthesize?key=" + KEY, body, {"Content-Type": "application/json"})
            r = json.load(urllib.request.urlopen(req, timeout=120))
            return base64.b64decode(r["audioContent"]), {t["markName"]: t["timeSeconds"] for t in r.get("timepoints", [])}
        except Exception as e:
            print("  retry", tries + 1, str(e)[:120], flush=True); time.sleep(5 * (tries + 1))
    return None, None


def cut(pcm_wav, t0, t1, path):
    w = wave.open(io.BytesIO(pcm_wav)); fr = w.getframerate(); sw = w.getsampwidth(); n = w.getnframes()
    a = max(0, int((t0 - 0.05) * fr)); b = min(n, int((t1 + 0.25) * fr))
    w.setpos(a); frames = w.readframes(b - a)
    r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(fr), "-ac", "1", "-i", "pipe:0",
                        "-codec:a", "libmp3lame", "-b:a", "48k", path], input=frames, capture_output=True)
    return r.returncode == 0 and os.path.getsize(path) > 600


if not KEY and not DRY: sys.exit("GOOGLE_TTS_KEY を環境変数で渡してください")
made = []
for L in langs:
    m = mani.setdefault(L, {})
    todo = [t for t in src[L] if t not in m or not os.path.exists(os.path.join(OUT, m[t]))]
    if LIMIT: todo = todo[:LIMIT]
    chars = sum(len(speakable(L, t)) for t in todo)
    print(f"[{L}] 要產 {len(todo)} 個 / {chars} 字", flush=True)
    if DRY: continue
    batches, cur, size = [], [], 0
    for t in todo:
        b = len(speakable(L, t).encode()) + 60
        if cur and (size + b > MAXB or len(cur) >= 40): batches.append(cur); cur, size = [], 0
        cur.append(t); size += b
    if cur: batches.append(cur)
    fails = 0
    for bi, items in enumerate(batches, 1):
        audio, tp = synth(L, items); time.sleep(GAP)
        if audio is None: fails += len(items); continue
        for i, t in enumerate(items):
            s, e = tp.get(f"s{i}"), tp.get(f"e{i}")
            if s is None or e is None or e <= s: fails += 1; continue
            f = fname(L, t)
            if cut(audio, s, e, os.path.join(OUT, f)): m[t] = f; made.append(os.path.join(OUT, f))
            else: fails += 1
        json.dump(mani, open(MANI, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        if bi % 10 == 0 or bi == len(batches): print(f"  [{L}] {bi}/{len(batches)} 批  失敗 {fails}", flush=True)
for L in mani:
    json.dump(mani[L], open(os.path.join(ROOT, "audio", f"mean-{L}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump(made, open(os.path.join(ROOT, "scripts", ".last-meaning-files.json"), "w"))
print(f"=== 完成 {len(made)} 檔 ===", flush=True)
