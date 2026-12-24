import { z } from 'zod';
import { changes } from './rules.mjs';
const path = z.string().regex(/^[\w-]+([./][\w-]+)*$/);
const identifier = z.string().regex(/^[A-Za-z_]\w*$/);
export const profile = z.object({
    root: z.union([path, z.literal('.')]), source: path, entry: path, database: identifier.refine(v => /_(FILE|DB|PATH)$/.test(v)),
    tables: z.array(identifier).min(1).max(20), testJwt: z.string().optional(),
    cases: z.array(z.object({ name: z.string().min(1), expected: z.number().int().min(100).max(599),
        request: z.object({ method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']), path: z.string().regex(/^\/[\w/?.=&%-]*$/),
            type: z.string().nullable().optional(), user: z.string().optional(), body: z.string().optional() }).strict() }).strict()).min(1).max(20)
}).strict();
export function inspect(p, files) {
    const get = (name) => { const data = files.get(name); if (!data)
        throw Error('Missing ' + name); return data; };
    const pkg = JSON.parse(get('package.json')), lock = JSON.parse(get('package-lock.json'));
    if (pkg.workspaces || pkg.packageManager && !pkg.packageManager.startsWith('npm@') ||
        [...files.keys()].some(f => /^(yarn.lock|pnpm-lock.yaml|bun.lockb?)$/.test(f)))
        throw Error('Only single-package npm projects are supported');
    if (!/^4\.\d+\.\d+$/.test(pkg.dependencies?.express) || lock.packages?.['node_modules/express']?.version !== pkg.dependencies.express)
        throw Error('Pin Express 4 and sync package-lock.json');
    if (![2, 3].includes(lock.lockfileVersion) || Object.values(lock.packages).some((v) => v.link || v.resolved && (!v.resolved.startsWith('https://registry.npmjs.org/') || !v.integrity)))
        throw Error('Unsupported npm lockfile or registry');
    if (!pkg.scripts?.build || !pkg.scripts.test || pkg.scripts.start !== 'node ' + p.entry || /no test specified|exit 0/.test(pkg.scripts.test) ||
        ![...files.keys()].some(f => /(^test\/|\.(test|spec)\.)/.test(f)))
        throw Error('Require build, test files, test and node entry scripts');
    if (new Set(p.cases.map(c => c.name)).size !== p.cases.length)
        throw Error('Duplicate case names');
    if (!/\.(c?js|ts)$/.test(p.source) || /(^test\/|\.(test|spec)\.)/.test(p.source))
        throw Error('Unsafe source path');
    const edits = changes(get(p.source));
    if (!edits.length)
        throw Error('No supported Express migration sites in ' + p.source);
    return { version: pkg.dependencies.express, edits, source: p.source, cases: p.cases.length };
}
