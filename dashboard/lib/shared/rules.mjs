// Single-line rewrites. Unrecognized statements never become editable.
export function changes(source) {
    const lines = source.split(/\r?\n/);
    const edits = [];
    for (const [i, raw] of lines.entries()) {
        const s = raw.trim();
        let replacement = s;
        if (/^\w+\.del\(/.test(s))
            replacement = s.replace('.del(', '.delete(');
        if (/^\w+\.use\(express\.urlencoded\(\)\);?(\s*\/\/.*)?$/.test(s))
            replacement = s.split('//')[0].trim().replace('urlencoded()', 'urlencoded({ extended: true })');
        if (/^const\s+\{\s*\w+\s*\}\s*=\s*\w+\.body;?$/.test(s))
            replacement = s.replace(/\.body/, '.body ?? {}');
        const json = s.match(/^(return\s+)?(\w+)\.json\((\w+),\s*(\d{3})\)(;?)$/);
        if (json)
            replacement = (json[1] ?? '') + json[2] + '.status(' + json[4] + ').json(' + json[3] + ')' + json[5];
        if (s === replacement)
            continue;
        if (i && /^\s*\/\/ @ts-expect-error Express 4 runtime/.test(lines[i - 1]))
            edits.push({ line: i, replacement: '' });
        edits.push({ line: i + 1, replacement });
    }
    return edits;
}
