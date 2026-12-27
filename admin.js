(() => {
  const cfg = window.TRIPPERS_CONFIG || {};
  const $ = id => document.getElementById(id);
  const loginPanel = $('login-panel'), dashboard = $('dashboard');
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
    $('login-message').textContent = 'Configuration Supabase manquante dans config.js.';
    return;
  }
  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const bucket = 'Trip-photos', MAX_PHOTOS = 6, MAX_BYTES = 5 * 1024 * 1024;
  let currentPhotos = [];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const message = (id, txt, bad=false) => { $(id).textContent = txt; $(id).className = 'form-message ' + (bad ? 'error' : 'success'); };
  const pathFromUrl = url => { const marker=`/storage/v1/object/public/${bucket}/`; const i=(url||'').indexOf(marker); return i<0?null:decodeURIComponent(url.slice(i+marker.length).split('?')[0]); };
  function renderPhotos() {
    $('existing-photos').innerHTML = currentPhotos.map(p => `<div class="admin-photo-item"><img src="${esc(p.image_url)}" alt="Photo du voyage"><label><input type="checkbox" data-remove-photo="${esc(p.id)}"> Supprimer</label></div>`).join('');
    updateCount();
  }
  function updateCount() {
    const removed=document.querySelectorAll('[data-remove-photo]:checked').length;
    $('photo-count').textContent = `${currentPhotos.length-removed} photo(s) conservée(s) + ${$('trip-images').files.length} nouvelle(s), sur 6 maximum.`;
  }
  $('existing-photos').addEventListener('change',updateCount);
  $('trip-images').addEventListener('change',()=>{
    const files=[...$('trip-images').files];
    if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type))){$('trip-images').value='';message('form-message','Formats acceptés : JPG, PNG ou WebP.',true);}
    else if(files.some(f=>f.size>MAX_BYTES)){$('trip-images').value='';message('form-message','Chaque photo doit faire 5 Mo maximum.',true);}
    updateCount();
  });
  async function showSession(session){loginPanel.hidden=!!session;dashboard.hidden=!session;if(session)await loadTrips();}
  db.auth.getSession().then(({data})=>showSession(data.session));
  db.auth.onAuthStateChange((_event,session)=>showSession(session));
  $('login-form').addEventListener('submit',async e=>{e.preventDefault();message('login-message','Connexion…');const {error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)message('login-message',error.message,true);});
  $('logout').addEventListener('click',()=>db.auth.signOut());
  async function loadTrips(){
    const {data,error}=await db.from('trips').select('*, trip_images(id,image_url,storage_path,sort_order)').order('created_at',{ascending:false});
    if(error){$('admin-trip-list').innerHTML=`<p class="form-message error">${esc(error.message)}</p>`;return;}
    $('admin-trip-list').innerHTML=data.length?data.map(t=>`<article class="admin-trip"><div><strong>${esc(t.title)}</strong><small>${esc(t.destination)} · ${Number(t.price_mad).toLocaleString('fr-FR')} DH · ${(t.trip_images||[]).length} photo(s) · ${t.published?'Publié':'Non publié'}</small></div><div class="admin-item-actions"><button data-edit="${t.id}" class="text-action">Modifier</button><button data-delete="${t.id}" class="text-action danger">Supprimer</button></div></article>`).join(''):'<p class="muted">Aucun voyage pour le moment.</p>';
    $('admin-trip-list').querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>editTrip(data.find(t=>t.id===b.dataset.edit))));
    $('admin-trip-list').querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>deleteTrip(b.dataset.delete)));
  }
  
function editTrip(t) {
  $('trip-id').value = t.id;
  $('trip-title').value = t.title || '';
  $('trip-destination').value = t.destination || '';
  $('trip-program').value = t.program || '';
  $('trip-price').value = t.price_mad ?? '';
  $('trip-start').value = t.start_date || '';
  $('trip-end').value = t.end_date || '';
  $('trip-description').value = t.description || '';
  $('trip-published').checked = !!t.published;

  currentPhotos = (t.trip_images || []).sort(
    (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
  );

  $('trip-images').value = '';
  renderPhotos();
  $('form-title').textContent = 'Modifier le voyage';
  $('cancel-edit').hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

  function resetForm(){ $('trip-form').reset();$('trip-id').value='';$('trip-published').checked=true;currentPhotos=[];$('existing-photos').innerHTML='';$('photo-count').textContent='Aucune photo sélectionnée.';$('form-title').textContent='Ajouter un voyage';$('cancel-edit').hidden=true; }
  $('cancel-edit').addEventListener('click',resetForm);
  $('trip-form').addEventListener('submit',async e=>{
    e.preventDefault();message('form-message','Enregistrement…');
    const id=$('trip-id').value, removeIds=[...document.querySelectorAll('[data-remove-photo]:checked')].map(x=>x.dataset.removePhoto), files=[...$('trip-images').files];
    const retained=currentPhotos.filter(p=>!removeIds.includes(String(p.id)));
    if(retained.length+files.length>MAX_PHOTOS){message('form-message','Maximum 6 photos par voyage.',true);return;}
    if(files.some(f=>f.size>MAX_BYTES||!['image/jpeg','image/png','image/webp'].includes(f.type))){message('form-message','Vérifiez le format et la taille des photos (5 Mo maximum).',true);return;}
    const payload={title:$('trip-title').value.trim(),destination:$('trip-destination').value.trim(),program:$('trip-program').value.trim(),price_mad:Number($('trip-price').value),start_date:$('trip-start').value||null,end_date:$('trip-end').value||null,description:$('trip-description').value.trim(),published:$('trip-published').checked};
    let tripId=id;
    if(id){const r=await db.from('trips').update(payload).eq('id',id);if(r.error){message('form-message',r.error.message,true);return;}}
    else{const r=await db.from('trips').insert({...payload,image_urls:[]}).select('id').single();if(r.error){message('form-message',r.error.message,true);return;}tripId=r.data.id;}
    const removed=currentPhotos.filter(p=>removeIds.includes(String(p.id)));
    const realRemoved=removed.filter(p=>p.id!=='legacy');
    if(realRemoved.length){const r=await db.from('trip_images').delete().in('id',realRemoved.map(p=>p.id));if(r.error){message('form-message',r.error.message,true);return;}}
    const removePaths=removed.map(p=>p.storage_path||pathFromUrl(p.image_url)).filter(Boolean);
    if(removePaths.length){const r=await db.storage.from(bucket).remove(removePaths);if(r.error){message('form-message','Suppression des photos à vérifier : '+r.error.message,true);return;}}
    const rows=retained.filter(p=>p.id!=='legacy').map((p,i)=>({trip_id:tripId,image_url:p.image_url,storage_path:p.storage_path||pathFromUrl(p.image_url),sort_order:i}));
    const uploaded=[];
    for(const file of files){const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=`${tripId}/${crypto.randomUUID()}.${ext}`;const up=await db.storage.from(bucket).upload(path,file,{upsert:false,contentType:file.type});if(up.error){if(uploaded.length)await db.storage.from(bucket).remove(uploaded);message('form-message',up.error.message,true);return;}uploaded.push(path);const url=db.storage.from(bucket).getPublicUrl(path).data.publicUrl;rows.push({trip_id:tripId,image_url:url,storage_path:path,sort_order:rows.length});}
    if(rows.length){const ins=await db.from('trip_images').upsert(rows,{onConflict:'trip_id,image_url',ignoreDuplicates:true});if(ins.error){if(uploaded.length)await db.storage.from(bucket).remove(uploaded);message('form-message',ins.error.message,true);return;}}
    const urls=rows.sort((a,b)=>a.sort_order-b.sort_order).map(r=>r.image_url);
    const upd=await db.from('trips').update({image_urls:urls}).eq('id',tripId);if(upd.error){message('form-message',upd.error.message,true);return;}
    resetForm();message('form-message','Voyage et galerie enregistrés avec succès.');await loadTrips();
  });
  async function deleteTrip(id){
    if(!confirm('Supprimer définitivement ce voyage et toutes ses photos ?'))return;
    const {data:photos,error}=await db.from('trip_images').select('storage_path').eq('trip_id',id);if(error){alert(error.message);return;}
    const paths=(photos||[]).map(p=>p.storage_path).filter(Boolean);
    const del=await db.from('trips').delete().eq('id',id);if(del.error){alert(del.error.message);return;}
    if(paths.length){const rm=await db.storage.from(bucket).remove(paths);if(rm.error)alert('Voyage supprimé, mais certaines photos restent dans le stockage : '+rm.error.message);}
    await loadTrips();
  }
})();
