// Single-page app to find florists and romantic gift shops nearby using Overpass (OpenStreetMap)
let map = L.map('map', {zoomControl: true}).setView([20,0], 2);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

const statusEl = document.getElementById('status');
const resultsList = document.getElementById('resultsList');
const radiusEl = document.getElementById('radius');
const findBtn = document.getElementById('findBtn');
const addressInput = document.getElementById('addressInput');

let userLatLng = null;
let markersLayer = L.layerGroup().addTo(map);

// Unified Find flow: if address provided, geocode and search; otherwise try geolocation then search
findBtn.addEventListener('click', async ()=>{
  const q = addressInput.value.trim();
  const radius = parseInt(radiusEl.value,10);
  const categories = Array.from(document.querySelectorAll('.categories input:checked')).map(i=>i.value);
  if(categories.length===0) return setStatus('Choose at least one category');

  if(q){
    setStatus('Geocoding address…');
    try{
      const url = 'https://nominatim.openstreetmap.org/search?format=json&q='+encodeURIComponent(q);
      const res = await fetch(url, {headers:{'Accept':'application/json'}});
      const data = await res.json();
      if(!data || data.length===0) return setStatus('Address not found');
      const loc = data[0];
      userLatLng = [parseFloat(loc.lat), parseFloat(loc.lon)];
      map.setView(userLatLng, 15);
      L.circleMarker(userLatLng, {radius:8, color:'#c94457', fill:true, fillOpacity:0.9}).addTo(map);
      runOverpassSearch(userLatLng[0], userLatLng[1], radius, categories);
    }catch(e){ setStatus('Geocoding failed'); }
  } else {
    setStatus('Getting current location…');
    if(!navigator.geolocation){ setStatus('Geolocation not supported'); return; }
    navigator.geolocation.getCurrentPosition(pos=>{
      const {latitude, longitude} = pos.coords;
      userLatLng = [latitude, longitude];
      map.setView(userLatLng, 15);
      L.circleMarker(userLatLng, {radius:8, color:'#c94457', fill:true, fillOpacity:0.9}).addTo(map);
      runOverpassSearch(userLatLng[0], userLatLng[1], radius, categories);
    }, err=>{ setStatus('Could not get location: '+err.message); }, {timeout:10000});
  }
});

function setStatus(s){ statusEl.textContent = s; }

function buildOverpassQuery(lat, lon, radius, cats){
  // Build a union of node/way/relation queries for the selected tags
  const parts = [];
  for(const tag of cats){
    const [k,v] = tag.split('=');
    parts.push(`node(around:${radius},${lat},${lon})[${k}=${v}];`);
    parts.push(`way(around:${radius},${lat},${lon})[${k}=${v}];`);
    parts.push(`relation(around:${radius},${lat},${lon})[${k}=${v}];`);
  }
  const body = `[
out:json][timeout:25];(${parts.join('')});out center;`;
  return body;
}

async function runOverpassSearch(lat, lon, radius, categories){
  setStatus('Searching nearby places…');
  markersLayer.clearLayers();
  resultsList.innerHTML = '';
  try{
    const query = buildOverpassQuery(lat, lon, radius, categories);
    const url = 'https://overpass-api.de/api/interpreter';
    const res = await fetch(url, {method:'POST', body: query});
    if(!res.ok) throw new Error('Overpass error');
    const data = await res.json();
    const elements = data.elements || [];
    if(elements.length===0) { setStatus('No results found'); return; }

    // Convert elements into places with coordinates
    const places = elements.map(el=>{
      let latlon = null;
      if(el.type==='node'){ latlon = [el.lat, el.lon]; }
      else if(el.type==='way' || el.type==='relation'){
        if(el.center) latlon = [el.center.lat, el.center.lon];
      }
      return latlon ? {id:el.id, type:el.type, latlon, tags:el.tags||{}} : null;
    }).filter(Boolean);

    // Sort by distance
    places.forEach(p => p.distance = haversineDistance([lat,lon], p.latlon));
    places.sort((a,b)=>a.distance-b.distance);

    // Add markers and list items. Use colored circle markers per category for a stylish UI.
    places.forEach((p, idx)=>{
      const category = (p.tags.shop || p.tags['amenity'] || '').toLowerCase();
      const color = colorForCategory(category);
      const marker = L.circleMarker(p.latlon, {radius:8, color:color, fill:true, fillOpacity:0.95}).addTo(markersLayer);
      const title = p.tags.name || (p.tags.shop || 'Shop');
      const meta = [];
      if(p.tags['addr:street']) meta.push(p.tags['addr:street']);
      if(p.tags['addr:housenumber']) meta.push(p.tags['addr:housenumber']);
      const phone = p.tags.phone || p.tags['contact:phone'] || '';
      const website = p.tags.website || p.tags['contact:website'] || '';
  const iconId = iconForCategory(category);
  let popupHtml = `<div style="display:flex;align-items:center;gap:8px;"><svg class="icon" width="20" height="20"><use href="#${iconId}"/></svg><strong>${escapeHtml(title)}</strong></div><div class="place-meta">${escapeHtml(p.tags.shop||'')}</div>`;
      if(meta.length) popupHtml += `<div>${escapeHtml(meta.join(', '))}</div>`;
      if(phone) popupHtml += `<div>Phone: ${escapeHtml(phone)}</div>`;
      if(website) popupHtml += `<div><a href="${escapeHtml(website)}" target="_blank">Website</a></div>`;
      marker.bindPopup(popupHtml);
      marker.on('click', ()=> highlightListItem(idx));

      const li = document.createElement('li');
      const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.latlon[0]+','+p.latlon[1])}`;
      li.innerHTML = `<div style="display:flex;align-items:center;gap:8px;">
          <svg class="icon" width="20" height="20"><use href="#${iconId}"/></svg>
          <div>
            <div class="place-title">${escapeHtml(title)}</div>
            <div class="place-meta">${formatDistance(p.distance)} • ${escapeHtml(p.tags.shop||'')}</div>
          </div>
        </div>
        <div>
          <button class="small-btn" onclick="window.open('${directionsUrl}')">Directions</button>
        </div>`;
      resultsList.appendChild(li);
      // attach reference for highlight
      li.dataset.index = idx;
      li.addEventListener('click', ()=>{ map.setView(p.latlon, 17); marker.openPopup(); });
    });

    setStatus(`${places.length} result(s) — click a marker or list item for details`);
    // fit bounds
    const group = L.featureGroup(markersLayer.getLayers());
    if(group.getLayers().length) map.fitBounds(group.getBounds().pad(0.2));
  }catch(e){
    console.error(e);
    setStatus('Search failed — try again later');
  }
}

function highlightListItem(idx){
  const items = resultsList.querySelectorAll('li');
  items.forEach((it,i)=> it.style.background = (i===idx? '#fff4f6':'transparent'));
}

function formatDistance(m){
  if(m>=1000) return (m/1000).toFixed(1)+' km';
  return Math.round(m)+' m';
}

function haversineDistance(a, b){
  // returns meters
  const R = 6371000;
  const toRad = x => x * Math.PI / 180;
  const dLat = toRad(b[0]-a[0]);
  const dLon = toRad(b[1]-a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const sinDlat = Math.sin(dLat/2), sinDlon = Math.sin(dLon/2);
  const aa = sinDlat*sinDlat + Math.cos(lat1)*Math.cos(lat2)*sinDlon*sinDlon;
  const c = 2 * Math.atan2(Math.sqrt(aa), Math.sqrt(1-aa));
  return R * c;
}

function escapeHtml(s){ if(!s) return ''; return String(s).replace(/[&<>\"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

// Small initial hint marker: center on a friendly place
map.setView([51.505, -0.09], 13);
setStatus('Idle — set your location to start');

// Color mapping for categories
function colorForCategory(cat){
  if(!cat) return '#7a7a7a';
  if(cat.includes('florist')) return '#c94457';
  if(cat.includes('gift')) return '#7b61ff';
  if(cat.includes('confectionery') || cat.includes('chocolate')) return '#e07b5d';
  if(cat.includes('cosmetics') || cat.includes('perfume')) return '#ff6fbf';
  if(cat.includes('supermarket')) return '#36a169';
  if(cat.includes('convenience')) return '#51a3a3';
  if(cat.includes('greengrocer')) return '#62b34a';
  return '#7a7a7a';
}

function iconForCategory(cat){
  if(!cat) return 'icon-store';
  if(cat.includes('florist')) return 'icon-flower';
  if(cat.includes('gift')) return 'icon-gift';
  if(cat.includes('confectionery') || cat.includes('chocolate')) return 'icon-chocolate';
  if(cat.includes('cosmetics') || cat.includes('perfume')) return 'icon-perfume';
  if(cat.includes('supermarket')) return 'icon-supermarket';
  if(cat.includes('convenience')) return 'icon-store';
  if(cat.includes('greengrocer')) return 'icon-greengrocer';
  return 'icon-store';
}
