export default {outputFileTracingRoot:process.cwd(),serverExternalPackages:['express4','express5','jsonwebtoken','@vercel/sandbox'],poweredByHeader:false,
 async headers(){return [{source:'/:path*',headers:[{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'no-referrer'},{key:'X-Content-Type-Options',value:'nosniff'}]}]}}
