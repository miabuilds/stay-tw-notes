// StayTW — 闖關課前小劇場的角色和場景（純向量圖，不用生圖額度）
// 角色：熊熊（b，台灣黑熊，手上一杯珍珠奶茶）、小藍（q，台灣藍鵲）。
//   同一張圖裡同時畫好 閉嘴／張嘴、睜眼／笑眼／眨眼、垂手／舉手，外層 svg 切 class 就換：
//   .talk 張嘴、.bl 眨眼、.hp 笑眼、.wv 舉手揮
// 場景：viewBox 400×300，地板從 y≈212 開始。顏色固定，不跟深淺色主題變（當成一張插圖）。
const TWSkitArt = (() => {
  function bear() {
    const fur = "#3B3A3E", dk = "#333236", cream = "#E9DCC8", ink = "#1D1C1F";
    return `<svg class="tsa tsa-b" viewBox="0 0 140 140" aria-hidden="true">
      <ellipse cx="70" cy="134" rx="32" ry="4.5" fill="rgba(0,0,0,.14)"/>
      <g class="tsa-body">
        <ellipse cx="56" cy="130" rx="13" ry="7" fill="${dk}"/><ellipse cx="84" cy="130" rx="13" ry="7" fill="${dk}"/>
        <ellipse cx="56" cy="131" rx="7" ry="3.6" fill="${cream}"/><ellipse cx="84" cy="131" rx="7" ry="3.6" fill="${cream}"/>
        <rect x="37" y="76" width="66" height="54" rx="27" fill="${fur}"/>
        <path d="M54 96l16 17 16-17" fill="none" stroke="#F7F3EA" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="41" cy="30" r="14" fill="${fur}"/><circle cx="99" cy="30" r="14" fill="${fur}"/>
        <circle cx="41" cy="31" r="7" fill="#5A575E"/><circle cx="99" cy="31" r="7" fill="#5A575E"/>
        <circle cx="70" cy="54" r="38" fill="${fur}"/>
        <ellipse cx="70" cy="66" rx="15.5" ry="11.5" fill="${cream}"/>
        <ellipse cx="45" cy="65" rx="6" ry="3.6" fill="#E9938A" opacity=".55"/><ellipse cx="95" cy="65" rx="6" ry="3.6" fill="#E9938A" opacity=".55"/>
        <g class="tsa-eo"><circle cx="53" cy="51" r="4.4" fill="${ink}"/><circle cx="87" cy="51" r="4.4" fill="${ink}"/><circle cx="54.6" cy="49.4" r="1.6" fill="#fff"/><circle cx="88.6" cy="49.4" r="1.6" fill="#fff"/></g>
        <g class="tsa-ec"><path d="M48 53q5-6 10 0M82 53q5-6 10 0" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/></g>
        <g class="tsa-eb"><path d="M48 52h10M82 52h10" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/></g>
        <ellipse cx="70" cy="62" rx="5.2" ry="4" fill="#2A292C"/>
        <g class="tsa-mc"><path d="M70 66q0 4-4.5 5M70 66q0 4 4.5 5" fill="none" stroke="#2A292C" stroke-width="1.8" stroke-linecap="round"/></g>
        <g class="tsa-mo"><ellipse cx="70" cy="71.5" rx="4.6" ry="4.2" fill="#B23A48"/><ellipse cx="70" cy="73.4" rx="2.6" ry="1.8" fill="#F08A8A"/></g>
        <ellipse cx="40" cy="100" rx="8.5" ry="13" fill="${fur}" transform="rotate(24 40 100)"/>
        <g transform="translate(17 84) rotate(-6 10 14)"><path d="M0 0h20l-2.5 27h-15z" fill="#F3E3C8"/><path d="M1.5 15h17l-1 12h-15z" fill="#C89B66"/>
          <circle cx="6" cy="22.5" r="1.8" fill="#3B2E23"/><circle cx="10.5" cy="24" r="1.8" fill="#3B2E23"/><circle cx="14.5" cy="22" r="1.8" fill="#3B2E23"/><circle cx="9" cy="19" r="1.8" fill="#3B2E23"/>
          <rect x="-1.5" y="-3" width="23" height="4" rx="2" fill="#B8362A"/><rect x="11" y="-17" width="3.6" height="17" rx="1.8" fill="#B8362A" transform="rotate(10 12.8 -8)"/></g>
        <ellipse cx="36" cy="106" rx="7" ry="6" fill="${dk}"/>
        <g class="tsa-wd"><ellipse cx="100" cy="102" rx="8.5" ry="14" fill="${dk}" transform="rotate(-14 100 102)"/></g>
        <g class="tsa-wu"><g class="tsa-wave"><ellipse cx="108" cy="80" rx="8.5" ry="15" fill="${dk}" transform="rotate(38 108 80)"/></g></g>
      </g></svg>`;
  }
  function magpie() {
    const blue = "#3F86E4", dk = "#2C64BC", hood = "#23232B", red = "#E5483A", eye = "#FFD84D";
    return `<svg class="tsa tsa-q" viewBox="0 0 140 140" aria-hidden="true">
      <ellipse cx="70" cy="134" rx="28" ry="4.5" fill="rgba(0,0,0,.14)"/>
      <g class="tsa-body">
        <path d="M52 108q-24 6-40 22l7 5q18-12 39-15z" fill="${dk}"/><path d="M12 130l7 5 6-4-6-6z" fill="#fff"/>
        <path d="M56 112q-18 8-28 22l7 3q12-12 27-17z" fill="${blue}"/><path d="M28 134l7 3 5-5-6-5z" fill="#fff"/>
        <path d="M61 124l-3 8M65 124v9M79 124l3 8M75 124v9" stroke="${red}" stroke-width="3.2" stroke-linecap="round"/>
        <ellipse cx="70" cy="94" rx="33" ry="32" fill="${blue}"/>
        <ellipse cx="70" cy="103" rx="20" ry="18" fill="#C6DDFF"/>
        <circle cx="70" cy="56" r="27" fill="${hood}"/>
        <path d="M64 31q-3-12 5-17q1 8 4 14" fill="${hood}"/>
        <ellipse cx="48" cy="68" rx="5" ry="3" fill="#FF8FA3" opacity=".5"/><ellipse cx="92" cy="68" rx="5" ry="3" fill="#FF8FA3" opacity=".5"/>
        <g class="tsa-eo"><circle cx="57" cy="55" r="6.6" fill="${eye}"/><circle cx="83" cy="55" r="6.6" fill="${eye}"/><circle cx="57.6" cy="55.4" r="3.4" fill="#16161A"/><circle cx="83.6" cy="55.4" r="3.4" fill="#16161A"/><circle cx="59" cy="53.6" r="1.3" fill="#fff"/><circle cx="85" cy="53.6" r="1.3" fill="#fff"/></g>
        <g class="tsa-ec"><path d="M51 57q6-7 12 0M77 57q6-7 12 0" fill="none" stroke="${eye}" stroke-width="3" stroke-linecap="round"/></g>
        <g class="tsa-eb"><path d="M51 56h12M77 56h12" stroke="${eye}" stroke-width="3" stroke-linecap="round"/></g>
        <g class="tsa-mc"><path d="M62.5 65q7.5-5.5 15 0q-7.5 11-15 0z" fill="${red}"/></g>
        <g class="tsa-mo"><path d="M64 70q6 10 12 0z" fill="#8E2430"/><path d="M62.5 64.5q7.5-5.5 15 0q-7.5 7-15 0z" fill="${red}"/><path d="M65 72.5q5 6 10 0" fill="none" stroke="${red}" stroke-width="2.6" stroke-linecap="round"/></g>
        <path d="M36 88q-11 15 0 29q11-3 12-20z" fill="${dk}"/>
        <g class="tsa-wd"><path d="M104 88q11 15 0 29q-11-3-12-20z" fill="${dk}"/></g>
        <g class="tsa-wu"><g class="tsa-wave"><path d="M100 88q18-6 24-27q-16 0-27 16z" fill="${dk}"/></g></g>
      </g></svg>`;
  }

  const win = (x, y, w, h, sky) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${sky || "#BFE3FF"}" stroke="#fff" stroke-width="6"/><path d="M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}" stroke="#fff" stroke-width="4"/>`;
  const plant = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s || 1})"><path d="M0 0q-18-30-6-52q8 22 6 52M0 0q14-34 30-40q-10 24-30 40M0 0q-24-14-34-34q22 6 34 34" fill="#5DBB7A"/><path d="M-14 0h28l-4 26h-20z" fill="#E98A5D"/></g>`;
  const floor = (c, line) => `<rect y="212" width="400" height="88" fill="${c}"/><path d="M0 212h400" stroke="${line}" stroke-width="3"/>`;
  const cloud = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s || 1})" fill="#fff"><ellipse cx="0" cy="0" rx="22" ry="12"/><ellipse cx="18" cy="-6" rx="16" ry="12"/><ellipse cx="34" cy="2" rx="16" ry="10"/></g>`;
  const tree = (x, s) => `<g transform="translate(${x} 212) scale(${s || 1})"><rect x="-6" y="-60" width="12" height="60" rx="4" fill="#A8744F"/><circle cx="0" cy="-80" r="34" fill="#6CC788"/><circle cx="-20" cy="-66" r="22" fill="#5DBB7A"/><circle cx="22" cy="-64" r="22" fill="#5DBB7A"/></g>`;
  const cup = (x, y, c) => `<g transform="translate(${x} ${y})"><path d="M0 0h16l-2 22h-12z" fill="#F3E3C8"/><path d="M1.2 12h13.6l-.8 10h-12z" fill="${c}"/><rect x="-1" y="-2" width="18" height="3" rx="1.5" fill="#B8362A"/><rect x="9" y="-12" width="2.6" height="12" rx="1.3" fill="#B8362A"/></g>`;
  // 台北 101：一節一節往上的塔
  const t101 = (x) => `<g transform="translate(${x} 212)" fill="#7FB6A8"><rect x="-16" y="-40" width="32" height="40"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-13 - (i % 1)} ${-40 - i * 17}h26l3 -17h-32z"/>`).join("")}<rect x="-6" y="-152" width="12" height="12"/><rect x="-1.5" y="-176" width="3" height="26"/></g>`;
  const S = {
    street: `<rect width="400" height="300" fill="#CDEBFF"/>${cloud(300, 40, .8)}${cloud(40, 60, .7)}${t101(205)}
      <rect x="0" y="80" width="86" height="132" fill="#F4B183"/><rect x="86" y="112" width="74" height="100" fill="#9FC5E8"/><rect x="250" y="100" width="80" height="112" fill="#F6D27A"/><rect x="330" y="70" width="70" height="142" fill="#B4A7D6"/>
      <g fill="#fff" opacity=".8"><rect x="12" y="98" width="22" height="20"/><rect x="50" y="98" width="22" height="20"/><rect x="12" y="136" width="22" height="20"/><rect x="50" y="136" width="22" height="20"/><rect x="98" y="128" width="20" height="18"/><rect x="130" y="128" width="20" height="18"/><rect x="262" y="118" width="24" height="18"/><rect x="296" y="118" width="24" height="18"/><rect x="342" y="88" width="18" height="20"/><rect x="370" y="88" width="18" height="20"/><rect x="342" y="126" width="18" height="20"/><rect x="370" y="126" width="18" height="20"/></g>
      <rect x="268" y="162" width="44" height="50" fill="#8E5E3D"/><path d="M254 152h72l-7 10h-58z" fill="#E8676B"/>
      <path d="M120 212v-52" stroke="#4A5568" stroke-width="5"/><circle cx="120" cy="156" r="9" fill="#FFE27A" stroke="#4A5568" stroke-width="4"/>${floor("#CFCFD4", "#B5B5BC")}`,
    classroom: `<rect width="400" height="300" fill="#FFF1DC"/><rect x="70" y="36" width="260" height="120" rx="6" fill="#3F6B55" stroke="#B9825A" stroke-width="8"/>
      <text x="104" y="108" font-size="42" font-weight="700" fill="#F4F4EC" opacity=".9">ㄅㄆㄇ</text><path d="M250 96q16-18 32 0t32 0" fill="none" stroke="#FFE27A" stroke-width="4" stroke-linecap="round"/>
      <rect x="110" y="156" width="40" height="6" fill="#B9825A"/><circle cx="364" cy="118" r="18" fill="#fff" stroke="#9AA6B4" stroke-width="4"/><path d="M364 108v10l7 5" stroke="#1E2430" stroke-width="3" stroke-linecap="round"/>
      ${floor("#D9B48F", "#C49A72")}`,
    // 有老師的教室：梅花鹿老師站在黑板前（台詞講到「她／老師」時畫面上要看得到人）
    "classroom-t": `<rect width="400" height="300" fill="#FFF1DC"/><rect x="70" y="36" width="260" height="120" rx="6" fill="#3F6B55" stroke="#B9825A" stroke-width="8"/>
      <text x="92" y="92" font-size="30" font-weight="700" fill="#F4F4EC" opacity=".9">ㄅㄆㄇ</text>
      <g transform="translate(206 212)"><rect x="-17" y="-60" width="34" height="60" rx="15" fill="#F2A7B5"/><path d="M-11 -112l-7-16M-14 -122l-8-2M11 -112l7-16M14 -122l8-2" stroke="#8E5E3D" stroke-width="3.4" stroke-linecap="round"/>
        <ellipse cx="-24" cy="-92" rx="9" ry="5" fill="#C98A55" transform="rotate(-24 -24 -92)"/><ellipse cx="24" cy="-92" rx="9" ry="5" fill="#C98A55" transform="rotate(24 24 -92)"/>
        <circle cx="0" cy="-84" r="25" fill="#D9A06B"/><ellipse cx="0" cy="-74" rx="11" ry="8" fill="#F6E3C8"/><ellipse cx="0" cy="-78" rx="3.4" ry="2.6" fill="#3B2E23"/>
        <circle cx="-9" cy="-88" r="3" fill="#1E2430"/><circle cx="9" cy="-88" r="3" fill="#1E2430"/><circle cx="-9" cy="-88" r="7" fill="none" stroke="#3B2E23" stroke-width="1.8"/><circle cx="9" cy="-88" r="7" fill="none" stroke="#3B2E23" stroke-width="1.8"/>
        <circle cx="-13" cy="-104" r="1.8" fill="#fff"/><circle cx="12" cy="-105" r="1.8" fill="#fff"/><circle cx="0" cy="-106" r="1.6" fill="#fff"/>
        <path d="M17 -46l20 -14" stroke="#D9A06B" stroke-width="7" stroke-linecap="round"/><path d="M36 -60l14 -22" stroke="#F4F4EC" stroke-width="3" stroke-linecap="round"/></g>
      ${floor("#D9B48F", "#C49A72")}`,
    // 小吃店／餐廳：牆上菜單、桌上兩碗
    restaurant: `<rect width="400" height="300" fill="#F3E1C7"/><rect y="150" width="400" height="62" fill="#C98F6B"/><path d="M0 150h400" stroke="#A8744F" stroke-width="4"/>
      <path d="M120 0v30M280 0v30" stroke="#555" stroke-width="2"/><path d="M104 46q16-22 32 0zM264 46q16-22 32 0z" fill="#E8676B"/>
      <rect x="140" y="52" width="120" height="74" rx="6" fill="#fff" stroke="#B8362A" stroke-width="5"/><path d="M154 72h60M154 88h80M154 104h50" stroke="#C9A27A" stroke-width="4" stroke-linecap="round"/><path d="M226 72h20M226 104h20" stroke="#B8362A" stroke-width="4" stroke-linecap="round"/>
      <rect x="136" y="176" width="128" height="10" rx="4" fill="#8E5E3D"/><rect x="194" y="186" width="12" height="26" fill="#7A4B2A"/>
      <path d="M156 164h34q-2 12-17 12t-17-12z" fill="#fff" stroke="#C9D2DC" stroke-width="2"/><path d="M210 164h34q-2 12-17 12t-17-12z" fill="#fff" stroke="#C9D2DC" stroke-width="2"/><path d="M166 158q3-5 0-9M178 158q3-5 0-9M222 158q3-5 0-9" fill="none" stroke="#C9D2DC" stroke-width="2" stroke-linecap="round"/>
      ${plant(372, 188, .8)}${floor("#B9825A", "#9C6A45")}`,
    // 夜市：晚上、一串燈籠、兩個攤子
    nightmarket: `<rect width="400" height="300" fill="#2B2F55"/><circle cx="330" cy="46" r="16" fill="#FFF3C4"/>${[40, 100, 180, 260].map((x, i) => `<circle cx="${x + i * 7}" cy="${24 + (i % 2) * 20}" r="1.6" fill="#fff" opacity=".8"/>`).join("")}
      <path d="M0 70q100 26 200 0t200 0" fill="none" stroke="#8E5E3D" stroke-width="2"/>${[30, 90, 150, 250, 310, 370].map((x, i) => `<ellipse cx="${x}" cy="${86 - Math.abs(3 - i) * 2}" rx="11" ry="13" fill="${i % 2 ? "#FFC857" : "#E8676B"}"/><rect x="${x - 5}" y="${71 - Math.abs(3 - i) * 2}" width="10" height="4" fill="#8E5E3D"/>`).join("")}
      <rect x="110" y="128" width="84" height="84" fill="#F6D27A"/><path d="M100 128h104l-10-24h-84z" fill="#E8676B"/><rect x="122" y="150" width="60" height="8" rx="3" fill="#8E5E3D"/>${cup(130, 126, "#C89B66")}${cup(156, 126, "#E8C9A0")}
      <rect x="206" y="128" width="84" height="84" fill="#9FC5E8"/><path d="M196 128h104l-10-24h-84z" fill="#FFC857"/><rect x="218" y="150" width="60" height="8" rx="3" fill="#8E5E3D"/><circle cx="234" cy="142" r="7" fill="#E9A45A"/><circle cx="250" cy="142" r="7" fill="#E9A45A"/><circle cx="266" cy="142" r="7" fill="#E9A45A"/>
      ${floor("#4A4E78", "#3A3E66")}`,
    // 房間：床、書桌、書、窗外
    room: `<rect width="400" height="300" fill="#E6F0E4"/><path d="M0 150h400" stroke="#D3E2D0" stroke-width="4"/>${win(40, 40, 96, 84, "#CDE9FF")}
      <rect x="150" y="150" width="130" height="40" rx="8" fill="#F2A7B5"/><rect x="150" y="136" width="40" height="26" rx="8" fill="#fff"/><rect x="146" y="186" width="138" height="14" rx="4" fill="#B9825A"/><rect x="152" y="200" width="8" height="12" fill="#8E5E3D"/><rect x="270" y="200" width="8" height="12" fill="#8E5E3D"/>
      <rect x="300" y="150" width="96" height="8" rx="3" fill="#B9825A"/><rect x="306" y="158" width="6" height="54" fill="#8E5E3D"/><rect x="384" y="158" width="6" height="54" fill="#8E5E3D"/>
      <rect x="312" y="132" width="26" height="18" rx="2" fill="#7FB0FF"/><rect x="342" y="138" width="30" height="6" rx="2" fill="#E8676B"/><rect x="344" y="144" width="26" height="6" rx="2" fill="#FFC857"/><path d="M380 150v-22" stroke="#3B2E23" stroke-width="3" stroke-linecap="round"/>
      <rect x="312" y="60" width="70" height="8" rx="3" fill="#B9825A"/><rect x="318" y="38" width="10" height="22" fill="#9EDB9A"/><rect x="330" y="42" width="10" height="18" fill="#FF8FA3"/><rect x="342" y="36" width="10" height="24" fill="#7FB0FF"/>
      ${floor("#E2C29E", "#CFAE88")}`,
    // 商店：貨架、櫃台
    store: `<rect width="400" height="300" fill="#F4F8FF"/><rect y="0" width="400" height="26" fill="#3FA773"/><rect y="26" width="400" height="6" fill="#F08A4B"/>
      ${[70, 124, 178].map((y) => `<rect x="110" y="${y}" width="180" height="6" fill="#C9D2DC"/>`).join("")}
      ${[[118, 24, "#7FB0FF"], [144, 30, "#FF8FA3"], [170, 22, "#9EDB9A"], [196, 32, "#FFC857"], [222, 26, "#B4A7D6"], [248, 30, "#E8676B"]].map(([x, h, c], i) => [70, 124, 178].map((y, j) => `<rect x="${x}" y="${y - h + ((i + j) % 3) * 4}" width="20" height="${h - ((i + j) % 3) * 4}" rx="3" fill="${j === 1 && i % 2 ? "#F3E3C8" : c}"/>`).join("")).join("")}
      <rect x="110" y="184" width="180" height="28" fill="#E3E9F2"/>
      ${floor("#E7ECF3", "#CBD3DE")}`,
    home: `<rect width="400" height="300" fill="#FBE3E3"/><path d="M0 150h400" stroke="#F2CACA" stroke-width="4"/>${win(262, 40, 104, 88, "#CDE9FF")}
      <rect x="150" y="44" width="92" height="66" rx="4" fill="#fff" stroke="#C9A27A" stroke-width="5"/>
      <g fill="#3B3A3E"><circle cx="174" cy="82" r="11"/><circle cx="196" cy="76" r="13"/><circle cx="220" cy="84" r="10"/><rect x="164" y="90" width="66" height="18"/></g>
      <rect x="130" y="156" width="140" height="46" rx="16" fill="#7FA8E8"/><rect x="120" y="146" width="26" height="60" rx="12" fill="#6A92D6"/><rect x="254" y="146" width="26" height="60" rx="12" fill="#6A92D6"/><rect x="150" y="138" width="100" height="32" rx="12" fill="#8DB4F0"/>
      ${plant(30, 188, .8)}${floor("#E2C29E", "#CFAE88")}<ellipse cx="200" cy="252" rx="120" ry="22" fill="#F5B6A8" opacity=".7"/>`,
    park: `<rect width="400" height="300" fill="#BFE6FF"/>${cloud(60, 50)}${cloud(260, 34, .8)}<circle cx="340" cy="60" r="22" fill="#FFE27A"/>
      <path d="M0 170q100-40 200 0t200 0v42H0z" fill="#9EDB9A"/>${tree(46, 1)}${tree(356, .9)}
      <rect x="150" y="176" width="100" height="8" rx="3" fill="#B9825A"/><rect x="150" y="164" width="100" height="8" rx="3" fill="#B9825A"/><rect x="158" y="184" width="6" height="28" fill="#8E5E3D"/><rect x="236" y="184" width="6" height="28" fill="#8E5E3D"/>
      ${floor("#8FD18A", "#79BD74")}<path d="M150 300q30-50 50-88h40q10 40 40 88z" fill="#E8D7B5" opacity=".9"/>`,
    farm: `<rect width="400" height="300" fill="#C9ECFF"/>${cloud(70, 44)}${cloud(290, 60, .8)}<path d="M0 150q70-50 150-10t250-20v92H0z" fill="#8FCF9A"/><path d="M0 176q120-30 220-6t180-10v52H0z" fill="#A6DDA0"/>
      <rect x="20" y="104" width="62" height="60" fill="#E8676B"/><path d="M14 106l37-30 37 30z" fill="#B8362A"/><rect x="42" y="130" width="18" height="34" fill="#fff" opacity=".85"/>
      <g transform="translate(200 172)"><ellipse cx="0" cy="0" rx="26" ry="18" fill="#F7B4C0"/><circle cx="-24" cy="-6" r="13" fill="#F7B4C0"/><ellipse cx="-32" cy="-4" rx="6" ry="4.6" fill="#EE8FA2"/><circle cx="-34" cy="-4" r="1.2" fill="#8E3B4C"/><circle cx="-30" cy="-4" r="1.2" fill="#8E3B4C"/><circle cx="-23" cy="-11" r="1.8" fill="#1E2430"/>
        <path d="M-20 -18l-6 -8 10 3z" fill="#EE8FA2"/><rect x="-16" y="12" width="6" height="12" rx="3" fill="#EE8FA2"/><rect x="10" y="12" width="6" height="12" rx="3" fill="#EE8FA2"/><path d="M26 -4q8-6 6 4" fill="none" stroke="#EE8FA2" stroke-width="3" stroke-linecap="round"/></g>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${250 + i * 20}" y="170" width="6" height="42" rx="2" fill="#C9A27A"/>`).join("")}<rect x="246" y="180" width="154" height="6" fill="#B9825A"/><rect x="246" y="196" width="154" height="6" fill="#B9825A"/>
      ${floor("#8FD18A", "#79BD74")}`,
    shop: `<rect width="400" height="300" fill="#FFF4D6"/><rect y="0" width="400" height="30" fill="#F08A4B"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<path d="M${i * 40} 30h40l-20 16z" fill="${i % 2 ? "#FFD9A8" : "#fff"}"/>`).join("")}
      <rect x="120" y="60" width="160" height="56" rx="6" fill="#3E4A3D"/>${cup(136, 76, "#C89B66")}<path d="M164 82h44M164 96h30" stroke="#FFF4D6" stroke-width="4" stroke-linecap="round"/>${cup(232, 76, "#7A4B2A")}<path d="M256 90h12" stroke="#FFF4D6" stroke-width="4" stroke-linecap="round"/>
      <rect x="90" y="150" width="220" height="62" fill="#B9825A"/><rect x="84" y="142" width="232" height="12" rx="3" fill="#8E5E3D"/>
      ${cup(130, 118, "#C89B66")}${cup(170, 118, "#E8C9A0")}${cup(214, 118, "#7A4B2A")}${cup(254, 118, "#9CCB7B")}
      ${floor("#EDE3CF", "#D9CDB2")}`,
    station: `<rect width="400" height="300" fill="#DDE6F0"/><rect y="40" width="400" height="120" fill="#F4F4F4"/><rect y="92" width="400" height="14" fill="#F08A4B"/><rect y="40" width="400" height="10" fill="#C9D2DC"/>
      ${[20, 120, 220, 320].map((x) => `<rect x="${x}" y="56" width="70" height="32" rx="6" fill="#BFE3FF"/>`).join("")}<rect y="150" width="400" height="10" fill="#9AA6B4"/>
      <rect x="150" y="6" width="100" height="26" rx="5" fill="#2E3A4C"/><path d="M162 19h50" stroke="#FFC857" stroke-width="4" stroke-linecap="round"/><circle cx="232" cy="19" r="5" fill="#9EDB9A"/>
      <rect y="160" width="400" height="52" fill="#B8C2CE"/><path d="M0 200h400" stroke="#FFE27A" stroke-width="6" stroke-dasharray="20 14"/>${floor("#C8CED8", "#AEB6C3")}`,
  };
  const scene = (name) => `<svg class="tsk-bg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${S[name] || S.park}</svg>`;
  const who = (w) => (w === "q" ? magpie() : bear());
  return { who, scene, scenes: Object.keys(S) };
})();
if (typeof window !== "undefined") window.TWSkitArt = TWSkitArt;
