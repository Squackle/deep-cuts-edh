/* Append a deploy id so long-lived Cache-Control still updates on the next publish. */
export function stampAssetUrl(url,version){
 if(!version||typeof url!=="string"||!url)return url;
 if(/^(?:[a-z]+:|\/\/)/i.test(url)&&!url.startsWith("/"))return url;
 if(!/\.(?:css|js|mjs|svg|woff2?)(?:$|[?#])/i.test(url))return url;
 if(/[?&]v=/.test(url))return url;
 const glue=url.includes("?")?"&":"?";
 return url+glue+"v="+encodeURIComponent(version);
}
