# 固定內容更新流程

2026-11-26 定案。對用戶公開的承諾就是文章清單最上面那一行「每週一更新文章 · 下次 M/D」（`index.html` 的 `.ar-weekly`，文字在 `i18n.js` 的 `arWeekly` / `arWeeklyNext`）。要改節奏，這裡、那一行、`scripts/articles-lib.mjs` 的 `LV` 要一起改。

| 項目 | 節奏 | 上架方式 |
|---|---|---|
| 文章 | 每週一 08:00（台灣時間）2 篇：入門 L1–2（TOCFL 1–2 級）一篇＋中級 L3–4（TOCFL 3–4 級）一篇 | `articles-wYYYY-MM.js` 裡每篇的 `pub:"YYYY-MM-DD"` |
| 介面語言 | 日／英／韓寫在文章物件裡，越／印寫進 `content-vi.js`／`content-id.js`（英文當 key） | 產文章時一起產 |

## 排程怎麼運作

- 文章帶 `pub` 就是排程文章：那一天 08:00（UTC+8）之前，清單、面板的文章條、開啟都看不到它（`twArticles()` 直接濾掉），跟用戶所在時區無關。沒有 `pub` 的舊文章行為不變。
- 排程文章一律接在舊文章後面、依 `pub` 由舊到新，所以已經上架的文章編號不會變；清單顯示時才把新文章排到最上面（非會員則免費的那一篇留在第一張）。
- 帶 `lv` 的文章會出現級別標籤（L1–2／L3–4）；上架後 7 天內多一個 NEW。
- 「下次 M/D」是自動算的下一個週一。**只有當那一天真的有排程文章時才顯示日期**，沒有就只寫「每週一更新文章」，不會對用戶開空頭支票。
- 預覽：網址加 `?artpreview=1` 會連還沒到期的文章一起顯示，卡片上有「預定 M/D」標籤。只是給自己看的開關，不是保護機制（文章內容本來就在 JS 檔裡）。
- 部署一次就好：之後每週一時間到了自動出現，不用每週部署。

## 每月批次（每月 25 日前後做「下個月」的份）

產下個月所有週一的文章 → **整批給負責人看過、說 OK 之後才部署**。沒有 OK 之前不部署、不上傳音檔。

1. **排計畫**：複製 `scripts/articles-plan/2026-12.json` 成新月份，每個週一兩筆（`L1-2`、`L3-4` 各一）。
   - `id` 用英文小寫加連字號，不能跟既有文章重複；`cat` 用 `food / fest / life / soc / hist / nat`。
   - 先看既有題目避免撞題：`node scripts/gen-articles.mjs scripts/articles-plan/YYYY-MM.json --titles`
   - 題目要具體、對住在台灣或來玩的外國人有用，配合上架當週的季節。`notes` 寫清楚「可以寫什麼」和「不要寫什麼」（數字、價格、日期、法規、店名一律不要讓模型自己寫）。
   - 不教台語：題目本身若是台語來源的詞（菜名、俗語）就換題或換說法。
2. **產文章**（用本機 claude CLI 的訂閱額度，不走 API、不用任何金鑰）：
   ```
   export PATH="$HOME/.nvm/versions/node/v22.22.1/bin:$PATH"
   node scripts/gen-articles.mjs scripts/articles-plan/YYYY-MM.json
   ```
   - 產物在 `out/articles-gen/<id>.zh.json`（中文＋逐字拼音＋單字）和 `<id>.tr.json`（日英韓越印）。已經有的會跳過，中斷了重跑即可。
   - 單篇重產：加 `--only <id> --redo`。
   - 想手改中文：直接改 `<id>.zh.json` 的 `z` 和 `py`（一個字一個音節），再跑一次 gen-articles，它只會重翻本文有變的那幾篇。
3. **組起來**：
   ```
   node scripts/build-articles.mjs scripts/articles-plan/YYYY-MM.json
   ```
   會做：讀音定案（台灣讀音表、「和」hàn、官方 TBCL 有的詞用官方讀音、一／不變調）→ 寫 `articles-wYYYY-MM.js` → 補 `data/reading-ruby.json`（逐字注音／拼音）→ 補 `content-vi.js`／`content-id.js` → 把 `index.html` 裡有變的檔案 `?v=` 加一（新月份的 `<script>` 會自動插在 `<!-- WEEKLY-ARTICLES -->` 前面）。
   - **一定要看 `out/articles-gen/_readings-YYYY-MM.txt`**：機器改過的讀音都列在這裡；標「見るだけ」的是機器不敢改、要人判斷的（例如「每個人」的「個」、「看得到」的「得」被切成「個人」「得到」）。
   - `out/articles-gen/_report-YYYY-MM.json` 有每篇的字數、TBCL 級內比例、級外詞、模型自己標的「可能要查證」清單。
4. **封面**（Openverse，只收 CC0／Public Domain Mark）：
   ```
   node scripts/fetch-article-cover.mjs <id> "<英文關鍵字>"     # 候選存到 out/covers/<id>/N.jpg
   node scripts/fetch-article-cover.mjs <id> --pick N            # 放進 images/articles/<id>.jpg ＋寫 CREDITS.md
   ```
   每張都要打開看過才能選：真的拍到主題、沒有簡體字或其他語言的招牌、沒有人臉特寫。Wikimedia 連續抓會回 429，加 `COVER_EXCLUDE=wikimedia` 避開。
5. **音檔**（需要 `GOOGLE_TTS_KEY`，只在 Mac 上跑；金鑰用環境變數帶，不要寫進任何檔案）：
   ```
   GOOGLE_TTS_KEY=… TTS_RPM=40 WORKERS=1 python3 scripts/tts-regen-articles.py --dry   # 先看要產幾筆
   GOOGLE_TTS_KEY=… TTS_RPM=40 WORKERS=1 python3 scripts/tts-regen-articles.py
   ```
   - 讀音取自 `reading-ruby.json`，所以聲音跟畫面上的注音一致。只會產還沒有檔案的段落和單字。
   - **一定要帶 `TTS_RPM=40`**：全速跑會把同一把金鑰的每分鐘額度吃光，線上的即時語音會整個掛掉。
   - 這一步只產到 `../stay-tw-audio/tts/` 和更新 `audio/manifest.json`，**還不要上傳 R2**（上傳放在部署那一步）。
6. **檢查**：
   ```
   node scripts/validate-articles.mjs                  # 全部關卡；任何一篇不過就 exit 1
   node scripts/validate-articles.mjs --require-audio  # 部署前用：音檔缺一筆就不過
   ```
7. **用眼睛看**：`python3 -m http.server 8765` → 開 `http://localhost:8765/index.html?artpreview=1`，手機寬度、淺色深色各看一次：清單（提示列、級別標籤、封面）、入門和中級各開一篇（注音、單字表、翻譯）。再不加 `?artpreview=1` 開一次，確認還沒到期的文章沒有出現。看完把本機伺服器和瀏覽器關掉。
8. **送審**：列表給負責人（上架日、級別、中文題目、一句摘要、字數、級內比例、封面出處），附上「可能要查證」的句子。
9. **OK 之後才部署**（只在 Mac）：音檔 `scripts/audio-sync-r2.sh` → `sh scripts/build-dist.sh` → wrangler 部署 `dist`（指令與正式分支見 `scripts/build-dist.sh` 開頭）→ curl 確認線上的 `articles-wYYYY-MM.js` 和新的 `?v=`。

## 文章規格與關卡（`scripts/articles-lib.mjs`）

| | 入門 L1-2 | 中級 L3-4 |
|---|---|---|
| 漢字數（不含標點） | 220–320 | 550–750 |
| 段落 | 3–4 | 4–5 |
| TBCL 級內的字 | 2 級以內 ≥ 80% | 4 級以內 ≥ 85% |
| 級內＋單字表有解釋的 | ≥ 90% | ≥ 92% |
| 單字 | 6–10 個，優先放級外詞 | 同左 |

- 級別和讀音以 `tbcl.js`（國教院 TBCL）為準：單字表的注音／拼音，TBCL 有的詞直接用官方的，沒有的才從本文讀音組出來。
- 只寫台灣華語：繁體字（對 `data/tbcl/simplified-only.json`）、不出現中國用語（地鐵、視頻、軟件…清單在 `MAINLAND`）、不出現台語詞（`HOKKIEN`）、一律「你」。
- 本文只能有漢字和全形標點（數字寫國字，例如「一〇一」），拼音一個字一個音節（對 `data/tbcl/pinyin-syllables.json`）。
- 日文欄要有假名、韓文欄要有韓文字、越／印不能是英文原樣。
- 內容必須是穩定的常識，不寫數字、價格、日期、法規。模型標的「可能要查證」要有人看過。

## 檢查點

- **批次沒做就不會有「下次 M/D」**，頁面只剩「每週一更新文章」。這行字本身還是承諾，所以 25 日前後一定要把下個月排好；真的要停更，就把 `arWeekly` 那一行拿掉。
- 月初第一個週一如果落在上個月的檔案裡也沒關係：檔名的月份只是分檔用，上架只看 `pub`。
- 上架後才發現錯字：改 `out/articles-gen/<id>.zh.json` → gen → build → validate → 重新部署（build 會自動把 `?v=` 加一）。本文改過的段落要重產音檔。
- 級內比例是用「最長比對」切詞算的，會有切錯的詞（例如「家常」「日前」），報表裡的級外詞清單要用人眼判斷。
- 新文章對非會員是上鎖的（跟舊文章一樣，只有第一篇免費）。要不要每週放一篇免費，是產品決定，改 `AR.locked()`。
