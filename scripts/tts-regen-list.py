#!/usr/bin/env python3
# 指定した段落・例文だけを作り直す(読みを直した後の再録音用)。
#   python3 scripts/tts-regen-list.py <list.json> [--dry]
#   list.json = {"paras":[原文...], "sents":{原文:拼音...}, "chars":{"字@注音":{"z":"字","py":"拼音"}}}
#   段落は data/reading-ruby.json の逐字拼音、例文/単語は渡した拼音で合成(tts-regen-articles.py と同じ経路)。
#   同名で上書きするので、manifest の値に ?v=N を付け直してキャッシュを破る。R2 へは audio-sync-r2.sh <files>。
import json, os, sys, hashlib, time, subprocess, importlib.util
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("regen", os.path.join(ROOT, "scripts", "tts-regen-articles.py"))
RG = importlib.util.module_from_spec(spec); spec.loader.exec_module(RG)
ttsg = RG.ttsg
DRY = "--dry" in sys.argv
TAG = os.path.splitext(os.path.basename(sys.argv[1]))[0]   # 再開用の印はリストごと(前回のリストの印で今回分が飛ばされないように)
L = json.load(open(sys.argv[1], encoding="utf-8"))
manifest = json.load(open(RG.MANI, encoding="utf-8"))
todo = []; bad = []
for z in L.get("paras", []):
    p = RG.parts_from_ruby(z)
    (todo if p else bad).append((z, p) if p else z)
for z, py in L.get("sents", {}).items():
    p = ttsg.phonemes(z, py)
    (todo if p else bad).append((z, p) if p else z)
todo = [(z, ttsg.sandhi_fix(ttsg._tw_fix(p))) for z, p in todo]
# 破音字の「字@注音」専用音声(記事で 1 字タップした時、文脈の読みで鳴らす)。{"字@注音": {"z":"字","py":"拼音"}}
# 読みは指定どおりに出したいので台湾読みへの自動補正(_tw_fix)や変調は掛けない。
for key, c in L.get("chars", {}).items():
    p = ttsg.phonemes(c["z"], c["py"])
    if p: todo.append((key, p))
    else: bad.append(key)
if bad: print("  失敗:", bad); sys.exit(1)
chars = sum(len(z) for z, _ in todo)
print(f"対象 {len(todo)} / 整列失敗 {len(bad)} / 文字数 {chars}(Wavenet 約 US${chars/1e6*16:.2f})", flush=True)
if bad: print("  失敗:", [b[:16] for b in bad]); sys.exit(1)
if DRY: sys.exit(0)
if not RG.KEY: sys.exit("GOOGLE_TTS_KEY を環境変数で渡してください")
GAP = 60.0 / float(os.environ.get("TTS_RPM", "40"))   # 線上 /api/tts と同じ key。分あたりを抑える
done = []; fails = []
for n, (z, parts) in enumerate(todo, 1):
    fn = hashlib.md5(z.encode()).hexdigest()[:12] + "gp.mp3"; path = os.path.join(RG.OUT, fn)
    cur = str(manifest.get(z, "")); v = int(cur.split("?v=")[1]) if "?v=" in cur else 1
    mark = path + ".regen-" + TAG
    if os.path.exists(mark): done.append(path); continue          # 中断後の再実行は続きから
    audios = []
    for ch in RG.chunks(parts):
        a = RG.synth_one(ch); time.sleep(GAP)
        if a is None: audios = None; break
        audios.append(a)
    if not audios: fails.append(z[:16]); continue
    tmp = path + ".new"
    if len(audios) == 1: open(tmp, "wb").write(audios[0])
    else:
        names = []
        for i, a in enumerate(audios):
            tp = f"{path}.{i}.part.mp3"; open(tp, "wb").write(a); names.append(tp)
        lst = path + ".txt"; open(lst, "w").write("".join(f"file '{x}'\n" for x in names))
        r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", "-f", "mp3", tmp], capture_output=True, text=True)
        for x in names + [lst]: os.remove(x)
        if r.returncode: fails.append(z[:16]); continue
    if os.path.getsize(tmp) < 800: fails.append(z[:16]); os.remove(tmp); continue
    os.replace(tmp, path); open(mark, "w").write("1")
    manifest[z] = f"{fn}?v={v + 1}"; done.append(path)
    json.dump(manifest, open(RG.MANI, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    if n % 20 == 0: print(f"  … {n}/{len(todo)} 失敗{len(fails)}", flush=True)
json.dump(done, open(os.path.join(ROOT, "scripts", ".last-regen-files.json"), "w"))
print(f"=== 完成 {len(done)}/{len(todo)} 失敗 {len(fails)} ===", flush=True)
if fails: print("FAIL:", fails); sys.exit(1)
