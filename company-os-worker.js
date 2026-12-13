/**
 * Malham AI Company OS — isolated Cloudflare Worker
 * Deploy as a NEW Worker. Do not replace the existing Noon/KUNZITA Worker.
 * Required bindings: AI (Workers AI), COMPANY_DB (KV namespace)
 * Required vars/secrets: APP_ORIGIN, COMPANY_API_KEY
 */
const MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const cors = (origin, env) => ({
  "Access-Control-Allow-Origin": origin === env.APP_ORIGIN ? origin : "null",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
});
function json(data, status, headers) {
  return new Response(JSON.stringify(data), {status, headers:{...headers,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
}
function b64url(bytes) { let x=""; for (const b of new Uint8Array(bytes)) x+=String.fromCharCode(b); return btoa(x).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_"); }
function unb64url(s) { const x=s.replace(/-/g,"+").replace(/_/g,"/"); return Uint8Array.from(atob(x+"=".repeat((4-x.length%4)%4)),c=>c.charCodeAt(0)); }
async function signature(secret,data) { const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]); return new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(data))); }
async function createSession(env) { const p=b64url(new TextEncoder().encode(JSON.stringify({email:"mulhamanis16@gmail.com",exp:Date.now()+604800000}))); return p+"."+b64url(await signature(env.SESSION_SECRET,p)); }
async function authorized(req,env) { const t=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,""); const a=t.split("."); if(a.length!==2||!env.SESSION_SECRET)return false; try { const e=await signature(env.SESSION_SECRET,a[0]); const v=unb64url(a[1]); if(e.length!==v.length)return false; let d=0; for(let i=0;i<e.length;i++)d|=e[i]^v[i]; if(d)return false; const p=JSON.parse(new TextDecoder().decode(unb64url(a[0]))); return p.email==="mulhamanis16@gmail.com"&&p.exp>Date.now(); } catch { return false; } }
function cleanText(v, max=5000) {
  return typeof v === "string" ? v.trim().slice(0,max) : "";
}
async function ask(env, system, user) {
  const out = await env.AI.run(MODEL, {
    messages: [{role:"system",content:system},{role:"user",content:user}],
    max_tokens: 900,
    temperature: 0.25
  });
  return cleanText(out?.response || out?.output_text || out?.result?.response || "", 12000);
}
const roles = {
  ceo: "أنت المدير التنفيذي. حلّل الطلب، حدد الهدف والخطوات والمخاطر، ولا تدّع تنفيذ أي إجراء خارجي.",
  sales: "أنت مسؤول المبيعات. حوّل المهمة إلى خطة مبيعات عملية، وحدد العميل المثالي والقيمة والعرض وخطوات التواصل. لا ترسل أي رسالة.",
  research: "أنت باحث السوق. ضع خطة بحث دقيقة، ميّز بين الحقائق والافتراضات، ولا تختلق أسماء شركات أو بيانات أو روابط أو مصادر. إذا لم تتوفر أداة بحث مباشر فصرّح بذلك.",
  qa: "أنت مراقب الجودة. دقّق المخرجات، اكشف الادعاءات غير المثبتة والمخاطر، واقترح تصحيحاً. لا تعتمد معلومات مختلقة."
};
export default {
 async fetch(request, env) {
   const origin = request.headers.get("Origin") || "";
   const headers = cors(origin, env);
   if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
   const url = new URL(request.url);
   if (url.pathname === "/api/health" && request.method === "GET") {
     return json({ok:true,service:"Malham AI Company OS",model:MODEL,ai:!!env.AI,storage:!!env.COMPANY_DB,googleAuth:!!env.GOOGLE_CLIENT_ID&&!!env.SESSION_SECRET,version:"1.0.0"},200,headers);
   }
   if (url.pathname === "/api/auth/google" && request.method === "POST") {
     if (!env.GOOGLE_CLIENT_ID || !env.SESSION_SECRET) return json({ok:false,error:"إعداد تسجيل Google غير مكتمل."},503,headers);
     let body; try { body=await request.json(); } catch { return json({ok:false,error:"بيانات الدخول غير صالحة."},400,headers); }
     const credential=cleanText(body?.credential,10000); if(!credential)return json({ok:false,error:"لم يصل رمز Google."},400,headers);
     try { const vr=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(credential)); if(!vr.ok)return json({ok:false,error:"تعذر التحقق من رمز Google."},401,headers); const c=await vr.json();
       if(c.aud!==env.GOOGLE_CLIENT_ID||c.email!=="mulhamanis16@gmail.com"||c.email_verified!=="true"||(c.iss!=="accounts.google.com"&&c.iss!=="https://accounts.google.com")||Number(c.exp)*1000<=Date.now())return json({ok:false,error:"هذا الحساب غير مخوّل."},403,headers);
       return json({ok:true,token:await createSession(env),email:c.email},200,headers);
     } catch { return json({ok:false,error:"فشل التحقق من Google."},502,headers); }
   }
   if (!await authorized(request,env)) return json({ok:false,error:"الجلسة غير صالحة أو انتهت. سجّل الدخول مجدداً."},401,headers);
   if (!env.AI || !env.COMPANY_DB) return json({ok:false,error:"يلزم ربط Workers AI وKV باسم AI وCOMPANY_DB."},503,headers);
   if (url.pathname === "/api/tasks" && request.method === "GET") {
     const page = await env.COMPANY_DB.list({prefix:"task:",limit:50});
     const items = await Promise.all(page.keys.map(k=>env.COMPANY_DB.get(k.name,"json")));
     return json({ok:true,tasks:items.filter(Boolean).sort((a,b)=>b.createdAt-a.createdAt)},200,headers);
   }
   if (url.pathname === "/api/library" && request.method === "GET") {
     const page = await env.COMPANY_DB.list({prefix:"library:",limit:100});
     const items = await Promise.all(page.keys.map(k=>env.COMPANY_DB.get(k.name,"json")));
     return json({ok:true,items:items.filter(Boolean).sort((a,b)=>b.createdAt-a.createdAt)},200,headers);
   }
   if (url.pathname === "/api/library" && request.method === "POST") {
     let body;
     try { body = await request.json(); } catch { return json({ok:false,error:"صيغة JSON غير صالحة."},400,headers); }
     const title = cleanText(body?.title,160);
     const content = cleanText(body?.content,12000);
     const category = cleanText(body?.category,60) || "ملاحظة";
     if (!title || !content) return json({ok:false,error:"العنوان والمحتوى مطلوبان."},400,headers);
     const item = {id:crypto.randomUUID(),title,content,category,createdAt:Date.now()};
     await env.COMPANY_DB.put("library:"+item.id,JSON.stringify(item),{expirationTtl:60*60*24*365});
     return json({ok:true,item},201,headers);
   }
   if (url.pathname === "/api/task" && request.method === "POST") {
     let body;
     try { body = await request.json(); } catch { return json({ok:false,error:"صيغة JSON غير صالحة."},400,headers); }
     const task = cleanText(body?.task,3000);
     if (task.length < 5) return json({ok:false,error:"اكتب مهمة أوضح (5 أحرف على الأقل)."},400,headers);
     const requested = ["sales","research","qa","auto"].includes(body?.assignee) ? body.assignee : "auto";
     const id = crypto.randomUUID();
     const record = {id,task,assignee:requested,status:"running",createdAt:Date.now(),steps:[]};
     await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
     try {
       const plan = await ask(env,roles.ceo,"مهمة المالك: "+task+"\nحدد خطة قصيرة والموظف الأنسب. لا تفترض توفر الإنترنت أو أدوات خارجية.");
       record.steps.push({role:"المدير التنفيذي",content:plan});
       const assigned = requested === "auto"
         ? (/مبيعات|بيع|عميل محتمل|sales/i.test(plan) ? "sales" : /جودة|تدقيق|مراجعة|qa/i.test(plan) ? "qa" : "research")
         : requested;
       record.assignee = assigned;
       const specialist = await ask(env,roles[assigned],"المهمة: "+task+"\\nخطة المدير التنفيذي: "+plan+"\\nنفّذ التحليل النصي المطلوب ضمن المعلومات المتاحة فقط.");
       record.steps.push({role:assigned==="sales"?"مسؤول المبيعات":assigned==="qa"?"مراقب الجودة":"باحث السوق",content:specialist});
       const review = await ask(env,roles.qa,"راجع هذه المهمة ومخرجاتها.\nالمهمة: "+task+"\nالمخرجات: "+specialist+"\nاذكر نقاط القوة والنواقص والادعاءات التي تحتاج تحققاً.");
       record.steps.push({role:"مراجعة الجودة",content:review});
       record.status="completed";
       record.result=specialist;
       record.qualityReview=review;
       record.disclaimer="تم إنشاء تحليل بواسطة النموذج. لم يتم إجراء بحث ويب مباشر أو إرسال رسائل أو تنفيذ إجراءات خارجية.";
       await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
       return json({ok:true,task:record},200,headers);
     } catch (e) {
       record.status="failed"; record.error="تعذر إكمال تشغيل النموذج: "+String(e?.message||e).slice(0,250);
       await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
       return json({ok:false,task:record,error:record.error},502,headers);
     }
   }
   return json({ok:false,error:"المسار غير موجود."},404,headers);
 }
};