#!/bin/sh
# docs/ を gh-pages ブランチに出して公開する（GitHub Pages は gh-pages ブランチのルートを配信）
set -e
cd "$(dirname "$0")/.."
node tests/maps.test.js
git push origin main
git subtree split --prefix docs -b gh-pages-tmp >/dev/null
git push -f origin gh-pages-tmp:gh-pages   # gh-pages は docs/ から毎回作り直す公開専用ブランチ
git branch -D gh-pages-tmp >/dev/null
echo "公開: https://mr-k7q2.github.io/magik/ （反映まで1〜2分）"
