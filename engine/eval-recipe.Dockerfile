FROM node:22-bookworm@sha256:9e8b1147e80ab337b0f2f41bfac690fea276ca07260da6131096cee403152d63
ENV CI=true
USER node
WORKDIR /home/node
RUN npm install --no-audit --no-fund codemod@2.2.1 && mkdir trial && cd trial && git init -q && echo 'app.del("/example", fn)' > example.js && echo '{"dependencies":{"express":"4.22.3"}}' > package.json && git add . && git -c user.name=test -c user.email=local@example.invalid commit -qm seed && ../node_modules/.bin/codemod --disable-analytics run @expressjs/v5-migration-recipe@1.1.0
