// Dựng tài liệu hướng dẫn thành 1 file HTML tự chứa (hình nhúng sẵn): docs/onboarding/huong-dan-su-dung-auto.html
// Nguồn: huong-dan-su-dung-auto.md + xu-ly-su-co.md (sửa nội dung ở md rồi chạy lại: npm run build-guide)
import fs from 'fs';
import path from 'path';
import { Marked } from 'marked';

const dir = path.resolve('docs/onboarding');
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function render(file: string, prefix: string, scLinks: boolean): string {
  let md = fs.readFileSync(path.join(dir, file), 'utf-8').replace(/^# .*\n+(\d{2}\/\d{2}\/\d{4}\n+)?/, '');
  if (scLinks) {
    md = md.replace(/\[([^\]]*Bước (\d+)[^\]]*)\]\(xu-ly-su-co\.md\)/g, '[$1](#sc-buoc-$2)').replace(/\[xu-ly-su-co\.md\]\(xu-ly-su-co\.md\)/g, '[phần Xử lý sự cố](#sc)').replace(/\(xu-ly-su-co\.md\)/g, '(#sc)');
  } else {
    md = md.replace(/\[huong-dan-su-dung-auto\.md\]\(huong-dan-su-dung-auto\.md\)/g, '[phần Hướng dẫn](#top)').replace(/\(huong-dan-su-dung-auto\.md\)/g, '(#top)');
  }
  const m = new Marked();
  m.use({
    renderer: {
      heading(text: string, level: number) { const id = prefix + (/^Bước \d+/.test(text) ? slug(text.match(/^Bước \d+/)![0]) : slug(text));
      return `<h${level} id="${id}">${text}</h${level}>`; },
      image(href: string, _t: string | null, text: string) {
        const b64 = fs.readFileSync(path.join(dir, href)).toString('base64');
        return `<img src="data:image/png;base64,${b64}" alt="${text}" loading="lazy">`;
      },
    },
  });
  return m.parse(md) as string;
}

const guide = render('huong-dan-su-dung-auto.md', '', true);
const trouble = render('xu-ly-su-co.md', 'sc-', false);

const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hướng dẫn sử dụng Auto</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#1f2933;--mute:#64707d;--line:#e3e7ec;--brand:#2563eb;--brand-bg:#e8f0fe;--code:#f1f3f6;
--in:#0f766e;--chat:#2563eb;--out:#7c3aed;--chk:#b45309;--case:#be123c}
@media(prefers-color-scheme:dark){:root{--bg:#14171c;--card:#1c2027;--ink:#e6e9ee;--mute:#9aa5b1;--line:#2c323b;--brand:#6ea0ff;--brand-bg:#1e2a44;--code:#262b34;
--in:#2dd4bf;--chat:#6ea0ff;--out:#c4a3ff;--chk:#fbbf24;--case:#fb7185}}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
.layout{display:flex;max-width:1180px;margin:0 auto}
nav{position:sticky;top:0;align-self:flex-start;width:270px;height:100vh;overflow:auto;padding:24px 16px;flex:none;border-right:1px solid var(--line)}
nav .t{font-weight:700;font-size:17px;margin-bottom:12px}
nav input{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);margin-bottom:12px;font:inherit;font-size:14px}
nav a{display:block;padding:4px 10px;border-radius:6px;color:var(--ink);text-decoration:none;font-size:14px;line-height:1.4}
nav a:hover{background:var(--brand-bg)}nav a.on{background:var(--brand-bg);color:var(--brand);font-weight:600}
nav a.h2{margin-top:6px;font-weight:700;color:var(--mute);font-size:12px;text-transform:uppercase;letter-spacing:.04em}
nav a.h3{padding-left:20px}
main{flex:1;min-width:0;padding:32px 32px 80px}
h1{font-size:30px;margin:0 0 4px}.date{color:var(--mute);margin-bottom:24px}
h2{font-size:23px;margin:48px 0 14px;padding-top:8px}h3{font-size:18px;margin:0 0 12px}
.step,details.sec{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 22px;margin:16px 0;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.step h3{display:flex;align-items:center;gap:10px}
.step h3 .n{background:var(--brand);color:#fff;border-radius:999px;min-width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;font-size:14px}
details.sec>summary{cursor:pointer;font-weight:600;font-size:16.5px;list-style:none}
details.sec>summary::before{content:"▸ ";color:var(--brand)}details.sec[open]>summary::before{content:"▾ "}
details.sec[open]>summary{margin-bottom:10px}
ul{padding-left:22px}li{margin:6px 0}
.step>ul{list-style:none;padding:0}
.step>ul>li{border-left:4px solid var(--line);padding:6px 12px;background:var(--bg);border-radius:0 8px 8px 0;margin:8px 0}
.step>ul>li.l-in{border-color:var(--in)}.step>ul>li.l-chat{border-color:var(--chat)}.step>ul>li.l-out{border-color:var(--out)}
.step>ul>li.l-chk{border-color:var(--chk)}.step>ul>li.l-case{border-color:var(--case)}
li.l-in>strong:first-child{color:var(--in)}li.l-chat>strong:first-child{color:var(--chat)}li.l-out>strong:first-child{color:var(--out)}
li.l-chk>strong:first-child{color:var(--chk)}li.l-case>strong:first-child{color:var(--case)}
code{background:var(--code);padding:2px 6px;border-radius:5px;font:13.5px ui-monospace,Menlo,monospace}
code.cp{cursor:pointer;border:1px dashed var(--brand);color:var(--brand)}code.cp:hover{background:var(--brand-bg)}
code.cp.ok{background:#16a34a;color:#fff;border-color:#16a34a}
pre{background:var(--code);padding:12px 14px;border-radius:8px;overflow:auto}pre code{padding:0}
table{border-collapse:collapse;width:100%;margin:12px 0;font-size:15px;display:block;overflow-x:auto}
th,td{border:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}th{background:var(--code)}
img{max-width:100%;border:1px solid var(--line);border-radius:10px;margin:10px 0 4px;display:block;cursor:zoom-in}
p>em{color:var(--mute);font-size:14px}
a{color:var(--brand)}hr{border:0;border-top:1px solid var(--line);margin:40px 0}
blockquote{margin:12px 0;padding:6px 14px;border-left:4px solid var(--brand);background:var(--brand-bg);border-radius:0 8px 8px 0}
#zoom{position:fixed;inset:0;background:rgba(0,0,0,.85);display:none;align-items:center;justify-content:center;z-index:9;cursor:zoom-out}
#zoom img{max-width:95vw;max-height:95vh;border:0;cursor:zoom-out}
.sc-title{margin-top:64px}
@media(max-width:820px){nav{display:none}main{padding:20px 16px 60px}}
@media print{nav{display:none}details.sec{break-inside:avoid}}
</style></head><body>
<div class="layout">
<nav><div class="t">Hướng dẫn Auto</div><input id="q" placeholder="Tìm trong tài liệu…" type="search"><div id="toc"></div></nav>
<main id="top">
<h1>Hướng dẫn sử dụng Auto</h1><div class="date">19/10/2026 · Gặp sự cố: <a href="#sc">xem phần Xử lý sự cố</a> ở cuối trang</div>
<div id="guide">${guide}</div>
<hr><h1 id="sc" class="sc-title">Xử lý sự cố</h1>
<div id="trouble">${trouble}</div>
</main></div>
<div id="zoom"><img alt=""></div>
<script>
const $=(s,r=document)=>[...r.querySelectorAll(s)];
// 1. Bước thành thẻ; nhãn màu
function wrapSteps(root){
  $('h3',root).filter(h=>/^Bước \\d+/.test(h.textContent)).forEach(h=>{
    const box=document.createElement('div');box.className='step';h.before(box);box.append(h);
    while(box.nextElementSibling&&!/^H[123]$|^HR$/.test(box.nextElementSibling.tagName))box.append(box.nextElementSibling);
    const n=h.textContent.match(/^Bước (\\d+)\\.?\\s*(.*)/);h.innerHTML='<span class="n">'+n[1]+'</span>'+n[2];
  });
}
wrapSteps(document.getElementById('guide'));
const map={'Đầu vào':'in','Chat':'chat','Đầu ra':'out','Cần kiểm':'chk','Tình huống':'case'};
$('.step>ul>li').forEach(li=>{const s=li.querySelector(':scope>strong');if(!s)return;const k=s.textContent.replace(/:$/,'');if(map[k])li.classList.add('l-'+map[k])});
// 2. Phần xử lý sự cố, phụ lục: thu gọn
function collapse(root,sel){
  $(sel,root).forEach(h=>{
    const d=document.createElement('details');d.className='sec';d.id=h.id;const s=document.createElement('summary');s.textContent=h.textContent;
    h.before(d);d.append(s);const lvl=+h.tagName[1];const title=h.textContent;h.remove();s.textContent=title;
    while(d.nextElementSibling&&!(/^H[1-6]$/.test(d.nextElementSibling.tagName)&&+d.nextElementSibling.tagName[1]<=lvl)&&d.nextElementSibling.tagName!=='HR')d.append(d.nextElementSibling);
  });
}
const t=document.getElementById('trouble');
$('h3',t).filter(h=>/^Bước/.test(h.textContent)).forEach(h=>h.dataset.keep=1);
collapse(t,'h3');collapse(t,'h4');
collapse(document.getElementById('guide'),'h2[id^="phu-luc"]');
// 3. Bấm để chép các câu chat
$('code').forEach(c=>{if(c.parentElement.tagName==='PRE'||c.textContent.length<12||!/\\s/.test(c.textContent))return;
  c.classList.add('cp');c.title='Bấm để chép';c.onclick=()=>{navigator.clipboard.writeText(c.textContent).then(()=>{c.classList.add('ok');setTimeout(()=>c.classList.remove('ok'),900)})}});
// 4. Mục lục
const toc=document.getElementById('toc');
const short={'tong-quan':'Tổng quan','1-cac-buoc-trong-auto':'Các bước','2-chay-theo-bo-full-smoke-regression':'Chọn bộ test','3-sau-khi-chay-ghi-ket-qua':'Ghi kết quả','4-khi-chua-co-file-checklist':'Chưa có checklist','phu-luc':'Phụ lục'};
const items=$('#guide h2,#guide h1,#guide .step h3,#sc').map(e=>{
  const isStep=e.closest('.step')&&e.tagName==='H3';const id=isStep?e.closest('.step').id=e.closest('.step').id||'b'+e.querySelector('.n').textContent:e.id;
  const a=document.createElement('a');a.href='#'+id;a.className=isStep?'h3':'h2';
  a.textContent=isStep?'Bước '+e.querySelector('.n').textContent+'. '+e.textContent.replace(/^\\d+/,'').replace(/\\s*\\(.*\\)/,'').replace(/^Chạy lại và chạy tất cả các màn.*/,'Chạy lại, chạy tất cả'):(short[e.id]||(e.id==='sc'?'Xử lý sự cố':e.textContent));
  toc.append(a);return a});
// liên kết "#sc-buoc-N" trỏ tới thẻ Bước tương ứng trong phần sự cố, tự mở thẻ
addEventListener('hashchange',open);open();
function open(){const e=document.getElementById(decodeURIComponent(location.hash.slice(1)));if(!e)return;for(let p=e;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;e.scrollIntoView()}
// 5. Đánh dấu mục đang xem
const io=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){items.forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+en.target.id))}}),{rootMargin:'0px 0px -75% 0px'});
$('#guide h2,#guide .step,#sc').forEach(e=>e.id&&io.observe(e));
// 6. Tìm kiếm: mở các mục chứa từ khoá, ẩn thẻ không khớp
document.getElementById('q').oninput=e=>{const v=e.target.value.trim().toLowerCase();
  $('.step,details.sec').forEach(b=>{const hit=!v||b.textContent.toLowerCase().includes(v);b.style.display=hit?'':'none';if(v&&hit&&b.tagName==='DETAILS')b.open=true})};
// 7. Phóng to hình
const z=document.getElementById('zoom');$('main img').forEach(i=>i.onclick=()=>{z.querySelector('img').src=i.src;z.style.display='flex'});z.onclick=()=>z.style.display='none';
</script></body></html>`;
fs.writeFileSync(path.join(dir, 'huong-dan-su-dung-auto.html'), html);
console.log(`Đã dựng docs/onboarding/huong-dan-su-dung-auto.html (${(html.length / 1024).toFixed(0)} KB)`);
