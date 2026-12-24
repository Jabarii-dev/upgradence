# Upgradence demo shop

Synthetic REST API for [Upgradence](https://github.com/Jabarii-dev/upgradence). The main branch pins Express 4.22.3. Compare the draft migration with the original tests and seeded inventory. The smoke script prints a fixed Express 4 label on both branches. Check the installed version with npm ls express.

## Run the baseline
From this folder in PowerShell with Node 22 and npm (verified with 22.23.2 and 12.0.2 on Windows)

```powershell
Set-Location fixtures/shop
npm.cmd ci
npm.cmd run build
npm.cmd test
node smoke.mjs
npm.cmd start -- --demo-token
```

The last command prints Alice's synthetic JWT and serves http://127.0.0.1:3001 until Ctrl+C. Omit the flag to suppress token output. The signing key is deliberately public. Use synthetic data on loopback only. Each start uses fresh in-memory SQLite unless SHOP_DB names a dedicated fixture file. PORT overrides 3001. Each Vitest case uses a fresh database.

In another PowerShell window

```powershell
$base = 'http://127.0.0.1:3001'
$headers = @{ Authorization = 'Bearer ' + (Read-Host 'Paste the demo JWT') }
Invoke-RestMethod "$base/products"
$order = Invoke-RestMethod "$base/orders" -Method Post -Headers $headers -ContentType 'application/json' -Body '{"item":{"productId":2,"qty":3}}'
Invoke-RestMethod "$base/orders/$($order.id)" -Headers $headers
Invoke-RestMethod "$base/orders/$($order.id)" -Headers $headers -Method Delete
Invoke-RestMethod "$base/products"
```

Alice's seeded order accounts for two notebooks. Eight remain, plus four pens. Buying three pens costs 375 cents and leaves one. Cancellation restores four. Missing credentials return 401, hidden orders 404, invalid items 400 and unavailable stock or repeated cancellation 409.

## Baseline notes
Express 4.22.3 intentionally exercises deprecated app.del, res.json(object,status) and implicit nested form parsing. Two scoped TypeScript directives cover APIs missing from current v4 typings. Remove them when migrating those calls. The compiled smoke check observed empty and text requests returning 400 and a nested form returning 201 with notebook stock falling from eight to six. This local check is part of the fixture and has no independent trust boundary.

Dependencies include Express, better-sqlite3, jsonwebtoken, TypeScript, DefinitelyTyped declarations and Vitest. See package-lock.json for resolved versions. npm allows the SQLite native install script. A matching prebuilt binary or local native build toolchain is needed.
