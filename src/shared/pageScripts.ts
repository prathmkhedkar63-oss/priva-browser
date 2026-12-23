import { CMP_CONTAINER, CMP_REJECT, CMP_TEXT, STREAM_AD_HIDE, YT_HIDE, YT_SKIP } from './selectors';

export interface PageScriptOptions {
  adBlocking: boolean;
  youtubeAdRemoval: boolean;
  youtubeAutoSkip: boolean;
  cookieBannerReject: boolean;
  forceDarkSites?: boolean;
  /** Origins (e.g. https://example.com) where the script must not run. */
  skipOrigins?: string[];
  /** Origins where cosmetic DOM hiding is disabled (network-only safe mode). */
  cosmeticDisabledOrigins?: string[];
  /** Per-origin custom CSS selectors picked by the user to hide. */
  customCosmeticRules?: Record<string, string[]>;
}

/** Returns JS (as a string) to inject into every page; idempotent per document. */
export function buildPageScript(o: PageScriptOptions): string {
  const customRulesJson = JSON.stringify(o.customCosmeticRules ?? {});
  const cosmeticDisabledJson = JSON.stringify((o.cosmeticDisabledOrigins ?? []).map((x) => x.toLowerCase()));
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
if(window.__privaPS){if(typeof window.__privaRescan==='function')window.__privaRescan();return;}
window.__privaPS=1;
var AD=${o.adBlocking},YT=${o.youtubeAdRemoval},SK=${o.youtubeAutoSkip},CK=${o.cookieBannerReject};
var cosmeticDisabled=${cosmeticDisabledJson}.indexOf(location.origin.toLowerCase())>=0;
var isYouTubeHost=/(^|\\.)youtube\\.com$/i.test(location.hostname);
var baseCosmetic=(AD?${J(STREAM_AD_HIDE)}:[]).concat((YT&&isYouTubeHost)?${J(YT_HIDE)}:[]);
if((AD||YT)&&!cosmeticDisabled){
  try{
    var adStyle=document.createElement('style');
    adStyle.id='__priva_ad_hide';
    var customMap=${customRulesJson};
    var customSels=customMap[location.origin]||customMap[location.hostname]||[];
    var allHide=baseCosmetic.concat(customSels);
    if(allHide.length){
      adStyle.textContent=allHide.join(',')+'{display:none!important;visibility:hidden!important;height:0!important;pointer-events:none!important}'+(isYouTubeHost?' .ytp-ad-module,.video-ads{opacity:0!important;pointer-events:none!important} .html5-video-player.ad-showing video,.html5-video-player.ad-interrupting video{opacity:0!important}':'');
      (document.head||document.documentElement).appendChild(adStyle);
    }
  }catch(e){}
}
if(AD&&!cosmeticDisabled){
  var adSelectors=baseCosmetic;
  var isSafeToHide=function(el){
    if(!el||!el.isConnected||el.nodeType!==1)return false;
    var tag=el.tagName;
    if(tag==='HTML'||tag==='BODY'||tag==='MAIN'||tag==='ARTICLE'||tag==='HEADER'||tag==='NAV'||tag==='VIDEO'||tag==='FORM')return false;
    if(el.id==='movie_player'||(el.classList&&typeof el.classList.contains==='function'&&el.classList.contains('html5-video-player')))return false;
    if(el.querySelector&&el.querySelector('video,main,article'))return false;
    if((el.textContent||'').length>600)return false;
    return true;
  };
  var hideAd=function(el,selector){
    if(!isSafeToHide(el))return;
    if(el.dataset){if(el.dataset.privaHidden)return;el.dataset.privaHidden='1';}
    else if(el.__privaHidden)return;
    el.__privaHidden=true;
    if(el.setAttribute)el.setAttribute('aria-hidden','true');
    if(el.style&&el.style.setProperty){
      el.style.setProperty('display','none','important');
      el.style.setProperty('visibility','hidden','important');
      el.style.setProperty('pointer-events','none','important');
    }
    try{console.info('__priva:filter:'+JSON.stringify({action:'collapse-ad-element',selector:selector,timestamp:new Date().toISOString()}));}catch(e){}
  };
  var okSel=[];
  (function(){var probe=document.createElement('div');if(!probe||typeof probe.matches!=='function'){okSel=adSelectors.slice();return;}for(var q=0;q<adSelectors.length;q++){try{probe.matches(adSelectors[q]);okSel.push(adSelectors[q]);}catch(e){}}})();
  var groups=[],groupArr=[];for(var g=0;g<okSel.length;g+=20){var part=okSel.slice(g,g+20);groupArr.push(part);groups.push(part.join(','));}
  var whichSel=function(el,gi){var arr=groupArr[gi];for(var w=0;w<arr.length;w++){try{if(el.matches(arr[w]))return arr[w];}catch(e){}}return groups[gi];};
  var scanAds=function(root){
    if(!root||!groups.length)return;
    for(var i=0;i<groups.length;i++){
      try{
        if(root.nodeType===1&&root.matches(groups[i]))hideAd(root,whichSel(root,i));
        if(root.querySelectorAll){
          var matches=root.querySelectorAll(groups[i]);
          for(var m=0;m<matches.length;m++)hideAd(matches[m],whichSel(matches[m],i));
        }
      }catch(e){}
    }
  };
  scanAds(document);
  window.__privaRescan=function(){scanAds(document);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){scanAds(document);},{once:true});
  window.addEventListener('load',function(){scanAds(document);},{once:true});
  window.addEventListener('yt-navigate-finish',function(){scanAds(document);});
  if(typeof MutationObserver==='function'&&!isYouTubeHost){
    var pendingNodes=[];var pendingSet=typeof Set==='function'?new Set():null;var scanScheduled=false;
    var flushScan=function(){
      scanScheduled=false;
      var batch=pendingNodes.splice(0,pendingNodes.length);
      if(pendingSet)pendingSet.clear();
      if(batch.length>150){scanAds(document);return;}
      for(var k=0;k<batch.length;k++)if(batch[k].isConnected)scanAds(batch[k]);
    };
    var adObserver=new MutationObserver(function(records){
      for(var r=0;r<records.length;r++){
        var rec=records[r];
        if(rec.type==='attributes'){
          if(rec.target.dataset&&rec.target.dataset.privaHidden)continue;
          if(pendingSet){if(pendingSet.has(rec.target))continue;pendingSet.add(rec.target);}
          pendingNodes.push(rec.target);
        }else for(var n=0;n<rec.addedNodes.length;n++){var an=rec.addedNodes[n];if(an.nodeType===1&&!(pendingSet&&pendingSet.has(an))){if(pendingSet)pendingSet.add(an);pendingNodes.push(an);}}
      }
      if(pendingNodes.length&&!scanScheduled){
        scanScheduled=true;
        (window.requestIdleCallback?function(f){window.requestIdleCallback(f,{timeout:300});}:(window.requestAnimationFrame||setTimeout))(flushScan,16);
      }
    });
    adObserver.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','id','src','data-ad-slot','data-ad-unit','data-google-query-id']});
  }
}
if(AD||YT){
  try{
    var _origOpen=window.open;
    var popRx=/(popads|popcash|exoclick|exosrv|magsrv|realsrv|adsterra|propellerads|monetag|clickadu|hilltopads|highperformanceformat|effectivegatecpm|profitabledisplaynetwork|profitableratecpm|onclick|topcreativeformat|alwingulla|thaudray|gloaphoo|dolohen|adcash|yllix|admaven|trafficjunky|juicyads|trafficstars|plugrush|zeroredirect|revcontent|doubleclick)/i;
    var emitPopup=function(reason,targetUrl){
      try{console.info('__priva:popup:'+JSON.stringify({reason:reason,url:String(targetUrl||''),origin:location.origin,timestamp:Date.now()}));}catch(e){}
    };
    window.open=function(u,t,f){
      try{
        var urlStr=typeof u==='string'?u:'';
        var hasGesture=(typeof navigator!=='undefined'&&navigator.userActivation)?navigator.userActivation.isActive:true;
        if(urlStr&&popRx.test(urlStr)){emitPopup('ad-network-popup',urlStr);return null;}
        if(!hasGesture){emitPopup('unrequested-popup',urlStr||'about:blank');return null;}
        if(!urlStr||urlStr==='about:blank'){
          var w=_origOpen.apply(this,arguments);
          if(w){emitPopup('blank-popunder-guard','about:blank');}
          return w;
        }
      }catch(e){}
      return _origOpen.apply(this,arguments);
    };
    // Neutralize transparent full-screen click-hijack overlays on every site (zero-reflow fast path for normal UI)
    document.addEventListener('click',function(e){
      try{
        var el=e.target;
        if(!el||el.nodeType!==1)return;
        var tag=el.tagName;
        if(tag==='A'||tag==='BUTTON'||tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||tag==='LABEL'||tag==='VIDEO'||tag==='IMG'||tag==='SVG'||tag==='PATH')return;
        if((el.textContent||'').trim().length>0)return;
        var st=window.getComputedStyle(el);
        var z=parseInt(st.zIndex,10)||0;
        if(z<999||(st.position!=='fixed'&&st.position!=='absolute'))return;
        var op=parseFloat(st.opacity);
        var isInvisible=op<0.05||st.backgroundColor==='rgba(0, 0, 0, 0)';
        if(!isInvisible)return;
        var rect=el.getBoundingClientRect();
        if(rect.width>=window.innerWidth*0.8&&rect.height>=window.innerHeight*0.8){
          e.preventDefault();e.stopPropagation();
          el.style.setProperty('pointer-events','none','important');
          el.style.setProperty('display','none','important');
          emitPopup('click-hijack-overlay',el.getAttribute('href')||location.href);
        }
      }catch(err){}
    },true);
  }catch(e){}
}
if(YT||SK){
  var isYT=/(^|\\.)youtube\\.com$/.test(location.hostname);
  var skipSel=${J(YT_SKIP.join(','))};
  var lastYTStatus='';
  var emitYTStatus=function(st,msg){
    if(st===lastYTStatus&&!msg)return;
    lastYTStatus=st;
    try{console.info('__priva:yt-status:'+JSON.stringify({status:st,message:msg||''}));}catch(e){}
  };
  var checkYT=function(){
    if(document.hidden)return;
    try{
      if(isYT){
        if(window.__privaYTSafeMode)return;
        var enf=document.querySelector('ytd-enforcement-message-view-model');
        if(enf){var dlg=enf.closest('tp-yt-paper-dialog')||enf;dlg.remove();console.debug('__priva:ad');}
        var p=document.querySelector('.html5-video-player');
        var v=p?p.querySelector('video'):document.querySelector('video');
        if(v&&v.error){
          window.__privaYTSafeMode=1;
          var s1=document.getElementById('__priva_ad_hide');if(s1)s1.remove();
          var s2=document.getElementById('__priva_yt_early_hide');if(s2)s2.remove();
          emitYTStatus('safe-mode','Video element error detected; switched to safe mode.');
          return;
        }
        var adShowing=Boolean(p&&(p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting')));
        if(!adShowing){
          if(v&&v.readyState>=1){
            emitYTStatus('healthy');
            try{
              v.preservesPitch=true;
              if(typeof navigator!=='undefined'&&navigator.mediaSession){
                var ms=navigator.mediaSession;
                var titleEl=document.querySelector('h1.ytd-watch-metadata,h2.slim-video-information-title,.slim-video-information-title');
                var chanEl=document.querySelector('#channel-name a,.slim-owner-icon-and-title .yt-core-attributed-string');
                var tTxt=(titleEl&&titleEl.textContent?titleEl.textContent.trim():'')||document.title.replace(/ - YouTube$/i,'');
                var cTxt=(chanEl&&chanEl.textContent?chanEl.textContent.trim():'')||'YouTube';
                if(typeof MediaMetadata==='function'&&(!ms.metadata||ms.metadata.title!==tTxt)){
                  ms.metadata=new MediaMetadata({title:tTxt,artist:cTxt,album:'PRIVA Native YouTube'});
                }
                if(!v.__privaMS){
                  v.__privaMS=1;
                  try{ms.setActionHandler('play',function(){void v.play();});}catch(e){}
                  try{ms.setActionHandler('pause',function(){v.pause();});}catch(e){}
                  try{ms.setActionHandler('seekbackward',function(d){v.currentTime=Math.max(0,v.currentTime-((d&&d.seekOffset)||10));});}catch(e){}
                  try{ms.setActionHandler('seekforward',function(d){v.currentTime=Math.min(v.duration||v.currentTime+10,v.currentTime+((d&&d.seekOffset)||10));});}catch(e){}
                }
              }
            }catch(e){}
          }
          if(v&&v.__pa){
            v.__pa=0;
            v.__paSeeked=0;
            if(typeof v.__pm==='boolean')v.muted=v.__pm;
            if(typeof v.__pr==='number')v.playbackRate=v.__pr;
          }
          return;
        }
        if(SK){
          var sb=document.querySelector(skipSel);
          var btn=sb?(sb.tagName==='BUTTON'?sb:(sb.closest?sb.closest('button'):null)):null;
          if(btn){btn.click();console.debug('__priva:ad');}
        }
        if(SK&&v){
          if(!v.__pa){v.__pm=v.muted;v.__pr=v.playbackRate||1;v.__pa=1;console.debug('__priva:ad');}
          v.muted=true;v.playbackRate=16;
          if(v.readyState>=3&&!v.paused&&isFinite(v.duration)&&v.duration>0.5&&v.duration<=180&&v.currentTime<v.duration-0.5&&!v.__paSeeked){
            v.__paSeeked=1;
            try{
              var bufEnd=v.buffered&&v.buffered.length?v.buffered.end(v.buffered.length-1):0;
              if(bufEnd>=v.duration-1)v.currentTime=v.duration-0.25;
            }catch(e){}
          }
          if(!v.__paRaf&&typeof requestAnimationFrame==='function'){
            v.__paRaf=1;
            var step=function(){
              var pl=document.querySelector('.html5-video-player');
              if(!pl||!(pl.classList.contains('ad-showing')||pl.classList.contains('ad-interrupting'))){v.__paRaf=0;checkYT();return;}
              var b=document.querySelector(skipSel);
              var bt=b?(b.tagName==='BUTTON'?b:(b.closest?b.closest('button'):null)):null;
              if(bt)bt.click();
              requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          }
        }
      }else if(SK){
        var adWrap=document.querySelector('.vjs-ad-playing,.ima-ad-container,.jw-flag-ads,[data-a-target="video-ad-label"],.ad-showing');
        if(adWrap){
          var sb2=document.querySelector(skipSel);
          var btn2=sb2?(sb2.tagName==='BUTTON'?sb2:(sb2.closest?sb2.closest('button'):null)):null;
          if(btn2&&(btn2.offsetParent!==null||(btn2.getBoundingClientRect&&btn2.getBoundingClientRect().width>0))){btn2.click();console.debug('__priva:ad');return;}
          var av=adWrap.tagName==='VIDEO'?adWrap:(adWrap.querySelector('video')||document.querySelector('video'));
          if(av&&isFinite(av.duration)&&av.duration>0&&av.duration<=180){
            if(!av.__pa){av.__pm=av.muted;av.__pr=av.playbackRate||1;av.__pa=1;console.debug('__priva:ad');}
            av.muted=true;av.playbackRate=16;
            try{av.currentTime=Math.max(av.currentTime,av.duration-0.1);}catch(e){}
          }
        }
      }
    }catch(e){}
  };
  checkYT();
  setInterval(checkYT,250);
  if(isYT){
    window.addEventListener('yt-navigate-finish',checkYT);
    window.addEventListener('yt-page-data-updated',checkYT);
    if(typeof MutationObserver==='function'){
      var ytObs=new MutationObserver(function(){
        var p=document.querySelector('.html5-video-player');
        if(p&&(p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting')))checkYT();
      });
      ytObs.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    }
  }
}
if(CK&&!isYouTubeHost){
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
    if(prevEl!==t){prevEl=t;prevOutline=t.style.outline||'';t.style.outline='2px solid #5AA9FF';}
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
