// 年表・写真・場所のデータ。内容の追加や修正はこのファイルだけで済む。

export type Era = { id: string; from: number; to: number; label: string; ext: "jpg" | "png" | "webp"; /** 自前の画像を使うときの場所 */ url?: string; min: number; max: number; gaps?: boolean; credit: string };

/** 写真の時期（古い順）。gaps は欠け（黒い部分）がある写真 */
export const ERAS: Era[] = [
  { id: "ort_old10", from: 1961, to: 1969, label: "1961〜69年", ext: "png", min: 10, max: 17, credit: "空中写真" },
  { id: "gazo1", from: 1974, to: 1978, label: "1974〜78年", ext: "jpg", min: 10, max: 17, gaps: true, credit: "国土画像情報" },
  { id: "gazo2", from: 1979, to: 1983, label: "1979〜83年", ext: "jpg", min: 10, max: 17, gaps: true, credit: "国土画像情報" },
  { id: "gazo3", from: 1984, to: 1986, label: "1984〜86年", ext: "jpg", min: 10, max: 17, credit: "国土画像情報" },
  { id: "gazo4", from: 1987, to: 1990, label: "1987〜90年", ext: "jpg", min: 10, max: 17, gaps: true, credit: "国土画像情報" },
  // 撮影日の記録はない。ららぽーと（2006年11月開業）の屋上ができ、一番街が基礎工事中なので2006年頃と推定
  { id: "airphoto", from: 2006, to: 2006, label: "2006年頃", ext: "png", min: 14, max: 18, credit: "簡易空中写真" },
  { id: "nendophoto2008", from: 2008, to: 2008, label: "2008年度", ext: "png", min: 14, max: 18, credit: "年度別空中写真" },
  { id: "nendophoto2012", from: 2012, to: 2012, label: "2012年度", ext: "png", min: 14, max: 18, gaps: true, credit: "年度別空中写真" },
  { id: "nendophoto2019", from: 2019, to: 2019, label: "2019年度", ext: "png", min: 14, max: 18, credit: "年度別空中写真" },
  // 閲覧サービスの1枚写真2枚（CKT20242-C9-33・34）を2019年度の写真に合わせて加工したもの
  { id: "photo2024", from: 2024, to: 2024, label: "2024年4月", ext: "webp", url: "/tiles/2024/{z}/{x}/{y}.webp", min: 13, max: 17, credit: "2024年撮影の空中写真" },
];

/** 将来イメージ。年表の上では最後の写真の少し先に置き、画面では「203X年」と表示する */
export const FUTURE = 2034;
export const FUTURE_TEXT = { event: "将来イメージ：柏の葉イノベーションキャンパス", photo: "模型から再現（未定の計画を含む）" };
export const MODEL_PHOTOS = [
  { src: "/future/model-1.webp", text: "国道16号側から見た全景" },
  { src: "/future/model-2.webp", text: "北側から見たイノベーションキャンパス" },
  { src: "/future/model-3.webp", text: "二番街とイノベーションキャンパス" },
  { src: "/future/model-4.webp", text: "駅の東側から見た街" },
];

/** この年から先は3Dで見られる（建物が建った年は、写真の比較から推定） */
export const FIRST_3D = 2007;
/** 建物の出し分けが変わる年（scripts/building-rules.mjs と building-years.json の年） */
export const BUILDING_YEARS = [2007, 2008, 2012, 2014, 2016, 2017, 2018, 2019, 2021, 2023, 2024];

export const FIRST = ERAS[0].from;
export const LAST = ERAS[ERAS.length - 1].from;

const KASHIWA_AIRFIELD = "https://www.city.kashiwa.lg.jp/bunka/about_kashiwa/culture/senseki/hikojo.html";
const KASHIWA_BASE = "https://www.city.kashiwa.lg.jp/bunka/about_kashiwa/culture/rekishi/rekishihakken/dai2kai.html";
const MITSUI = "https://www.mitsuifudosan.co.jp/business/development/kashiwanoha/history.html";
const NIBANGAI = "https://www.kashiwa-nibangai.com/archive/history-timeline";

export type Happening = { year: number; date: string; text: string; source: string; by: string };

export const EVENTS: Happening[] = [
  { year: 1938, date: "1938年", text: "陸軍の柏飛行場が完成", source: KASHIWA_AIRFIELD, by: "柏市" },
  { year: 1945, date: "1945年", text: "終戦。飛行場の跡地は開拓地に", source: KASHIWA_BASE, by: "柏市" },
  { year: 1955, date: "1955年", text: "米軍の柏通信所が開設", source: KASHIWA_BASE, by: "柏市" },
  { year: 1961, date: "1961年", text: "柏ゴルフ倶楽部が開場。いまの駅前はゴルフ場だった", source: MITSUI, by: "三井不動産" },
  { year: 1979, date: "1979年8月", text: "柏通信所188ヘクタールが全面返還", source: KASHIWA_BASE, by: "柏市" },
  { year: 1984, date: "1984年", text: "通信所跡地の土地区画整理が始まる（1990年に完成）", source: KASHIWA_BASE, by: "柏市" },
  { year: 1992, date: "1992年7月", text: "国立がんセンター東病院が開院", source: NIBANGAI, by: "柏二番街 年表" },
  { year: 2000, date: "2000年", text: "東京大学物性研究所が柏キャンパスへ移転", source: NIBANGAI, by: "柏二番街 年表" },
  { year: 2001, date: "2001年", text: "柏ゴルフ倶楽部が40年の歴史に幕", source: MITSUI, by: "三井不動産" },
  { year: 2005, date: "2005年8月", text: "つくばエクスプレス開業。柏の葉キャンパス駅が誕生", source: MITSUI, by: "三井不動産" },
  { year: 2006, date: "2006年11月", text: "ららぽーと柏の葉とUDCKがオープン", source: NIBANGAI, by: "柏二番街 年表" },
  { year: 2008, date: "2008年", text: "柏の葉国際キャンパスタウン構想を発表", source: MITSUI, by: "三井不動産" },
  { year: 2009, date: "2009年", text: "パークシティ柏の葉キャンパス一番街が竣工", source: MITSUI, by: "三井不動産" },
  { year: 2011, date: "2011年", text: "環境未来都市と総合特区に選ばれる", source: MITSUI, by: "三井不動産" },
  { year: 2012, date: "2012年", text: "パークシティ柏の葉キャンパス二番街が竣工", source: MITSUI, by: "三井不動産" },
  { year: 2014, date: "2014年7月", text: "駅前にゲートスクエアがグランドオープン", source: "https://digitalpr.jp/r/7880", by: "報道発表" },
  { year: 2016, date: "2016年", text: "調整池がアクアテラスとして開放される", source: MITSUI, by: "三井不動産" },
  { year: 2017, date: "2017年3月", text: "柏の葉T-SITEがオープン", source: NIBANGAI, by: "柏二番街 年表" },
  { year: 2018, date: "2018年", text: "ザ・ゲートタワー（ウエスト）が竣工", source: MITSUI, by: "三井不動産" },
  { year: 2022, date: "2022年7月", text: "東病院の敷地に三井ガーデンホテルが開業", source: "https://digitalpr.jp/r/57339", by: "報道発表" },
];

export type Place = { name: string; at: [number, number]; from: number; to?: number; rank: number };

/** 地図に出す名札。rank が小さいほど優先して表示 */
export const PLACES: Place[] = [
  { name: "柏ゴルフ倶楽部", at: [139.95093, 35.89606], from: 1961, to: 2000, rank: 1 },
  { name: "米軍 柏通信所", at: [139.93891, 35.89814], from: 1961, to: 1978, rank: 2 },
  { name: "通信所の跡地", at: [139.93891, 35.89814], from: 1979, to: 1990, rank: 2 },
  { name: "柏の葉キャンパス駅", at: [139.95247, 35.89327], from: 2005, rank: 1 },
  { name: "ららぽーと柏の葉", at: [139.95114, 35.89353], from: 2006, rank: 3 },
  { name: "一番街", at: [139.9534, 35.89258], from: 2009, rank: 5 },
  { name: "二番街", at: [139.95082, 35.8964], from: 2012, rank: 5 },
  { name: "ゲートスクエア", at: [139.95146, 35.89493], from: 2014, rank: 2 },
  { name: "アクアテラス", at: [139.95318, 35.89779], from: 2016, rank: 3 },
  { name: "柏の葉T-SITE", at: [139.95335, 35.89898], from: 2017, rank: 4 },
  { name: "イノベーションキャンパス", at: [139.95103, 35.89975], from: 2025, rank: 1 },
  { name: "東病院", at: [139.9416, 35.90127], from: 1992, rank: 4 },
  { name: "東大 柏キャンパス", at: [139.93784, 35.90231], from: 2000, rank: 4 },
  { name: "柏の葉公園", at: [139.93934, 35.89536], from: 2008, rank: 3 },
];
