// Öffentlichen Google-Drive-Ordner rekursiv auflisten, ohne Login (embeddedfolderview).
// node tools/case-images/drive-ls.mjs <folderId> [maxDepth=3]  → JSON-Zeilen {id,name,path,kind}
// Bild herunterladen (bis 2400 px): curl -sL "https://drive.google.com/thumbnail?id=<id>&sz=w2400" -o datei.jpg
const [root, depthArg] = process.argv.slice(2);
const maxDepth = Number(depthArg ?? 3);
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
async function list(id, path, depth) {
  const html = await (await fetch(`https://drive.google.com/embeddedfolderview?id=${id}`)).text();
  const re = /href="https:\/\/drive\.google\.com\/(file\/d|drive\/folders)\/([A-Za-z0-9_-]+)[^"]*"[\s\S]*?flip-entry-title">([^<]*)</g;
  for (const [, type, fid, rawName] of html.matchAll(re)) {
    const name = decode(rawName);
    if (name.startsWith('._')) continue; // macOS-Ressourcenreste
    const kind = type === 'drive/folders' ? 'folder' : /\.(jpe?g|png|heic|webp|tiff?|dng|arw|cr2|nef)$/i.test(name) ? 'image' : /\.(mp4|mov|m4v)$/i.test(name) ? 'video' : 'other';
    console.log(JSON.stringify({ id: fid, name, path: `${path}/${name}`, kind }));
    if (kind === 'folder' && depth < maxDepth) await list(fid, `${path}/${name}`, depth + 1);
  }
}
await list(root, '', 0);
