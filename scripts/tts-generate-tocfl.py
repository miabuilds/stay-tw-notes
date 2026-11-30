#!/usr/bin/env python3
# StayTW — 「TOCFL 題型練習」聽力題的預錄音檔（data/tocfl-practice.json 的對話每一行＋每題題目）。
# 走正式站 Worker 的 /api/tts（engine=google → cmn-TW-Wavenet，女聲 A／男聲 C），本機不需要金鑰。
# 檔名：md5(文字)[:12] + "gp.mp3"（女聲，跟其他錄音同規則）／"gm.mp3"（男聲）。寫進 audio/manifest.json（文字→檔名），
# 前端 TTS.speak(文字) 會自動改播 mp3，tocfl-practice.js 不用改。
#
#   python3 scripts/tts-generate-tocfl.py --dry     只檢查讀音規則、列出要產的數量（不打 API）
#   python3 scripts/tts-generate-tocfl.py           產音檔（已有的略過）＋更新 manifest＋產試聽頁
#   python3 scripts/tts-generate-tocfl.py --force   全部重產
#   python3 scripts/tts-generate-tocfl.py --list    只印出這批音檔的路徑（給 audio-sync-r2.sh 用）
#
# 讀音：只對破音字／台灣讀音跟引擎預設可能不同的字指定拼音（RULES），其他交給引擎
# （實測整句逐字指定反而不自然）。讀音以 TBCL 詞語表為準。一／不 的變調不指定。
# Worker 的 force 是「整句裡那個字全部換成同一個讀音」，所以同一句同一個字有兩種讀音會直接報錯 → 改寫句子。
# 限速：每分鐘不超過 40 次（批次產音檔吃滿額度會讓線上語音 502）。/api/tts 每 IP 每日 400 次。
import json, os, sys, hashlib, base64, time, html, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("STW_AUDIO_DIR") or os.path.join(os.path.dirname(ROOT), "stay-tw-audio", "tts")
PREVIEW = os.path.join(os.path.dirname(OUT), "_preview-tocfl", "index.html")
MANI = os.path.join(ROOT, "audio", "manifest.json")
API = os.environ.get("STW_TTS_API", "https://staytw.pages.dev/api/tts")
RPM = int(os.environ.get("TTS_RPM", "40"))
DRY, FORCE, LIST = "--dry" in sys.argv, "--force" in sys.argv, "--list" in sys.argv

# (出現這個詞, 要指定的字, 拼音)。聲調用數字，輕聲 5。
RULES = [
    ("銀行", "行", "hang2"), ("進行", "行", "xing2"), ("執行", "行", "xing2"), ("推行", "行", "xing2"), ("自行", "行", "xing2"), ("試行", "行", "xing2"),
    ("音樂", "樂", "yue4"), ("有空", "空", "kong4"), ("少冰", "少", "shao3"), ("不少", "少", "shao3"),
    ("便宜", "便", "pian2"), ("塞車", "塞", "sai1"), ("喂", "喂", "wei2"),
    ("調到", "調", "diao4"), ("強調", "調", "diao4"), ("調得", "調", "tiao2"), ("調漲", "調", "tiao2"), ("調節", "調", "tiao2"),
    ("得熬夜", "得", "dei3"), ("就得多", "得", "dei3"), ("得看", "得", "dei3"), ("不得已", "得", "de2"),
    ("更新", "更", "geng1"), ("更累", "更", "geng4"), ("更深", "更", "geng4"), ("更像", "更", "geng4"),
    ("重建", "重", "chong2"), ("都市", "都", "du1"),
    ("中彈", "中", "zhong4"), ("中彈", "彈", "dan4"), ("彈孔", "彈", "dan4"),
    ("為主", "為", "wei2"), ("認為", "為", "wei2"), ("為您", "為", "wei4"), ("因為", "為", "wei4"), ("為什麼", "為", "wei4"),
    ("著手", "著", "zhuo2"), ("部分", "分", "fen4"), ("參與", "與", "yu4"),
    ("星期", "期", "qi2"), ("期間", "期", "qi2"), ("長期", "期", "qi2"), ("長期", "長", "chang2"),
    ("研究", "究", "jiu4"), ("企業", "企", "qi4"), ("知識", "識", "shi4"), ("短暫", "暫", "zhan4"),
    ("罪惡", "惡", "e4"), ("降低", "降", "jiang4"), ("搭乘", "乘", "cheng2"),
    ("上漲", "漲", "zhang3"), ("調漲", "漲", "zhang3"), ("漲幅", "漲", "zhang3"),
    ("偏差", "差", "cha1"), ("哄抬", "哄", "hong1"), ("教授", "教", "jiao4"),
    ("背課本", "背", "bei4"), ("背了", "背", "bei4"), ("倒是", "倒", "dao4"), ("儘量", "儘", "jin3"),
    ("消息", "息", "xi2"), ("訊息", "息", "xi2"), ("儘量", "量", "liang4"), ("休息", "息", "xi2"), ("更累", "累", "lei4"), ("工作量", "量", "liang4"), ("文字量", "量", "liang4"),
    ("還在", "還", "hai2"), ("還是", "還", "hai2"), ("還有", "還", "hai2"), ("還沒", "還", "hai2"), ("還能", "還", "hai2"), ("還明顯", "還", "hai2"),
    ("誰叫", "誰", "shei2"),
]
# 這些字出現了卻沒有任何規則管到 → 列出來人工看一眼（多半是引擎預設就對的常用讀音）
WATCH = set("得調行更重中為還分長樂少空便著差背倒教彈累量都覺相當處種轉數難乘漲降惡與期息好只正應給興假傳朝藏曲角血薄熟卡載似率創挑省稱幹別結解供任落擔禁強悶冠觀鑽嚇模散炸佔鮮屬")
VOICE = {"M": "m", "F": "f", "N": "f", "Q": "f"}

def collect():
    d = json.load(open(os.path.join(ROOT, "data", "tocfl-practice.json"), encoding="utf8"))
    items = []   # (set_id, who, text)
    for s in d["sets"]:
        if s["skill"] != "L": continue
        for who, t in s["lines"]: items.append((s["id"], who, t))
        for q in s["qs"]: items.append((s["id"], "Q", q["q"]))
    return d, items

def forces(text):
    """→ ([{c,py}], 沒被規則管到的 WATCH 字)。同字兩讀 → raise。"""
    f, covered = {}, {}
    for word, ch, py in RULES:
        if word in text:
            if ch in f and f[ch] != py: raise ValueError(f"同一句「{ch}」有兩種讀音（{f[ch]} / {py}），請改寫句子：{text}")
            f[ch] = py; covered[ch] = covered.get(ch, 0) + text.count(word)
    loose = sorted({c for c in text if c in WATCH and c not in f})
    # 規則指定了某字，但句子裡還有不在任何規則詞裡的同一個字 → 會被一起改掉，要人看
    spill = [c for c in f if text.count(c) > covered[c]]
    return [{"c": c, "py": p} for c, p in f.items()], loose, spill

def fname(text, who): return hashlib.md5(text.encode()).hexdigest()[:12] + ("gm" if VOICE[who] == "m" else "gp") + ".mp3"

def synth(text, who, force):
    body = {"text": text, "voice": VOICE[who], "engine": "google"}
    if force: body["force"] = force
    req = urllib.request.Request(API, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "User-Agent": "staytw-tts-gen"})
    for att in range(4):
        try:
            j = json.load(urllib.request.urlopen(req, timeout=40))
            if j.get("audio"): return base64.b64decode(j["audio"]), j.get("engine")
            return None, j.get("error", "no audio")
        except urllib.error.HTTPError as e:
            if e.code == 429: return None, "quota"
            if e.code >= 500: time.sleep(3 * (att + 1)); continue
            return None, f"http {e.code}"
        except Exception:
            time.sleep(3 * (att + 1))
    return None, "network"

def preview(d, manifest):
    """給人試聽的單頁：每組一個「整段播放」，每行也可以單獨聽。音檔用相對路徑 ../tts/。"""
    who_tag = {"M": "男", "F": "女", "N": "", "Q": "題"}
    rows = []
    for s in d["sets"]:
        if s["skill"] != "L": continue
        parts = [(w, t) for w, t in s["lines"]] + [("Q", q["q"]) for q in s["qs"]]
        li = "".join(f'<li><b>{who_tag[w]}</b><span>{html.escape(t)}</span><audio preload="none" src="../tts/{manifest.get(t, "")}"></audio><button onclick="one(this)">▶</button></li>' for w, t in parts)
        rows.append(f'<section><h2>{s["id"]} <small>Band {s["band"]}・{"對話" if s["type"] == "dialog" else "段落"}</small> <button class="all" onclick="all_(this)">▶ 整段播放</button></h2><ol>{li}</ol></section>')
    page = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TOCFL 聽力題試聽</title>
<style>body{font:16px/1.7 -apple-system,"PingFang TC",sans-serif;max-width:720px;margin:0 auto;padding:20px 16px 60px;background:#faf8f3;color:#1c1c1c}
h1{font-size:20px}p.n{color:#666;font-size:14px}section{background:#fff;border:1px solid #e5e0d5;border-radius:14px;padding:14px 16px;margin:14px 0}
h2{font-size:15px;margin:0 0 8px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}h2 small{color:#888;font-weight:400}
ol{list-style:none;margin:0;padding:0}li{display:flex;align-items:flex-start;gap:10px;padding:9px 0;border-top:1px solid #eee}li.on{background:#fbeeea}
li b{flex:none;width:26px;height:26px;border-radius:50%;background:#f1ede4;font-size:12px;display:flex;align-items:center;justify-content:center;margin-top:2px}
li span{flex:1}button{font:inherit;font-size:13px;border:1px solid #ccc;background:#fff;border-radius:999px;padding:4px 12px;cursor:pointer}
button.all{margin-left:auto;background:#b8362a;border-color:#b8362a;color:#fff}audio{display:none}
@media(prefers-color-scheme:dark){body{background:#151515;color:#eee}section{background:#1e1e1e;border-color:#333}li{border-color:#2c2c2c}li.on{background:#3a2420}li b{background:#2a2a2a}button{background:#222;color:#eee;border-color:#444}h2 small,p.n{color:#999}}</style>
<h1>TOCFL 題型練習：聽力題試聽</h1><p class="n">「題」是每題的題目（App 裡播完對話後會接著念）。男聲、女聲是同一家語音的兩個聲音。聽到念錯的字，跟我說哪一組哪一句就好。</p>
""" + "\n".join(rows) + """
<script>let cur=null;function stop(){document.querySelectorAll("audio").forEach(a=>{a.pause();a.currentTime=0});document.querySelectorAll("li.on").forEach(l=>l.classList.remove("on"));cur=null}
function play(li,then){const a=li.querySelector("audio");li.classList.add("on");a.onended=()=>{li.classList.remove("on");if(then)setTimeout(then,450)};a.play().catch(()=>li.classList.remove("on"))}
function one(b){stop();play(b.closest("li"))}
function all_(b){stop();const t=cur={};const ls=[...b.closest("section").querySelectorAll("li")];let i=0;(function nx(){if(cur!==t||i>=ls.length)return;play(ls[i++],nx)})()}</script>"""
    os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)
    open(PREVIEW, "w", encoding="utf8").write(page)

def main():
    d, items = collect()
    if LIST:
        for _, who, t in items: print(os.path.join(OUT, fname(t, who)))
        return
    manifest = json.load(open(MANI, encoding="utf8")) if os.path.exists(MANI) else {}
    plan, problems = [], 0
    for sid, who, t in items:
        try: f, loose, spill = forces(t)
        except ValueError as e: print("✗", sid, e); problems += 1; continue
        if spill: print(f"✗ {sid}「{''.join(spill)}」被規則指定，但句子裡還有規則沒管到的同一個字：{t}"); problems += 1
        if DRY and (f or loose): print(f"{sid} {who} {t}\n    指定 {' '.join(x['c'] + '=' + x['py'] for x in f) or '—'}" + (f"　｜沒指定（引擎預設）：{''.join(loose)}" if loose else ""))
        fn = fname(t, who)
        if t in manifest and manifest[t] != fn: print(f"✗ {sid} 這句文字已經有別的錄音（{manifest[t]}），改一下句子避免蓋掉：{t}"); problems += 1; continue
        plan.append((sid, who, t, f, fn))
    todo = [p for p in plan if FORCE or not (os.path.exists(os.path.join(OUT, p[4])) and os.path.getsize(os.path.join(OUT, p[4])) > 500)]
    print(f"音檔文字 {len(items)} 句／{sum(len(t) for _, _, t in items)} 字／要產 {len(todo)}／問題 {problems}")
    if problems: sys.exit(1)
    if DRY: return
    os.makedirs(OUT, exist_ok=True)
    done, fails, gap = 0, [], 60.0 / max(1, RPM)
    for i, (sid, who, t, f, fn) in enumerate(todo):
        t0 = time.time()
        audio, info = synth(t, who, f)
        if audio and len(audio) > 500 and info == "google":
            open(os.path.join(OUT, fn), "wb").write(audio); done += 1
        else:
            fails.append((sid, t, info))
            if info == "quota": print("  今天 /api/tts 的額度用完了，明天再跑（已產的會略過）"); break
        if (i + 1) % 20 == 0: print(f"  {i + 1}/{len(todo)} 完成 {done} 失敗 {len(fails)}", flush=True)
        time.sleep(max(0, gap - (time.time() - t0)))
    for sid, who, t, f, fn in plan:
        p = os.path.join(OUT, fn)
        if os.path.exists(p) and os.path.getsize(p) > 500: manifest[t] = fn
    json.dump(manifest, open(MANI, "w", encoding="utf8"), ensure_ascii=False, indent=0)
    preview(d, manifest)
    have = sum(1 for p in plan if manifest.get(p[2]) == p[4])
    print(f"=== 這次產 {done}／失敗 {len(fails)}／這批共有 {have}/{len(plan)} 句有音檔／manifest {len(manifest)} 筆 ===")
    for x in fails[:20]: print("  失敗：", x)
    print("試聽頁：", PREVIEW)

if __name__ == "__main__": main()
