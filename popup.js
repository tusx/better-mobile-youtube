'use strict';
(async () => {
  for (const id of ['quality']) for (const cap of BMYCore.caps) {
    const option = document.createElement('option'); option.value=cap; option.textContent=cap==='auto'?'Auto':`${cap}p`; document.getElementById(id).append(option);
  }
  let settings=BMYCore.normalize((await browser.storage.local.get('settings')).settings);
  function renderSettings() {
    for(const [key,value] of Object.entries(settings)) {
      const input=document.getElementById(key); if(!input)continue;
      if (['speed','shortsSpeed'].includes(key) && input.tagName === 'SELECT') {
        let option = Array.from(input.options).find(option => Number(option.value) === value);
        if (!option) {
          option = new Option(String(value), String(value));
          input.add(option);
        }
        input.value = option.value;
        continue;
      }
      if(input.type==='checkbox')input.checked=value;
      else input.value=key==='captions'?(value===null?'native':value?'on':'off'):String(value);
    }
  }
  renderSettings();
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    settings = BMYCore.normalize(changes.settings.newValue);
    renderSettings();
  });
  document.querySelector('main').addEventListener('change', async event => {
    const el=event.target; if(!Object.hasOwn(settings,el.id))return;
    settings[el.id]=el.type==='checkbox'?el.checked:el.id==='captions'?(el.value==='native'?null:el.value==='on'):['speed','shortsSpeed'].includes(el.id)?Number(el.value):el.value;
    settings=BMYCore.normalize(settings);
    try {const latest=await browser.storage.local.get('settings');settings=BMYCore.normalize({...latest.settings,[el.id]:settings[el.id]});await browser.storage.local.set({settings});document.getElementById('status').textContent='Saved';}
    catch {document.getElementById('status').textContent='Could not save. Please try again.';}
  });
})();
