import { CMP_CONTAINER, CMP_REJECT, CMP_TEXT, YT_HIDE, YT_SKIP } from './selectors';

export interface PageScriptOptions {
  youtubeAdRemoval: boolean;
  youtubeAutoSkip: boolean;
  cookieBannerReject: boolean;
  /** Origins (e.g. https://example.com) where the script must not run. */
  skipOrigins?: string[];
}

/** Returns JS (as a string) to inject into every page; idempotent per document. */
export function buildPageScript(o: PageScriptOptions): string {
  if (!o.youtubeAdRemoval && !o.youtubeAutoSkip && !o.cookieBannerReject) return '';
  const J = JSON.stringify;
  return `(function(){
if(window.__privaPS)return;
var skip=${J(o.skipOrigins ?? [])};
if(skip.indexOf(location.origin.toLowerCase())>=0)return;
window.__privaPS=1;
var YT=${o.youtubeAdRemoval},SK=${o.youtubeAutoSkip},CK=${o.cookieBannerReject};
if((YT||SK)&&/(^|\\.)youtube\\.com$/.test(location.hostname)){
if(YT){var s=document.createElement('style');s.textContent=${J(YT_HIDE.join(',') + '{display:none!important}')};
(document.head||document.documentElement).appendChild(s);}
setInterval(function(){
var p=document.querySelector('.html5-video-player');
if(!p||!p.classList.contains('ad-showing'))return;
var b=document.querySelector(${J(YT_SKIP.join(','))});
if(SK&&b){b.click();console.debug('__priva:ad');return;}
var v=p.querySelector('video');
if(SK&&v&&isFinite(v.duration)&&v.duration>0){v.muted=true;v.playbackRate=16;if(!v.__pa){v.__pa=1;console.debug('__priva:ad');}v.currentTime=v.duration;}
},300);}
if(CK){
var sel=${J(CMP_REJECT)},rx=new RegExp(${J(CMP_TEXT)},'i'),iv=0;
var tick=function(){try{
for(var i=0;i<sel.length;i++){var e=document.querySelector(sel[i]);if(e&&e.offsetParent!==null){e.click();console.debug('__priva:cmp');return true;}}
var bs=document.querySelectorAll('button,a[role=button],[role=button]');
for(var j=0;j<bs.length;j++){var t=(bs[j].textContent||'').trim();
if(t.length<32&&rx.test(t)&&bs[j].closest(${J(CMP_CONTAINER)})){bs[j].click();console.debug('__priva:cmp');return true;}}
}catch(e){}return false;};
var run=function(){clearInterval(iv);var n=0;iv=setInterval(function(){if(tick()||++n>40)clearInterval(iv);},500);};
run();
window.addEventListener('popstate',run);window.addEventListener('yt-navigate-finish',run);
}
})();`;
}
