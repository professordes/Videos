'use strict';

const hills = window.hills;
const search = document.querySelector('#search');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const markerLayer = L.layerGroup();
const bounds = L.latLngBounds(hills.map(hill => [hill.lat,hill.lon]));
const map = L.map('map', { preferCanvas: true, scrollWheelZoom: false });
map.setView(bounds.getCenter(), 6);
const formatDate = new Intl.DateTimeFormat('en-GB', {dateStyle:'long',timeZone:'UTC'});
const normalise = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/['’]/g,'');
const height = hill => `${hill.height.toLocaleString('en-GB')} m`;
const markers = new Map();
let selectedId;

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
}).addTo(map);
L.control.scale({imperial:false}).addTo(map);
markerLayer.addTo(map);

function fitAll() {
  const frame = map.getContainer();
  // An embedded map can start hidden or with a provisional size.
  if (frame.clientWidth < 160 || frame.clientHeight < 160) return false;
  map.invalidateSize({animate:false});
  map.fitBounds(bounds,{padding:[24,24],maxZoom:8,animate:false});
  return true;
}

const reset = L.control({position:'topleft'});
reset.onAdd = () => {
  const frame = L.DomUtil.create('div','leaflet-bar');
  const link = L.DomUtil.create('a','',frame);
  link.href = '#map';
  link.textContent = '⌂';
  link.title = 'Show all Scotland';
  link.setAttribute('aria-label','Show all Scotland');
  L.DomEvent.disableClickPropagation(frame);
  L.DomEvent.on(link,'click',event => {
    event.preventDefault();
    map.closePopup();
    fitAll();
  });
  return frame;
};
reset.addTo(map);

function element(tag,text,cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function hillDetails(hill) {
  const details = element('article',null,'summit');
  details.append(element('h2',hill.name),element('p',height(hill)));
  details.append(element('p',hill.region,'region'));
  const dates = hill.dates?.map(iso => formatDate.format(new Date(iso))).join(' · ');
  details.append(element('p',dates ? `Climbed ${dates}` : 'No climb recorded'));
  if (hill.sourceDate) {
    details.append(element('p',`Year inferred from the log. Spreadsheet entry: ${hill.sourceDate}.`,'date-note'));
  }
  if (hill.photo) {
    const photoLink = element('a');
    photoLink.href = hill.photo;
    photoLink.target = '_blank';
    photoLink.rel = 'noopener';
    photoLink.title = 'Open photo in a new tab';
    const photo = element('img');
    photo.src = hill.photo;
    photo.alt = `Climb photo for ${hill.name}`;
    photoLink.append(photo);
    details.append(photoLink);
  }
  return details;
}

for (const hill of hills) {
  const marker = L.marker([hill.lat,hill.lon], {
    icon:L.divIcon({className:`summit-pin${hill.dates ? ' done' : ''}`,iconSize:[12,12]}),
    title:hill.name,alt:hill.name
  });
  marker.bindPopup(() => hillDetails(hill),{minWidth:200,maxWidth:270,maxHeight:255,keepInView:true,autoPanPadding:[12,12]});
  marker.on('popupopen',() => {
    selectedId = hill.id;
    marker.getElement()?.classList.add('selected');
    results.querySelector(`[data-id="${hill.id}"]`)?.setAttribute('aria-current','true');
  });
  marker.on('popupclose',() => {
    if (selectedId === hill.id) selectedId = undefined;
    marker.getElement()?.classList.remove('selected');
    results.querySelector(`[data-id="${hill.id}"]`)?.removeAttribute('aria-current');
  });
  markers.set(hill.id,marker);
}

function render() {
  const query = normalise(search.value).trim();
  const terms = query.split(/\s+/);
  const matches = value => terms.every(term => normalise(value).includes(term));
  const nameMatches = hill => matches(hill.name) || matches(hill.logName || '');
  const shown = hills.filter(hill =>
    (status.value === 'all' || (status.value === 'climbed') === Boolean(hill.dates)) &&
    (nameMatches(hill) || matches(hill.region))
  );
  if (query) {
    const rank = hill => {
      if ([hill.name,hill.logName].some(name => name && normalise(name).includes(query))) return 2;
      return Number(nameMatches(hill));
    };
    shown.sort((a,b) => rank(b) - rank(a));
  }
  const shownIds = new Set(shown.map(hill => hill.id));
  const list = document.createDocumentFragment();
  for (const [id,marker] of markers) {
    if (shownIds.has(id)) markerLayer.addLayer(marker);
    else markerLayer.removeLayer(marker);
  }
  for (const hill of shown) {
    const button = element('button');
    button.type = 'button';
    button.dataset.id = hill.id;
    if (selectedId === hill.id) button.setAttribute('aria-current','true');
    const dot = element('span',null,hill.dates ? 'dot done' : 'dot');
    dot.setAttribute('aria-hidden','true');
    button.append(dot,document.createTextNode(hill.name),element('small',`${height(hill)} · ${hill.region}`));
    button.addEventListener('click',() => {
      const marker = markers.get(hill.id);
      map.setView(marker.getLatLng(),Math.max(map.getZoom(),10),{animate:false});
      marker.openPopup();
      if (matchMedia('(max-width: 680px)').matches) {
        map.getContainer().scrollIntoView({block:'nearest'});
      }
    });
    const item = element('li');
    item.append(button);
    list.append(item);
  }
  if (!shown.length) list.append(element('li','No matching hills.','empty'));
  results.replaceChildren(list);
}
search.addEventListener('input',render);
status.addEventListener('change',render);
document.querySelector('#progress').textContent = `${hills.filter(hill => hill.dates).length} of ${hills.length} climbed`;
if (!fitAll() && typeof ResizeObserver !== 'undefined') {
  const initialFit = new ResizeObserver(() => {
    if (fitAll()) initialFit.disconnect();
  });
  initialFit.observe(map.getContainer());
}
render();
