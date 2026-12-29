import { webFrame } from 'electron';

/**
 * Sandboxed document-start preload for WebContentsView tabs.
 * MUST NOT import relative modules because Electron sandboxed preloads
 * only allow require('electron').
 */
const YT_EARLY_HIDE_CSS = [
  '#player-ads,#masthead-ad,.ytp-ad-overlay-container,.ytp-ad-image-overlay,',
  '.ytp-ad-overlay-slot,.ytp-ad-text-overlay,.ytp-ad-player-overlay-instream-info,',
  '.ytp-ad-visit-advertiser-button,.ytp-ad-badge,.ytp-ad-info-dialog-container,',
  '.ytp-ad-action-interstitial,.ytp-ad-feedback-dialog-container,',
  'ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-display-ad-renderer,',
  'ytd-rich-item-renderer:has(ytd-ad-slot-renderer),ytd-reel-video-renderer:has(ytd-ad-slot-renderer),',
  'ytd-promoted-sparkles-web-renderer,ytd-promoted-video-renderer,ytd-banner-promo-renderer,',
  'ytd-statement-banner-renderer,ytd-enforcement-message-view-model,',
  'tp-yt-paper-dialog:has(ytd-enforcement-message-view-model),',
  'ytd-consent-bump-v2-lightbox,tp-yt-paper-dialog:has(ytd-consent-bump-v2-lightbox),',
  'yt-mealbar-promo-renderer,ytd-mealbar-promo-renderer,',
  'tp-yt-paper-dialog:has(yt-mealbar-promo-renderer),ytm-mealbar-promo-renderer,',
  'ytm-ad-slot-renderer,ytm-rich-item-renderer:has(ytm-ad-slot-renderer),',
  'ytm-promoted-sparkles-web-renderer,ytm-companion-ad-renderer,ytm-promoted-video-renderer,',
  'ytm-open-app-button,[aria-label="Open App"],a[href*="play.google.com/store/apps/details?id=com.google.android.youtube"]',
  '{display:none!important;visibility:hidden!important;height:0!important;pointer-events:none!important}',
  'html,body{color-scheme:dark}',
  '.ytp-ad-module,.video-ads{opacity:0!important;pointer-events:none!important}',
  '.html5-video-player.ad-showing video,.html5-video-player.ad-interrupting video{opacity:0!important}',
].join('');

try {
  const host = window.location.hostname;
  if (/(^|\.)youtube\.com$/i.test(host)) {
    try {
      webFrame.insertCSS(YT_EARLY_HIDE_CSS);
    } catch {
      // Ignore early CSS injection failure
    }

    const script = `(function(){
if(window.__privaYTStart)return;
window.__privaYTStart=1;
var prune=function(obj){
  if(!obj||typeof obj!=='object')return obj;
  try{
    if('adPlacements' in obj)delete obj.adPlacements;
    if('playerAds' in obj)delete obj.playerAds;
    if('adSlots' in obj)delete obj.adSlots;
    if('adBreakHeartbeatParams' in obj)delete obj.adBreakHeartbeatParams;
    if('adBreakParams' in obj)delete obj.adBreakParams;
    if(obj.playerResponse&&typeof obj.playerResponse==='object'){
      delete obj.playerResponse.adPlacements;
      delete obj.playerResponse.playerAds;
      delete obj.playerResponse.adSlots;
      delete obj.playerResponse.adBreakHeartbeatParams;
      delete obj.playerResponse.adBreakParams;
    }
  }catch(e){}
  return obj;
};
try{
  var sp=window.Screen&&window.Screen.prototype;
  if(sp){
    var dw=Object.getOwnPropertyDescriptor(sp,'width');
    var dh=Object.getOwnPropertyDescriptor(sp,'height');
    var daw=Object.getOwnPropertyDescriptor(sp,'availWidth');
    var dah=Object.getOwnPropertyDescriptor(sp,'availHeight');
    var isSmallWindow=function(){
      if(!dw||!dh||!dw.get||!dh.get)return false;
      var rw=dw.get.call(window.screen);
      var rh=dh.get.call(window.screen);
      var ow=window.outerWidth||window.innerWidth||0;
      var oh=window.outerHeight||window.innerHeight||0;
      return ow>0&&oh>0&&(ow*oh)<(rw*rh*0.55);
    };
    if(dw&&dw.configurable&&dw.get){
      Object.defineProperty(sp,'width',{configurable:true,enumerable:true,get:function(){return isSmallWindow()?(window.outerWidth||window.innerWidth):dw.get.call(this);}});
    }
    if(dh&&dh.configurable&&dh.get){
      Object.defineProperty(sp,'height',{configurable:true,enumerable:true,get:function(){return isSmallWindow()?(window.outerHeight||window.innerHeight):dh.get.call(this);}});
    }
    if(daw&&daw.configurable&&daw.get){
      Object.defineProperty(sp,'availWidth',{configurable:true,enumerable:true,get:function(){return isSmallWindow()?(window.outerWidth||window.innerWidth):daw.get.call(this);}});
    }
    if(dah&&dah.configurable&&dah.get){
      Object.defineProperty(sp,'availHeight',{configurable:true,enumerable:true,get:function(){return isSmallWindow()?(window.outerHeight||window.innerHeight):dah.get.call(this);}});
    }
  }
}catch(e){}
try{
  var _ytIPR=window.ytInitialPlayerResponse?prune(window.ytInitialPlayerResponse):undefined;
  Object.defineProperty(window,'ytInitialPlayerResponse',{
    configurable:true,
    enumerable:true,
    get:function(){return _ytIPR;},
    set:function(val){_ytIPR=prune(val);}
  });
}catch(e){}
try{
  var _origParse=JSON.parse;
  JSON.parse=function(){
    var res=_origParse.apply(this,arguments);
    if(res&&typeof res==='object'&&('adPlacements' in res||'playerAds' in res||'adSlots' in res||'playerResponse' in res)){
      prune(res);
    }
    return res;
  };
}catch(e){}
try{
  var _origJson=Response.prototype.json;
  Response.prototype.json=function(){
    return _origJson.apply(this,arguments).then(function(data){
      if(data&&typeof data==='object'&&('adPlacements' in data||'playerAds' in data||'adSlots' in data||'playerResponse' in data)){
        prune(data);
      }
      return data;
    });
  };
}catch(e){}
})();`;
    void webFrame.executeJavaScript(script, false).catch(() => {});
  }
} catch {
  // Ignore preload errors on non-standard URLs
}
