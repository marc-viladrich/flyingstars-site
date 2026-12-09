import test from 'node:test';
import assert from 'node:assert/strict';
import {access,readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {deliveryRedirects,htaccessText} from './lib/public-delivery.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));

test('versioned Apache rules exactly match the GA4 inventory and current published project aliases',async()=>{
  const redirects=await deliveryRedirects(root);
  assert.equal(await readFile(path.join(root,'public/.htaccess'),'utf8'),htaccessText(redirects));
  assert.equal(new Set(redirects.map(r=>r.from)).size,redirects.length,'Duplicate redirect sources');
  for(const {from,to} of redirects) {
    assert.ok(from.startsWith('/')&&to.startsWith('/')&&!to.startsWith('//'));
    assert.notEqual(from,to);
    assert.ok(!redirects.some(r=>r.from===to),`Redirect chain at ${from}`);
  }
});

test('Apache 2.4 parses the public rules with optional compression enabled and disabled',async t=>{
  const httpd=process.env.HTTPD_BIN||'/usr/sbin/httpd', modules=process.env.APACHE_MODULE_DIR||'/usr/libexec/apache2';
  try {await access(httpd);await access(path.join(modules,'mod_mpm_event.so'));}
  catch {t.skip('Local Apache not available. Verify on the hosting account.');return;}
  const folder=await mkdtemp(path.join(os.tmpdir(),'flyingstars-apache-syntax-'));
  try {
    for(const compression of [false,true]) {
      const required=['mpm_event','unixd','authz_core','dir','headers','rewrite',...compression?['filter','deflate']:[]];
      const config=[`ServerRoot "${folder}"`,'ServerName flyingstars.art','Listen 127.0.0.1:48591',`ErrorLog "${folder}/error.log"`,
        ...required.map(name=>`LoadModule ${name}_module "${modules}/mod_${name}.so"`),
        `<Directory "${root}/public">`,'Require all granted',`Include "${root}/public/.htaccess"`,'</Directory>'].join('\n');
      const file=path.join(folder,'httpd.conf');await writeFile(file,config);
      const result=spawnSync(httpd,['-t','-f',file],{encoding:'utf8'});
      assert.equal(result.status,0,result.stdout+result.stderr);
    }
  } finally {await rm(folder,{recursive:true,force:true});}
});

test('Apache 2.4 parses the Hetzner front controller, release folder and preview router (deploy/hetzner/kit)',async t=>{
  const httpd=process.env.HTTPD_BIN||'/usr/sbin/httpd', modules=process.env.APACHE_MODULE_DIR||'/usr/libexec/apache2';
  try {await access(httpd);await access(path.join(modules,'mod_mpm_event.so'));}
  catch {t.skip('Local Apache not available. Verify on the hosting account.');return;}
  const kit=path.join(root,'deploy/hetzner/kit'), folder=await mkdtemp(path.join(os.tmpdir(),'flyingstars-apache-kit-'));
  const render=async(name,values)=>{let text=await readFile(path.join(kit,name),'utf8');for(const [key,value]of Object.entries(values))text=text.replaceAll(`@${key}@`,value);assert.doesNotMatch(text,/@[A-Z]+@/);const file=path.join(folder,name);await writeFile(file,text);return file;};
  try {
    const files=[await render('front.htaccess',{HTTPS:'',CANONICAL:'https://flyingstars.art'}),await render('site.htaccess',{}),
      await render('previews.htaccess',{HOSTRE:'preview\\.flyingstars\\.art',BASE:'/',TARGET:'',DIR:'/usr/www/users/x/_previews'})];
    const required=['mpm_event','unixd','authz_core','dir','headers','rewrite'];
    for(const file of files) {
      const config=[`ServerRoot "${folder}"`,'ServerName flyingstars.art','Listen 127.0.0.1:48592',`ErrorLog "${folder}/error.log"`,
        ...required.map(name=>`LoadModule ${name}_module "${modules}/mod_${name}.so"`),
        `<Directory "${folder}">`,'Require all granted',`Include "${file}"`,'</Directory>'].join('\n');
      const conf=path.join(folder,'httpd.conf');await writeFile(conf,config);
      const result=spawnSync(httpd,['-t','-f',conf],{encoding:'utf8'});
      assert.equal(result.status,0,path.basename(file)+': '+result.stdout+result.stderr);
    }
  } finally {await rm(folder,{recursive:true,force:true});}
});
