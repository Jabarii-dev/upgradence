set -eu
mkdir /tmp/shop
cd /tmp/shop
cp -R /original/. .
git init -q
git add .
git -c user.name=Benchmark -c user.email=local@example.invalid commit -qm baseline
npx --yes codemod@2.2.1 --version
npx --yes codemod@2.2.1 --disable-analytics run @expressjs/v5-migration-recipe
git status --short
git diff -- .
git diff --exit-code -- test tsconfig.json smoke.mjs src/db.ts src/server.ts package-lock.json
echo UPGRADENCE_FILES
node -e 'const fs=require("fs"); console.log(JSON.stringify(Object.fromEntries(["app","db","server"].map(f=>[f,fs.readFileSync("src/"+f+".ts","utf8")]))))'
