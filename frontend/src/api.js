export async function api(path,method='GET',body){
 const response=await fetch('/api'+path,{method,credentials:'same-origin',...(method==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body??{})})});
 const data=await response.json().catch(()=>({error:'The server returned an invalid response.'}));
 if(!response.ok)throw new Error(data.error||'Something went wrong.');
 return data;
}
