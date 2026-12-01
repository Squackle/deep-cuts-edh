/* Optional profile key and one 401 retry. The retry drops the explicit
   Bearer token so a still-valid HttpOnly device cookie can succeed. */
const PROFILE_KEY=/^dcprofile1_[a-f0-9]{32}_[a-f0-9]{64}$/;
export function readProfileKey(){
 try{
  const candidate=sessionStorage.getItem("dc-profile-key")||localStorage.getItem("dc-profile-key")||"";
  return PROFILE_KEY.test(candidate)?candidate:"";
 }catch{return ""}
}
export async function fetchRetryingUnauthorized(url,options,key){
 let response=await fetch(url,options);
 if(response.status===401&&key){
  const headers=new Headers(options.headers||{});
  headers.delete("Authorization");
  response=await fetch(url,{...options,headers});
 }
 return response;
}
