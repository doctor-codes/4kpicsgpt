const gallery=document.getElementById('gallery'),filters=document.getElementById('filters');
const viewer=document.getElementById('viewer'),viewerImg=document.getElementById('viewerImg');
let photos=[],visible=[],index=0,active='all';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function setHero(url,title,caption){
  const hero=document.querySelector('.hero-photo img');
  hero.onload=()=>{hero.style.opacity=1;document.querySelector('.hero-photo span').textContent=caption};
  hero.alt=title;hero.src=url;
}
function defaultHero(){setHero('https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=2200&q=90','Mountain lake and landscape','FRAME NO. 001 — THE WORLD OUT THERE')}
async function loadPhotos(){
  try{
    const r=await fetch('/api/photos');if(!r.ok)throw new Error('Could not load gallery');
    photos=await r.json();photos=photos.filter(p=>p.published);
    const featured=photos.find(p=>p.featured)||photos[0];if(featured)setHero(featured.url,featured.title,'FEATURED FRAME — '+featured.title.toUpperCase());else defaultHero();
    buildFilters();render();
  }catch(e){defaultHero();gallery.innerHTML='<p class="loading">The photo archive is being prepared. Please check back soon.</p>'}
}
function buildFilters(){
  const cats=[...new Set(photos.map(p=>p.category).filter(Boolean))];
  filters.innerHTML='<button class="selected" data-filter="all">ALL <sup>—</sup></button>'+cats.map(c=>`<button data-filter="${esc(c)}">${esc(c.toUpperCase())}</button>`).join('');
  filters.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{active=b.dataset.filter;filters.querySelectorAll('button').forEach(x=>x.classList.toggle('selected',x===b));render()}));
}
function render(){
  visible=photos.filter(p=>active==='all'||p.category===active);
  if(!visible.length){gallery.innerHTML='<p class="loading">No photographs in this collection yet.</p>';return}
  gallery.innerHTML=visible.map((p,i)=>`<button class="photo ${i===0?'tall':''} ${i===3?'wide':''}" data-index="${i}"><img loading="lazy" src="${esc(p.url)}" alt="${esc(p.title)}"><span class="photo-label"><b>${esc(p.title)}</b><small>${esc((p.category||'PHOTO').toUpperCase())} — ${String(i+1).padStart(3,'0')}</small></span><span class="photo-arrow">↗</span></button>`).join('');
  gallery.querySelectorAll('.photo').forEach(b=>b.addEventListener('click',()=>openPhoto(Number(b.dataset.index))));
}
function openPhoto(i){index=i;const p=visible[index];if(!p)return;viewerImg.src=p.url;viewerImg.alt=p.title;document.getElementById('viewerTitle').textContent=p.title;document.getElementById('viewerMeta').textContent=[p.category,p.location].filter(Boolean).join(' / ');document.getElementById('viewerDesc').textContent=p.description||'';viewer.classList.add('open');viewer.setAttribute('aria-hidden','false');document.body.style.overflow='hidden'}
function close(){viewer.classList.remove('open');viewer.setAttribute('aria-hidden','true');document.body.style.overflow=''}
function move(n){if(!visible.length)return;openPhoto((index+n+visible.length)%visible.length)}
document.getElementById('close').onclick=close;document.getElementById('prev').onclick=()=>move(-1);document.getElementById('next').onclick=()=>move(1);
viewer.addEventListener('click',e=>{if(e.target===viewer)close()});
document.addEventListener('keydown',e=>{if(!viewer.classList.contains('open'))return;if(e.key==='Escape')close();if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)});
loadPhotos();