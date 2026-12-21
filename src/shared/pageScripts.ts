import { CMP_CONTAINER, CMP_REJECT, CMP_TEXT, STREAM_AD_HIDE, YT_HIDE, YT_SKIP } from './selectors';

export interface PageScriptOptions {
  adBlocking: boolean;
  youtubeAdRemoval: boolean;
  youtubeAutoSkip: boolean;
  cookieBannerReject: boolean;
  forceDarkSites?: boolean;
  /** Origins (e.g. https://example.com) where the script must not run. */
  skipOrigins?: string[];
  /** Per-origin custom CSS selectors picked by the user to hide. */
  customCosmeticRules?: Record<string, string[]>;
}

/** Returns JS (as a string) to inject into every page; idempotent per document. */
export function buildPageScript(o: PageScriptOptions): string {
  const customRulesJson = JSON.stringify(o.customCosmeticRules ?? {});
  const hasAny =
    o.adBlocking ||
    o.youtubeAdRemoval ||
    o.youtubeAutoSkip ||
    o.cookieBannerReject ||
    o.forceDarkSites ||
    Object.keys(o.customCosmeticRules ?? {}).length > 0;
  const J = JSON.stringify;
  return `(function(){
var skip=${J(o.skipOrigins ?? [])};
if(skip.indexOf(location.origin.toLowerCase())>=0)return;
var FD=${Boolean(o.forceDarkSites)};
try{
  var existingDark=document.getElementById('__priva_dark');
  if(FD&&!existingDark){
    var dStyle=document.createElement('style');
    dStyle.id='__priva_dark';
    dStyle.textContent='html{filter:invert(0.92) hue-rotate(180deg)!important;background:#0a0a0d!important}img,video,picture,canvas,svg,iframe,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}';
    (document.head||document.documentElement).appendChild(dStyle);
  }else if(!FD&&existingDark){
    existingDark.remove();
  }
}catch(e){}
if(!${hasAny})return;
if(window.__privaPS)return;
window.__privaPS=1;
var AD=${o.adBlocking},YT=${o.youtubeAdRemoval},SK=${o.youtubeAutoSkip},CK=${o.cookieBannerReject};
if(AD||YT){
  try{
    var adStyle=document.createElement('style');
    adStyle.id='__priva_ad_hide';
    var customMap=${customRulesJson};
    var customSels=customMap[location.origin]||customMap[location.hostname]||[];
    var allHide=${J([...YT_HIDE, ...STREAM_AD_HIDE])}.concat(customSels);
    adStyle.textContent=allHide.join(',')+'{display:none!important}';
    (document.head||document.documentElement).appendChild(adStyle);
  }catch(e){}
}
if(AD){
  var adSelectors=${J([...YT_HIDE, ...STREAM_AD_HIDE])};
  var lastRemovedBySelectorAndPath=new Map(),initialAdScan=true;
  var nodePath=function(el){var parts=[];while(el&&el.nodeType===1&&parts.length<8){var part=el.tagName.toLowerCase();if(el.id)part+='#'+el.id;else if(el.classList&&el.classList.length)part+='.'+Array.from(el.classList).slice(0,3).join('.');var parent=el.parentElement;if(parent){var siblings=Array.from(parent.children).filter(function(n){return n.tagName===el.tagName;});if(siblings.length>1)part+=':nth-of-type('+(siblings.indexOf(el)+1)+')';}parts.unshift(part);el=parent;}return parts.join(' > ');};
  var removeAd=function(el,selector,trigger){
    if(!el||!el.isConnected||el===document.documentElement||el===document.body)return;
    var now=Date.now(),path=nodePath(el),key=selector+'|'+path,previous=lastRemovedBySelectorAndPath.get(key);
    var source=document.currentScript&&document.currentScript.src||null;
    var record={action:'remove-ad-element',selector:selector,path:path,timestamp:new Date(now).toISOString(),trigger:trigger,selectorReappearedWithin5Seconds:!initialAdScan&&Boolean(previous&&now-previous<5000),sourceScript:source,sourceAttribution:source?'current-script':'unavailable'};
    lastRemovedBySelectorAndPath.set(key,now);
    try{console.info('__priva:filter:'+JSON.stringify(record));}catch(e){}
    el.remove();
  };
  var scanAds=function(root,trigger){
    if(!root)return;
    for(var i=0;i<adSelectors.length;i++){
      var selector=adSelectors[i];
      try{
        if(root.nodeType===1&&root.matches(selector))removeAd(root,selector,trigger);
        if(root.querySelectorAll)Array.from(root.querySelectorAll(selector)).forEach(function(el){removeAd(el,selector,trigger);});
      }catch(e){try{console.warn('__priva:filter:'+JSON.stringify({action:'ad-scan-error',selector:selector,trigger:trigger,message:String(e),timestamp:new Date().toISOString()}));}catch(logError){}}
    }
    var survivors=[];
    for(var j=0;j<adSelectors.length;j++){
      var remainingSelector=adSelectors[j];
      try{
        if(root.nodeType===1&&root.isConnected&&root.matches(remainingSelector))survivors.push({selector:remainingSelector,path:nodePath(root)});
        if(root.querySelectorAll)Array.from(root.querySelectorAll(remainingSelector)).forEach(function(el){if(el.isConnected)survivors.push({selector:remainingSelector,path:nodePath(el)});});
      }catch(e){}
    }
    if(root===document||survivors.length){
      try{console.info('__priva:filter:'+JSON.stringify({action:'ad-scan-complete',trigger:trigger,survivors:survivors,timestamp:new Date().toISOString()}));}catch(e){}
    }
  };
  scanAds(document,'initial');
  initialAdScan=false;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){scanAds(document,'dom-content-loaded');},{once:true});
  window.addEventListener('load',function(){scanAds(document,'load');},{once:true});
  if(typeof MutationObserver==='function'){
    var adObserver=new MutationObserver(function(records){records.forEach(function(record){if(record.type==='attributes'||record.type==='characterData')scanAds(record.target.nodeType===3?record.target.parentElement:record.target,record.type==='attributes'?'attribute-change':'text-change');else record.addedNodes.forEach(function(node){scanAds(node,'mutation');});});});
    adObserver.observe(document.documentElement,{childList:true,subtree:true,attributes:true,characterData:true,attributeFilter:['class','id','src','data-ad-slot','data-ad-unit','data-a-target','data-test-selector','data-google-query-id']});
  }
}
if(AD||YT){
  try{
    var _origOpen=window.open;
    var popRx=/(popads|popcash|exoclick|exosrv|magsrv|realsrv|adsterra|propellerads|monetag|clickadu|hilltopads|highperformanceformat|effectivegatecpm|profitabledisplaynetwork|profitableratecpm|onclick|topcreativeformat|alwingulla|thaudray|gloaphoo|dolohen|adcash|yllix|admaven|trafficjunky|juicyads|trafficstars|plugrush|zeroredirect|revcontent|doubleclick)/i;
    window.open=function(u,t,f){
      try{if(typeof u==='string'&&popRx.test(u)){console.info('__priva:filter:'+JSON.stringify({action:'block-window-open',url:u,rule:'known-popunder-provider',timestamp:new Date().toISOString()}));return null;}}catch(e){}
      return _origOpen.apply(this,arguments);
    };
  }catch(e){}
}
if(YT||SK){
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
        var v=p?p.querySelector('video'):null;
        if(!p||!p.classList.contains('ad-showing')){
          if(v&&v.__pa){
            v.__pa=0;
            if(typeof v.__pm==='boolean')v.muted=v.__pm;
            if(typeof v.__pr==='number')v.playbackRate=v.__pr;
          }
          return;
        }
        if(SK&&v&&isFinite(v.duration)&&v.duration>0){
          if(!v.__pa){v.__pm=v.muted;v.__pr=v.playbackRate||1;v.__pa=1;console.debug('__priva:ad');}
          v.muted=true;v.playbackRate=16;
          try{v.currentTime=v.duration;}catch(e){}
        }
      }else if(SK){
        var adWrap=document.querySelector('.vjs-ad-playing,.ima-ad-container,.jw-flag-ads,[data-a-target="video-ad-label"],.ad-showing');
        if(adWrap){
          var av=adWrap.tagName==='VIDEO'?adWrap:(adWrap.querySelector('video')||document.querySelector('video'));
          if(av&&isFinite(av.duration)&&av.duration>0&&av.duration<=180){
            if(!av.__pa){av.__pm=av.muted;av.__pr=av.playbackRate||1;av.__pa=1;console.debug('__priva:ad');}
            av.muted=true;av.playbackRate=16;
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

export function buildReaderExtractScript(): string {
  return `(function(){
  try{
    var root=document.querySelector('article,main,[role="main"],.post-content,.article-body,.entry-content')||document.body;
    if(!root)return JSON.stringify(null);
    var clone=root.cloneNode(true);
    var bad=clone.querySelectorAll('script,style,noscript,iframe,nav,footer,aside,form,.ad,.ads,.advertisement');
    for(var i=0;i<bad.length;i++)bad[i].remove();
    var text=(clone.innerText||clone.textContent||'').trim();
    var words=text?text.split(/\\s+/).length:0;
    var readTimeMin=Math.max(1,Math.round(words/220));
    var titleEl=document.querySelector('h1')||document.querySelector('title');
    var title=(titleEl&&titleEl.textContent?titleEl.textContent:document.title)||location.hostname;
    var bylineEl=document.querySelector('[rel="author"],.byline,.author');
    return JSON.stringify({
      title:title.trim(),
      byline:bylineEl&&bylineEl.textContent?bylineEl.textContent.trim():'',
      siteName:location.hostname,
      url:location.href,
      contentHtml:clone.innerHTML,
      textContent:text,
      readTimeMin:readTimeMin
    });
  }catch(e){return JSON.stringify(null);}
})()`;
}

export function buildElementPickerScript(): string {
  return `(function(){
  if(window.__privaPicking)return 'active';
  window.__privaPicking=true;
  var prevEl=null,prevOutline='';
  var cssPath=function(el){
    if(!el||el.nodeType!==1)return '';
    if(el.id)return '#'+CSS.escape(el.id);
    var parts=[];
    while(el&&el.nodeType===1&&el!==document.body&&parts.length<5){
      var p=el.tagName.toLowerCase();
      if(el.classList&&el.classList.length){
        var cls=Array.from(el.classList).filter(function(c){return c&&c.length<30;}).slice(0,2);
        if(cls.length)p+='.'+cls.map(function(c){return CSS.escape(c);}).join('.');
      }
      parts.unshift(p);
      el=el.parentElement;
    }
    return parts.join(' > ');
  };
  var cleanup=function(){
    window.__privaPicking=false;
    if(prevEl)prevEl.style.outline=prevOutline;
    document.removeEventListener('click',onClick,true);
    document.removeEventListener('touchstart',onTouch,true);
  };
  var onTouch=function(e){
    var t=e.target;
    if(!t||t===document.body||t===document.documentElement)return;
    if(prevEl&&prevEl!==t)prevEl.style.outline=prevOutline;
    if(prevEl!==t){prevEl=t;prevOutline=t.style.outline||'';t.style.outline='2px solid #A855F7';}
  };
  var onClick=function(e){
    e.preventDefault();e.stopPropagation();
    var t=e.target;
    var sel=cssPath(t);
    cleanup();
    if(sel){t.style.setProperty('display','none','important');window.__privaLastPickedSelector=sel;}
  };
  document.addEventListener('touchstart',onTouch,true);
  document.addEventListener('click',onClick,true);
  return 'started';
})()`;
}
