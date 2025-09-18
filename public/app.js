const $search = document.getElementById('search');
const $results = document.getElementById('results');
const $modal = document.getElementById('modal');
const $modalBody = document.getElementById('modalBody');
const $closeModal = document.getElementById('closeModal');
const $imgMode = document.getElementById('imgMode');
const $showFavorites = document.getElementById('showFavorites');
const $gameWho = document.getElementById('gameWho');
const $gameMem = document.getElementById('gameMem');
const $typePanel = document.getElementById('typePanel');
const $typeToggle = document.getElementById('typeToggle');
let selectedTypes = new Set(JSON.parse(localStorage.getItem('pokedex:selectedTypes') || '[]'));

function persistSelected(){ localStorage.setItem('pokedex:selectedTypes', JSON.stringify(Array.from(selectedTypes))); }
const $animationLayer = document.getElementById('animationLayer');

// favoritos en localStorage
const FAVORITES_KEY = 'pokedex:favorites';
function loadFavorites(){ try { return JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]'); } catch { return []; } }
function saveFavorites(arr){ localStorage.setItem(FAVORITES_KEY, JSON.stringify(arr)); }
function toggleFavorite(name){ const fav = loadFavorites(); const idx = fav.indexOf(name); if(idx===-1){ fav.push(name); } else { fav.splice(idx,1); } saveFavorites(fav); }
function isFavorite(name){ return loadFavorites().includes(name); }

let lastQuery = '';
const debounce = (fn, wait = 300) => {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
};

async function fetchPokemons(q = ''){
  const url = `/api/pokemon?limit=60${q?`&search=${encodeURIComponent(q)}`:''}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.error('fetchPokemons failed', res.status, res.statusText);
      return [];
    }
    const data = await res.json();
    console.log('fetchPokemons:', url, '->', Array.isArray(data) ? data.length : typeof data);
    return data;
  } catch (err) {
    console.error('fetchPokemons error', err);
    return [];
  }
}

function renderCard(p){
  const div = document.createElement('div');
  div.className = 'card';
  const mode = $imgMode ? $imgMode.value : 'artwork';
  // determine ordered fallbacks
  const fallbacks = [];
  if (p[mode]) fallbacks.push(p[mode]);
  ['artwork','sprite','shiny','animated'].forEach(k=>{ if(!fallbacks.includes(p[k]) && p[k]) fallbacks.push(p[k]); });

  // build content skeleton
  div.innerHTML = `
    <div class="poke-id">#${String(p.id).padStart(3,'0')}</div>
    <div class="img-wrap-placeholder"></div>
    <div class="poke-name">${p.name}</div>
    <div class="card-actions">
      <button class="fav-btn">${isFavorite(p.name)?'★':'☆'}</button>
    </div>
  `;

  // create img element and try fallbacks with onerror
  const imgEl = document.createElement('img');
  imgEl.alt = p.name;
  imgEl.loading = 'lazy';
  let fbIndex = 0;
  const tryNext = () => {
    if (fbIndex >= fallbacks.length) {
      imgEl.src = '';
      imgEl.alt = 'No image';
      return;
    }
    imgEl.src = fallbacks[fbIndex];
    fbIndex++;
  };
  imgEl.addEventListener('error', tryNext);
  tryNext();
  const placeholder = div.querySelector('.img-wrap-placeholder');
  placeholder.appendChild(imgEl);

  div.querySelector('.fav-btn').addEventListener('click', (ev)=>{ ev.stopPropagation(); toggleFavorite(p.name); div.querySelector('.fav-btn').textContent = isFavorite(p.name)?'★':'☆'; });
  // action buttons
  const animBtn = document.createElement('button'); animBtn.textContent='Animar'; animBtn.className='anim-btn'; animBtn.addEventListener('click', (ev)=>{ ev.stopPropagation(); triggerAnimation(p, div); });
  div.querySelector('.card-actions').appendChild(animBtn);
  div.addEventListener('click', () => openDetails(p.name));
  return div;
}

function triggerAnimation(p, cardEl){
  // try animated GIF first and play it inside the card/modal image
  const gif = p.animated;
  const img = cardEl.querySelector('img');
  if (gif && img){
    // store previous src to restore later
    const prev = img.src;
    img.dataset.prevSrc = prev;
    img.src = gif;
    img.classList.add('anim-playing');
    // if gif 404, restore
    const onError = () => {
      img.removeEventListener('error', onError);
      if (img.dataset.prevSrc) { img.src = img.dataset.prevSrc; delete img.dataset.prevSrc; }
      img.classList.remove('anim-playing');
    };
    img.addEventListener('error', onError);
    // restore after a few seconds
    setTimeout(()=>{
      if (img.dataset.prevSrc){ img.src = img.dataset.prevSrc; delete img.dataset.prevSrc; }
      img.classList.remove('anim-playing');
    }, 2200);
    return;
  }
  // fallback: simple CSS pulse on card
  cardEl.classList.add('pulse');
  setTimeout(()=> cardEl.classList.remove('pulse'), 900);
}

async function openDetails(name){
  $modal.classList.remove('hidden');
  $modalBody.innerHTML = '<p>Cargando...</p>';
  try {
    const res = await fetch(`/api/pokemon/${encodeURIComponent(name)}`);
    if (!res.ok) { $modalBody.innerHTML = '<p>Error al cargar</p>'; return; }
    const p = await res.json();
    const mode = $imgMode ? $imgMode.value : 'artwork';
    // build fallbacks like in cards
    const base = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon`;
    const fallbacks = [];
    if (mode === 'artwork') fallbacks.push(`${base}/other/official-artwork/${p.id}.png`);
    if (mode === 'sprite') fallbacks.push(`${base}/${p.id}.png`);
    if (mode === 'shiny') fallbacks.push(`${base}/shiny/${p.id}.png`);
    if (mode === 'animated') fallbacks.push(`${base}/versions/generation-v/black-white/animated/${p.id}.gif`);
    // always include artwork and sprite as final fallbacks
    fallbacks.push(`${base}/other/official-artwork/${p.id}.png`, `${base}/${p.id}.png`);
    const imgSrc = fallbacks[0];
    $modalBody.innerHTML = `
      <div class="details">
        <div class="imgwrap"><img id="modalImg" src="${imgSrc}" alt="${p.name}" /></div>
        <div class="info">
          <h2 style="text-transform:capitalize">${p.name} <small style="color:#94a3b8">#${p.id}</small></h2>
          <div>Types: ${p.types.map(t=>`<span class="type-badge">${t}</span>`).join(' ')}</div>
          <p>Height: ${p.height} | Weight: ${p.weight}</p>
          <h4>Abilities</h4>
          <div>${p.abilities.map(a=>`<span class="type-badge">${a}</span>`).join(' ')}</div>
          <div class="stats">
            ${p.stats.map(s=>`<div class="stat"><div style="width:110px">${s.name}</div><div class="bar"><i style="width:${Math.min(100, s.value)}%"></i></div><div style="width:36px;text-align:right">${s.value}</div></div>`).join('')}
          </div>
        </div>
      </div>
    `;
    // add animate button inside modal
    const modalImg = document.getElementById('modalImg');
    const modalAnimBtn = document.createElement('button'); modalAnimBtn.textContent='Animar'; modalAnimBtn.className='anim-btn';
    modalAnimBtn.addEventListener('click', ()=>{
      const gif = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${p.id}.gif`;
      const prev = modalImg.src;
      modalImg.dataset.prevSrc = prev;
      modalImg.src = gif;
      modalImg.classList.add('anim-playing');
      const onErr = ()=>{ modalImg.removeEventListener('error', onErr); if(modalImg.dataset.prevSrc){ modalImg.src=modalImg.dataset.prevSrc; delete modalImg.dataset.prevSrc;} modalImg.classList.remove('anim-playing'); };
      modalImg.addEventListener('error', onErr);
      setTimeout(()=>{ if(modalImg.dataset.prevSrc){ modalImg.src=modalImg.dataset.prevSrc; delete modalImg.dataset.prevSrc;} modalImg.classList.remove('anim-playing'); }, 2200);
    });
    const infoDiv = $modalBody.querySelector('.info');
    if(infoDiv) infoDiv.insertBefore(modalAnimBtn, infoDiv.firstChild);
  } catch (err) {
    $modalBody.innerHTML = '<p>Error interno</p>';
  }
}

$closeModal.addEventListener('click', () => $modal.classList.add('hidden'));
$modal.addEventListener('click', (e)=>{ if (e.target === $modal) $modal.classList.add('hidden'); });

async function doSearchBase(q){
  lastQuery = q;
  // show skeletons
  $results.innerHTML = '';
  for(let i=0;i<8;i++){ const s=document.createElement('div'); s.className='skeleton shimmer'; s.style.height='180px'; $results.appendChild(s); }
  // reset paging
  window.__poke_offset = 0;
  const items = await fetchPokemons(q);
  if (lastQuery !== q) return; // evitar race
  $results.innerHTML = '';
  if (!items.length) {
    $results.innerHTML = '<p style="color:#94a3b8">No se encontraron pokémons</p>';
    return;
  }
  const fragment = document.createDocumentFragment();
  items.forEach((p, idx) => {
    const card = renderCard(p);
    card.style.opacity = '0';
    card.style.transform = 'translateY(12px)';
    setTimeout(()=>{ card.style.transition = 'all 360ms cubic-bezier(.2,.9,.2,1)'; card.style.opacity='1'; card.style.transform='translateY(0)'; }, 40*idx);
    fragment.appendChild(card);
  });
  $results.appendChild(fragment);
  // add load more
  addLoadMore(q);
}

const debouncedSearch = debounce(e => doSearch(e.trim()), 300);
$search.addEventListener('input', (ev)=> debouncedSearch(ev.target.value));

// populate type panel with badges
async function loadTypes(){
  try{
    const res = await fetch('/api/types');
    const types = await res.json();
    types.forEach(t=>{
      const badge = document.createElement('div'); badge.className='type-badge-filter'; badge.setAttribute('role','option'); badge.tabIndex = 0;
      const dot = document.createElement('span'); dot.className='dot'; dot.style.background = typeColor(t);
      badge.appendChild(dot);
      const label = document.createElement('span'); label.textContent = t; badge.appendChild(label);
      // add emoji/icon
      const ico = document.createElement('span'); ico.className='type-ico'; ico.textContent = typeEmoji(t); badge.insertBefore(ico, dot);

      const toggle = () => {
        if (selectedTypes.has(t)){ selectedTypes.delete(t); badge.classList.remove('selected'); }
        else { selectedTypes.add(t); badge.classList.add('selected'); }
        // update toggle label
        const arr = Array.from(selectedTypes);
        $typeToggle.textContent = arr.length ? (arr.join(', ') + ' ▾') : 'Todos ▾';
        persistSelected();
        // trigger search: if none selected, search normally
        if (selectedTypes.size === 0) doSearch($search.value || '');
        else doSearch('', Array.from(selectedTypes).join(','));
      };

      badge.addEventListener('click', toggle);
      badge.addEventListener('keydown', (e)=>{ if(e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } if(e.key === 'Escape'){ $typePanel.classList.add('hidden'); $typeToggle.focus(); } });

      // preload gif on hover for better UX
      badge.addEventListener('mouseenter', ()=> prewarmGifsForType(t));

      // apply persisted selection
      if (selectedTypes.has(t)) badge.classList.add('selected');

      $typePanel.appendChild(badge);
    });
  }catch(e){ console.warn('No se pudieron cargar tipos', e); }
}
loadTypes();

// initialize toggle label from persisted selection
const initArr = Array.from(selectedTypes);
$typeToggle.textContent = initArr.length ? (initArr.join(', ') + ' ▾') : 'Todos ▾';
$typeToggle.setAttribute('aria-expanded','false');
$typeToggle.addEventListener('click', ()=>{
  const expanded = $typePanel.classList.toggle('hidden');
  $typeToggle.setAttribute('aria-expanded', String(!expanded));
});

// delegate hover on anim buttons to prewarm gifs for that pokemon's type(s)
document.addEventListener('mouseover', (e)=>{
  const btn = e.target.closest('.anim-btn');
  if (!btn) return;
  const card = btn.closest('.card');
  if (!card) return;
  const id = card.querySelector('.poke-id') ? card.querySelector('.poke-id').textContent.replace('#','') : null;
  if (!id) return;
  // fetch types for this id quickly and prewarm
  (async ()=>{
    try{
      const res = await fetch(`/api/pokemon/${id}`);
      if(!res.ok) return;
      const p = await res.json();
      p.types.forEach(t=> prewarmGifsForType(t));
    }catch(e){}
  })();
});

// close panel when clicking outside
document.addEventListener('click', (e)=>{ if(!e.target.closest('.type-filter')){ $typePanel.classList.add('hidden'); $typeToggle.setAttribute('aria-expanded','false'); } });

function typeColor(type){
  const map = { fire:'#ff9a66', water:'#66b2ff', grass:'#88d18a', electric:'#ffd86b', psychic:'#d18aff', rock:'#c8b07b', ground:'#d8b08a', fairy:'#ffb6f5', ice:'#9fe8ff', dragon:'#a6a6ff', dark:'#8b8b8b', ghost:'#8f7bbd', steel:'#c0c6c8', flying:'#bfe9ff', poison:'#c27cff', bug:'#c3d86a', normal:'#d9d9d9', fighting:'#ffb3a6'};
  return map[type] || '#9ca3af';
}

function typeEmoji(t){
  const map = {
    normal:'⚪', fire:'🔥', water:'💧', grass:'🌿', electric:'⚡', ice:'🧊', fighting:'🥊', poison:'☠️', ground:'🌎', flying:'🕊️', psychic:'🔮', bug:'🐛', rock:'🪨', ghost:'👻', dragon:'🐲', dark:'🌑', steel:'🔧', fairy:'🧚'
  };
  return map[t] || '•';
}

// Preload a few animated gifs for a type by fetching sprite URLs for first few pokemons of that type
const gifPreloadCache = new Set();
async function prewarmGifsForType(type){
  if (!type) return;
  if (gifPreloadCache.has(type)) return;
  gifPreloadCache.add(type);
  try{
    const res = await fetch('/api/pokemon?type=' + encodeURIComponent(type) + '&limit=12');
    if (!res.ok) return;
    const list = await res.json();
    list.slice(0,8).forEach(p=>{
      const url = p.animated || p.artwork || p.sprite;
      if (!url) return;
      const img = new Image(); img.src = url;
    });
  }catch(e){ console.debug('prewarm failed', e); }
}

// extend doSearch to accept type param
async function doSearchType(q, type){
  lastQuery = q;
  $results.innerHTML = '';
  for(let i=0;i<8;i++){ const s=document.createElement('div'); s.className='skeleton shimmer'; s.style.height='180px'; $results.appendChild(s); }
  // reset paging
  window.__poke_offset = 0;
  let url = `/api/pokemon?limit=60`;
  if (type) url += `&type=${encodeURIComponent(type)}`;
  else if (q) url += `&search=${encodeURIComponent(q)}`;
  const res = await fetch(url);
  const items = await res.json();
  if (lastQuery !== q) return;
  $results.innerHTML = '';
  if (!items.length) { $results.innerHTML = '<p style="color:#94a3b8">No se encontraron pokémons</p>'; return; }
  const fragment = document.createDocumentFragment();
  items.forEach((p, idx) => {
    const card = renderCard(p);
    card.style.opacity = '0';
    card.style.transform = 'translateY(12px)';
    setTimeout(()=>{ card.style.transition = 'all 360ms cubic-bezier(.2,.9,.2,1)'; card.style.opacity='1'; card.style.transform='translateY(0)'; }, 40*idx);
    fragment.appendChild(card);
  });
  $results.appendChild(fragment);
  addLoadMore(q, type);
}

// override doSearch call points
const oldDoSearch = doSearchBase;
async function doSearch(q, type){
  if (type) return doSearchType(q, type);
  if (selectedTypes && selectedTypes.size > 0) return doSearchType(q, Array.from(selectedTypes).join(','));
  return oldDoSearch(q);
}

// carga inicial: primeros 60 (esperar a que la página cargue completamente)
if (document.readyState === 'complete' || document.readyState === 'interactive'){
  console.log('document ready, iniciando búsqueda inicial');
  setTimeout(()=> doSearch(''), 0);
} else {
  window.addEventListener('load', ()=>{
    console.log('window loaded, iniciando búsqueda inicial');
    doSearch('');
  });
}

function addLoadMore(q, type){
  let btn = document.getElementById('loadMoreBtn');
  if (btn) btn.remove();
  btn = document.createElement('button'); btn.id='loadMoreBtn'; btn.textContent='Cargar más'; btn.style.margin='16px auto 60px'; btn.style.display='block'; btn.className='anim-btn';
  btn.addEventListener('click', async ()=>{
    const offset = window.__poke_offset = (window.__poke_offset || 0) + 60;
    let url = `/api/pokemon?limit=60&offset=${offset}`;
    if (type) url += `&type=${encodeURIComponent(type)}`;
    else if (q) url += `&search=${encodeURIComponent(q)}`;
    const res = await fetch(url); const items = await res.json();
    const fragment = document.createDocumentFragment();
    items.forEach((p, idx)=> fragment.appendChild(renderCard(p)));
    $results.appendChild(fragment);
    // if less than limit returned, remove button
    if (!items.length || items.length < 60) btn.remove();
  });
  document.querySelector('.pokedex').appendChild(btn);
}

// mostrar favoritos
$showFavorites.addEventListener('click', ()=>{
  (async ()=>{
    const fav = loadFavorites();
    if(!fav.length){ alert('No hay favoritos todavía'); return; }
    $results.innerHTML = '';
    // fetch details for each favorite
    const promises = fav.map(name => fetch(`/api/pokemon/${encodeURIComponent(name)}`).then(r=> r.ok ? r.json() : null));
    const details = await Promise.all(promises);
    details.forEach(d => { if(d){ const obj = { id:d.id, name:d.name, artwork:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${d.id}.png`, sprite:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${d.id}.png`, shiny:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${d.id}.png`, animated:`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${d.id}.gif` }; $results.appendChild(renderCard(obj)); } });
  })();
});

// Minijuego: Who's That Pokémon?
$gameWho.addEventListener('click', async ()=>{
  // obtener uno aleatorio
  const all = await fetch('/api/pokemon');
  const list = await all.json();
  const pick = list[Math.floor(Math.random()*list.length)];
  $modal.classList.remove('hidden');
  $modalBody.innerHTML = `
    <div style="text-align:center">
      <h3>¿Quién es este Pokémon?</h3>
      <img src="${pick.artwork}" style="filter:brightness(0)" width="240" />
      <div style="margin-top:12px"><input id="whoGuess" placeholder="Escribe tu respuesta..." /></div>
      <div style="margin-top:8px"><button id="whoCheck">Comprobar</button></div>
      <div id="whoResult" style="margin-top:8px;color:#94a3b8"></div>
    </div>
  `;
  document.getElementById('whoCheck').addEventListener('click', ()=>{
    const val = document.getElementById('whoGuess').value.trim().toLowerCase();
    const resEl = document.getElementById('whoResult');
    if(val === pick.name) resEl.textContent = `¡Correcto! Es ${pick.name}`;
    else resEl.textContent = `Incorrecto — era ${pick.name}`;
  });
});

// Minijuego: Memory (pares)
$gameMem.addEventListener('click', async ()=>{
  const res = await fetch('/api/pokemon?search=');
  const list = await res.json();
  const sample = list.slice(0, 8); // 8 pares -> 16 cartas
  const pairs = sample.concat(sample).map((p,i)=>({ ...p, uid:i+'-'+p.name }));
  // mezclar
  for(let i=pairs.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [pairs[i],pairs[j]]=[pairs[j],pairs[i]]; }
  $modal.classList.remove('hidden');
  $modalBody.innerHTML = '<h3>Memory - encuentra las parejas</h3><div id="memBoard" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px"></div>';
  const board = document.getElementById('memBoard');
  let first=null; let lock=false; let matches=0;
  pairs.forEach(card=>{
    const el = document.createElement('div'); el.className='card mem-card'; el.style.height='120px'; el.style.display='flex'; el.style.alignItems='center'; el.style.justifyContent='center'; el.style.cursor='pointer'; el.textContent='?';
    el.addEventListener('click', ()=>{
      if(lock || el.classList.contains('matched')) return;
      el.innerHTML = `<img src="${card.artwork}" style="width:80px;height:80px;object-fit:contain"/>`;
      if(!first){ first={el,card}; return; }
      if(first.card.name === card.name && first.el !== el){
        first.el.classList.add('matched'); el.classList.add('matched'); matches++; first=null; if(matches===sample.length) $modalBody.insertAdjacentHTML('beforeend','<p>¡Ganaste!</p>');
      } else {
        lock=true; setTimeout(()=>{ first.el.innerHTML='?'; el.innerHTML='?'; first=null; lock=false; }, 900);
      }
    });
    board.appendChild(el);
  });
});
