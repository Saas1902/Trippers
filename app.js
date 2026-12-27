(() => {
  const cfg = window.TRIPPERS_CONFIG || {};
  const configured = cfg.supabaseUrl?.includes('supabase.co') && cfg.supabaseAnonKey && !cfg.supabaseAnonKey.includes('VOTRE_');
  const grid = document.getElementById('trip-grid');
  document.getElementById('year').textContent = new Date().getFullYear();
  if (!configured || !window.supabase) {
    grid.innerHTML = '<div class="setup-notice"><strong>Votre vitrine TRIPPERS est prête.</strong><br>Les voyages apparaîtront ici après la configuration de Supabase. Consultez le fichier README pour terminer l’installation.</div>';
    return;
  }
  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function loadTrips() {
    const { data, error } = await db.from('trips').select('*, trip_images(id,image_url,sort_order)').eq('published', true).order('created_at', {ascending:false});
    if (error) { grid.innerHTML = '<p class="empty">Impossible de charger les voyages pour le moment. Vérifiez la configuration SQL.</p>'; return; }
    if (!data?.length) { grid.innerHTML = ''; document.getElementById('empty-state').hidden = false; return; }
    grid.innerHTML = data.map(t => {
      const photos = (t.trip_images || []).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)).map(x=>x.image_url).filter(Boolean);
      if (!photos.length && Array.isArray(t.image_urls)) photos.push(...t.image_urls);
      const photoMarkup = photos.length ? `<div class="trip-gallery"><img class="trip-gallery-main" src="${esc(photos[0])}" alt="${esc(t.title)}" loading="lazy">${photos.length>1?`<div class="trip-gallery-thumbs">${photos.map((url,i)=>`<button type="button" class="${i===0?'active':''}" data-photo="${i}" aria-label="Voir la photo ${i+1}"><img src="${esc(url)}" alt=""></button>`).join('')}</div>`:''}</div>` : '<div class="photo-placeholder">TRIPPERS</div>';
      return `<article class="trip-card">${photoMarkup}<div class="trip-info"><p class="trip-destination">${esc(t.destination)}</p><h3>${esc(t.title)}</h3><p class="trip-description">${esc(t.description || '')}</p><div class="trip-meta"><span>${esc(t.start_date ? new Date(t.start_date+'T00:00:00').toLocaleDateString('fr-FR') : 'Dates sur demande')}${t.end_date ? ' – '+esc(new Date(t.end_date+'T00:00:00').toLocaleDateString('fr-FR')) : ''}</span><strong>${Number(t.price_mad).toLocaleString('fr-FR')} DH</strong></div><a class="trip-link" href="programme.html?id=${encodeURIComponent(t.id)}">Le programme en détail ↗</a><a class="trip-link" href="https://wa.me/212660058166?text=${encodeURIComponent('Bonjour TRIPPERS, je souhaite avoir des informations sur : ' + t.title)}" target="_blank" rel="noreferrer">Demander des informations ↗</a></div></article>`;
    }).join('');
    grid.querySelectorAll('.trip-gallery').forEach(gallery => {
      const main = gallery.querySelector('.trip-gallery-main');
      gallery.querySelectorAll('[data-photo]').forEach(btn => btn.addEventListener('click', () => {
        const img = btn.querySelector('img'); main.src = img.src;
        gallery.querySelectorAll('[data-photo]').forEach(b=>b.classList.toggle('active',b===btn));
      }));
    });
  }
  loadTrips();
})();
