"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.token = void 0;
exports.createApp = createApp;
const express4_1 = __importDefault(require("express4"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
// Intentionally public synthetic credential. Never use for real accounts.
const key = 'upgradence-local-fixture-only';
const token = (sub) => jsonwebtoken_1.default.sign({ sub }, key, { algorithm: 'HS256', noTimestamp: true });
exports.token = token;
function positive(value) {
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value))
        value = Number(value);
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}
function createApp(db) {
    const app = (0, express4_1.default)();
    app.disable('x-powered-by');
    app.use(express4_1.default.json());
    app.use(express4_1.default.urlencoded()); // Preserve Express 4's nested form default.
    app.get('/products', (_, res) => {
        res.json(db.prepare('SELECT * FROM products ORDER BY id').all());
    });
    app.use('/orders', (req, res, next) => {
        try {
            const bearer = /^Bearer (\S+)$/.exec(req.get('authorization') ?? '');
            const claims = jsonwebtoken_1.default.verify(bearer?.[1] ?? '', key, { algorithms: ['HS256'] });
            if (typeof claims !== 'string' && ['alice', 'bob'].includes(claims.sub ?? '')) {
                res.locals.owner = claims.sub;
                return next();
            }
        }
        catch {
            // Invalid tokens and missing credentials have the same public response.
        }
        res.status(401).json({ error: 'unauthorized' });
    });
    const lookup = db.prepare('SELECT * FROM orders WHERE id = ? AND owner = ?');
    const place = db.transaction((owner, product, qty) => {
        const update = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');
        if (!update.run(qty, product, qty).changes)
            return null;
        const result = db.prepare(`
      INSERT INTO orders (owner,product_id,qty,total_cents,status)
      SELECT ?,id,?,price_cents * ?,'placed' FROM products WHERE id = ?
    `).run(owner, qty, qty, product);
        return lookup.get(result.lastInsertRowid, owner);
    });
    app.post('/orders', (req, res) => {
        const { item } = req.body;
        const product = positive(item?.productId);
        const qty = positive(item?.qty);
        if (!product || !qty)
            return res.status(400).json({ error: 'invalid item' });
        const order = place(res.locals.owner, product, qty);
        if (!order)
            return res.status(409).json({ error: 'unavailable' });
        // @ts-expect-error Express 4 runtime supports the deprecated status argument.
        return res.json(order, 201);
    });
    app.get('/orders/:id', (req, res) => {
        const order = lookup.get(positive(req.params.id), res.locals.owner);
        if (!order)
            return res.status(404).json({ error: 'not found' });
        return res.json(order);
    });
    const cancel = db.transaction((id, owner) => {
        const order = lookup.get(id, owner);
        if (!order)
            return 404;
        if (order.status !== 'placed')
            return 409;
        db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(id);
        db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(order.qty, order.product_id);
        return 204;
    });
    // @ts-expect-error Express 4 runtime still exposes the deprecated alias.
    app.del('/orders/:id', (req, res) => {
        const status = cancel.immediate(positive(req.params.id), res.locals.owner);
        if (status === 204)
            return res.status(status).end();
        return res.status(status).json({ error: status === 404 ? 'not found' : 'already cancelled' });
    });
    return app;
}
