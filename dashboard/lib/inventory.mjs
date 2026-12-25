// Read paths and modes only. No file bodies, shell commands, model or package installation.
const stacks=[
  ['JavaScript / TypeScript',/^(package\.json|.*\.[cm]?[jt]sx?)$/i],
  ['Python',/^(pyproject\.toml|requirements.*\.txt|Pipfile|.*\.py)$/i],
  ['Go',/^(go\.mod|.*\.go)$/],['Rust',/^(Cargo\.toml|.*\.rs)$/],
  ['Java / Kotlin',/^(pom\.xml|build\.gradle(\.kts)?|.*\.(java|kt))$/],
  ['.NET',/\.(csproj|fsproj|sln|cs)$/],['Ruby',/^(Gemfile|.*\.rb)$/],
  ['PHP',/^(composer\.json|.*\.php)$/],['Dart',/^(pubspec\.yaml|.*\.dart)$/],
  ['Swift',/\.swift$/],['C / C++',/\.(c|cc|cpp|hpp|h)$/],['Web assets',/\.(html|css)$/i]
]
export function inventory({tree,truncated}){
  const paths=new Set(tree.filter(f=>f.type==='blob'&&['100644','100755'].includes(f.mode)&&!/(^|\/)(node_modules|vendor|dist|\.next|\.git)\//.test(f.path)).map(f=>f.path))
  const names=[...paths].map(p=>p.split('/').at(-1))
  const detected=stacks.filter(([,re])=>names.some(n=>re.test(n))).map(([label])=>label)
  const manifests=[...paths].filter(p=>/(^|\/)package\.json$/.test(p))
  const locked=manifests.filter(p=>paths.has(p.slice(0,-12)+'package-lock.json'))
  const roots=locked.filter(p=>/^(?:[\w-]+\/){0,5}package\.json$/.test(p)).map(p=>p.slice(0,-13)||'.')
  const checks=[
    ['Tree complete',!truncated],['Node manifest',!!manifests.length],
    ['Adjacent npm lockfile',!!locked.length],['Supported package location',!!roots.length],
    ['Test file hints',names.some(n=>/(\btest|\.spec)\./i.test(n))||[...paths].some(p=>/(^|\/)(__tests__|test|tests)\//.test(p))],
    ['CI configuration',[...paths].some(p=>/^\.github\/workflows\/.*\.ya?ml$|^\.gitlab-ci\.yml$|^\.circleci\/config\.yml$/.test(p))]
  ]
  const message=truncated?'GitHub returned a partial tree. Migration is blocked.':
    !manifests.length?'No Node package manifest detected. Express migration requires a Node backend.':
    !locked.length?'No package-lock.json beside a Node manifest. Only npm lockfiles are supported.':
    !roots.length?'No supported package location within five folders.':
    tree.length>4000||roots.length>12?'Repository exceeds automatic discovery limits. Review a specific backend profile.':
    'Use Discover repository to check Express, commands, routes and SQLite before running.'
  return {detected,checks,roots:roots.slice(0,12),count:roots.length,message}
}
