/* =====================================================================
   Taiwan MRT / LRT / TRA / THSR Bicycle Transit Database
   Data verified against official operator rules (2026-11).
   All times are Asia/Taipei (UTC+8).
   ===================================================================== */
(function (global) {
  "use strict";

  // 2026–2027 Taiwan DGPA public holidays (0 makeup workdays rule applies)
  // Format: "YYYY-MM-DD": "假日名稱"
  var TAIWAN_HOLIDAYS = {
    // 2026 (民國 115 年)
    "2026-01-01": "元旦",
    "2026-02-15": "小年夜",
    "2026-02-16": "農曆除夕",
    "2026-02-17": "春節初一",
    "2026-02-18": "春節初二",
    "2026-02-19": "春節初三",
    "2026-02-20": "小年夜補假",
    "2026-02-27": "和平紀念日補假",
    "2026-02-28": "和平紀念日",
    "2026-04-03": "兒童節補假",
    "2026-04-04": "兒童節",
    "2026-04-05": "清明節",
    "2026-04-06": "清明節補假",
    "2026-05-01": "勞動節",
    "2026-06-19": "端午節",
    "2026-09-25": "中秋節",
    "2026-09-28": "教師節（孔子誕辰）",
    "2026-10-09": "國慶日補假",
    "2026-10-10": "國慶日",
    "2026-10-25": "光復節",
    "2026-10-26": "光復節補假",
    "2026-12-25": "行憲紀念日",

    // 2027 (民國 116 年)
    "2027-01-01": "元旦",
    "2027-02-04": "小年夜",
    "2027-02-05": "農曆除夕",
    "2027-02-06": "春節初一",
    "2027-02-07": "春節初二",
    "2027-02-08": "春節初三",
    "2027-02-09": "春節補假",
    "2027-02-10": "春節補假",
    "2027-02-28": "和平紀念日",
    "2027-03-01": "和平紀念日補假",
    "2027-04-04": "兒童節",
    "2027-04-05": "清明節",
    "2027-04-06": "兒童節補假",
    "2027-04-30": "勞動節補假",
    "2027-05-01": "勞動節",
    "2027-06-09": "端午節",
    "2027-09-15": "中秋節",
    "2027-09-28": "教師節（孔子誕辰）",
    "2027-10-10": "國慶日",
    "2027-10-11": "國慶日補假",
    "2027-10-25": "光復節",
    "2027-12-24": "行憲紀念日補假",
    "2027-12-25": "行憲紀念日",
    "2027-12-31": "2028 元旦補假"
  };

  var BIKE_TYPES = [
    {
      id: "standard",
      label: "一般自行車（未裝袋整車）",
      shortLabel: "整車未裝袋",
      hint: "公路車、登山車、平把車、一般單車直接牽行進站"
    },
    {
      id: "folded_bag",
      label: "折疊車（折好＋裝攜車袋）",
      shortLabel: "折疊裝袋",
      hint: "Brompton、Birdy、Dahon 等完全收折並完整包覆"
    },
    {
      id: "dismantled_bag",
      label: "拆車裝攜車袋（公路車拆輪）",
      shortLabel: "拆車裝袋",
      hint: "拆下前後輪裝入軟式攜車袋或硬殼車箱（注意最長邊限制）"
    },
    {
      id: "ebike_assist",
      label: "電動輔助自行車（合格電輔）",
      shortLabel: "電動輔助車",
      hint: "有腳踏板、貼黃色閃電認證標章，進站須關電源（非微電二輪車）"
    },
    {
      id: "folded_unbagged",
      label: "折疊車（折好未裝袋）",
      shortLabel: "折疊未裝袋",
      hint: "多數業者視同整車限制，高雄捷運／輕軌除外"
    }
  ];

  // Official transit line colors
  var LINE_COLORS = {
    R: "#e3002c",
    BL: "#0070bd",
    G: "#008659",
    O: "#d99200",
    BR: "#a66c1a",
    Y: "#b89c00",
    V: "#d16244", // 淡海輕軌
    K: "#8a704c", // 安坑輕軌
    A: "#7b3fa0", // 機場捷運
    TMRT: "#4f8f47", // 台中捷運綠線
    KR: "#d11a3c", // 高雄紅線
    KO: "#d97706", // 高雄橘線
    KLRT: "#5a8f29", // 高雄輕軌
    TRA: "#1d4ed8", // 台鐵
    THSR: "#d95d16" // 高鐵
  };

  // Official operator rules
  var OPERATORS = {
    tp_mrt: {
      id: "tp_mrt",
      name: "臺北捷運",
      shortName: "北捷",
      region: "north",
      badgeText: "北捷",
      badgeColor: "#0070bd",
      officialUrl: "https://www.metro.taipei/cp.aspx?n=F299BF5B3142389A",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "長 180 × 寬 70 × 高 120 cm",
      maxDimsBagged: "最長邊 ≤ 165 cm、長+寬+高 ≤ 220 cm",
      fareUnbagged: "NT$80（人車合一、單趟不限里程）",
      carInfo: "限第 1 節及最後 1 節車廂（每門區 2 輛、每列最多 16 輛）",
      weekdayWindows: [
        { start: 600, end: 960, label: "10:00–16:00" },
        { start: 1320, end: 1500, label: "22:00–營運結束" }
      ],
      holidayWindows: [{ start: 360, end: 1500, label: "06:00–營運結束（假日全日）" }],
      restrictedStations: [
        "文湖線全線 (BR)",
        "環狀線全線 (Y，另屬新北捷運)",
        "淡水站 (R28)",
        "台北車站 (R10/BL12)",
        "忠孝新生站 (O07/BL14)",
        "忠孝復興站 (BL15/BR10)",
        "南京復興站 (G16/BR11)",
        "大安站 (R05/BR09)"
      ],
      tips: [
        "至車站詢問處購買「攜帶自行車單程票」並走公務門進出，出站回收。",
        "嚴禁搭乘電扶梯，請用電梯（每次限 2 輛）或樓梯；站內一律牽行。",
        "廣慈/奉天宮站（R01）已於 2026/09 開放攜帶自行車進出。"
      ]
    },
    nt_lrt: {
      id: "nt_lrt",
      name: "新北捷運（淡海／安坑輕軌）",
      shortName: "新北輕軌",
      region: "north",
      badgeText: "輕軌",
      badgeColor: "#b8553a",
      officialUrl: "https://www.ntmetro.com.tw/basic/?mode=detail&node=512",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "長 180 × 寬 70 × 高 120 cm（非動力）",
      maxDimsBagged: "最長邊 ≤ 165 cm、長+寬+高 ≤ 220 cm",
      fareUnbagged: "NT$50（人車合一、單趟不限里程）",
      carInfo: "限第 2、4 節車廂多功能停放區（每列最多 4 輛）",
      weekdayWindows: [
        { start: 360, end: 420, label: "首班車–07:00" },
        { start: 540, end: 1020, label: "09:00–17:00" },
        { start: 1140, end: 1500, label: "19:00–營運結束" }
      ],
      holidayWindows: [{ start: 360, end: 1500, label: "全日開放（特定疏運日除外）" }],
      restrictedStations: [],
      tips: [
        "於自動售票機直接購買自行車單程票，僅避開平日 07:00–09:00 及 17:00–19:00 尖峰。",
        "僅限非動力式自行車，不接受電動輔助車。"
      ]
    },
    nt_circular: {
      id: "nt_circular",
      name: "新北環狀線 (Y)",
      shortName: "環狀線",
      region: "north",
      badgeText: "環狀線",
      badgeColor: "#b89c00",
      officialUrl: "https://www.ntmetro.com.tw/basic/?node=10005",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "不開放未包裝自行車",
      maxDimsBagged: "摺疊或拆一輪＋座管妥善包裝（洽公務門進出）",
      fareUnbagged: "不開放整車",
      carInfo: "裝袋後比照一般隨身行李，營運時間內皆可",
      weekdayWindows: [],
      holidayWindows: [],
      restrictedStations: ["環狀線全線各站不開放未包裝自行車"],
      tips: [
        "環狀線不販售自行車票；欲上車須摺疊或拆下一輪與座椅（含座管）妥善裝袋，由公務門進出。",
        "未裝袋單車建議改走板南線、中和新蘆線或松山新店線開放站點。"
      ]
    },
    ty_mrt: {
      id: "ty_mrt",
      name: "桃園捷運（機場捷運）",
      shortName: "桃捷／機捷",
      region: "north",
      badgeText: "機捷",
      badgeColor: "#7b3fa0",
      officialUrl: "https://www.tymetro.com.tw/tymetro-new/tw/_pages/travel-guide/notice.html",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "長 180 × 寬 70 × 高 120 cm",
      maxDimsBagged: "最長邊 ≤ 165 cm、長+寬+高 ≤ 220 cm",
      fareUnbagged: "NT$75–210（依里程票價＋50 元）",
      carInfo: "僅限普通車（直達車禁止未收折單車）：第 1 節 1-1/1-2 門、末節 4-2/4-3 門，每列 8 輛",
      weekdayWindows: [
        { start: 600, end: 960, label: "10:00–16:00（進站時間）" },
        { start: 1320, end: 1500, label: "22:00–營運結束（進站時間）" }
      ],
      holidayWindows: [{ start: 330, end: 1500, label: "全日開放（普通車）" }],
      restrictedStations: [],
      tips: [
        "2026/03/10 起機場捷運全線 22 站（含 A12、A13、A14a）皆已開放攜帶自行車！",
        "進站限開放時段，出站不限時段；至詢問處購票走公務門。"
      ]
    },
    tc_mrt: {
      id: "tc_mrt",
      name: "臺中捷運（綠線）",
      shortName: "中捷綠線",
      region: "central",
      badgeText: "中捷",
      badgeColor: "#4f8f47",
      officialUrl: "https://www.tmrt.com.tw/metro-life/transfer-Info/travelWithBike",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "長 180 × 寬 70 × 高 120 cm",
      maxDimsBagged: "最長邊 ≤ 165 cm、長+寬+高 ≤ 220 cm",
      fareUnbagged: "NT$70（人車合一、單趟不限里程）",
      carInfo: "限第 2、9 扇門（每區 2 輛、每列最多 4 輛）",
      weekdayWindows: [
        { start: 600, end: 960, label: "10:00–16:00" },
        { start: 1200, end: 1500, label: "20:00–營運結束" }
      ],
      holidayWindows: [{ start: 360, end: 1500, label: "全日開放" }],
      restrictedStations: ["高鐵臺中站 (G17)"],
      tips: [
        "除高鐵臺中站外各站皆開放；至詢問處購票並走公務門進出。",
        "每列車僅能停 4 輛，多人團騎建議分批候車。拆解裝袋非摺疊車建議先電洽中捷確認。"
      ]
    },
    kh_mrt: {
      id: "kh_mrt",
      name: "高雄捷運（紅線、橘線）",
      shortName: "高捷",
      region: "south",
      badgeText: "高捷",
      badgeColor: "#d11a3c",
      officialUrl: "https://www.krtc.com.tw/",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "長 180 × 寬 70 × 高 120 cm（非動力）",
      maxDimsBagged: "非電動折疊車收折後長+寬+高 ≤ 220 cm（可免裝袋免費）",
      fareUnbagged: "NT$80（2026/02/01 新制，原價 100 優惠 80）",
      carInfo: "限第 1 節車廂第 1–4 門區（每門 1 輛、每列最多 4 輛，垂直停放）",
      weekdayWindows: [
        { start: 540, end: 960, label: "09:00–16:00" },
        { start: 1200, end: 1500, label: "20:00–營運結束" }
      ],
      holidayWindows: [{ start: 360, end: 1500, label: "全日開放（特殊活動另行公告）" }],
      restrictedStations: [
        "R6 凱旋站",
        "O5/R10 美麗島站",
        "R11 高雄車站",
        "R13 凹子底站",
        "R14 巨蛋站",
        "R16 左營站",
        "O1 哈瑪星站"
      ],
      tips: [
        "2026/02/01 起新制：7 大樞紐站全日不開放一般單車進出，平日 16:00–20:00 不開放。",
        "高捷獨家福利：非電動折疊車只要收折妥當且三邊和 ≤ 220 cm，不強制裝袋即免費全站搭！"
      ]
    },
    kh_lrt: {
      id: "kh_lrt",
      name: "高雄環狀輕軌",
      shortName: "高雄輕軌",
      region: "south",
      badgeText: "輕軌",
      badgeColor: "#5a8f29",
      officialUrl: "https://www.krtc.com.tw/KLRT/guide_map",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "不開放一般未收折自行車",
      maxDimsBagged: "僅限非動力折疊腳踏車（上車前收折，免費）",
      fareUnbagged: "不開放一般整車",
      carInfo: "非動力折疊車收折後免費搭乘，營運時間內皆可",
      weekdayWindows: [],
      holidayWindows: [],
      restrictedStations: ["全線不開放不可收折之一般自行車"],
      tips: [
        "高雄輕軌僅受理非動力折疊車（上車前收折），不可收折的公路車/登山車一律拒載。"
      ]
    },
    tra: {
      id: "tra",
      name: "臺鐵（兩鐵列車／攜車袋）",
      shortName: "臺鐵",
      region: "all",
      badgeText: "臺鐵",
      badgeColor: "#1d4ed8",
      officialUrl: "https://www.trc.com.tw/tra-tip-web/tip/tip00D/tipD11/view21",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "限兩鐵人車同行指定班次與 143 處開放車站",
      maxDimsBagged: "最長邊 ≤ 150 cm、長+寬+高 ≤ 220 cm、重 ≤ 40 kg",
      fareUnbagged: "自行車票＝該車種全票 5 折（另購人員車票）",
      carInfo: "對號兩鐵（102/109/115/138/156/270/277 次，每班 10 輛）；非對號區間兩鐵視班次額度",
      weekdayWindows: [{ start: 300, end: 1500, label: "依指定兩鐵班次時刻" }],
      holidayWindows: [{ start: 300, end: 1500, label: "依指定兩鐵班次（連假停辦團體專列）" }],
      restrictedStations: ["臺北車站（無兩鐵人車同行上下車，請改松山／萬華／南港／板橋）"],
      tips: [
        "裝入完全包覆無外露之攜車袋（非塑膠袋/布袋）可搭所有等級列車免費（注意最長邊 150 cm！）。",
        "對號兩鐵於乘車前 28 天開放網路/窗口訂票；區間車兩鐵於乘車日前 4 日內至車站窗口購票。",
        "電輔車僅接受非鉛酸電池且須關電或拆電池。"
      ]
    },
    thsr: {
      id: "thsr",
      name: "台灣高鐵",
      shortName: "高鐵",
      region: "all",
      badgeText: "高鐵",
      badgeColor: "#d95d16",
      officialUrl: "https://www.thsrc.com.tw/ArticleContent/2f73bfbb-d9bb-400e-b806-f6c5ba539368",
      verifiedDate: "2026-11",
      maxDimsUnbagged: "不開放未包裝整車",
      maxDimsBagged: "單邊 ≤ 150 cm、長+寬+高 ≤ 220 cm、重 ≤ 40 kg",
      fareUnbagged: "不開放整車",
      carInfo: "裝入攜車袋/箱放各車廂前後端大型行李區（免費）；超尺寸 ≤ 240 cm 須臨櫃加購第一排座位",
      weekdayWindows: [],
      holidayWindows: [],
      restrictedStations: [],
      tips: [
        "公路車須拆前後輪放入軟式攜車袋或硬殼車箱；硬殼箱須標示尺寸與內容物並有煞車輪或提把。",
        "超大車袋（總和 ≤ 240 cm、高 ≤ 120、長 ≤ 100、寬 ≤ 35 cm）須臨櫃加購標準車廂第 1–5 車第一排三人座靠窗全票，公告疏運期間不提供。"
      ]
    }
  };

  // Restricted stations with smart alternatives
  var RESTRICTED_STATION_ALERTS = [
    {
      match: ["台北車站", "臺北車站", "北車", "台北火車站", "臺北火車站"],
      operator: "tp_mrt",
      stationName: "台北車站 (R10/BL12)",
      title: "台北車站「全日不開放」未裝袋自行車進出與轉乘，也不受理台鐵兩鐵！",
      unbaggedNote: "未裝袋整車無法在北車搭北捷，也無法搭台鐵人車同行（兩鐵列車）。",
      alternatives: [
        { name: "善導寺站", line: "BL", code: "BL13", note: "距北車約 800m，板南線直達南港/板橋" },
        { name: "西門站", line: "BL", code: "BL11/G12", note: "距北車約 1km，轉板南線與松山新店線" },
        { name: "雙連站", line: "R", code: "R12", note: "注意中山站也禁運！往淡水/北投請改雙連或民權西路" },
        { name: "松山 / 萬華站", line: "TRA", code: "TRA", note: "台鐵兩鐵人車同行最近開放大站" }
      ]
    },
    {
      match: ["淡水站", "淡水捷運", "捷運淡水", "淡水老街", "漁人碼頭"],
      operator: "tp_mrt",
      stationName: "淡水站 (R28)",
      title: "淡水站 (R28) 不開放未裝袋自行車進出",
      unbaggedNote: "紅線往淡水終點站禁運未裝袋自行車，請提前一站下車接河濱道！",
      alternatives: [
        { name: "紅樹林站", line: "R", code: "R27", note: "最推薦！沿淡水河右岸自行車道騎約 10 分鐘抵達淡水老街" },
        { name: "竹圍站", line: "R", code: "R26", note: "可接關渡/淡水自行車道" },
        { name: "淡海輕軌", line: "V", code: "V01–V26", note: "非尖峰開放一般單車 NT$50（直達漁人碼頭 V26）" }
      ]
    },
    {
      match: ["中山站", "捷運中山"],
      operator: "tp_mrt",
      stationName: "中山站 (R11/G14)",
      title: "中山站 (R11/G14) 不開放未裝袋自行車進出或轉乘",
      unbaggedNote: "屬北捷轉乘樞紐管制站。",
      alternatives: [
        { name: "松江南京站", line: "G", code: "G15/O08", note: "可轉乘松山新店線／中和新蘆線" },
        { name: "雙連站", line: "R", code: "R12", note: "淡水信義線最近開放站（步行/騎行約 600m）" },
        { name: "北門站", line: "G", code: "G13", note: "松山新店線開放，近大稻埕河濱入口" }
      ]
    },
    {
      match: ["忠孝新生"],
      operator: "tp_mrt",
      stationName: "忠孝新生站 (O07/BL14)",
      title: "忠孝新生站不開放未裝袋自行車進出或轉乘",
      unbaggedNote: "屬北捷核心轉乘管制站。",
      alternatives: [
        { name: "善導寺站", line: "BL", code: "BL13", note: "板南線向西 1 站" },
        { name: "東門站", line: "R", code: "R07/O06", note: "可轉紅線與橘線" },
        { name: "忠孝敦化站", line: "BL", code: "BL16", note: "避開忠孝復興後向東開放站" }
      ]
    },
    {
      match: ["忠孝復興"],
      operator: "tp_mrt",
      stationName: "忠孝復興站 (BL15/BR10)",
      title: "忠孝復興站不開放未裝袋自行車進出或轉乘",
      unbaggedNote: "文湖線與板南線交會，未裝袋不可進出或轉乘。",
      alternatives: [
        { name: "忠孝敦化站", line: "BL", code: "BL16", note: "板南線向東 1 站開放" },
        { name: "國父紀念館站", line: "BL", code: "BL17", note: "空間寬敞、鄰近仁愛路自行車道" }
      ]
    },
    {
      match: ["南京復興"],
      operator: "tp_mrt",
      stationName: "南京復興站 (G16/BR11)",
      title: "南京復興站不開放未裝袋自行車進出或轉乘",
      unbaggedNote: "文湖線交會站，未裝袋禁運。",
      alternatives: [
        { name: "松江南京站", line: "G", code: "G15/O08", note: "綠線向西 1 站開放" },
        { name: "台北小巨蛋站", line: "G", code: "G17", note: "綠線向東 1 站開放" }
      ]
    },
    {
      match: ["大安站", "捷運大安"],
      operator: "tp_mrt",
      stationName: "大安站 (R05/BR09)",
      title: "大安站不開放未裝袋自行車進出或轉乘",
      unbaggedNote: "與文湖線交會，未裝袋禁運。",
      alternatives: [
        { name: "大安森林公園站", line: "R", code: "R06", note: "紅線向西 1 站開放，出站即自行車道" },
        { name: "信義安和站", line: "R", code: "R04", note: "紅線向東 1 站開放" }
      ]
    },
    {
      match: ["動物園", "木柵", "萬芳", "辛亥", "麟光", "六張犁", "科技大樓", "中山國中", "松山機場", "大直", "劍南路", "西湖", "港墘", "文德", "內湖站", "內湖捷運", "大湖公園", "葫洲", "東湖", "文湖線"],
      operator: "tp_mrt",
      stationName: "文湖線 (BR) 全線",
      title: "文湖線 (BR) 全線各站不開放未裝袋自行車",
      unbaggedNote: "中運量高架系統空間有限，未裝袋整車無法搭乘文湖線。",
      alternatives: [
        { name: "公館 / 景美站", line: "G", code: "G07/G05", note: "往返木柵/動物園/深坑，沿景美溪河濱道騎約 15–20 分鐘" },
        { name: "南港展覽館（板南線入口）", line: "BL", code: "BL23", note: "往返東湖/內湖，僅限由藍線月台進出" },
        { name: "昆陽 / 南港站", line: "BL", code: "BL21/BL22", note: "內湖地區向南騎過橋可搭藍線或台鐵南港兩鐵" },
        { name: "圓山 / 士林站", line: "R", code: "R14/R16", note: "大直/劍南路方向沿基隆河右岸騎行可達" }
      ]
    },
    {
      match: ["環狀線", "十四張", "秀朗橋", "景平", "板新", "中原", "橋和", "頭前庄", "幸福站", "新埔民生", "新北產業園區"],
      operator: "nt_circular",
      stationName: "新北環狀線 (Y)",
      title: "新北環狀線 (Y) 不開放未裝袋自行車",
      unbaggedNote: "環狀線不販售自行車票，須摺疊或拆一輪＋座管裝袋，由公務門進出。",
      alternatives: [
        { name: "大坪林 / 七張站", line: "G", code: "G04/G03", note: "新店方向改搭綠線（開放）" },
        { name: "景安 / 中和附近→南勢角", line: "O", code: "O01–O04", note: "永和中和區可搭橘線（景安站請走橘線月台）" },
        { name: "板橋 / 新埔 / 江子翠站", line: "BL", code: "BL07–BL09", note: "板橋區改搭藍線或板橋台鐵兩鐵" }
      ]
    },
    {
      match: ["板橋", "耶誕城"],
      operator: "tra",
      stationName: "板橋站（季節性公告提醒）",
      title: "板橋站：新北耶誕城期間週五至日暫停台鐵兩鐵人車同行",
      unbaggedNote: "2026/11/13–12/27 每週五至週日板橋站暫停受理臺鐵人車同行上下車（北捷板南線 BL07 不受此限，仍依平假日時段開放）。",
      alternatives: [
        { name: "萬華 / 樹林站", line: "TRA", code: "TRA", note: "耶誕城週末搭兩鐵列車建議改萬華或樹林站上下車" },
        { name: "板橋站", line: "BL", code: "BL07", note: "搭乘北捷板南線可正常進出（環狀線則不可）" }
      ],
      seasonalDateRange: ["2026-11-13", "2026-12-27"],
      seasonalWeekdaysOnly: [5, 6, 0] // Fri, Sat, Sun
    },
    {
      match: ["高鐵台中", "高鐵臺中", "台中高鐵", "臺中高鐵", "新烏日高鐵"],
      operator: "tc_mrt",
      stationName: "中捷高鐵臺中站 (G17)",
      title: "中捷「高鐵臺中站」不開放未裝袋自行車進出",
      unbaggedNote: "台中捷運綠線僅高鐵臺中站不開放一般單車進出（裝袋可）。",
      alternatives: [
        { name: "烏日站 (G16) / 九張犁站", line: "TMRT", code: "G15–G16", note: "距高鐵臺中站約 1–1.5 km，兩站皆開放攜車" },
        { name: "臺鐵新烏日站", line: "TRA", code: "TRA", note: "確認班次是否為區間兩鐵列車，或裝袋搭乘" }
      ]
    },
    {
      match: ["左營站", "新左營", "左營高鐵", "高雄左營", "蓮池潭"],
      operator: "kh_mrt",
      stationName: "高捷左營站 (R16)",
      title: "2026 新制：高捷左營站 (R16) 全日不開放一般單車進出",
      unbaggedNote: "高捷 2026/02/01 起限制 7 大樞紐站。若為非電動折疊車收折後 ≤ 220 cm 仍可免費進出。",
      alternatives: [
        { name: "生態園區站", line: "KR", code: "R15", note: "距蓮池潭約 1 km，高捷紅線開放站" },
        { name: "世運站", line: "KR", code: "R17", note: "往北 1 站開放，接蓮池潭/左營方便" },
        { name: "臺鐵新左營站", line: "TRA", code: "TRA", note: "查詢兩鐵區間班次或裝攜車袋搭乘" }
      ]
    },
    {
      match: ["高雄車站", "高雄火車站", "美麗島", "凱旋站", "凹子底", "巨蛋站", "高雄巨蛋", "哈瑪星", "西子灣"],
      operator: "kh_mrt",
      stationName: "高捷 2026 管制 7 站",
      title: "2026 新制：高雄車站／美麗島／巨蛋／凹子底／凱旋／哈瑪星／左營不開放一般單車",
      unbaggedNote: "2026/02/01 起全日禁運未收折自行車；非電動折疊車收折後 ≤ 220 cm 可免費進出。",
      alternatives: [
        { name: "後驛站 / 中央公園站", line: "KR", code: "R12/R09", note: "替代高雄車站、美麗島、巨蛋、凹子底" },
        { name: "鹽埕埔站", line: "KO", code: "O2", note: "替代哈瑪星／駁二／旗津鼓山渡輪" },
        { name: "獅甲 / 前鎮高中站", line: "KR", code: "R07/R05", note: "替代凱旋站" }
      ]
    }
  ];

  // Curated Taiwan cycling hubs & routes -> best MRT / TRA / THSR access + structured usableStations
  var ROUTE_HUBS = [
    {
      id: "dajia",
      area: "台北・基隆河河濱",
      keywords: ["大佳", "迎風", "美堤", "大直橋", "林安泰"],
      usableStations: [
        { stationId: "tp_r14", distKm: 2.2, bikeMin: 10, role: "both", note: "騎民族東路／濱江街進大佳河濱" },
        { stationId: "tp_o09", distKm: 2.0, bikeMin: 9, role: "both", note: "向北接基隆河 9 號水門" },
        { stationId: "tp_o10", distKm: 2.1, bikeMin: 10, role: "both", note: "向北接基隆河 10 號水門" }
      ],
      bestOptions: [
        { op: "tp_mrt", label: "北捷圓山站 (R14)", detail: "出站騎民族東路/濱江街約 10 分鐘進大佳河濱", line: "R" },
        { op: "tp_mrt", label: "北捷行天宮站 (O09) / 中山國小站 (O10)", detail: "向北接基隆河 9 號／10 號水門", line: "O" }
      ]
    },
    {
      id: "dadaocheng",
      area: "台北・淡水河河濱",
      keywords: ["大稻埕", "延平河濱", "華中", "馬場町", "社子島", "迪化街"],
      usableStations: [
        { stationId: "tp_g13", distKm: 1.1, bikeMin: 5, role: "both", note: "避開北車／中山禁運，最近大稻埕碼頭" },
        { stationId: "tp_r12", distKm: 1.5, bikeMin: 7, role: "both", note: "紅線最近開放站，經民生西路進 5 號水門" },
        { stationId: "tp_bl10", distKm: 1.8, bikeMin: 8, role: "both", note: "近華中橋／馬場町河濱入口" },
        { stationId: "tp_r14", distKm: 2.4, bikeMin: 10, role: "both", note: "往社子島環島最順" }
      ],
      bestOptions: [
        { op: "tp_mrt", label: "北捷北門站 (G13) / 雙連站 (R12)", detail: "避開台北車站與中山站禁運！騎約 5–8 分鐘進大稻埕碼頭", line: "G" },
        { op: "tp_mrt", label: "北捷龍山寺站 (BL10)", detail: "近華中橋、馬場町河濱入口", line: "BL" },
        { op: "tp_mrt", label: "北捷圓山站 (R14)", detail: "往社子島環島路線最順", line: "R" }
      ]
    },
    {
      id: "guandu_tamsui",
      area: "台北／新北・關渡・淡水・北海岸",
      keywords: ["關渡", "淡水", "三芝", "金山", "白沙灣", "石門", "北海岸", "淺水灣", "巴拉卡", "漁人碼頭", "萬里", "野柳"],
      usableStations: [
        { stationId: "tp_r25", distKm: 1.0, bikeMin: 5, role: "access", note: "直通關渡宮與金色水岸車道（最推薦起點）" },
        { stationId: "tp_r27", distKm: 2.8, bikeMin: 12, role: "retreat", note: "避開淡水站 R28 禁運！沿河濱 12 分達淡水老街" },
        { stationId: "nt_v26", distKm: 0.6, bikeMin: 3, role: "both", note: "淡海輕軌（非尖峰 NT$50 直達漁人碼頭）" },
        { stationId: "tra_kl", distKm: 1.0, bikeMin: 5, role: "retreat", note: "北海岸一路騎到基隆可搭兩鐵返回" }
      ],
      bestOptions: [
        { op: "tp_mrt", label: "北捷關渡站 (R25)", detail: "直通關渡宮與金色水岸自行車道，最適合當起點", line: "R" },
        { op: "tp_mrt", label: "北捷紅樹林站 (R27)", detail: "避開淡水站禁運！沿河濱騎 10 分鐘即達淡水老街，或轉淡海輕軌", line: "R" },
        { op: "nt_lrt", label: "新北淡海輕軌 (V)", detail: "避開平日 07–09、17–19 尖峰；NT$50 直達漁人碼頭 (V26) / 崁頂", line: "V" },
        { op: "tp_mrt", label: "基隆回程：台鐵基隆 / 八堵兩鐵站", detail: "北海岸一路騎到基隆可查台鐵區間兩鐵返回松山／南港／萬華", line: "TRA" }
      ]
    },
    {
      id: "bali",
      area: "新北・八里・西濱",
      keywords: ["八里", "十三行", "挖子尾", "左岸", "廖添丁", "觀音山", "凌雲寺", "林口", "竹圍漁港", "永安漁港", "西濱", "台15", "台61"],
      usableStations: [
        { stationId: "tp_r25", distKm: 2.0, bikeMin: 9, role: "both", note: "過關渡大橋即進八里左岸與台 15 線" },
        { stationId: "tp_o54", distKm: 2.5, bikeMin: 11, role: "both", note: "接二重疏洪道車道過成蘆橋往八里" },
        { stationId: "ty_a10", distKm: 3.0, bikeMin: 13, role: "both", note: "機捷普通車 2026 全線開放，接桃園濱海" }
      ],
      bestOptions: [
        { op: "tp_mrt", label: "北捷關渡站 (R25) 過關渡大橋", detail: "進八里左岸與台 15 西濱最順路", line: "R" },
        { op: "tp_mrt", label: "北捷蘆洲站 (O54) / 蘆洲線", detail: "直通二重疏洪道自行車道與成蘆橋往五股／八里", line: "O" },
        { op: "ty_mrt", label: "機捷 A10 山鼻 / A11 坑口 / A21 環北", detail: "2026 年機捷全線 22 站皆開放（限普通車），接桃園濱海很方便", line: "A" }
      ]
    },
    {
      id: "yangmingshan",
      area: "台北・陽明山／風櫃嘴／故宮／劍南路",
      keywords: ["陽明山", "風櫃嘴", "楓林橋", "故宮", "至善路", "至善門市", "外雙溪", "冷水坑", "小油坑", "擎天崗", "劍中劍", "中社路", "平等里", "仰德", "陽金", "如來神掌", "五指山", "翠山步道"],
      usableStations: [
        { stationId: "tp_r16", distKm: 3.2, bikeMin: 13, role: "both", note: "往故宮／至善路／外雙溪／中社路暖身距離剛好" },
        { stationId: "tp_r17", distKm: 3.0, bikeMin: 12, role: "both", note: "接外雙溪河濱至至善路車流更少" },
        { stationId: "tp_r14", distKm: 5.2, bikeMin: 22, role: "both", note: "沿基隆河河濱至雙溪橋上故宮／劍南路" },
        { stationId: "tp_r22a", distKm: 2.0, bikeMin: 9, role: "both", note: "上陽明山／大屯山／巴拉卡前補給方便" }
      ],
      bestOptions: [
        { op: "tp_mrt", label: "北捷士林站 (R16) / 芝山站 (R17)", detail: "往故宮／至善路／楓林橋／中社路熱身距離剛好", line: "R" },
        { op: "tp_mrt", label: "北捷新北投站 (R22A) / 北投站 (R22)", detail: "上大屯山／巴拉卡／陽明山前站補給方便", line: "R" },
        { op: "tp_mrt", label: "北捷圓山站 (R14)", detail: "接基隆河河濱至雙溪橋上故宮／劍南路", line: "R" }
      ]
    },
    {
      id: "xindian_wulai",
      area: "新北・景美・新店・碧潭・烏來・北宜",
      keywords: ["烏來", "碧潭", "新店", "景美", "坪林", "北宜", "海倫", "石碇", "深坑", "貓空", "政大", "陽光運動公園", "縣道106", "106乙"],
      usableStations: [
        { stationId: "tp_g01", distKm: 0.6, bikeMin: 3, role: "both", note: "出站即碧潭與新烏路／北宜起點（烏來下山撤退首選）" },
        { stationId: "tp_g05", distKm: 1.5, bikeMin: 7, role: "both", note: "接景美溪車道往木柵／深坑／石碇" },
        { stationId: "tp_g07", distKm: 1.2, bikeMin: 6, role: "both", note: "接新店溪河濱往碧潭" },
        { stationId: "tp_g03a", distKm: 1.0, bikeMin: 5, role: "both", note: "近陽光運動公園與安坑河濱" }
      ],
      bestOptions: [
        { op: "tp_mrt", label: "北捷新店站 (G01)", detail: "出站即碧潭與新烏路／北宜台 9 線起點（超推薦！）", line: "G" },
        { op: "tp_mrt", label: "北捷景美站 (G05) / 公館站 (G07)", detail: "接景美溪自行車道往木柵、深坑、石碇、106 乙", line: "G" },
        { op: "tp_mrt", label: "北捷小碧潭站 (G03A)", detail: "近陽光運動公園與安坑／新店河濱", line: "G" },
        { op: "nt_lrt", label: "安坑輕軌 (K)", detail: "非尖峰 NT$50（避開平日 07–09、17–19）", line: "K" }
      ]
    },
    {
      id: "neihu_nangang_pingxi",
      area: "台北／新北・汐止・五分山・平溪・福隆・舊草嶺",
      keywords: ["平溪", "十分", "五分山", "不厭亭", "瑞芳", "九份", "猴硐", "福隆", "舊草嶺", "雙溪車站", "雙溪區", "雙溪老街", "貢寮", "汐止", "南港", "基隆", "東北角", "汐平", "南深"],
      usableStations: [
        { stationId: "tra_fl", distKm: 0.3, bikeMin: 2, role: "both", note: "舊草嶺環線起點，臺鐵兩鐵開放站" },
        { stationId: "tra_rf", distKm: 0.5, bikeMin: 3, role: "both", note: "往九份／平溪／不厭亭兩鐵站" },
        { stationId: "tra_hd", distKm: 0.4, bikeMin: 2, role: "both", note: "猴硐兩鐵站，往不厭亭／102 縣道" },
        { stationId: "tra_sx", distKm: 0.4, bikeMin: 2, role: "both", note: "雙溪兩鐵站，往不厭亭／雙泰" },
        { stationId: "tra_sz", distKm: 0.6, bikeMin: 3, role: "both", note: "汐止兩鐵站，往五分山／汐平" },
        { stationId: "tra_kl", distKm: 0.5, bikeMin: 3, role: "retreat", note: "基隆兩鐵站，北海岸／東北角撤退" },
        { stationId: "tp_bl23", distKm: 1.5, bikeMin: 7, role: "both", note: "務必走藍線 BL23，接南深路／汐止極順" },
        { stationId: "tp_g19", distKm: 0.4, bikeMin: 2, role: "both", note: "轉乘臺鐵松山兩鐵或沿彩虹橋往汐止" }
      ],
      bestOptions: [
        { op: "tra", label: "台鐵南港／松山／汐止／瑞芳／猴硐／福隆（兩鐵）", detail: "東北角最省力！確認班次有開放人車同行且在 143 站名單內", line: "TRA" },
        { op: "tp_mrt", label: "北捷南港展覽館站 (BL23 藍線) / 南港站 (BL22)", detail: "務必走板南線 BL23，勿由文湖線進出！接南深路／汐止極順", line: "BL" },
        { op: "tp_mrt", label: "北捷松山站 (G19)", detail: "轉乘台鐵松山兩鐵或沿彩虹橋騎向汐止基隆河道", line: "G" }
      ]
    },
    {
      id: "banqiao_sanxia_daxi",
      area: "新北／桃園・三峽・大溪・石門水庫・羅馬公路",
      keywords: ["三峽", "鶯歌", "大溪", "石門水庫", "角板山", "北橫", "羅馬公路", "關西", "龍潭", "復興", "新月橋", "大漢溪", "土城", "承天禪寺"],
      usableStations: [
        { stationId: "tp_bl02", distKm: 1.5, bikeMin: 7, role: "both", note: "往土城／三峽／大溪最常用出發站" },
        { stationId: "tp_bl07", distKm: 1.2, bikeMin: 6, role: "both", note: "板南線開放（勿走環狀線）" },
        { stationId: "tra_yg", distKm: 1.0, bikeMin: 5, role: "both", note: "接大漢溪右岸車道至大溪超平緩" },
        { stationId: "tp_o18", distKm: 1.4, bikeMin: 6, role: "both", note: "近新月橋與大漢溪左岸車道" }
      ],
      bestOptions: [
        { op: "tp_mrt", label: "北捷板橋站 (BL07) / 永寧站 (BL02)", detail: "往三峽／大溪／土城最常集合的兩站（板橋須避開環狀線）", line: "BL" },
        { op: "tra", label: "台鐵鶯歌／樹林／桃園／中壢（兩鐵）", detail: "接大漢溪右岸自行車道至大溪老街超平緩", line: "TRA" },
        { op: "tp_mrt", label: "北捷新莊站 (O18) / 輔大站 (O19)", detail: "可接新月橋與大漢溪左岸自行車道", line: "O" }
      ]
    },
    {
      id: "yilan",
      area: "宜蘭・頭城・礁溪・羅東・冬山河",
      keywords: ["宜蘭", "頭城", "礁溪", "羅東", "蘇澳", "冬山河", "外澳", "梅花湖", "大溪漁港", "北宜", "太平山", "雙連埤"],
      usableStations: [
        { stationId: "tra_jx", distKm: 0.6, bikeMin: 3, role: "retreat", note: "礁溪溫泉區旁，北宜／舊草嶺回程兩鐵站" },
        { stationId: "tra_tc_yl", distKm: 0.8, bikeMin: 4, role: "both", note: "頭城兩鐵站，近外澳海濱" },
        { stationId: "tra_yl", distKm: 0.6, bikeMin: 3, role: "both", note: "宜蘭兩鐵站" },
        { stationId: "tra_ld", distKm: 0.8, bikeMin: 4, role: "both", note: "冬山河／梅花湖兩鐵站" }
      ],
      bestOptions: [
        { op: "tra", label: "台鐵南港／松山／萬華 ↔ 頭城／礁溪／宜蘭／羅東／蘇澳新", detail: "兩鐵人車同行首選！假日名額搶手，對號兩鐵 28 天前搶票；備妥攜車袋則班班可搭", line: "TRA" },
        { op: "tra", label: "提醒：國道客運多半不收整車", detail: "首都／葛瑪蘭客運需拆車裝袋並依大件行李規定辦理，建議優先搭台鐵", line: "TRA" }
      ]
    },
    {
      id: "hsinchu_miaoli",
      area: "新竹／苗栗・17公里・宇老・台3線・勝興",
      keywords: ["新竹", "南寮", "17公里", "十七公里", "內灣", "竹東", "宇老", "尖石", "關西", "苗栗", "頭份", "勝興", "龍騰斷橋", "三義", "台3線", "浪漫台3"],
      usableStations: [
        { stationId: "tra_hc", distKm: 1.5, bikeMin: 7, role: "both", note: "臺鐵新竹兩鐵站，往南寮／17 公里" },
        { stationId: "tra_ml", distKm: 1.2, bikeMin: 6, role: "both", note: "臺鐵苗栗兩鐵站，往台 3 線／勝興" },
        { stationId: "thsr_hc", distKm: 2.0, bikeMin: 9, role: "both", note: "高鐵新竹站（僅限拆輪裝攜車袋）" }
      ],
      bestOptions: [
        { op: "tra", label: "台鐵新竹／竹北／竹南／苗栗／三義（兩鐵）", detail: "搭配兩鐵區間列車往返北中超省力（整車 5 折票、裝袋免費）", line: "TRA" },
        { op: "thsr", label: "高鐵新竹／苗栗站（僅限裝攜車袋）", detail: "拆前後輪裝袋 ≤ 150 cm / 總和 ≤ 220 cm 免費，單程快速撤退首選", line: "THSR" }
      ]
    },
    {
      id: "taichung",
      area: "台中・東豐／后豐・136・大坑・高美・望高寮",
      keywords: ["台中", "臺中", "東豐", "后豐", "豐原", "東勢", "136", "赤崁頂", "大坑", "中興嶺", "新社", "高美濕地", "清水", "大甲", "望高寮", "潭雅神", "松竹", "舊社", "北屯", "文心"],
      usableStations: [
        { stationId: "tra_fy", distKm: 1.8, bikeMin: 8, role: "both", note: "東豐＋后豐自行車道最近兩鐵站" },
        { stationId: "tc_g03", distKm: 1.2, bikeMin: 6, role: "both", note: "中捷松竹站（接潭雅神／大坑／臺鐵）" },
        { stationId: "tc_g00", distKm: 1.5, bikeMin: 7, role: "both", note: "中捷北屯總站（NT$70，每列限 4 輛）" },
        { stationId: "tra_tc", distKm: 1.0, bikeMin: 5, role: "both", note: "臺鐵臺中站兩鐵" }
      ],
      bestOptions: [
        { op: "tc_mrt", label: "中捷松竹站 (G03) / 北屯總站 (G00)", detail: "接潭雅神、大坑、中興嶺、東豐方向（平日 10–16、20+；NT$70）", line: "TMRT" },
        { op: "tra", label: "台鐵豐原／后里／台中／新烏日／清水／大甲（兩鐵）", detail: "東豐＋后豐自行車道從豐原/后里出發最順；高美濕地可由清水站進出", line: "TRA" },
        { op: "thsr", label: "高鐵台中站（僅限裝袋）", detail: "注意中捷「高鐵臺中站」不開放整車，須走台鐵新烏日或裝攜車袋", line: "THSR" }
      ]
    },
    {
      id: "nantou_sunmoon_wuling",
      area: "南投・日月潭・埔里・武嶺・集集",
      keywords: ["武嶺", "清境", "埔里", "日月潭", "集集", "車埕", "水里", "中投", "松柏嶺", "塔塔加", "紫南宮"],
      usableStations: [
        { stationId: "tra_ch", distKm: 1.5, bikeMin: 7, role: "both", note: "臺鐵彰化兩鐵站，往松柏嶺／八卦山" },
        { stationId: "tra_tc", distKm: 1.5, bikeMin: 7, role: "both", note: "臺鐵臺中兩鐵站，往埔里／中投" },
        { stationId: "thsr_tc", distKm: 1.0, bikeMin: 5, role: "both", note: "高鐵台中站（僅限裝攜車袋）" }
      ],
      bestOptions: [
        { op: "tra", label: "台鐵二水／集集支線／彰化／台中（兩鐵）", detail: "往集集／水里／松柏嶺最方便；武嶺／埔里多從台中或彰化接駁", line: "TRA" },
        { op: "thsr", label: "高鐵台中站（僅限裝攜車袋）", detail: "快速撤退與外縣市集結首選（需拆輪裝袋符合 150/220 cm）", line: "THSR" }
      ]
    },
    {
      id: "tainan_chiayi",
      area: "嘉義／台南・安平・黃金海岸・關子嶺・阿公店",
      keywords: ["嘉義", "阿里山", "梅山", "太平36彎", "台南", "臺南", "安平", "四草", "黃金海岸", "七股", "關子嶺", "174", "左鎮", "善化", "新市"],
      usableStations: [
        { stationId: "tra_tn", distKm: 1.5, bikeMin: 7, role: "both", note: "臺鐵臺南兩鐵站，往安平／黃金海岸平緩" },
        { stationId: "tra_cy", distKm: 1.5, bikeMin: 7, role: "both", note: "臺鐵嘉義兩鐵站，往梅山／阿里山" },
        { stationId: "thsr_tn", distKm: 1.0, bikeMin: 5, role: "both", note: "高鐵台南站（僅限裝攜車袋）" }
      ],
      bestOptions: [
        { op: "tra", label: "台鐵嘉義／新營／善化／台南／保安／沙崙（兩鐵）", detail: "台南市區與安平/黃金海岸距車站皆平緩好騎，兩鐵班次豐富", line: "TRA" },
        { op: "thsr", label: "高鐵嘉義／台南站（僅限裝攜車袋）", detail: "長途往返快速便利，記得預留拆裝車時間與攜車袋尺寸檢查", line: "THSR" }
      ]
    },
    {
      id: "kaohsiung_pingtung",
      area: "高雄／屏東・壽山・柴山・旗津・愛河・恆春・墾丁",
      keywords: ["高雄", "壽山", "柴山", "旗津", "駁二", "愛河", "蓮池潭", "澄清湖", "西子灣", "橋頭", "岡山", "小港", "大寮", "屏東", "潮州", "東港", "大鵬灣", "枋寮", "墾丁", "鵝鑾鼻", "壽卡", "南迴", "小琉球"],
      usableStations: [
        { stationId: "kh_r15", distKm: 1.2, bikeMin: 6, role: "access", note: "高捷開放站，近蓮池潭（避開左營 R16 禁運）" },
        { stationId: "kh_o02", distKm: 1.1, bikeMin: 5, role: "retreat", note: "高捷開放站，近駁二／旗津渡輪（避開哈瑪星 O01 禁運）" },
        { stationId: "tra_xzy", distKm: 1.4, bikeMin: 6, role: "both", note: "臺鐵新左營兩鐵區間站" },
        { stationId: "kh_r12", distKm: 1.4, bikeMin: 6, role: "both", note: "高捷開放站，替代高雄車站／巨蛋／凹子底" },
        { stationId: "tra_fl_pt", distKm: 0.5, bikeMin: 3, role: "both", note: "臺鐵枋寮兩鐵站（墾丁／壽卡）" }
      ],
      bestOptions: [
        { op: "kh_mrt", label: "高捷開放站：生態園區 R15 / 後驛 R12 / 鹽埕埔 O2 / 橋頭 R23", detail: "2026/02/01 起 NT$80，避開 7 大禁運站與平日 16–20 尖峰；非電動折疊車免裝袋免費！", line: "KR" },
        { op: "kh_lrt", label: "高雄環狀輕軌（僅非動力折疊車）", detail: "上車前收折即免費搭；一般公路車／登山車禁止搭乘", line: "KLRT" },
        { op: "tra", label: "台鐵岡山／橋頭／鳳山／屏東／潮州／枋寮（兩鐵）", detail: "墾丁／壽卡／南迴遠征必搭枋寮兩鐵列車，建議提早確認額度或帶攜車袋", line: "TRA" }
      ]
    },
    {
      id: "hualien_taitung",
      area: "花東・七星潭・太魯閣・光復・玉里・池上・伯朗大道・鹿野",
      keywords: ["花蓮", "七星潭", "太魯閣", "蘇花", "吉安", "鯉魚潭", "鳳林", "光復", "玉里", "瑞穗", "193", "縣道193", "台東", "臺東", "池上", "伯朗大道", "關山", "鹿野", "知本", "太麻里", "長濱", "成功", "台11", "東海岸"],
      usableStations: [
        { stationId: "tra_hl", distKm: 1.5, bikeMin: 7, role: "both", note: "臺鐵花蓮兩鐵站（七星潭／蘇花撤退）" },
        { stationId: "tra_yli", distKm: 1.0, bikeMin: 5, role: "both", note: "臺鐵玉里兩鐵站（縣道 193）" },
        { stationId: "tra_cs", distKm: 1.2, bikeMin: 6, role: "both", note: "臺鐵池上兩鐵站（伯朗大道）" },
        { stationId: "tra_tt", distKm: 1.5, bikeMin: 7, role: "both", note: "臺鐵臺東兩鐵站（東海岸終點）" }
      ],
      bestOptions: [
        { op: "tra", label: "台鐵花蓮／新城／玉里／池上／關山／台東（兩鐵）", detail: "蘇花段撤退與縱谷一日騎首選！對號兩鐵 28 天前開搶，未搶到務必備妥攜車袋搭各級列車", line: "TRA" },
        { op: "tra", label: "攜車袋尺寸提醒（普悠瑪／EMU3000）", detail: "普悠瑪請優先放第 1 或第 8 車大件行李空間；嚴禁阻礙走道或放置親子車廂", line: "TRA" }
      ]
    }
  ];

  // Default biking event sample (台科EMBA單車社)
  var SAMPLES = [
    {
      id: "zhongshe-climb",
      label: "範例｜中社路爬坡團練",
      startStationId: "tp_o02",
      text: "⛰️ 中社路爬坡挑戰・一月團練 🚴\n\n各位學長姐大家好！\n\n繼觀音山暖身之後，一月讓我們來到士林中社路，挑戰經典爬坡路線，練爬坡節奏、練團隊默契，一起為2027鐵馬論劍單車環島累積實力！\n\n📌 活動資訊\n\n📅 日期：2027/1/10（日）\n📍 集合地點：故宮對面7-11至善門市\n⏰ 集合時間：08:00\n🚴 出發時間：08:15\n🏁 解散地點：至善路一帶\n🕛 預計解散：11:00前\n📏 路線：中社路約4公里、爬升約231公尺，依程度分組騎1～3趟\n🔥 挑戰指數：★★☆☆☆\n\n🗺️ 騎乘路線\n\n7-11至善門市 → 至善路暖身 → 外雙溪橋 → 中社路爬坡 → 翠山步道口集合 → 下山回外雙溪橋（依分組重複）。\n\n📋 活動流程\n\n▪️ 08:00 集合、團體合照、分組\n▪️ 08:15 正式出發、暖身騎乘\n▪️ 08:30 中社路爬坡開始\n▪️ 山頂翠山步道口集合補給\n▪️ 下山後依程度分組，輕鬆組1～2趟、進階組2～3趟\n▪️ 11:00前 解散\n\n🎒 裝備提醒\n\n請自備單車、安全帽、前後車燈、飲用水、補給品、防風外套及簡易維修工具。一月山區偏冷，下山記得穿防風外套。\n\n本次活動以安全騎乘、團體互助為原則，不競速、不落單，依個人體能調整騎乘速度。\n\n不比速度，只比熱情！\n不怕坡度，只怕錯過！\n\n讓我們一起騎出健康、騎出友誼、騎出精彩人生！"
    }
  ];

  // Operator comparison matrix rows
  var COMPARISON_ROWS = [
    {
      operator: "臺北捷運",
      color: "#0070bd",
      url: "https://www.metro.taipei/cp.aspx?n=F299BF5B3142389A",
      unbagged: "平日 10:00–16:00、22:00 起；假日 06:00 起",
      fare: "NT$80（人車合一）",
      bagged: "最長邊 ≤ 165 cm、總和 ≤ 220 cm 全時段免費",
      note: "禁文湖線、環狀線、淡水、北車、忠孝新生、忠孝復興、南京復興、大安、中山"
    },
    {
      operator: "新北輕軌",
      color: "#b8553a",
      url: "https://www.ntmetro.com.tw/basic/?mode=detail&node=512",
      unbagged: "避開平日 07:00–09:00、17:00–19:00",
      fare: "NT$50（人車合一）",
      bagged: "最長邊 ≤ 165 cm、總和 ≤ 220 cm 免費",
      note: "淡海／安坑輕軌；限非動力車、第 2 及第 4 車"
    },
    {
      operator: "新北環狀線",
      color: "#b89c00",
      url: "https://www.ntmetro.com.tw/basic/?node=10005",
      unbagged: "不開放未裝袋整車",
      fare: "裝袋免費（公務門進出）",
      bagged: "摺疊或拆一輪＋座管完整包裝",
      note: "不販售自行車票"
    },
    {
      operator: "桃園捷運（機捷）",
      color: "#7b3fa0",
      url: "https://www.tymetro.com.tw/tymetro-new/tw/_pages/travel-guide/notice.html",
      unbagged: "僅普通車；平日 10:00–16:00、22:00 起進站；假日全日",
      fare: "NT$75–210（里程＋50 元）",
      bagged: "最長邊 ≤ 165 cm、總和 ≤ 220 cm 免費",
      note: "2026/03/10 起全線 22 站（含航廈站）皆開放！"
    },
    {
      operator: "臺中捷運（綠線）",
      color: "#4f8f47",
      url: "https://www.tmrt.com.tw/metro-life/transfer-Info/travelWithBike",
      unbagged: "平日 10:00–16:00、20:00 起；假日全日",
      fare: "NT$70（人車合一）",
      bagged: "摺疊裝袋 ≤ 165 cm / 220 cm 免費",
      note: "除高鐵臺中站外皆開放；每列限 4 輛"
    },
    {
      operator: "高雄捷運（紅橘線）",
      color: "#d11a3c",
      url: "https://www.krtc.com.tw/",
      unbagged: "平日 09:00–16:00、20:00 起；假日全日",
      fare: "NT$80（2026/02/01 新制）",
      bagged: "非電動折疊車收折 ≤ 220 cm 免裝袋免費",
      note: "禁凱旋、美麗島、高雄車站、凹子底、巨蛋、左營、哈瑪星；限非動力"
    },
    {
      operator: "高雄環狀輕軌",
      color: "#5a8f29",
      url: "https://www.krtc.com.tw/KLRT/guide_map",
      unbagged: "不開放未收折整車",
      fare: "折疊車免費",
      bagged: "僅限非動力折疊腳踏車（上車前收折）",
      note: "不可收折之一般自行車一律拒載"
    },
    {
      operator: "臺鐵（兩鐵／攜車袋）",
      color: "#1d4ed8",
      url: "https://www.trc.com.tw/tra-tip-web/tip/tip00D/tipD11/view21",
      unbagged: "僅限兩鐵人車同行指定班次與 143 站",
      fare: "車種全票 5 折＋人票",
      bagged: "最長邊 ≤ 150 cm、總和 ≤ 220 cm、≤ 40 kg 免費",
      note: "臺北車站無兩鐵；塑膠袋／布袋不算攜車袋"
    },
    {
      operator: "台灣高鐵",
      color: "#d95d16",
      url: "https://www.thsrc.com.tw/ArticleContent/2f73bfbb-d9bb-400e-b806-f6c5ba539368",
      unbagged: "不開放未包裝整車",
      fare: "合規免費（超大加購座位）",
      bagged: "單邊 ≤ 150 cm、總和 ≤ 220 cm、≤ 40 kg",
      note: "須拆前後輪裝軟袋或硬箱；疏運期間不受理超大加購"
    }
  ];

  // Route-grouped, color-coded Taiwan MRT / LRT / TRA / THSR station directory
  var STATION_GROUPS = [
    {
      id: "tp_r",
      label: "臺北捷運・淡水信義線",
      shortBadge: "紅線 R",
      operator: "tp_mrt",
      color: "#e3002c",
      bgTint: "#fef2f4",
      stations: [
        { id: "tp_r01", name: "廣慈/奉天宮站", code: "R01", note: "2026/09 已開放攜車" },
        { id: "tp_r02", name: "象山站", code: "R02", note: "往信義／南深路" },
        { id: "tp_r04", name: "信義安和站", code: "R04", note: "大安站替代站" },
        { id: "tp_r05", name: "大安站", code: "R05", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_r06", name: "大安森林公園站", code: "R06", note: "開放，接建國/信義線" },
        { id: "tp_r07", name: "東門站", code: "R07", note: "轉紅/橘線開放站" },
        { id: "tp_r09", name: "台大醫院站", code: "R09", note: "北車替代站" },
        { id: "tp_r10", name: "台北車站", code: "R10", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_r11", name: "中山站", code: "R11", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_r12", name: "雙連站", code: "R12", note: "近大稻埕河濱" },
        { id: "tp_r13", name: "民權西路站", code: "R13", note: "轉紅/橘線開放站" },
        { id: "tp_r14", name: "圓山站", code: "R14", note: "大佳河濱／社子島" },
        { id: "tp_r16", name: "士林站", code: "R16", note: "往陽明山／風櫃嘴" },
        { id: "tp_r17", name: "芝山站", code: "R17", note: "往故宮／外雙溪" },
        { id: "tp_r22", name: "北投站", code: "R22", note: "往陽明山／大屯山" },
        { id: "tp_r22a", name: "新北投站", code: "R22A", note: "往泉源路／巴拉卡" },
        { id: "tp_r25", name: "關渡站", code: "R25", note: "關渡碼頭／八里／北海岸" },
        { id: "tp_r26", name: "竹圍站", code: "R26", note: "淡水河右岸車道" },
        { id: "tp_r27", name: "紅樹林站", code: "R27", note: "淡水站替代・轉淡海輕軌" },
        { id: "tp_r28", name: "淡水站", code: "R28", restricted: true, note: "禁未裝袋整車" }
      ]
    },
    {
      id: "tp_bl",
      label: "臺北捷運・板南線",
      shortBadge: "藍線 BL",
      operator: "tp_mrt",
      color: "#0070bd",
      bgTint: "#eff6fc",
      stations: [
        { id: "tp_bl02", name: "永寧站", code: "BL02", note: "往土城／三峽／承天" },
        { id: "tp_bl07", name: "板橋站（藍線）", code: "BL07", note: "板橋開放（環狀線禁整車）" },
        { id: "tp_bl08", name: "新埔站", code: "BL08", note: "接大漢溪左岸車道" },
        { id: "tp_bl09", name: "江子翠站", code: "BL09", note: "近華江橋河濱入口" },
        { id: "tp_bl10", name: "龍山寺站", code: "BL10", note: "近華中橋／馬場町河濱" },
        { id: "tp_bl11", name: "西門站", code: "BL11", note: "北車替代站" },
        { id: "tp_bl12", name: "台北車站（藍線）", code: "BL12", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_bl13", name: "善導寺站", code: "BL13", note: "北車最近開放替代站" },
        { id: "tp_bl14", name: "忠孝新生站", code: "BL14", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_bl15", name: "忠孝復興站", code: "BL15", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_bl16", name: "忠孝敦化站", code: "BL16", note: "東區開放替代站" },
        { id: "tp_bl17", name: "國父紀念館站", code: "BL17", note: "近仁愛路自行車道" },
        { id: "tp_bl18", name: "市政府站", code: "BL18", note: "信義區開放站" },
        { id: "tp_bl21", name: "昆陽站", code: "BL21", note: "往南港／內湖接駁" },
        { id: "tp_bl22", name: "南港站", code: "BL22", note: "轉臺鐵兩鐵南港站" },
        { id: "tp_bl23", name: "南港展覽館站（藍線）", code: "BL23", note: "僅藍線月台開放" }
      ]
    },
    {
      id: "tp_g",
      label: "臺北捷運・松山新店線",
      shortBadge: "綠線 G",
      operator: "tp_mrt",
      color: "#008659",
      bgTint: "#edf8f3",
      stations: [
        { id: "tp_g01", name: "新店站", code: "G01", note: "碧潭／烏來／北宜起點" },
        { id: "tp_g03", name: "七張站", code: "G03", note: "往新店河濱" },
        { id: "tp_g03a", name: "小碧潭站", code: "G03A", note: "近陽光運動公園" },
        { id: "tp_g04", name: "大坪林站（綠線）", code: "G04", note: "綠線開放（環狀線禁）" },
        { id: "tp_g05", name: "景美站", code: "G05", note: "景美溪車道往木柵／深坑" },
        { id: "tp_g07", name: "公館站", code: "G07", note: "寶藏巖／新店溪河濱" },
        { id: "tp_g09", name: "古亭站", code: "G09", note: "轉綠/橘線開放站" },
        { id: "tp_g10", name: "中正紀念堂站", code: "G10", note: "轉綠/紅線開放站" },
        { id: "tp_g13", name: "北門站", code: "G13", note: "大稻埕碼頭最近開放站" },
        { id: "tp_g14", name: "中山站（綠線）", code: "G14", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_g15", name: "松江南京站", code: "G15", note: "轉綠/橘線開放站" },
        { id: "tp_g16", name: "南京復興站（綠線）", code: "G16", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_g17", name: "台北小巨蛋站", code: "G17", note: "南京復興替代站" },
        { id: "tp_g19", name: "松山站", code: "G19", note: "彩虹橋／轉臺鐵兩鐵松山" }
      ]
    },
    {
      id: "tp_o",
      label: "臺北捷運・中和新蘆線",
      shortBadge: "橘線 O",
      operator: "tp_mrt",
      color: "#d99200",
      bgTint: "#fef8e8",
      stations: [
        { id: "tp_o01", name: "南勢角站", code: "O01", note: "中和方向起點" },
        { id: "tp_o02", name: "景安站（橘線）", code: "O02", note: "僅橘線開放（環狀線禁）" },
        { id: "tp_o04", name: "頂溪站", code: "O04", note: "永和／中正橋河濱" },
        { id: "tp_o09", name: "行天宮站", code: "O09", note: "近大佳／基隆河水門" },
        { id: "tp_o12", name: "大橋頭站", code: "O12", note: "延平河濱／台北橋" },
        { id: "tp_o15", name: "三重站", code: "O15", note: "新北大都會公園車道" },
        { id: "tp_o18", name: "新莊站", code: "O18", note: "近新月橋／大漢溪左岸" },
        { id: "tp_o19", name: "輔大站", code: "O19", note: "往桃園龜山／林口" },
        { id: "tp_o54", name: "蘆洲站", code: "O54", note: "二重疏洪道／往五股八里" }
      ]
    },
    {
      id: "tp_br",
      label: "臺北捷運・文湖線（全線禁整車）",
      shortBadge: "文湖 BR",
      operator: "tp_mrt",
      color: "#a66c1a",
      bgTint: "#fbf4ea",
      stations: [
        { id: "tp_br01", name: "動物園站", code: "BR01", restricted: true, note: "文湖線禁未裝袋整車" },
        { id: "tp_br08", name: "科技大樓站", code: "BR08", restricted: true, note: "文湖線禁未裝袋整車" },
        { id: "tp_br14", name: "大直站", code: "BR14", restricted: true, note: "文湖線禁未裝袋整車" },
        { id: "tp_br15", name: "劍南路站", code: "BR15", restricted: true, note: "文湖線禁未裝袋整車" },
        { id: "tp_br19", name: "內湖站", code: "BR19", restricted: true, note: "文湖線禁未裝袋整車" },
        { id: "tp_br24", name: "南港展覽館（文湖線）", code: "BR24", restricted: true, note: "請改走藍線 BL23" }
      ]
    },
    {
      id: "nt_y",
      label: "新北捷運・環狀線（須裝袋）",
      shortBadge: "環狀 Y",
      operator: "nt_circular",
      color: "#b89c00",
      bgTint: "#fcf9e6",
      stations: [
        { id: "nt_y08", name: "十四張站", code: "Y08", restricted: true, note: "不開放未裝袋整車" },
        { id: "nt_y11", name: "景安站（環狀線）", code: "Y11", restricted: true, note: "請改走橘線 O02" },
        { id: "nt_y16", name: "板橋站（環狀線）", code: "Y16", restricted: true, note: "請改走藍線 BL07" },
        { id: "nt_y18", name: "頭前庄站（環狀線）", code: "Y18", restricted: true, note: "不開放未裝袋整車" },
        { id: "nt_y20", name: "新北產業園區站", code: "Y20", restricted: true, note: "請改搭機捷 A3 普通車" }
      ]
    },
    {
      id: "nt_lrt",
      label: "新北輕軌・淡海／安坑（NT$50）",
      shortBadge: "輕軌 V/K",
      operator: "nt_lrt",
      color: "#b8553a",
      bgTint: "#fcf1ee",
      stations: [
        { id: "nt_v01", name: "紅樹林站（淡海輕軌）", code: "V01", note: "避開平日 07–09、17–19" },
        { id: "nt_v11", name: "崁頂站", code: "V11", note: "往三芝／北海岸" },
        { id: "nt_v26", name: "淡水漁人碼頭站", code: "V26", note: "直達漁人碼頭" },
        { id: "nt_k09", name: "十四張站（安坑輕軌）", code: "K09", note: "非尖峰 NT$50" }
      ]
    },
    {
      id: "ty_a",
      label: "桃園捷運・機場捷運（普通車全線開放）",
      shortBadge: "機捷 A",
      operator: "ty_mrt",
      color: "#7b3fa0",
      bgTint: "#f6effb",
      stations: [
        { id: "ty_a1", name: "A1 台北車站（機捷）", code: "A1", note: "2026 全線普通車開放" },
        { id: "ty_a3", name: "A3 新北產業園區站", code: "A3", note: "普通車開放" },
        { id: "ty_a8", name: "A8 長庚醫院站", code: "A8", note: "往林口台地" },
        { id: "ty_a10", name: "A10 山鼻站", code: "A10", note: "往蘆竹／海濱" },
        { id: "ty_a12", name: "A12 機場第一航廈", code: "A12", note: "2026/03 新開放" },
        { id: "ty_a13", name: "A13 機場第二航廈", code: "A13", note: "2026/03 新開放" },
        { id: "ty_a18", name: "A18 高鐵桃園站", code: "A18", note: "青埔／往中壢海濱" },
        { id: "ty_a21", name: "A21 環北站", code: "A21", note: "往永安漁港" }
      ]
    },
    {
      id: "tc_mrt",
      label: "臺中捷運・綠線",
      shortBadge: "中捷綠線",
      operator: "tc_mrt",
      color: "#4f8f47",
      bgTint: "#eff7ee",
      stations: [
        { id: "tc_g00", name: "北屯總站", code: "G00", note: "往大坑／潭雅神" },
        { id: "tc_g03", name: "松竹站", code: "G03", note: "轉臺鐵松竹／往東豐" },
        { id: "tc_g06", name: "文心崇德站", code: "G06", note: "台中市區接駁" },
        { id: "tc_g09", name: "市政府站", code: "G09", note: "往望高寮方向" },
        { id: "tc_g15", name: "大慶站", code: "G15", note: "轉臺鐵大慶兩鐵" },
        { id: "tc_g16", name: "烏日站", code: "G16", note: "高鐵臺中站替代" },
        { id: "tc_g17", name: "高鐵臺中站（中捷）", code: "G17", restricted: true, note: "禁未裝袋整車" }
      ]
    },
    {
      id: "kh_kr",
      label: "高雄捷運・紅線（2026 新制）",
      shortBadge: "高捷紅線",
      operator: "kh_mrt",
      color: "#d11a3c",
      bgTint: "#fef0f2",
      stations: [
        { id: "kh_r03", name: "小港站", code: "R03", note: "往林園／東港" },
        { id: "kh_r05", name: "前鎮高中站", code: "R05", note: "凱旋站替代" },
        { id: "kh_r06", name: "凱旋站", code: "R06", restricted: true, note: "2026 禁一般整車" },
        { id: "kh_r08", name: "三多商圈站", code: "R08", note: "往愛河／港邊" },
        { id: "kh_r09", name: "中央公園站", code: "R09", note: "美麗島替代" },
        { id: "kh_r11", name: "高雄車站（高捷）", code: "R11", restricted: true, note: "2026 禁一般整車" },
        { id: "kh_r12", name: "後驛站", code: "R12", note: "高雄車站最近開放站" },
        { id: "kh_r13", name: "凹子底站", code: "R13", restricted: true, note: "2026 禁一般整車" },
        { id: "kh_r14", name: "巨蛋站", code: "R14", restricted: true, note: "2026 禁一般整車" },
        { id: "kh_r15", name: "生態園區站", code: "R15", note: "左營／蓮池潭替代" },
        { id: "kh_r16", name: "左營站（高捷）", code: "R16", restricted: true, note: "2026 禁一般整車" },
        { id: "kh_r17", name: "世運站", code: "R17", note: "蓮池潭／左營開放站" },
        { id: "kh_r23", name: "橋頭火車站", code: "R23", note: "轉臺鐵橋頭兩鐵" },
        { id: "kh_r24", name: "岡山高醫站", code: "R24", note: "往阿公店／月世界" }
      ]
    },
    {
      id: "kh_ko",
      label: "高雄捷運・橘線（2026 新制）",
      shortBadge: "高捷橘線",
      operator: "kh_mrt",
      color: "#d97706",
      bgTint: "#fff6e8",
      stations: [
        { id: "kh_o01", name: "哈瑪星站", code: "O01", restricted: true, note: "2026 禁一般整車" },
        { id: "kh_o02", name: "鹽埕埔站", code: "O02", note: "駁二／旗津渡輪替代站" },
        { id: "kh_o05", name: "美麗島站", code: "O05", restricted: true, note: "2026 禁一般整車" },
        { id: "kh_o07", name: "文化中心站", code: "O07", note: "市區開放站" },
        { id: "kh_o10", name: "衛武營站", code: "O10", note: "近澄清湖方向" },
        { id: "kh_o12", name: "鳳山站", code: "O12", note: "往大樹／屏東" },
        { id: "kh_ot1", name: "大寮站", code: "OT1", note: "往高屏溪車道" }
      ]
    },
    {
      id: "kh_lrt",
      label: "高雄環狀輕軌（僅折疊車）",
      shortBadge: "高雄輕軌",
      operator: "kh_lrt",
      color: "#5a8f29",
      bgTint: "#f2f8ec",
      stations: [
        { id: "kh_c12", name: "駁二大義站", code: "C12", note: "僅非動力折疊車" },
        { id: "kh_c14", name: "哈瑪星站（輕軌）", code: "C14", note: "僅非動力折疊車" },
        { id: "kh_c21", name: "美術館站", code: "C21", note: "僅非動力折疊車" }
      ]
    },
    {
      id: "tra",
      label: "臺鐵・兩鐵重點車站（TRA）",
      shortBadge: "臺鐵",
      operator: "tra",
      color: "#1d4ed8",
      bgTint: "#eff4ff",
      stations: [
        { id: "tra_tp", name: "臺鐵 臺北車站", code: "TRA", traCode: "1000", restricted: true, note: "無兩鐵人車同行（須裝袋）" },
        { id: "tra_wh", name: "臺鐵 萬華站", code: "TRA", traCode: "1010", note: "兩鐵開放大站" },
        { id: "tra_ss", name: "臺鐵 松山站", code: "TRA", traCode: "0990", note: "兩鐵開放大站" },
        { id: "tra_nk", name: "臺鐵 南港站", code: "TRA", traCode: "0980", note: "兩鐵開放大站" },
        { id: "tra_bq", name: "臺鐵 板橋站", code: "TRA", traCode: "1020", note: "耶誕城週末暫停兩鐵" },
        { id: "tra_sl", name: "臺鐵 樹林站", code: "TRA", traCode: "1040", note: "兩鐵開放" },
        { id: "tra_sz", name: "臺鐵 汐止站", code: "TRA", traCode: "0960", note: "往五分山／汐平" },
        { id: "tra_qd", name: "臺鐵 七堵站", code: "TRA", traCode: "0930", note: "兩鐵開放／東部轉乘大站" },
        { id: "tra_kl", name: "臺鐵 基隆站", code: "TRA", traCode: "0900", note: "北海岸回程兩鐵" },
        { id: "tra_rf", name: "臺鐵 瑞芳站", code: "TRA", traCode: "7360", note: "九份／不厭亭／平溪" },
        { id: "tra_hd", name: "臺鐵 猴硐站", code: "TRA", traCode: "7350", note: "不厭亭／102 縣道起點" },
        { id: "tra_sx", name: "臺鐵 雙溪站", code: "TRA", traCode: "7310", note: "不厭亭／雙泰產業道路" },
        { id: "tra_fl", name: "臺鐵 福隆站", code: "TRA", traCode: "7290", note: "舊草嶺環線起點" },
        { id: "tra_tc_yl", name: "臺鐵 頭城站", code: "TRA", traCode: "7230", note: "宜蘭北海濱" },
        { id: "tra_jx", name: "臺鐵 礁溪站", code: "TRA", traCode: "7210", note: "北宜／溫泉撤退" },
        { id: "tra_yl", name: "臺鐵 宜蘭站", code: "TRA", traCode: "7190", note: "兩鐵開放" },
        { id: "tra_ld", name: "臺鐵 羅東站", code: "TRA", traCode: "7160", note: "冬山河／太平山" },
        { id: "tra_sax", name: "臺鐵 蘇澳新站", code: "TRA", traCode: "7130", note: "蘇花撤退重要站" },
        { id: "tra_yg", name: "臺鐵 鶯歌站", code: "TRA", traCode: "1070", note: "大漢溪／三峽" },
        { id: "tra_ty", name: "臺鐵 桃園站", code: "TRA", traCode: "1080", note: "兩鐵開放" },
        { id: "tra_zl", name: "臺鐵 中壢站", code: "TRA", traCode: "1100", note: "兩鐵開放／往新屋永安" },
        { id: "tra_hc", name: "臺鐵 新竹站", code: "TRA", traCode: "1210", note: "17 公里／宇老" },
        { id: "tra_ml", name: "臺鐵 苗栗站", code: "TRA", traCode: "3160", note: "台 3 線／勝興" },
        { id: "tra_hl_tc", name: "臺鐵 后里站", code: "TRA", traCode: "3220", note: "后豐鐵馬道北端" },
        { id: "tra_fy", name: "臺鐵 豐原站", code: "TRA", traCode: "3230", note: "東豐＋后豐綠廊" },
        { id: "tra_sz_tc", name: "臺鐵 松竹站", code: "TRA", traCode: "3270", note: "中捷 G03 共構轉乘" },
        { id: "tra_tc", name: "臺鐵 臺中站", code: "TRA", traCode: "3300", note: "136／大坑／中市" },
        { id: "tra_dq_tc", name: "臺鐵 大慶站", code: "TRA", traCode: "3320", note: "中捷 G15 共構轉乘" },
        { id: "tra_nwr", name: "臺鐵 新烏日站", code: "TRA", traCode: "3340", note: "高鐵轉臺鐵兩鐵" },
        { id: "tra_ch", name: "臺鐵 彰化站", code: "TRA", traCode: "3360", note: "松柏嶺／八卦山" },
        { id: "tra_cy", name: "臺鐵 嘉義站", code: "TRA", traCode: "4080", note: "梅山 36 彎／阿里山" },
        { id: "tra_tn", name: "臺鐵 臺南站", code: "TRA", traCode: "4220", note: "安平／黃金海岸" },
        { id: "tra_qt_kh", name: "臺鐵 橋頭站", code: "TRA", traCode: "4320", note: "高捷 R23 共構兩鐵" },
        { id: "tra_xzy", name: "臺鐵 新左營站", code: "TRA", traCode: "4340", note: "兩鐵開放" },
        { id: "tra_kh", name: "臺鐵 高雄站", code: "TRA", traCode: "4400", note: "兩鐵開放" },
        { id: "tra_pt", name: "臺鐵 屏東站", code: "TRA", traCode: "5000", note: "兩鐵開放" },
        { id: "tra_cz", name: "臺鐵 潮州站", code: "TRA", traCode: "5050", note: "大鵬灣／南迴" },
        { id: "tra_fl_pt", name: "臺鐵 枋寮站", code: "TRA", traCode: "5120", note: "墾丁／壽卡兩鐵起點" },
        { id: "tra_xc", name: "臺鐵 新城（太魯閣）站", code: "TRA", traCode: "7030", note: "太魯閣／崇德海濱" },
        { id: "tra_hl", name: "臺鐵 花蓮站", code: "TRA", traCode: "7000", note: "七星潭／太魯閣／蘇花" },
        { id: "tra_yli", name: "臺鐵 玉里站", code: "TRA", traCode: "6110", note: "縣道 193 縱谷" },
        { id: "tra_cs", name: "臺鐵 池上站", code: "TRA", traCode: "6070", note: "伯朗大道" },
        { id: "tra_gs", name: "臺鐵 關山站", code: "TRA", traCode: "6050", note: "關山環鎮自行車道" },
        { id: "tra_tt", name: "臺鐵 臺東站", code: "TRA", traCode: "6000", note: "花東／東海岸終點" }
      ]
    },
    {
      id: "thsr",
      label: "台灣高鐵（僅限拆輪裝攜車袋）",
      shortBadge: "高鐵",
      operator: "thsr",
      color: "#d95d16",
      bgTint: "#fff4ed",
      stations: [
        { id: "thsr_nk", name: "高鐵 南港站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_tp", name: "高鐵 台北站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_bq", name: "高鐵 板橋站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_ty", name: "高鐵 桃園站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_hc", name: "高鐵 新竹站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_ml", name: "高鐵 苗栗站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_tc", name: "高鐵 台中站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_cy", name: "高鐵 嘉義站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_tn", name: "高鐵 台南站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" },
        { id: "thsr_zy", name: "高鐵 左營站", code: "THSR", note: "需裝攜車袋 ≤ 150/220 cm" }
      ]
    }
  ];

  // Missing referenced & key transfer stations added for completeness
  (function ensureExtraStations() {
    var tpR = STATION_GROUPS.find(function (g) { return g.id === "tp_r"; });
    if (tpR) {
      if (!tpR.stations.some(function (s) { return s.id === "tp_r08"; })) {
        var idx07 = tpR.stations.findIndex(function (s) { return s.id === "tp_r07"; });
        tpR.stations.splice(idx07 + 1, 0, { id: "tp_r08", name: "中正紀念堂站", code: "R08", note: "轉紅／綠線開放轉乘站" });
      }
      if (!tpR.stations.some(function (s) { return s.id === "tp_r15"; })) {
        var idx14 = tpR.stations.findIndex(function (s) { return s.id === "tp_r14"; });
        tpR.stations.splice(idx14 + 1, 0, { id: "tp_r15", name: "劍潭站", code: "R15", note: "往士林／劍南路／大直" });
      }
    }
    var tpG = STATION_GROUPS.find(function (g) { return g.id === "tp_g"; });
    if (tpG && !tpG.stations.some(function (s) { return s.id === "tp_g12"; })) {
      var idx10 = tpG.stations.findIndex(function (s) { return s.id === "tp_g10"; });
      tpG.stations.splice(idx10 + 1, 0, { id: "tp_g12", name: "西門站（綠線）", code: "G12", note: "轉綠／藍線開放轉乘站" });
    }
    var tpO = STATION_GROUPS.find(function (g) { return g.id === "tp_o"; });
    if (tpO && !tpO.stations.some(function (s) { return s.id === "tp_o06"; })) {
      var idx04 = tpO.stations.findIndex(function (s) { return s.id === "tp_o04"; });
      tpO.stations.splice(
        idx04 + 1,
        0,
        { id: "tp_o05", name: "古亭站（橘線）", code: "O05", note: "轉橘／綠線開放轉乘站" },
        { id: "tp_o06", name: "東門站（橘線）", code: "O06", note: "轉橘／紅線開放轉乘站" },
        { id: "tp_o07", name: "忠孝新生站（橘線）", code: "O07", restricted: true, note: "禁未裝袋整車" },
        { id: "tp_o08", name: "松江南京站（橘線）", code: "O08", note: "轉橘／綠線開放轉乘站" }
      );
      var idx09 = tpO.stations.findIndex(function (s) { return s.id === "tp_o09"; });
      tpO.stations.splice(
        idx09 + 1,
        0,
        { id: "tp_o10", name: "中山國小站", code: "O10", note: "近基隆河 10 號水門" },
        { id: "tp_o11", name: "民權西路站（橘線）", code: "O11", note: "轉橘／紅線開放轉乘站" }
      );
    }
    var khKr = STATION_GROUPS.find(function (g) { return g.id === "kh_kr"; });
    if (khKr && !khKr.stations.some(function (s) { return s.id === "kh_r07"; })) {
      var idx06 = khKr.stations.findIndex(function (s) { return s.id === "kh_r06"; });
      khKr.stations.splice(idx06 + 1, 0, { id: "kh_r07", name: "獅甲站", code: "R07", note: "凱旋站替代開放站" });
    }
  })();

  // Exact bike-allowed inter-line transfer instructions (explicitly avoiding banned hubs!)
  // Key: sorted pair "groupA|groupB"
  var BIKE_LINE_TRANSFERS = {
    "tp_o|tp_r": {
      stations: ["東門站 (O06/R07)", "民權西路站 (O11/R13)"],
      estMin: 28,
      avoidNote: "",
      summary: "於「東門站」或「民權西路站」站內電梯轉乘（皆開放攜整車轉乘）"
    },
    "tp_g|tp_o": {
      stations: ["古亭站 (O05/G09)", "松江南京站 (O08/G15)"],
      estMin: 22,
      avoidNote: "",
      summary: "於「古亭站」或「松江南京站」站內轉乘（皆開放攜整車轉乘）"
    },
    "tp_g|tp_r": {
      stations: ["中正紀念堂站 (G10/R08)"],
      estMin: 22,
      avoidNote: "切勿於「中山站 (R11/G14)」轉乘（禁未裝袋整車）",
      summary: "請於「中正紀念堂站」轉乘（避開禁運之中山站）"
    },
    "tp_bl|tp_g": {
      stations: ["西門站 (BL11/G12)"],
      estMin: 22,
      avoidNote: "",
      summary: "於「西門站」同月台／電梯轉乘（開放攜整車）"
    },
    "tp_bl|tp_r": {
      stations: ["西門站 (BL11/G12) → 綠線 → 中正紀念堂站 (G10/R08)"],
      estMin: 30,
      avoidNote: "臺北車站 (R10/BL12) 禁未裝袋轉乘！",
      summary: "避開北車禁運：於西門站轉綠線 2 站至中正紀念堂站再轉紅線"
    },
    "tp_bl|tp_o": {
      stations: ["西門站 (BL11/G12) → 綠線 → 古亭站 (G09/O05)"],
      estMin: 28,
      avoidNote: "忠孝新生站 (BL14/O07) 禁未裝袋轉乘！",
      summary: "避開忠孝新生禁運：由西門站轉綠線至古亭站（或松江南京站）再轉橘線"
    },
    "kh_ko|kh_kr": {
      stations: ["無站內整車轉乘（改由中央公園 R09 ↔ 鹽埕埔 O02 騎行約 2 km）"],
      estMin: 18,
      avoidNote: "美麗島站 (R10/O5) 2026 新制禁一般未收折整車！",
      summary: "未收折整車請避開美麗島站轉乘（非電動折疊車收折後可免費於美麗島轉乘）"
    },
    "tp_bl|tra": {
      stations: ["南港站 (BL22 ↔ 臺鐵南港)", "板橋站 (BL07 ↔ 臺鐵板橋)"],
      estMin: 25,
      avoidNote: "臺北車站無兩鐵且北捷禁運！",
      summary: "於南港站或板橋站（避開耶誕城週末）轉乘臺鐵兩鐵列車"
    },
    "tp_g|tra": {
      stations: ["松山站 (G19 ↔ 臺鐵松山)"],
      estMin: 22,
      avoidNote: "臺北車站無兩鐵！",
      summary: "於松山站轉乘臺鐵兩鐵列車（往東北角／宜蘭／花東最順）"
    },
    "tp_o|tra": {
      stations: ["古亭／松江南京 → 綠線松山站 (G19 ↔ 臺鐵松山)"],
      estMin: 32,
      avoidNote: "臺北車站無兩鐵！",
      summary: "轉綠線至松山站轉乘臺鐵兩鐵列車"
    },
    "tp_r|tra": {
      stations: ["中正紀念堂 → 綠線松山站 (G19 ↔ 臺鐵松山)"],
      estMin: 30,
      avoidNote: "臺北車站無兩鐵且禁攜車！",
      summary: "由中正紀念堂轉綠線至松山站搭臺鐵兩鐵"
    }
  };

  // Exact nearest bike-friendly alternative stations for restricted stations
  // distKm: approximate street/bikeway distance; bikeMin: easy city cycling minutes (~12-15 km/h)
  var STATION_NEAREST_ALTS = {
    tp_o07: [
      { targetId: "tp_o06", distKm: 1.0, bikeMin: 5, note: "橘線向南 1 站（東門，轉紅線開放）" },
      { targetId: "tp_o08", distKm: 1.0, bikeMin: 5, note: "橘線向北 1 站（松江南京，轉綠線開放）" },
      { targetId: "tp_bl13", distKm: 1.0, bikeMin: 5, note: "藍線向西 1 站（善導寺）" }
    ],
    tp_r10: [
      { targetId: "tp_r09", distKm: 0.8, bikeMin: 4, note: "紅線向南最近開放站（台大醫院）" },
      { targetId: "tp_bl13", distKm: 1.0, bikeMin: 5, note: "藍線向東最近開放站（善導寺）" },
      { targetId: "tp_bl11", distKm: 1.2, bikeMin: 6, note: "轉藍／綠線往板橋或新店" },
      { targetId: "tp_r12", distKm: 1.4, bikeMin: 7, note: "往淡水方向（避開禁運中山站）" },
      { targetId: "tra_wh", distKm: 2.6, bikeMin: 12, note: "臺鐵兩鐵人車同行最近站" },
      { targetId: "tra_ss", distKm: 6.3, bikeMin: 26, note: "臺鐵兩鐵往東北角／宜蘭最順" }
    ],
    tp_bl12: [
      { targetId: "tp_bl13", distKm: 1.0, bikeMin: 5, note: "藍線向東 1 站（善導寺）" },
      { targetId: "tp_bl11", distKm: 1.2, bikeMin: 6, note: "藍線向西 1 站（西門）" },
      { targetId: "tp_r09", distKm: 0.8, bikeMin: 4, note: "紅線最近開放站" },
      { targetId: "tra_wh", distKm: 2.6, bikeMin: 12, note: "臺鐵兩鐵人車同行最近站" }
    ],
    tra_tp: [
      { targetId: "tra_wh", distKm: 2.6, bikeMin: 12, note: "兩鐵開放最近站（南下／西部幹線）" },
      { targetId: "tra_ss", distKm: 6.3, bikeMin: 26, note: "兩鐵開放大站（往福隆／宜蘭／花東）" },
      { targetId: "tra_nk", distKm: 9.2, bikeMin: 36, note: "兩鐵大站，可順轉北捷藍線 BL22" },
      { targetId: "tp_bl13", distKm: 1.0, bikeMin: 5, note: "改搭北捷板南線轉往松山／南港" }
    ],
    tp_r28: [
      { targetId: "tp_r27", distKm: 2.8, bikeMin: 12, note: "最推薦！沿淡水河右岸車道直通淡水" },
      { targetId: "nt_v01", distKm: 2.8, bikeMin: 12, note: "淡海輕軌（非尖峰 NT$50 直達漁人碼頭）" },
      { targetId: "tp_r26", distKm: 5.0, bikeMin: 22, note: "沿金色水岸車道平緩好騎" }
    ],
    tp_r11: [
      { targetId: "tp_r12", distKm: 0.6, bikeMin: 3, note: "紅線向北 1 站（最近）" },
      { targetId: "tp_g13", distKm: 1.1, bikeMin: 5, note: "綠線往西 1 站，近大稻埕碼頭" },
      { targetId: "tp_g15", distKm: 1.3, bikeMin: 6, note: "綠／橘線轉乘開放站" }
    ],
    tp_g14: [
      { targetId: "tp_g13", distKm: 1.1, bikeMin: 5, note: "綠線向西 1 站，近大稻埕" },
      { targetId: "tp_g15", distKm: 1.3, bikeMin: 6, note: "綠線向東 1 站（轉橘線）" },
      { targetId: "tp_r12", distKm: 0.6, bikeMin: 3, note: "紅線向北 1 站（最近）" }
    ],
    tp_bl14: [
      { targetId: "tp_bl13", distKm: 1.0, bikeMin: 5, note: "藍線向西 1 站（最近）" },
      { targetId: "tp_r07", distKm: 1.0, bikeMin: 5, note: "紅／橘線轉乘開放站" },
      { targetId: "tp_bl16", distKm: 1.8, bikeMin: 8, note: "藍線向東避開忠孝復興" }
    ],
    tp_bl15: [
      { targetId: "tp_bl16", distKm: 0.7, bikeMin: 4, note: "藍線向東 1 站（最近）" },
      { targetId: "tp_bl17", distKm: 1.4, bikeMin: 6, note: "空間寬敞、近仁愛路車道" },
      { targetId: "tp_g15", distKm: 2.2, bikeMin: 10, note: "可轉綠線／橘線" }
    ],
    tp_g16: [
      { targetId: "tp_g17", distKm: 0.9, bikeMin: 4, note: "綠線向東 1 站（最近）" },
      { targetId: "tp_g15", distKm: 1.0, bikeMin: 5, note: "綠線向西 1 站（轉橘線）" },
      { targetId: "tp_bl16", distKm: 1.2, bikeMin: 6, note: "往南接板南線" }
    ],
    tp_r05: [
      { targetId: "tp_r04", distKm: 0.9, bikeMin: 4, note: "紅線向東 1 站（最近）" },
      { targetId: "tp_r06", distKm: 1.0, bikeMin: 5, note: "紅線向西 1 站，出站即自行車道" },
      { targetId: "tp_bl16", distKm: 1.2, bikeMin: 6, note: "往北接板南線" }
    ],
    tp_br01: [
      { targetId: "tp_g05", distKm: 4.3, bikeMin: 18, note: "沿景美溪河濱車道平緩安全" },
      { targetId: "tp_g03", distKm: 4.8, bikeMin: 20, note: "往新店／烏來方向最順" },
      { targetId: "tp_g07", distKm: 5.5, bikeMin: 23, note: "沿景美溪轉新店溪河濱直達" }
    ],
    tp_br08: [
      { targetId: "tp_r04", distKm: 1.6, bikeMin: 7, note: "紅線最近開放站" },
      { targetId: "tp_r06", distKm: 1.9, bikeMin: 8, note: "經和平東／建國南路" },
      { targetId: "tp_g07", distKm: 2.1, bikeMin: 9, note: "綠線開放，經台大校園好騎" }
    ],
    tp_br14: [
      { targetId: "tp_r15", distKm: 2.8, bikeMin: 12, note: "經北安路往劍潭站" },
      { targetId: "tp_r14", distKm: 3.4, bikeMin: 14, note: "沿基隆河右岸車道最安全" },
      { targetId: "tp_r16", distKm: 3.8, bikeMin: 16, note: "往士林／陽明山方向" }
    ],
    tp_br15: [
      { targetId: "tp_r16", distKm: 3.8, bikeMin: 16, note: "往士林方向（注意自強隧道車流）" },
      { targetId: "tp_r14", distKm: 4.4, bikeMin: 18, note: "沿基隆河右岸河濱更安全" }
    ],
    tp_br19: [
      { targetId: "tp_bl21", distKm: 3.3, bikeMin: 14, note: "經成功橋往藍線昆陽站（最近）" },
      { targetId: "tp_bl23", distKm: 4.5, bikeMin: 18, note: "走板南線 BL23 進站（勿走 BR24）" },
      { targetId: "tp_g19", distKm: 4.8, bikeMin: 20, note: "經成美橋接綠線／臺鐵兩鐵松山站" }
    ],
    tp_br24: [
      { targetId: "tp_bl23", distKm: 0.1, bikeMin: 2, note: "同站體改由板南線 BL23 閘門進出！" },
      { targetId: "tp_bl22", distKm: 1.3, bikeMin: 6, note: "可順轉臺鐵兩鐵南港站" }
    ],
    nt_y08: [
      { targetId: "nt_k09", distKm: 0.1, bikeMin: 2, note: "同區安坑輕軌（非尖峰 NT$50）" },
      { targetId: "tp_g03a", distKm: 1.2, bikeMin: 5, note: "往小碧潭站（近陽光運動公園）" },
      { targetId: "tp_g04", distKm: 1.6, bikeMin: 7, note: "綠線大坪林站（勿走環狀線月台）" }
    ],
    nt_y11: [
      { targetId: "tp_o02", distKm: 0.1, bikeMin: 2, note: "同站改走橘線 O02 詢問處／公務門" },
      { targetId: "tp_o01", distKm: 1.1, bikeMin: 5, note: "橘線終點南勢角站" }
    ],
    nt_y16: [
      { targetId: "tp_bl07", distKm: 0.3, bikeMin: 3, note: "改走北捷板南線 BL07 進出！" },
      { targetId: "tra_bq", distKm: 0.2, bikeMin: 2, note: "臺鐵兩鐵（留意耶誕城週末暫停）" }
    ],
    nt_y18: [
      { targetId: "tp_o18", distKm: 1.3, bikeMin: 6, note: "改搭中和新蘆線新莊站（近新月橋）" },
      { targetId: "tp_o15", distKm: 3.3, bikeMin: 14, note: "近新北大都會公園河濱" }
    ],
    nt_y20: [
      { targetId: "ty_a3", distKm: 0.2, bikeMin: 2, note: "改搭機捷 A3 普通車（2026 全線開放）" },
      { targetId: "tp_o15", distKm: 3.3, bikeMin: 14, note: "北捷橘線三重站（近河濱車道）" }
    ],
    tc_g17: [
      { targetId: "tra_nwr", distKm: 0.2, bikeMin: 2, note: "與高鐵共構，搭臺鐵兩鐵區間車" },
      { targetId: "tc_g16", distKm: 1.1, bikeMin: 5, note: "中捷綠線最近開放站（烏日）" }
    ],
    kh_r16: [
      { targetId: "tra_xzy", distKm: 0.2, bikeMin: 2, note: "臺鐵新左營兩鐵區間車" },
      { targetId: "kh_r15", distKm: 1.7, bikeMin: 8, note: "高捷紅線開放站（近蓮池潭）" },
      { targetId: "kh_r17", distKm: 2.2, bikeMin: 9, note: "往北 1 站開放（世運）" }
    ],
    kh_r11: [
      { targetId: "tra_kh", distKm: 0.2, bikeMin: 2, note: "改搭臺鐵高雄站兩鐵區間" },
      { targetId: "kh_r12", distKm: 1.4, bikeMin: 6, note: "高捷紅線向北最近開放站（後驛）" },
      { targetId: "kh_r09", distKm: 1.9, bikeMin: 8, note: "高捷紅線向南開放站（中央公園）" }
    ],
    kh_r13: [
      { targetId: "kh_r12", distKm: 1.5, bikeMin: 7, note: "高捷紅線向南最近開放站" },
      { targetId: "kh_r15", distKm: 2.2, bikeMin: 10, note: "高捷紅線向北開放站（近蓮池潭）" }
    ],
    kh_r14: [
      { targetId: "kh_r15", distKm: 1.5, bikeMin: 6, note: "高捷紅線向北最近開放站" },
      { targetId: "kh_r12", distKm: 2.1, bikeMin: 9, note: "高捷紅線向南開放站（後驛）" }
    ],
    kh_o05: [
      { targetId: "kh_r09", distKm: 0.8, bikeMin: 4, note: "高捷紅線最近開放站（中央公園）" },
      { targetId: "kh_o02", distKm: 2.0, bikeMin: 9, note: "高捷橘線往西（鹽埕埔／駁二）" },
      { targetId: "kh_r12", distKm: 2.2, bikeMin: 10, note: "高捷紅線往北（後驛）" }
    ],
    kh_r06: [
      { targetId: "kh_r07", distKm: 1.1, bikeMin: 5, note: "高捷紅線向北最近開放站（獅甲）" },
      { targetId: "kh_r05", distKm: 1.3, bikeMin: 6, note: "高捷紅線向南開放站（前鎮高中）" }
    ],
    kh_o01: [
      { targetId: "kh_o02", distKm: 1.2, bikeMin: 5, note: "高捷橘線最近開放站（接駁二／旗津）" }
    ],
    // Fallback for seasonal Banqiao TRA weekends
    tra_bq_seasonal: [
      { targetId: "tra_wh", distKm: 4.5, bikeMin: 20, note: "耶誕城週末改由萬華搭兩鐵" },
      { targetId: "tra_sl", distKm: 4.3, bikeMin: 19, note: "南下改由樹林搭兩鐵" },
      { targetId: "tp_bl07", distKm: 0.3, bikeMin: 3, note: "北捷板南線 BL07 照常開放攜車" }
    ],
    // Fallback for Kaohsiung LRT when riding standard/non-folding bikes
    kh_c12: [{ targetId: "kh_o02", distKm: 0.7, bikeMin: 4, note: "改搭高捷橘線鹽埕埔站（非動力整車開放）" }],
    kh_c14: [{ targetId: "kh_o02", distKm: 1.2, bikeMin: 5, note: "哈瑪星 O01 也禁運，請改鹽埕埔站 O02" }],
    kh_c21: [{ targetId: "kh_r12", distKm: 2.6, bikeMin: 12, note: "改搭高捷紅線後驛站（避開凹子底/巨蛋）" }]
  };

  // Structured MRT <-> TRA bike-friendly interchange hubs across Taiwan
  var MRT_TRA_INTERCHANGES = [
    // Northern Taiwan (Taipei Metro <-> TRA)
    {
      region: "north",
      mrtGroups: ["tp_r", "tp_bl", "tp_g", "tp_o"],
      mrtId: "tp_g19",
      traId: "tra_ss",
      name: "松山站",
      transferMinUnbagged: 15,
      transferMinBagged: 10,
      baggedOnly: false,
      note: "北捷綠線 G19 ↔ 臺鐵松山兩鐵大站（往汐止／福隆／宜蘭／花東最順）"
    },
    {
      region: "north",
      mrtGroups: ["tp_r", "tp_bl", "tp_g", "tp_o"],
      mrtId: "tp_bl22",
      traId: "tra_nk",
      name: "南港站",
      transferMinUnbagged: 15,
      transferMinBagged: 10,
      baggedOnly: false,
      note: "北捷藍線 BL22 ↔ 臺鐵南港兩鐵大站（三鐵共構無障礙電梯順）"
    },
    {
      region: "north",
      mrtGroups: ["tp_r", "tp_bl", "tp_g", "tp_o"],
      mrtId: "tp_bl07",
      traId: "tra_bq",
      name: "板橋站",
      transferMinUnbagged: 16,
      transferMinBagged: 11,
      baggedOnly: false,
      christmaslandRestricted: true,
      note: "北捷藍線 BL07 ↔ 臺鐵板橋兩鐵大站（往桃園／新竹／中南部順，耶誕城五六日暫停整車）"
    },
    {
      region: "north",
      mrtGroups: ["tp_r", "tp_bl", "tp_g", "tp_o"],
      mrtId: "tp_bl10",
      traId: "tra_wh",
      name: "龍山寺／萬華站",
      transferMinUnbagged: 18,
      transferMinBagged: 13,
      baggedOnly: false,
      note: "北捷藍線 BL10 牽行約 500m 至臺鐵萬華站（兩鐵開放，耶誕城期間替代板橋）"
    },
    {
      region: "north",
      mrtGroups: ["tp_r", "tp_bl", "tp_g", "tp_o"],
      mrtId: "tp_bl12",
      traId: "tra_tp",
      name: "臺北車站",
      transferMinUnbagged: 999,
      transferMinBagged: 12,
      baggedOnly: true,
      note: "僅限裝入攜車袋（≤ 150/220 cm）轉乘臺鐵各級列車"
    },
    // Central Taiwan (Taichung MRT <-> TRA)
    {
      region: "central",
      mrtGroups: ["tc_g"],
      mrtId: "tc_g03",
      traId: "tra_sz_tc",
      name: "松竹站",
      transferMinUnbagged: 14,
      transferMinBagged: 10,
      baggedOnly: false,
      note: "中捷綠線 G03 ↔ 臺鐵松竹站（北上豐原／后里最順）"
    },
    {
      region: "central",
      mrtGroups: ["tc_g"],
      mrtId: "tc_g15",
      traId: "tra_dq_tc",
      name: "大慶站",
      transferMinUnbagged: 14,
      transferMinBagged: 10,
      baggedOnly: false,
      note: "中捷綠線 G15 ↔ 臺鐵大慶站（往彰化／南部順）"
    },
    {
      region: "central",
      mrtGroups: ["tc_g"],
      mrtId: "tc_g17",
      traId: "tra_nwr",
      name: "高鐵臺中／新烏日站",
      transferMinUnbagged: 999,
      transferMinBagged: 11,
      baggedOnly: true,
      note: "中捷 G17 禁未裝袋整車，裝入攜車袋可轉臺鐵新烏日站"
    },
    // Southern Taiwan (Kaohsiung MRT <-> TRA)
    {
      region: "south",
      mrtGroups: ["kh_kr", "kh_ko"],
      mrtId: "kh_r23",
      traId: "tra_qt_kh",
      name: "橋頭火車站",
      transferMinUnbagged: 14,
      transferMinBagged: 10,
      baggedOnly: false,
      note: "高捷紅線 R23 ↔ 臺鐵橋頭站（可未裝袋整車轉乘）"
    },
    {
      region: "south",
      mrtGroups: ["kh_kr", "kh_ko"],
      mrtId: "kh_r16",
      traId: "tra_xzy",
      name: "左營／新左營站",
      transferMinUnbagged: 16,
      transferMinBagged: 11,
      baggedOnly: true,
      khFoldAllowed: true,
      note: "高捷 R16 2026 新制禁未收折整車；裝袋或非電動折疊車收折後可轉臺鐵新左營"
    },
    {
      region: "south",
      mrtGroups: ["kh_kr", "kh_ko"],
      mrtId: "kh_r11",
      traId: "tra_kh",
      name: "高雄車站",
      transferMinUnbagged: 15,
      transferMinBagged: 10,
      baggedOnly: true,
      khFoldAllowed: true,
      note: "高捷 R11 2026 新制禁未收折整車；裝袋或非電動折疊車收折後可轉臺鐵高雄"
    }
  ];

  // Lookup helper for station by ID
  function findStationById(id) {
    for (var i = 0; i < STATION_GROUPS.length; i++) {
      var g = STATION_GROUPS[i];
      for (var j = 0; j < g.stations.length; j++) {
        if (g.stations[j].id === id) {
          return { group: g, station: g.stations[j] };
        }
      }
    }
    return null;
  }

  global.BIKE_TRANSIT_DATA = {
    TAIWAN_HOLIDAYS: TAIWAN_HOLIDAYS,
    BIKE_TYPES: BIKE_TYPES,
    LINE_COLORS: LINE_COLORS,
    OPERATORS: OPERATORS,
    RESTRICTED_STATION_ALERTS: RESTRICTED_STATION_ALERTS,
    ROUTE_HUBS: ROUTE_HUBS,
    SAMPLES: SAMPLES,
    COMPARISON_ROWS: COMPARISON_ROWS,
    STATION_GROUPS: STATION_GROUPS,
    STATION_NEAREST_ALTS: STATION_NEAREST_ALTS,
    BIKE_LINE_TRANSFERS: BIKE_LINE_TRANSFERS,
    MRT_TRA_INTERCHANGES: MRT_TRA_INTERCHANGES,
    findStationById: findStationById
  };
})(window);
