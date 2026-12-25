import semver from 'semver';
import { z } from 'zod';
import { changes } from './rules.mjs';
const path = z.string().regex(/^[\w-]+([./][\w-]+)*$/);
const identifier = z.string().regex(/^[A-Za-z_]\w*$/);
export const profile = z.object({
    root: z.union([path, z.literal('.')]), source: path, entry: path, database: identifier.refine(v => /_(FILE|DB|PATH)$/.test(v) && !/^(NODE_|LD_|NPM_|SSL_)/i.test(v)),
    tables: z.array(identifier).min(1).max(20), testJwt: z.string().optional(),
    cases: z.array(z.object({ name: z.string().min(1), expected: z.number().int().min(100).max(599),
        request: z.object({ method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']), path: z.string().regex(/^\/[\w/?.=&%-]*$/),
            type: z.string().nullable().optional(), user: z.string().optional(), body: z.string().optional() }).strict() }).strict()).min(1).max(20)
}).strict();
export function stagePath(name, mode, size) {
    const parts = name.split('/');
    if (mode !== '100644' || !Number.isSafeInteger(size) || size < 0 || size > 500000 || !/^[\w./-]+$/.test(name) ||
        parts.some(v => !v || v === '.' || v.endsWith('.') || /^(?:\.npmrc|\.git|\.ssh|node_modules|dist|coverage|\.next|\.upg-launch\.cjs)(?:\.|$)/i.test(v)) ||
        /\.(pem|key|sqlite3?|db|pfx|p12|node|exe|dll)$/i.test(name))
        throw Error('Blocked path, size or mode: ' + JSON.stringify(name));
    if (parts.some(v => /^\.env/i.test(v))) {
        if (parts.slice(0, -1).every(v => !/^\.env/i.test(v)) && parts.at(-1) === '.env.example')
            return false;
        throw Error('Blocked environment file: ' + name);
    }
    return true;
}
export function checkRegistry(lock) {
    if (![2, 3].includes(lock.lockfileVersion) || !lock.packages || Object.keys(lock.packages).length > 800)
        throw Error('Unsupported npm lockfile');
    for (const [name, v] of Object.entries(lock.packages)) {
        if (!name)
            continue;
        const leaf = name.split('node_modules/').at(-1);
        if (!/^node_modules\/(?:@[\w.-]+\/)?[\w.-]+(?:\/node_modules\/(?:@[\w.-]+\/)?[\w.-]+)*$/.test(name) || name.split('/').some(x => !x || x === '.' || x === '..') ||
            v.link || !semver.valid(v.version) || v.resolved !== 'https://registry.npmjs.org/' + leaf + '/-/' + leaf.split('/').at(-1) + '-' + v.version + '.tgz' || !/^sha(?:512|384|256|1)-[A-Za-z0-9+/]+=*$/.test(v.integrity))
            throw Error('Expected an integrity-locked npm registry package at ' + name);
        if (leaf === 'better-sqlite3') {
            const hashes = {
                '12.6.2': 'sha512-8VYKM3MjCa9WcaSAI3hzwhmyHVlH8tiGFwf0RlTsZPWJ1I5MkzjiudCo4KC4DxOaL/53A5B1sI/IbldNFDbsKA==',
                '12.11.1': 'sha512-dq9AtApgg5PGFtBzPFSBl3HZQjHok5gaQCM6zh2Yk0aSmDCs1CbnVI8/HgASQkNKsWFpseIO9beg5xxpYhbIfA=='
            };
            if (name !== 'node_modules/better-sqlite3' || hashes[v.version] !== v.integrity)
                throw Error('Unsupported SQLite binary version or integrity.');
        }
    }
}
export function checkUpgrade(before, after) {
    checkRegistry(after);
    const original = before.packages, updated = after.packages;
    if (updated['node_modules/express']?.version !== '5.3.0')
        throw Error('Unexpected Express target');
    for (const group of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        for (const name of Object.keys(original[''][group] ?? {})) {
            if (name === 'express' || name === '@types/express')
                continue;
            const path = 'node_modules/' + name;
            if (original[path]?.version !== updated[path]?.version || original[path]?.integrity !== updated[path]?.integrity)
                throw Error('Unrelated direct dependency drift: ' + name);
        }
    }
    for (const [path, item] of Object.entries(original)) {
        if (path && updated[path]?.version === item.version && updated[path].integrity !== item.integrity)
            throw Error('Integrity changed for ' + path);
    }
}
export function inspect(p, files) {
    const get = (name) => { const data = files.get(name); if (!data)
        throw Error('Missing ' + name); return data; };
    const pkg = JSON.parse(get('package.json')), lock = JSON.parse(get('package-lock.json'));
    if (pkg.workspaces || pkg.packageManager && !pkg.packageManager.startsWith('npm@') ||
        [...files.keys()].some(f => /^(yarn.lock|pnpm-lock.yaml|bun.lockb?)$/.test(f)))
        throw Error('Only single-package npm projects are supported');
    const range = pkg.dependencies?.express, version = lock.packages?.['node_modules/express']?.version;
    if (typeof range !== 'string' || !range.trim() || !/^4\.\d+\.\d+$/.test(version) || !semver.valid(version) || !semver.satisfies(version, range) || lock.packages['']?.dependencies?.express !== range)
        throw Error('Require a matching npm range and locked Express 4 version in package-lock.json');
    checkRegistry(lock);
    if (!/^[\w]/.test(p.entry) || !pkg.scripts || typeof pkg.scripts.test !== 'string' || !pkg.scripts.test.trim() || Object.hasOwn(pkg.scripts, 'build') && (typeof pkg.scripts.build !== 'string' || !pkg.scripts.build.trim()))
        throw Error('Require a Node entry, nonempty test command and a valid build command when present');
    const syntax = !Object.hasOwn(pkg.scripts ?? {}, 'build');
    if (syntax ? (!/^[\w][\w./-]*\.[cm]?js$/.test(p.entry) || !files.has(p.entry)) : !pkg.scripts.build)
        throw Error('Provide a build script or an existing JavaScript start file');
    if (!pkg.scripts || !pkg.scripts.test || pkg.scripts.start !== 'node ' + p.entry || /no test specified|exit 0/.test(pkg.scripts.test) ||
        ![...files.keys()].some(f => /(^test\/|\.(test|spec)\.)/.test(f)))
        throw Error('Require test files, test and node entry scripts');
    if (new Set(p.cases.map(c => c.name)).size !== p.cases.length)
        throw Error('Duplicate case names');
    if (!/\.(c?js|ts)$/.test(p.source) || p.source.startsWith('.github/') || /(^test\/|\.(test|spec)\.)/.test(p.source))
        throw Error('Unsafe source path');
    const edits = changes(get(p.source));
    return { version, check: syntax ? 'node --check ' + p.entry : 'npm run build', edits, source: p.source, cases: p.cases.length };
}
