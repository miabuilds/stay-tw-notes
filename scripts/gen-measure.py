#!/usr/bin/env python3
"""measure.js(量詞單元)を組み立てる。
   量詞・名詞の読みと訳は既存語彙/辞書(検証済み)から引く。自分では読みを書かない。
   句「一＋量詞＋名詞」の「一」は変調を適用(4声・個の前 ㄧˊ／それ以外 ㄧˋ)。
   ok = その名詞に使える量詞すべて(クイズの誤答から外すため。迷うものは広めに入れる)。
   python3 scripts/gen-measure.py [--report]"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from essentials_build import load, lookup
import sandhi_rule as R
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (量詞, 組, [(名詞, [他に使える量詞], クイズに出すか)])
UNIT = [
 ("個",1,[("人",["位","群"],0),("朋友",["位","群"],0),("問題",["些"],0)]),
 ("位",1,[("老師",["個","群"],1),("客人",["個","群"],1),("醫生",["個"],1)]),
 ("杯",1,[("水",["瓶","罐"],1),("咖啡",["瓶","罐","包"],1),("茶",["瓶","罐","包"],1)]),
 ("張",1,[("紙",["包","盒","片"],1),("票",[],1),("桌子",["個"],1)]),
 ("本",1,[("書",["套"],1),("雜誌",["份"],1),("字典",["個"],1)]),
 ("件",1,[("衣服",["套"],1),("事情",["個","些"],1),("外套",["個"],1)]),
 ("條",1,[("魚",["隻","片","塊"],1),("路",[],1),("褲子",["件"],1)]),
 ("隻",1,[("狗",["條","群"],1),("貓",["群"],1),("鳥",["群"],1)]),
 ("碗",1,[("飯",["頓","份","盒","包"],1),("湯",["份","包","罐"],1),("麵",["份","包","盒"],1)]),
 ("台",1,[("電腦",["個"],1),("電視",["個"],1),("機車",["輛"],1)]),
 ("雙",1,[("鞋子",["隻"],1),("襪子",["隻"],1),("筷子",["支"],1)]),
 ("塊",1,[("蛋糕",["個","片","盒"],0),("錢",[],0),("肉",["片","盒","包"],0)]),
 ("瓶",2,[("水",["杯","罐"],0),("啤酒",["杯","罐"],0),("牛奶",["杯","罐","盒"],0)]),
 ("輛",2,[("車",["台"],1),("公車",["台"],1),("腳踏車",["台"],1)]),
 ("份",2,[("早餐",["頓"],0),("報紙",["張"],0),("工作",["個"],0)]),
 ("包",2,[("餅乾",["盒","片","塊"],0),("糖果",["顆","盒"],0),("茶",["杯","瓶","罐"],0)]),
 ("盒",2,[("便當",["個","份"],0),("雞蛋",["顆","個"],0),("巧克力",["塊","片","顆","包"],0)]),
 ("罐",2,[("可樂",["瓶","杯"],0),("啤酒",["瓶","杯"],0),("飲料",["瓶","杯"],0)]),
 ("顆",2,[("蘋果",["個","片","盒","包"],1),("雞蛋",["個","盒"],1),("糖果",["包","盒","個"],1)]),
 ("片",2,[("麵包",["塊","個","包","條"],0),("披薩",["塊","個","份","盒"],0),("葉子",[],1)]),
 ("間",2,[("房間",["個"],1),("教室",["個"],1),("餐廳",["家"],0)]),
 ("家",2,[("店",["間"],0),("公司",["間"],0),("餐廳",["間"],0)]),
 ("支",2,[("筆",["盒"],1),("手機",["台"],0),("牙刷",["把"],0)]),
 ("把",2,[("雨傘",["支"],0),("刀子",["支"],1),("鑰匙",["支","串"],0)]),
 ("頓",3,[("飯",["碗","份"],0)]),
 ("場",3,[("電影",["部"],0),("比賽",[],0),("雨",[],0)]),
 ("套",3,[("西裝",["件"],0)]),
 ("群",3,[("人",["個","位"],0),("學生",["個","位"],0)]),
 ("些",3,[("東西",["個","樣"],0),("問題",["個"],0)]),
 ("種",3,[("水果",["些"],0),("方法",["個"],0),("顏色",["個"],0)]),
]
# 量詞としての説明(語彙側の訳は別の意味のことがあるので、ここで上書きする)
MWM = {
 "個":("いちばん基本。人・物・抽象的なもの","the general one: people, things, ideas","가장 기본. 사람·물건·추상적인 것"),
 "位":("人(ていねい)","people (polite)","사람 (높임)"),
 "杯":("コップ・カップに入った飲み物","drinks in a cup or glass","컵·잔에 담긴 음료"),
 "張":("平たい物：紙・切符・机","flat things: paper, tickets, tables","평평한 것: 종이·표·책상"),
 "本":("本・雑誌・辞書","books, magazines, dictionaries","책·잡지·사전"),
 "件":("服(上に着る物)・事柄","clothes (tops), matters","옷(윗옷)·일"),
 "條":("細長い物：魚・道・ズボン","long, thin things: fish, roads, pants","길고 가는 것: 생선·길·바지"),
 "隻":("動物","animals","동물"),
 "碗":("お碗に入った食べ物","food in a bowl","그릇에 담긴 음식"),
 "台":("機械・乗り物","machines and vehicles","기계·탈것"),
 "雙":("2つで1組の物：靴・靴下・箸","things that come in pairs: shoes, socks, chopsticks","쌍으로 된 것: 신발·양말·젓가락"),
 "塊":("かたまり・ひと切れ。お金の「元」も","a piece or chunk; also dollars (money)","덩어리·조각. 돈의 ‘원’도"),
 "次":("回数","number of times","횟수"),
 "瓶":("びんに入った物","things in a bottle","병에 든 것"),
 "輛":("車・自転車(台より少し書き言葉)","cars and bikes (a bit more formal than 台)","차·자전거 (台보다 조금 격식)"),
 "份":("1人前・1部：食事・新聞・仕事","a portion or a copy: meals, newspapers, jobs","1인분·한 부: 식사·신문·일자리"),
 "包":("袋・パックに入った物","things in a bag or pack","봉지·팩에 든 것"),
 "盒":("箱・パックに入った物","things in a box","상자·팩에 든 것"),
 "罐":("缶に入った物","things in a can","캔에 든 것"),
 "顆":("丸くて小さい物：りんご・卵・あめ","small round things: apples, eggs, candy","작고 둥근 것: 사과·달걀·사탕"),
 "片":("薄い物・ひと切れ：パン・ピザ・葉","thin slices: bread, pizza, leaves","얇은 것·조각: 빵·피자·잎"),
 "間":("部屋・店(建物の中の空間)","rooms and shops (a space in a building)","방·가게 (건물 안의 공간)"),
 "家":("店・会社(商売として数える)","shops and companies (as businesses)","가게·회사 (업체로 셀 때)"),
 "支":("棒のような物：ペン・歯ブラシ・携帯","stick-like things: pens, toothbrushes, phones","막대 모양: 펜·칫솔·휴대폰"),
 "把":("手で握る物：傘・包丁・鍵","things with a handle: umbrellas, knives, keys","손잡이가 있는 것: 우산·칼·열쇠"),
 "頓":("食事の回数","meals","식사 (끼)"),
 "場":("1回の出来事：映画・試合・雨","one event: a movie showing, a match, a rainfall","한 번의 일: 영화·경기·비"),
 "套":("ひとそろい","a set","한 벌·세트"),
 "群":("人・動物の集まり","a group of people or animals","사람·동물의 무리"),
 "些":("いくつか・少し(数えない)","some; a few (no exact number)","몇몇·조금 (수를 세지 않음)"),
 "種":("種類","a kind; a type","종류"),
}
# 越南文・印尼文の量詞説明(Claude 訳。母語話者の確認はまだ)
MWM_VI_ID = {
 "個":("lượng từ chung nhất: người, đồ vật, điều trừu tượng","paling umum: orang, benda, hal abstrak"),
 "位":("người (lịch sự)","orang (sopan)"),
 "杯":("đồ uống trong cốc, ly","minuman dalam gelas atau cangkir"),
 "張":("vật phẳng: giấy, vé, bàn","benda pipih: kertas, tiket, meja"),
 "本":("sách, tạp chí, từ điển","buku, majalah, kamus"),
 "件":("quần áo (áo), sự việc","pakaian (atasan), urusan"),
 "條":("vật dài và mảnh: cá, đường, quần","benda panjang: ikan, jalan, celana"),
 "隻":("động vật","hewan"),
 "碗":("đồ ăn trong bát","makanan dalam mangkuk"),
 "台":("máy móc, xe cộ","mesin dan kendaraan"),
 "雙":("vật đi theo đôi: giày, tất, đũa","benda berpasangan: sepatu, kaus kaki, sumpit"),
 "塊":("miếng, cục; cũng dùng cho tiền (đồng)","potong, bongkah; juga untuk uang (dolar)"),
 "次":("số lần","jumlah kali"),
 "瓶":("thứ đựng trong chai","isi dalam botol"),
 "輛":("xe hơi, xe đạp (trang trọng hơn 台 một chút)","mobil, sepeda (sedikit lebih formal daripada 台)"),
 "份":("một suất, một bản: bữa ăn, báo, công việc","satu porsi atau eksemplar: makanan, koran, pekerjaan"),
 "包":("thứ đựng trong túi, gói","isi dalam kantong atau bungkus"),
 "盒":("thứ đựng trong hộp","isi dalam kotak"),
 "罐":("thứ đựng trong lon","isi dalam kaleng"),
 "顆":("vật nhỏ và tròn: táo, trứng, kẹo","benda kecil dan bulat: apel, telur, permen"),
 "片":("lát mỏng: bánh mì, pizza, lá","lembaran tipis: roti, pizza, daun"),
 "間":("phòng, cửa hàng (không gian trong tòa nhà)","kamar, toko (ruang di dalam bangunan)"),
 "家":("cửa hàng, công ty (tính như cơ sở kinh doanh)","toko, perusahaan (sebagai usaha)"),
 "支":("vật hình que: bút, bàn chải, điện thoại","benda berbentuk batang: pena, sikat gigi, ponsel"),
 "把":("vật có tay cầm: ô, dao, chìa khóa","benda bergagang: payung, pisau, kunci"),
 "頓":("bữa ăn","kali makan"),
 "場":("một lần diễn ra: phim, trận đấu, cơn mưa","satu kali kejadian: film, pertandingan, hujan"),
 "套":("một bộ","satu set"),
 "群":("một nhóm người hoặc động vật","sekelompok orang atau hewan"),
 "些":("một vài, một ít (không đếm cụ thể)","beberapa, sedikit (tanpa jumlah pasti)"),
 "種":("loại","jenis"),
}
# 名詞の vi/id 訳:content-vi/id.js(英→vi/id の既存訳)から引く。無いものだけここに書く(Claude 訳)
N_VI_ID = {
 "問題":("câu hỏi; vấn đề","pertanyaan; masalah"), "紙":("giấy","kertas"), "票":("vé","tiket"),
 "字典":("từ điển","kamus"), "事情":("việc; sự việc","urusan; hal"), "路":("đường","jalan"),
 "雞蛋":("trứng gà","telur ayam"), "披薩":("pizza","pizza"), "葉子":("lá","daun"),
 "店":("cửa hàng","toko"), "刀子":("dao","pisau"), "比賽":("trận đấu; cuộc thi","pertandingan; lomba"),
 "雨":("mưa","hujan"), "西裝":("bộ vest","setelan jas"),
}
def _l10n(lang):
    s = open(os.path.join(ROOT, f"content-{lang}.js"), encoding="utf-8").read()
    return json.loads(s[s.index("{"):s.rindex("}")+1])
# 動量詞「次」は名詞に付かないので句を直に持つ(読みは essentials と同じ)
CI = {"w":"次","g":1,"ph":[("一次","ㄧˊ ㄘˋ","yícì"),("兩次","ㄌㄧㄤˇ ㄘˋ","liǎngcì"),("第一次","ㄉㄧˋ ㄧ ㄘˋ","dìyīcì")]}
# クイズの誤答に使ってよい量詞(容れ物系は何にでも付くので出さない)
SAFE = ["位","張","本","件","條","隻","台","雙","輛","顆","片","間","家","支","把"]

def yi_for(mw, mwzy):
    if mw == "個": return "ㄧˊ", "yí"
    t = R.tone_of_zhuyin(mwzy.split()[0])
    return ("ㄧˊ", "yí") if t == 4 else ("ㄧˋ", "yì")

def main():
    vocab, dic = load(); miss = []; out = []
    VI, ID = _l10n("vi"), _l10n("id")
    def nm(n, m):
        o = {k: m.get(k, "") for k in ("j","e","k")}
        if n in N_VI_ID: o["vi"], o["id"] = N_VI_ID[n]
        else: o["vi"], o["id"] = VI.get(m.get("e",""), ""), ID.get(m.get("e",""), "")
        if not o["vi"] or not o["id"]: miss.append(n + "(vi/id)")
        return o
    def mwm(mw):
        o = dict(zip(("j","e","k"), MWM[mw])); o["vi"], o["id"] = MWM_VI_ID[mw]; return o
    def get(w):
        h = lookup(w, vocab, dic)
        if not h or not h["zy"] or not h["py"]: miss.append(w); return None
        return h
    for mw, g, nouns in UNIT:
        hm = get(mw)
        if not hm: continue
        yz, yp = yi_for(mw, hm["zy"]); ns = []
        for n, ok, q in nouns:
            hn = get(n)
            if not hn: continue
            ns.append({"n": n, "m": nm(n, hn["m"]),
                       "w": "一" + mw + n,
                       "zy": " ".join([yz, hm["zy"], hn["zy"]]),
                       "py": yp + hm["py"].replace(" ", "") + hn["py"].replace(" ", ""),
                       "ok": ok, "q": q})
        out.append({"w": mw, "g": g, "zy": hm["zy"], "py": hm["py"],
                    "m": mwm(mw), "ns": ns})
    hc = get("次")
    if hc:
        out.insert(12, {"w": "次", "g": 1, "zy": hc["zy"], "py": hc["py"],
                        "m": mwm("次"),
                        "ns": [{"n": "", "m": {}, "w": w, "zy": z, "py": p, "ok": [], "q": 0} for w, z, p in CI["ph"]]})
    if miss: print("!! 讀音查不到:", sorted(set(miss))); return 1
    if "--report" in sys.argv:
        for u in out:
            print(u["g"], u["w"], u["zy"], u["py"], "|", u["m"]["e"])
            for n in u["ns"]: print("     ", n["w"], n["zy"], n["py"], "|", n["m"].get("e",""))
        return 0
    js = ("// StayTW — 量詞單元。scripts/gen-measure.py が作る(手で直さない)。\n"
          "// 読みと訳は既存語彙/辞書から引いたもの。句の「一」は変調を適用済み。\n"
          "const MEASURE_UNIT = " + json.dumps({"safe": SAFE, "items": out}, ensure_ascii=False, separators=(",", ":")) + ";\n"
          "if (typeof window !== \"undefined\") window.MEASURE_UNIT = MEASURE_UNIT;\n")
    open(os.path.join(ROOT, "measure.js"), "w", encoding="utf-8").write(js)
    print(f"measure.js 產生完成:{len(out)} 個量詞 / {sum(len(u['ns']) for u in out)} 個搭配")
    return 0
if __name__ == "__main__": sys.exit(main())
