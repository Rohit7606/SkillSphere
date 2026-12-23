// Render production page modules against the in-memory fixture in a test process.
// Client components mount in Chromium. No network listener or Next.js authentication override.
const { build } = require('esbuild');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const fs = require('node:fs');
const path = require('node:path');
const { fixture } = require('./fixture.cjs');
const root = path.resolve('apps/web');
const pages = {
  home: '',
  search: 'search/',
  gigs: 'gigs/',
  details: 'gigs/[id]/',
  profile: 'freelancers/[id]/',
  proposals: 'proposals/',
  reviews: 'reviews/',
};
async function render() {
  const f = await fixture();
  const client = new Set();
  const dash = './app/(dashboard)/dashboard/';
  const { outputFiles } = await build({
    stdin: {
      contents:
        'export {default as layout} from "./app/(dashboard)/layout";' +
        Object.entries(pages)
          .map(([k, v]) => 'export {default as ' + k + '} from "' + dash + v + 'page";')
          .join('\n'),
      resolveDir: root,
    },
    jsx: 'automatic',
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    bundle: true,
    write: false,
    plugins: [
      {
        name: 'islands',
        setup(b) {
          b.onResolve({ filter: /\/db$/ }, () => ({ path: 'fixture-db', external: true }));
          b.onLoad({ filter: /\.tsx$/ }, (args) => {
            const content = fs.readFileSync(args.path, 'utf8');
            if (!/^\s*['"]use client/.test(content)) return;
            const id = './' + path.relative(root, args.path).replaceAll('\\', '/');
            client.add(id);
            return {
              contents: [...content.matchAll(/export (?:default )?(?:async )?(?:function|const) (\w+)/g)]
                .map(
                  (m) =>
                    'export ' +
                    (m[0].includes('default') ? 'default ' : 'const ' + m[1] + '=') +
                    'require("island")(' +
                    JSON.stringify(id) +
                    ').' +
                    (m[0].includes('default') ? 'default' : m[1]),
                )
                .join(';'),
            };
          });
        },
      },
    ],
  });
  const mod = { exports: {} };
  const resolve = (id) => {
    if (id === 'fixture-db') return { db: f.db };
    if (id === '@clerk/nextjs/server') return { auth: async () => ({ userId: f.userId }) };
    if (id === 'island')
      return (file) =>
        new Proxy(
          { __esModule: true },
          {
            get: (o, key) =>
              key in o
                ? o[key]
                : (props) =>
                    React.createElement('div', {
                      'data-component': file,
                      'data-export': key,
                      'data-input': JSON.stringify(props),
                      style: { display: 'contents' },
                    }),
          },
        );
    return require(id);
  };
  new Function('module', 'exports', 'require', outputFiles[0].text)(mod, mod.exports, resolve);
  const app = mod.exports;
  const imports = [...client]
    .map(
      (file, i) =>
        'import * as c' +
        i +
        ' from ' +
        JSON.stringify(file) +
        ';registry[' +
        JSON.stringify(file) +
        ']=c' +
        i +
        ';',
    )
    .join('\n');
  const js = await build({
    stdin: {
      resolveDir: root,
      loader: 'tsx',
      contents: `
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import {Providers} from './lib/providers/query-provider'
 import {Toaster} from 'sonner'
 const registry={}
 ${imports}
 for(const el of document.querySelectorAll('[data-component]')){
 const C=registry[el.dataset.component][el.dataset.export]
 createRoot(el).render(<Providers><C {...JSON.parse(el.dataset.input)}/></Providers>)
 }
 createRoot(document.body.appendChild(document.createElement('div'))).render(<Toaster/>)
 `,
    },
    jsx: 'automatic',
    bundle: true,
    write: false,
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_SOCKET_URL': '""' },
    plugins: [
      {
        name: 'component-test',
        setup(b) {
          b.onResolve({ filter: /^(@clerk\/nextjs|next\/navigation|next\/link)$|\/actions\// }, (a) => ({
            path: a.path,
            namespace: 'test',
          }));
          b.onLoad({ filter: /.*/, namespace: 'test' }, (a) => ({
            contents:
              a.path === 'next/link'
                ? 'export default "a"'
                : a.path === 'next/navigation'
                  ? 'export const usePathname=()=>location.pathname,useRouter=()=>({refresh:()=>location.reload(),push:url=>location.href=url})'
                  : a.path.startsWith('@clerk')
                    ? 'export const useAuth=()=>({userId:window.actor}),useUser=()=>({user:{id:window.actor}}),UserButton=()=>null'
                    : 'module.exports=new Proxy({},{get:()=>()=>{throw Error("Action unavailable in component test")}})',
          }));
        },
      },
    ],
  });
  const cssRoot = root + '/.next/static/chunks/';
  const css = fs
    .readdirSync(cssRoot)
    .filter((p) => p.endsWith('.css'))
    .map((p) => fs.readFileSync(cssRoot + p, 'utf8'))
    .join('\n');
  async function html(name) {
    const id = name === 'profile' ? f.profiles[0].id : f.gig.id;
    const children = await app[name]({ params: Promise.resolve({ id }) });
    const content = renderToStaticMarkup(await app.layout({ children }));
    return (
      '<!doctype html><html lang="en" class="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
      css +
      '</style><body class="min-h-full flex flex-col bg-background text-foreground font-sans">' +
      content +
      '<script>window.actor=' +
      JSON.stringify(f.userId) +
      '</script><script src="/ui.js"></script></body></html>'
    );
  }
  return { f, html, js: js.outputFiles[0].contents };
}
module.exports = { render };
