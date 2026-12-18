/* Ko-fi is the only supporter destination. Payment and billing stay on Ko-fi. */
(()=>{"use strict";
 const config=window.DEEP_CUTS_SUPPORT||{};
 let url=null;
 try{const u=new URL(config.pageURL);if(u.protocol==="https:"&&u.hostname==="ko-fi.com"&&u.pathname==="/deepcutsedh")url=u.href}catch{}
 for(const a of document.querySelectorAll('a[href^="https://ko-fi.com/"]'))if(url)a.href=url;
})();
