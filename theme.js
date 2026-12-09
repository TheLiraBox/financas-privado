try{const t=localStorage.getItem('fb.theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-fb',t)}catch(e){}
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
