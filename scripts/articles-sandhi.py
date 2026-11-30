#!/usr/bin/env python3
"""週更記事の段落に「一」「不」の変調ルール(sandhi_rule.py)を当てる。build-articles.mjs から呼ぶ。
   stdin : [{"z": 本文, "p": [逐字の拼音 or ""]}, …]
   stdout: [{"p": [...], "changes": ["…yì → yí", …]}, …]   ファイルは書かない。
   ルールは fix-sandhi.py と同じ(音声は変調で鳴るので、ルビも変調後に揃える)。"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sandhi_rule as R

PY_YI = {1: "yī", 2: "yì", 4: "yí"}
PY_BU = {2: "bú", 4: "bù"}
HAN = re.compile(r"[一-鿿〇]")

def next_tone(sent, i, arr):
    j = i + 1
    if j >= len(sent) or not HAN.match(sent[j]): return 0   # 句読点の前・文末は語末あつかい
    t = R.tone_of_pinyin(arr[j]) if j < len(arr) else 0
    if t in (0, 5): t = R.base_tone(sent[j]) or 0
    return t

out = []
for it in json.load(sys.stdin):
    sent, arr = it["z"], list(it["p"]); ch = []
    for i, c in enumerate(sent):
        if c not in ("一", "不") or i >= len(arr) or not arr[i]: continue
        cur = arr[i]
        if cur in ("yi", "bu"): continue           # 軽声で書かれたもの(對不起・看一看)は触らない
        nt = next_tone(sent, i, arr)
        nxt = sent[i + 1] if i + 1 < len(sent) else ""
        if c == "一":
            w = 1 if not HAN.match(nxt) else R.want_yi(sent, i, nt)
            if not w: continue
            new = PY_YI[w]
            # 共通ルールは「不一定」「同一個」「一月一日」のような所を取り違える(語末の一・日付と見なす)。
            # 作る時に変調後の読みを書かせているので、本調で書かれた所に変調を足す向きだけ機械で直す。
            # 逆向き(変調 → 本調)と日付の前は直さず、食い違いとして報告する。
            if new != cur and (cur != "yī" or nxt in "月日號"):
                ch.append(f"[見るだけ] {sent[max(0, i-4):i+3]}: 文中 {cur} ／ ルール {new}"); continue
        else:
            new = PY_BU[4] if not HAN.match(nxt) else PY_BU[R.want_bu(sent, i, nt)]
            if new != cur and not nt:      # 次の字の声調が分からない時は触らない
                ch.append(f"[見るだけ] {sent[max(0, i-4):i+3]}: 文中 {cur} ／ ルール {new}"); continue
        if new != cur:
            ch.append(f"{sent[max(0, i-4):i+3]}: {cur} → {new}"); arr[i] = new
    out.append({"p": arr, "changes": ch})
json.dump(out, sys.stdout, ensure_ascii=False)
