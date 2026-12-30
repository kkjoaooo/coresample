import { esc } from './format.js';

/** A self-contained page around the SVG, with buttons to save it. */
export function renderHtml(s, svg) {
  const file = JSON.stringify(`${s.name.replace(/[^\w.-]+/g, '-')}-coresample`);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(s.name)} core sample</title>
<style>
body{margin:0;background:#D3E6EC;color:#1D2B36;font:17px 'Gill Sans','Gill Sans MT','Avenir Next','Segoe UI',sans-serif}
main{max-width:1600px;margin:auto}main svg{display:block;width:100%;height:auto}
nav{display:flex;gap:12px;padding:16px 48px}
button{font:inherit;padding:9px 16px;border:0;background:#1D2B36;color:#fff;cursor:pointer}
button:focus-visible{outline:3px solid #DE6A50;outline-offset:2px}
@media(max-width:700px){nav{padding:12px}main{overflow-x:auto}main svg{width:1000px}}
</style></head><body><main>${svg}</main>
<nav><button id="png">Save as PNG</button><button id="svg">Save as SVG</button></nav>
<script>
const name=${file},node=document.querySelector('main svg');
const blob=()=>new Blob([new XMLSerializer().serializeToString(node)],{type:'image/svg+xml'});
function save(b,ext){const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
document.getElementById('svg').onclick=()=>save(blob(),'.svg');
document.getElementById('png').onclick=()=>{const img=new Image();img.onload=()=>{const k=2,c=document.createElement('canvas');c.width=1600*k;c.height=1060*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);c.toBlob(b=>save(b,'.png'));URL.revokeObjectURL(img.src)};img.src=URL.createObjectURL(blob())};
</script></body></html>
`;
}
