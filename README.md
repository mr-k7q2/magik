# magik!!!

魔法使いの見下ろし型アリーナゲーム（タンク！の仕組み）。素材は ChatGPT（GPT Image）で作った粘土フィギュア風の画像を切り出したもの。

## 遊び方
- スマホ: ドラッグで移動、タップした方へ魔法弾、右下ボタンで爆弾
- PC: WASD で移動、クリックで魔法弾、E で爆弾、Esc で一時停止

## 中身
- `docs/` … 公開するゲーム本体（index.html / style.css / game.js / assets）。GitHub Pages はこのフォルダを公開する
- `tools/` … 素材画像からスプライトを切り出したスクリプト（OpenCV）
- `tests/` … ステージの形のチェックと、ブラウザでの動作テスト

## テスト（手元で）
```
node tests/maps.test.js                 # 12ステージの形・つながり・敵8種
cd docs && python3 -m http.server 8765  # 別の端末で
python3 tests/play.test.py              # Playwright: 全ステージを動かす・タップ/ドラッグ/爆弾・横スクロールなし
```

## 公開
- GitHub Pages: Settings → Pages → Branch `main` / フォルダ `/docs`。Actions は使わない
- GitHub が使えなくなったとき: `docs/` フォルダをそのまま静的サイトとして置けば動く（例: Cloudflare Pages の直接アップロードに `docs/` を渡す）。ビルドは不要
