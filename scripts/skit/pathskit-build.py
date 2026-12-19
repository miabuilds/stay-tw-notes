#!/usr/bin/env python3
# StayTW 闖關課前小劇場：劇本 → 讀音檢查 → 配音 → data/pathskit-<lv>.js
#
# 用法：
#   python3 scripts/skit/pathskit-build.py l1 --check   只檢查劇本，不配音、不寫檔
#   python3 scripts/skit/pathskit-build.py l1           檢查＋配音＋寫 data/pathskit-l1.js
#   python3 scripts/skit/pathskit-build.py l1 --check --part scripts/skit/parts/l1-u3.json   只檢查一批
#   python3 scripts/skit/pathskit-build.py l1 --hear    配完後用本機語音辨識把每句聽一遍（抓整個字念錯）
#
# 劇本正本 scripts/skit/ep-<lv>.json，一集一個物件：
#   key   = 課的 key（"u1:0"，跟 lessons.js 的 flat() 一樣）
#   lines = [{ who: b(熊熊)/q(小藍), act, z: 台詞, py: 逐字拼音(一個字一個音節、空白分開、標聲調), t: {ja,en,ko,vi,id} }]
#   used  = 這集出現的這一課單字（單字課必填）；focus = 這集出現的句型關鍵字（文法課必填）
#
# 讀音規則（Mia 2026-12：「讀音都要符合考試」）：
#   1. 多字詞以 TOCFL 官方詞表（TBCL，data/tbcl/words.json＋overrides.json）為準，含輕聲／本調。
#      最長匹配切詞，劇本寫的讀音跟官方不一樣就擋下來。
#   2. 單字的讀音必須是官方詞表收過的讀法。
#   3. 「一」「不」照實際念法寫（不是 bú shì、不喝 bù hē），這裡會照規則驗。
#   4. 配音是把逐字拼音直接指定給語音引擎（跟單字錄音同一套做法），不讓引擎自己猜破音字。
#   5. 用字超出這一級官方詞表的會列出來（警告，不擋）。
import json, re, os, sys, hashlib, base64, time, subprocess, urllib.request, importlib.util

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "scripts", "skit")
OUT = os.path.join(ROOT, "audio", "skit")
spec = importlib.util.spec_from_file_location("ttsg", os.path.join(ROOT, "scripts", "tts-generate-google.py"))
ttsg = importlib.util.module_from_spec(spec); spec.loader.exec_module(ttsg)

LANGS = ["ja", "en", "ko", "vi", "id"]
SCENES = ["street", "classroom", "classroom-t", "restaurant", "nightmarket", "room", "store", "home", "park", "farm", "shop", "station"]
ACTS = ["wave", "happy", "think", "surprise", "sad", "laugh"]
# 熊熊＝男聲、小藍＝女聲（跟單字錄音同一個聲音）。稍微放慢，入門級聽得清楚
VOICE = {"b": ("cmn-TW-Wavenet-C", 0.9, 1.5), "q": ("cmn-TW-Wavenet-A", 0.9, 1.0)}
PROC = "p2"                                  # 後製版本；改後製方式就改這個，音檔全部重產
NAMES = {"熊熊", "小藍"}                       # 角色名，不算超綱
FF = "/opt/homebrew/bin/ffmpeg" if os.path.exists("/opt/homebrew/bin/ffmpeg") else "ffmpeg"
KEY = os.environ.get("GOOGLE_TTS_KEY")
GAP = 60.0 / max(1, int(os.environ.get("TTS_RPM", "40")))   # 跟線上即時語音共用上限，不能跑太快

PART = None
if "--part" in sys.argv:
    i = sys.argv.index("--part"); PART = sys.argv[i + 1]; del sys.argv[i:i + 2]
args = [a for a in sys.argv[1:] if not a.startswith("--")]
CHECK = "--check" in sys.argv
HEAR = "--hear" in sys.argv
if not args: sys.exit("用法：pathskit-build.py <lv> [--check] [--hear]")

ishan = lambda c: ("㐀" <= c <= "鿿") or c == "〇"
_ZM = dict(re.findall(r'"([a-zü:v]+)":\s*"([ㄅ-ㄩ]+)"', open(os.path.join(ROOT, "py2zy.js"), encoding="utf-8").read()))
TM = {1: "", 2: "ˊ", 3: "ˇ", 4: "ˋ"}

def zy_of(base, tone):
    z = _ZM.get(base) or _ZM.get(base.replace("ü", "v")) or _ZM.get(base.replace("ü", "u:"))
    if not z: return None
    return ("˙" + z) if tone == 5 else z + TM[tone]

def syl(py, w=None):
    """拼音字串 → ((base, tone), …)；切不出來回 None。有給漢字就用它驗切法（晚安 wǎn'ān 不要切成 wa+nan）"""
    s = ttsg._pick(w, py) if w else ttsg.syllables(py)
    return tuple(s) if s else None

# ── 官方詞表 ──
def load_tbcl():
    words, level = {}, {}
    for x in json.load(open(os.path.join(ROOT, "data", "tbcl", "words.json"), encoding="utf-8")):
        ws = [re.sub(r"\d", "", w).strip() for w in x["word"].split("/")]
        ps = [p.strip() for p in x["pinyin"].split("/")]
        m = re.search(r"(\d)", x["ji"]); lv = int(m.group(1)) if m else 9
        for i, w in enumerate(ws):
            n = len([c for c in w if ishan(c)])
            if n != len(w) or not n: continue
            cands = [ps[i]] if len(ps) == len(ws) else ps
            for p in cands:
                s = syl(p, w)
                if s and len(s) == n: words.setdefault(w, set()).add(s)
            level[w] = min(level.get(w, 9), lv)
    ov = json.load(open(os.path.join(ROOT, "data", "tbcl", "overrides.json"), encoding="utf-8")).get("zy", {})
    for w, o in ov.items():
        s = syl(o.get("py", ""), w)
        if s and len(s) == len(w): words[w] = {s}
    return words, level

NODE = r'''
const fs=require("fs");const lv=process.argv[1];const o={all:{},lv:{},lessons:{}};
for(const f of fs.readdirSync(".").filter(f=>/^vocab.*\.js$/.test(f)).sort()){const t=fs.readFileSync(f,"utf8");const m=t.match(/const\s+(VOCAB_[A-Z0-9_]+)\s*=/);if(!m)continue;
  const a=new Function("module","window",t+";return "+m[1]+";")({},{});
  for(const v of a){if(!v||!v.w||!v.py)continue;o.all[v.w]=v.py;if(f.startsWith("vocab-"+lv))o.lv[v.w]=v.py;}}
const d=JSON.parse(fs.readFileSync("data/lessons-"+lv+".json","utf8"));
d.units.forEach(u=>u.lessons.forEach((l,li)=>{o.lessons["u"+u.no+":"+li]={kind:l.kind==="grammar"?"grammar":"vocab",words:(l.words||[]).filter(w=>o.lv[w]),gids:l.gids||[]}}));
console.log(JSON.stringify(o));'''

def norm(c, s):
    """比對用：一／不 只比聲母韻母（聲調另外照變調規則驗）"""
    return (s[0], 0) if c in "一不" else s

def sandhi_expect(c, nxt):
    if c == "不": return 2 if nxt == 4 else 4
    if c == "一": return 1 if nxt is None else (2 if nxt == 4 else 4)
    return None

def check_level(lv):
    TW, LVL = load_tbcl()
    app = json.loads(subprocess.check_output(["node", "-e", NODE, lv], cwd=ROOT))
    APP = {}
    for w, p in app["all"].items():
        s = syl(p, w) if all(ishan(c) for c in w) else None
        if s and len(s) == len(w): APP[w] = s
    TC = {}
    for w, ss in TW.items():
        for s in ss:
            for c, x in zip(w, s): TC.setdefault(c, set()).add(x)
    lvn = int(lv[1:])
    # 劇本 = ep-<lv>.json ＋ parts/<lv>-*.json（分批寫的）。--part <檔> 只檢查那一批
    import glob
    files = [PART] if PART else [os.path.join(SRC, f"ep-{lv}.json")] + sorted(glob.glob(os.path.join(SRC, "parts", f"{lv}-*.json")))
    eps = [e for f in files for e in json.load(open(f, encoding="utf-8"))]
    errs, warns, review, out = [], [], [], {}
    poly = {}
    for e in eps:
        k = e.get("key"); L = app["lessons"].get(k)
        if not L: errs.append(f"{k}: 沒有這一課"); continue
        if k in out: errs.append(f"{k}: 重複")
        if e.get("scene") not in SCENES: errs.append(f"{k}: scene {e.get('scene')}")
        for g in ["zh"] + LANGS:
            if not (e.get("title") or {}).get(g): errs.append(f"{k}: 標題缺 {g}")
        lines = e.get("lines") or []
        if not 3 <= len(lines) <= 5: errs.append(f"{k}: 句數 {len(lines)}（要 3～5）")
        allz = "".join(l.get("z", "") for l in lines)
        if L["kind"] == "vocab":
            used = e.get("used") or []
            bad = [w for w in used if w not in L["words"]]
            if bad: errs.append(f"{k}: used 不是這一課的字 {bad}")
            miss = [w for w in used if w not in allz]
            if miss: errs.append(f"{k}: used 沒出現在台詞 {miss}")
            need = min(2, len(L["words"]))        # 整課只有一個字的課，用到那一個就好
            if len(used) < need: errs.append(f"{k}: 這一課的字至少用 {need} 個（現在 {len(used)}）")
        else:
            foc = e.get("focus") or []
            if not foc: errs.append(f"{k}: 文法課要有 focus")
            miss = [f for f in foc if f not in allz]
            if miss: errs.append(f"{k}: focus 沒出現在台詞 {miss}")
        olines = []
        for i, l in enumerate(lines):
            tag = f"{k}#{i + 1}"
            z, py = l.get("z", ""), l.get("py", "")
            if l.get("who") not in VOICE: errs.append(f"{tag}: who {l.get('who')}"); continue
            if l.get("act") and l["act"] not in ACTS: errs.append(f"{tag}: act {l['act']}")
            for g in LANGS:
                if not (l.get("t") or {}).get(g): errs.append(f"{tag}: 翻譯缺 {g}")
            if re.search(r"[A-Za-z0-9—]|[\U0001F300-\U0001FAFF]", z): errs.append(f"{tag}: 台詞有英數字、破折號或表情符號")
            hz = [c for c in z if ishan(c)]
            if len(hz) > 16: errs.append(f"{tag}: 太長（{len(hz)} 字）")
            toks = py.split()
            sy = []
            for t in toks:
                s = ttsg.seg(t)
                if not s or len(s) != 1: errs.append(f"{tag}: 拼音「{t}」不是一個音節"); sy = None; break
                sy.append(s[0])
            if sy is None: continue
            if len(sy) != len(hz): errs.append(f"{tag}: 字數 {len(hz)} ≠ 音節數 {len(sy)}"); continue
            if any(zy_of(b, t) is None for b, t in sy): errs.append(f"{tag}: 有音節轉不出注音 {[b for b, t in sy if zy_of(b, t) is None]}"); continue
            # 以標點分段，段內最長匹配切詞
            pos, segs, cur = 0, [], []
            for c in z:
                if ishan(c): cur.append(pos); pos += 1
                elif cur: segs.append(cur); cur = []
            if cur: segs.append(cur)
            for sg in segs:
                j = 0
                while j < len(sg):
                    hit = None
                    for n in range(min(6, len(sg) - j), 1, -1):
                        w = "".join(hz[p] for p in sg[j:j + n])
                        if w in (l.get("noseg") or []): continue                       # 這一句指定不要當成一個詞（切詞誤判用）
                        if w == "個人" and j and hz[sg[j - 1]] in "一二兩三四五六七八九十幾這那哪每": continue   # 六個人＝六＋個＋人
                        if w in TW or w in APP: hit = (w, n); break
                    if hit:
                        w, n = hit
                        mine = tuple(norm(c, sy[p]) for c, p in zip(w, sg[j:j + n]))
                        offi = set(TW.get(w, set()))
                        if w in APP and w not in TW: offi.add(APP[w])
                        if not any(tuple(norm(c, x) for c, x in zip(w, o)) == mine for o in offi):
                            errs.append(f"{tag}: 「{w}」讀音跟官方不同：寫 {' '.join(b + str(t) for b, t in (sy[p] for p in sg[j:j + n]))}，官方 {[' '.join(b + str(t) for b, t in o) for o in offi]}")
                        if not (w in NAMES or LVL.get(w, 9) <= lvn or w in app["lv"]):
                            warns.append(f"{tag}: 「{w}」不在第 {lvn} 級詞表（官方第 {LVL.get(w, '?')} 級）")
                        j += n
                    else:
                        c = hz[sg[j]]; s = sy[sg[j]]
                        if c not in "一不" and s not in TC.get(c, set()):
                            errs.append(f"{tag}: 「{c}」寫 {s[0]}{s[1]}，官方詞表沒有這個讀法（有 {sorted(b + str(t) for b, t in TC.get(c, []))}）")
                        prev = hz[sg[j - 1]] if j else ""; nxt = hz[sg[j + 1]] if j + 1 < len(sg) else ""
                        if c not in "一不" and len({x[0] + str(x[1]) for x in TC.get(c, set())}) > 1:
                            poly.setdefault((c, s[0] + str(s[1])), []).append(f"{tag} {z}")     # 破音字落單：程式判斷不了語意，列出來給人看
                        nameish = (prev + c) in NAMES or (c + nxt) in NAMES
                        if not (nameish or LVL.get(c, 9) <= lvn or c in app["lv"]):
                            warns.append(f"{tag}: 「{c}」不在第 {lvn} 級詞表（官方第 {LVL.get(c, '?')} 級）")
                        j += 1
                # 一／不 變調
                for q, p in enumerate(sg):
                    c = hz[p]
                    if c not in "一不": continue
                    nx = sy[sg[q + 1]][1] if q + 1 < len(sg) else None
                    if nx == 5: continue                      # 後面是輕聲的看本調，交給人看
                    want = sandhi_expect(c, nx)
                    if sy[p][1] != want and not l.get("sok"):
                        errs.append(f"{tag}: 「{c}」寫第 {sy[p][1]} 聲，照變調規則應該第 {want} 聲（確定要這樣念就加 \"sok\": true）")
            parts, r, si = [], [], 0
            for c in z:
                if ishan(c):
                    b, t = sy[si]; parts.append((c, b + str(t))); r.append([toks[si].lower(), zy_of(b, t)]); si += 1
                else: parts.append((c, None))
            if l.get("lite"):
                # 「每個字都指定讀音」偶爾會讓韻尾變糊（錢→像情、熱→像認，2026-12 試聽抓到）。
                # 標了 lite 的句子只指定必要的字：破音字、一／不、輕聲、以及跟一般字典猜的讀音不一樣的字；其他交給引擎
                from pypinyin import lazy_pinyin, Style
                guess = lazy_pinyin("".join(hzc for hzc in z if ishan(hzc)), style=Style.TONE3, neutral_tone_with_five=True)
                lite, gi = [], 0
                for c, ph in parts:
                    if ph is None: lite.append((c, None)); continue
                    g = guess[gi].replace("v", "ü") if gi < len(guess) else ""; gi += 1
                    if l["lite"] == "none": lite.append((c, None)); continue      # 整句都不指定（只給沒有破音字的短句用，靠試聽把關）
                    need = c in "一不" or ph.endswith("5") or g != ph or len({x[0] for x in TC.get(c, set())} | {x[1] for x in TC.get(c, set())}) > 2
                    lite.append((c, ph if need else None))
                parts = lite
            # 「小藍」不指定讀音：逐字指定時「小」會念成平的、不像三聲（2026-12 Mia 聽出來，量音高確認）。
            # 兩個字都只有一種讀法，交給引擎念才有正常的三聲＋二聲。
            zi = [c for c, _ in parts]
            for q in range(len(zi) - 1):
                if zi[q] == "小" and zi[q + 1] == "藍": parts[q] = ("小", None); parts[q + 1] = ("藍", None)
            parts = ttsg.sandhi_fix(ttsg._tw_fix(parts))
            ssml = ttsg.ssml(parts)
            # 句首喊名字「小藍，」：逗號會讓「小」的音高拉平，改成停頓標記
            if ssml.startswith("<speak>小藍，"): ssml = "<speak>小藍<break time='220ms'/>" + ssml[len("<speak>小藍，"):]
            v = VOICE[l["who"]]
            au = hashlib.sha1((PROC + "|" + "|".join(map(str, v)) + "|" + ssml).encode()).hexdigest()[:16]
            review.append((tag, l["who"], z, " ".join(b + str(t) for b, t in sy)))
            olines.append({"who": l["who"], "act": l.get("act"), "z": z, "r": r, "t": l["t"], "au": au, "_ssml": ssml, "_sy": sy})
        o = {"scene": e.get("scene"), "title": e.get("title"), "lines": olines}
        if L["kind"] == "vocab": o["used"] = e.get("used")
        else: o["focus"] = e.get("focus")
        out[k] = o
    return out, errs, warns, review, len(app["lessons"]), poly, TC

_next = [0.0]
def synth(ssml, voice, rate, pitch):
    for att in range(5):
        now = time.time(); at = max(now, _next[0]); _next[0] = at + GAP
        if at > now: time.sleep(at - now)
        body = json.dumps({"input": {"ssml": ssml}, "voice": {"languageCode": "cmn-TW", "name": voice},
                           "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": 24000, "speakingRate": rate, "pitch": pitch}}).encode()
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(
                "https://texttospeech.googleapis.com/v1/text:synthesize?key=" + KEY, data=body, headers={"Content-Type": "application/json"}), timeout=40))
            if r.get("audioContent"): return base64.b64decode(r["audioContent"])
        except Exception as ex:
            if att == 4: raise
            time.sleep(3 * (att + 1))
    raise RuntimeError("TTS 沒回音檔")

def hear(out):
    """本機語音辨識聽一遍：聽到的字轉成不帶聲調的拼音，跟劇本比。只能抓「整個字念錯」，聲調靠上面的逐字指定。"""
    try:
        import mlx_whisper
        from pypinyin import lazy_pinyin
    except ImportError:
        print("（沒有 mlx_whisper／pypinyin，略過試聽。用 ~/ai-video-toolkit/venv/bin/python 跑）"); return
    bad = 0
    for k, e in out.items():
        for i, l in enumerate(e["lines"]):
            fp = os.path.join(OUT, l["au"] + ".mp3")
            txt = mlx_whisper.transcribe(fp, path_or_hf_repo="mlx-community/whisper-small-mlx", language="zh",
                                         initial_prompt="以下是台灣華語的日常對話。")["text"]
            NUM = "〇零一二兩三四五六七八九十百千萬"
            hz = [c for c in l["z"] if ishan(c)]; heard = [c for c in txt if ishan(c)]
            want = [b for b, t in l["_sy"]]
            if re.search(r"\d", txt):           # 辨識把數字寫成 50、6月10日 → 兩邊都拿掉數字再比
                want = [b for c, b in zip(hz, want) if c not in NUM]; heard = [c for c in heard if c not in NUM]
                hz = [c for c in hz if c not in NUM]
            got = [p.replace("v", "ü") for p in lazy_pinyin("".join(heard))]
            # 辨識端字典的讀法跟台灣讀音不同、或同音不同字的：和 hàn、睡覺 jiào、誰 shéi
            alt = {"和": {"he"}, "覺": {"jue"}, "誰": {"shui"}}
            ok = len(got) == len(want) and all(g == w or g in alt.get(c, ()) for c, g, w in zip(hz, got, want))
            if not ok: bad += 1
            print(("  ok  " if ok else "  ??  ") + f"{k}#{i + 1} {l['z']}" + ("" if ok else f"\n        聽到：{txt.strip()}（{' '.join(got)}）"))
    print(f"試聽：{bad} 句跟劇本對不上（?? 的要人聽；辨識模型對很短的句子常聽錯，不一定是念錯）")

for lv in args:
    out, errs, warns, review, total, poly, TC = check_level(lv)
    print(f"── {lv}：{len(out)} 集／這一級共 {total} 課 ──")
    for tag, who, z, sy in review: print(f"  {tag:8} {'熊熊' if who == 'b' else '小藍'}  {z}\n           {sy}")
    if poly:
        print("\n破音字（官方有不只一種讀法，這裡用的是哪個請人看一眼）：")
        for (c, rd), where in sorted(poly.items()):
            print(f"  {c} 用 {rd}（官方另有 {sorted({x[0] + str(x[1]) for x in TC[c]} - {rd})}）：{'；'.join(where[:3])}{' …等 ' + str(len(where)) + ' 句' if len(where) > 3 else ''}")
    if warns: print("\n超出這一級詞表的字（警告）：\n  " + "\n  ".join(warns))
    if errs:
        print("\n劇本有問題，停：\n  " + "\n  ".join(errs)); sys.exit(1)
    print(f"\n讀音檢查通過：{sum(len(e['lines']) for e in out.values())} 句都跟官方詞表一致")
    if CHECK or PART: continue      # 分批檔只檢查，配音一律整級一起跑
    os.makedirs(OUT, exist_ok=True)
    made = 0
    for e in out.values():
        for l in e["lines"]:
            fp = os.path.join(OUT, l["au"] + ".mp3")
            if os.path.exists(fp) and os.path.getsize(fp) > 500: continue
            if not KEY: sys.exit("缺環境變數 GOOGLE_TTS_KEY")
            v = VOICE[l["who"]]
            wav = synth(l["_ssml"], *v); tmp = fp + ".tmp.wav"
            open(tmp, "wb").write(wav)
            # 後製（PROC 改了要一起改，音檔會全部重產）：
            #   句首只裁真正的靜音；句尾不裁——輕聲的「麼、呢、嗎」音量很小，裁掉會讓「什麼」聽起來像「神了」
            #   音量用整句等比例放大到固定峰值，不用會壓縮動態的 loudnorm（短句會把字頭字尾壓糊）
            det = subprocess.run([FF, "-hide_banner", "-i", tmp, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
            m = re.search(r"max_volume: (-?[\d.]+) dB", det); gain = (-2.0 - float(m.group(1))) if m else 0.0
            subprocess.check_call([FF, "-y", "-loglevel", "error", "-i", tmp, "-af",
                f"silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.06,volume={gain:.2f}dB,apad=pad_dur=0.12",
                "-ar", "24000", "-ac", "1", "-b:a", "64k", fp])
            os.remove(tmp); made += 1
    if HEAR: hear(out)
    slim = {k: {**{x: y for x, y in e.items() if x != "lines"},
                "lines": [{x: y for x, y in l.items() if not x.startswith("_") and y is not None} for l in e["lines"]]} for k, e in out.items()}
    open(os.path.join(ROOT, "data", f"pathskit-{lv}.js"), "w", encoding="utf-8").write(
        f"// 自動產生（scripts/skit/pathskit-build.py），不要手改；改 scripts/skit/ep-{lv}.json 再重跑\n"
        f"window.TWSKIT_DATA=window.TWSKIT_DATA||{{}};window.TWSKIT_DATA.{lv}={json.dumps(slim, ensure_ascii=False, separators=(',', ':'))};\n")
    keep = {l["au"] + ".mp3" for e in out.values() for l in e["lines"]}
    print(f"新配音 {made} 句；data/pathskit-{lv}.js 已寫（{len(slim)} 集、音檔 {len(keep)} 個）")
