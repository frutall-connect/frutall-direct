self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let data={title:'Hortofrut360 Connect',body:'Tienes un aviso nuevo.',url:'/connect'};
 try{if(event.data) data={...data,...event.data.json()}}catch{}
 event.waitUntil(self.registration.showNotification(data.title,{body:data.body,icon:'/icon-192.png',data:{url:'/connect'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async windows=>{
  for(const w of windows){if(new URL(w.url).origin===self.location.origin){await w.navigate('/connect');return w.focus()}}
  return self.clients.openWindow('/connect');
 }));
});
