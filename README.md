# 柏の葉タイムマシン（Kashiwanoha-timeplus-viewer）

柏の葉スマートシティの1961年から2024年までの移り変わりを、空中写真で見比べるWebアプリ。画面下の年表を動かすと写真が切り替わり、2007年以降と、街の模型から再現した将来イメージ「203X年」は建物を3Dで見られる。視察の説明用で、スマホとタブレットが対象。

<img src="docs/img/app-3d.png" width="260" alt="2019年の3D表示"> <img src="docs/img/app-1961.png" width="260" alt="1961年の空中写真">

公開先: https://kashiwanoha-timeplus-viewer.spiral-up.workers.dev

仕様書: [docs/spec.html](docs/spec.html)

## 開発

```sh
npm install
npm run dev      # 同じWi-Fiのスマホからも、表示された Network のURLで開ける
npm run build    # 型チェックとビルド
npm run deploy   # Cloudflare に公開（初回は npx wrangler login が必要）
npm run data     # PLATEAU から建物データを作り直す（通常は不要）
```

年表の出来事、写真の時期、場所の名札は `src/data.ts` にまとまっている。建物が建った年の補正と新しい建物は `scripts/building-rules.mjs` で直し、`npm run data` で反映する。

## 出典

- [国土地理院 地理院タイル](https://maps.gsi.go.jp/development/ichiran.html)（空中写真、国土画像情報、年度別空中写真）を加工して作成。写真はアプリから直接読み込む。
- 国土地理院撮影の空中写真（2024年撮影）を加工して `public/tiles/2024/` を作成。[閲覧サービス](https://service.gsi.go.jp/map-photos/)からダウンロードした2枚（CKT20242-C9-33・34）を、2019年度の写真に合わせて変換したもの。
- [国土交通省 PLATEAU 柏市 3D都市モデル（2020年度）](https://www.geospatial.jp/ckan/dataset/plateau-12217-kashiwa-shi-2020)と[国土地理院最適化ベクトルタイル](https://github.com/gsi-cyberjapan/optimal_bvmap)を加工して `public/data/buildings.json` を作成。
