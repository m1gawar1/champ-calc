#!/bin/sh
# ダメージ計算エンジン（smogon/damage-calc, MIT）を1ファイルにまとめ直す。
# npm 版は更新が遅く現行レギュレーションが入っていないため、main ブランチから作る。
#   git clone --depth 1 https://github.com/smogon/damage-calc <dir>
#   sh vendor/smogon-calc/build.sh <dir>
set -e
out=$(cd "$(dirname "$0")" && pwd)
cd "$1/calc"
cat > src/champ-entry.ts <<'TS'
export {calculate} from './calc';
export {Pokemon} from './pokemon';
export {Move} from './move';
export {Field} from './field';
export {Generations} from './data/index';
TS
npx --yes esbuild@0.25 src/champ-entry.ts --bundle --format=esm --target=es2020 \
  --charset=utf8 --minify-whitespace --outfile="$out/index.js"
rm src/champ-entry.ts
cp ../LICENSE "$out/LICENSE"
git log -1 --format='smogon/damage-calc %H %cs' > "$out/VERSION"
