import { CMP_CONTAINER, CMP_REJECT, CMP_TEXT, STREAM_AD_HIDE, YT_HIDE, YT_SKIP } from './selectors';

export interface PageScriptOptions {
  youtubeAdRemoval: boolean;
  youtubeAutoSkip: boolean;
  cookieBannerReject: boolean;
  forceDarkSites?: boolean;
  /** Origins (e.g. https://example.com) where the script must not run. */
  skipOrigins?: string[];
}

/** Returns JS (as a string) to inject into every page; idempotent per document. */
export function buildPageScript(o: PageScriptOptions): string {
  if (!o.youtubeAdRemoval && !o.youtubeAutoSkip && !o.cookieBannerReject && !o.forceDarkSites) return '';
  const J = JSON.stringify;
  return `(function(){
if(window.__privaPS)return;
var skip=${J(o.skipOrigins ?? [])};
if(skip.indexOf(location.origin.toLowerCase())>=0)return;
window.__privaPS=1;
var YT=${o.youtubeAdRemoval},SK=${o.youtubeAutoSkip},CK=${o.cookieBannerReject},FD=${Boolean(o.forceDarkSites)};
if(FD){
  try{
    var dStyle=document.createElement('style');
    dStyle.id='__priva_dark';
    dStyle.textContent='html{filter:invert(0.92) hue-rotate(180deg)!important;background:#0a0a0d!important}img,video,picture,canvas,svg,iframe,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}';
    (document.head||document.documentElement).appendChild(dStyle);
  }catch(e){}
}
if(YT||SK){
  if(YT){
    var allHide=${J([...YT_HIDE, ...STREAM_AD_HIDE].join(',') + '{display:none!important}')};
    var s=document.createElement('style');s.textContent=allHide;
    (document.head||document.documentElement).appendChild(s);
  }
  var isYT=/(^|\\.)youtube\\.com$/.test(location.hostname);
  var skipSel=${J(YT_SKIP.join(','))};
  setInterval(function(){
    try{
      if(SK){
        var sb=document.querySelector(skipSel);
        if(sb&&sb.offsetParent!==null){sb.click();console.debug('__priva:ad');return;}
      }
      if(isYT){
        var p=document.querySelector('.html5-video-player');
        if(!p||!p.classList.contains('ad-showing'))return;
        var v=p.querySelector('video');
        if(SK&&v&&isFinite(v.duration)&&v.duration>0){v.muted=true;v.playbackRate=16;if(!v.__pa){v.__pa=1;console.debug('__priva:ad');}v.currentTime=v.duration;}
      }else if(SK){
        // Generic streaming pre-roll ad detector (Video.js, JW Player, IMA, Twitch-like wrappers)
        var adWrap=document.querySelector('.vjs-ad-playing,.ima-ad-container,.jw-flag-ads,[data-a-target="video-ad-label"],.ad-showing');
        if(adWrap){
          var av=adWrap.tagName==='VIDEO'?adWrap:(adWrap.querySelector('video')||document.querySelector('video'));
          if(av&&isFinite(av.duration)&&av.duration>0&&av.duration<=180){
            av.muted=true;av.playbackRate=16;
            if(!av.__pa){av.__pa=1;console.debug('__priva:ad');}
            try{av.currentTime=Math.max(av.currentTime,av.duration-0.1);}catch(e){}
          }
        }
      }
    }catch(e){}
  },250);
}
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
