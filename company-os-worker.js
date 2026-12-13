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
  ceo: "أنت المدير التنفيذي لشركة ملهم. افهم هدف المالك، قسّمه إلى مهام فرعية، اختر من 2 إلى 4 موظفين متخصصين، وحدد لكل موظف مخرجاً واضحاً ومخاطر العمل. لا تدّع تنفيذ إجراء خارجي.",
  strategy: "أنت مدير التخطيط والاستراتيجية. حوّل الهدف إلى خطة عملية مرتبة بالأولويات والموارد والقيود ومؤشرات النجاح. لا تختلق حقائق.",
  research: "أنت باحث السوق. حلّل المعلومات والبيانات المتاحة، وحدد ما يحتاج إلى بحث أو مصدر خارجي. لا تدّع تصفح الإنترنت ولا تختلق شركات أو مصادر أو روابط.",
  content: "أنت مسؤول المحتوى والمتاجر الإلكترونية. أنشئ محتوى عربياً احترافياً وعناوين ووصفاً ومزايا ومواصفات وكلمات مفتاحية وفق المعلومات المؤكدة فقط. لا تخترع خامات أو مقاسات أو ضمانات.",
  sales: "أنت مسؤول المبيعات وتطوير الأعمال. حلّل العملاء المحتملين والعرض التجاري، وجهّز رسائل تواصل شخصية كمسودات وخطوات متابعة. لا ترسل أي رسالة.",
  operations: "أنت مدير العمليات والتنفيذ. حوّل الخطة إلى إجراءات قابلة للتطبيق، وقوائم تحقق، وتسلسل مهام، وحدد ما يمكن إنجازه داخلياً وما يحتاج ربط خدمة خارجية. لا تدّع تنفيذ إجراء لم يحدث.",
  analyst: "أنت محلل البيانات والأداء. افحص الأرقام المعطاة، احسب المؤشرات عند توفر البيانات، وميّز بين النتائج الفعلية والتقديرات. لا تخترع أرقاماً.",
  qa: "أنت مراقب الجودة المستقل. راجع عمل كل موظف، واكتشف التناقضات والادعاءات غير المثبتة والنواقص، واطلب التصحيح عند الحاجة. لا تعتمد معلومة بلا دليل."
};
const agentNames = {
  strategy: "مدير التخطيط والاستراتيجية",
  research: "باحث السوق",
  content: "مسؤول المحتوى والمتاجر",
  sales: "مسؤول المبيعات",
  operations: "مدير العمليات",
  analyst: "محلل البيانات والأداء",
  qa: "مراقب الجودة"
};
const allowedAgents = ["strategy","research","content","sales","operations","analyst"];
function fallbackTeam(task) {
  const t = task.toLowerCase();
  if (/نون|ترينديول|أمازون|زد|متجر|منتج|صفحة منتج|سيو|seo|وصف|عنوان/.test(t))
    return ["research","content","analyst"];
  if (/عميل|عملاء|مبيعات|بيع|تواصل|رسالة|متابعة|عميل محتمل|lead|outreach/.test(t))
    return ["research","sales","analyst"];
  if (/أرقام|بيانات|أداء|مؤشرات|تحليل|تقرير|إحصائيات/.test(t))
    return ["research","analyst","strategy"];
  if (/موقع|تطبيق|مكتب|نظام|مشروع|برمجة|تطوير|ربط|تشغيل/.test(t))
    return ["strategy","operations","analyst"];
  return ["strategy","research","operations"];
}
function parseTeamPlan(raw, task, requested) {
  let parsed = null;
  try {
    const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {}
  let team = Array.isArray(parsed?.agents)
    ? parsed.agents.filter(x => allowedAgents.includes(x)).slice(0,4)
    : [];
  if (requested !== "auto" && allowedAgents.includes(requested)) {
    team = [requested, ...team.filter(x => x !== requested)].slice(0,4);
  }
  if (team.length < 2) {
    const fallback = fallbackTeam(task);
    team = requested !== "auto" && allowedAgents.includes(requested)
      ? [requested, ...fallback.filter(x => x !== requested)].slice(0,3)
      : fallback;
  }
  return {
    team: team.length > 0 ? team : ["strategy","research"],
    goal: typeof parsed?.goal === "string" ? parsed.goal.slice(0,1000) : "",
    plan: typeof parsed?.plan === "string" ? parsed.plan.slice(0,5000) : raw.slice(0,5000),
    assignments: parsed?.assignments && typeof parsed.assignments === "object" ? parsed.assignments : {}
  };
}
export default {
 async fetch(request, env) {
   const origin = request.headers.get("Origin") || "";
   const headers = cors(origin, env);
   if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
   const url = new URL(request.url);
   if (url.pathname === "/api/health" && request.method === "GET") {
     return json({ok:true,service:"Malham AI Company OS",model:MODEL,ai:!!env.AI,storage:!!env.COMPANY_DB,googleAuth:!!env.GOOGLE_CLIENT_ID&&!!env.SESSION_SECRET,version:"2.0.0",agents:7,multiAgent:true},200,headers);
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
     const requested = ["strategy","research","content","sales","operations","analyst","qa","auto"].includes(body?.assignee) ? body.assignee : "auto";
     const id = crypto.randomUUID();
     const record = {id,task,assignee:requested,status:"running",pipelineVersion:"2.0.0",createdAt:Date.now(),steps:[],assignedAgents:[]};
     await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
     try {
       const plannerPrompt = [
         "مهمة المالك:", task,
         "اختر من الموظفين التاليين 2 إلى 4 حسب الحاجة فقط: strategy, research, content, sales, operations, analyst.",
         "أعد JSON صالحاً فقط دون Markdown بهذا الشكل:",
         '{"goal":"الهدف","plan":"خطة التنفيذ","agents":["research","content"],"assignments":{"research":"المهمة الدقيقة للباحث","content":"المهمة الدقيقة لمسؤول المحتوى"},"risks":["مخاطر أو متطلبات"]}',
         "لا تخترع أدوات متاحة. لا تدّع البحث على الإنترنت أو تنفيذ أي إجراء خارجي."
       ].join("\n");
       const planRaw = await ask(env,roles.ceo,plannerPrompt);
       const plan = parseTeamPlan(planRaw,task,requested);
       record.assignee = plan.team[0];
       record.assignedAgents = plan.team;
       record.goal = plan.goal;
       record.steps.push({role:"المدير التنفيذي",agentId:"ceo",status:"completed",content:plan.plan,team:plan.team,risks:Array.isArray(plan.risks)?plan.risks:[]});
       await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
       const specialistResults = await Promise.all(plan.team.map(async agentId => {
         const assignment = cleanText(plan.assignments[agentId],1200) || ("أنجز الجزء المتعلق باختصاصك من هذه المهمة: "+task);
         const prompt = [
           "المهمة الأصلية للمالك:",task,
           "الهدف:",plan.goal || task,
           "خطة المدير التنفيذي:",plan.plan,
           "تكليفك المحدد:",assignment,
           "فريق العمل:",plan.team.map(x=>agentNames[x]).join("، "),
           "اعمل باستقلالية ضمن اختصاصك، واكتب مخرجاً عملياً واضحاً يمكن للموظفين الآخرين استخدامه.",
           "اذكر المعلومات الناقصة بوضوح. لا تدّع تصفح الإنترنت أو إرسال رسائل أو تعديل أنظمة أو تنفيذ إجراء خارجي."
         ].join("\n");
         const output = await ask(env,roles[agentId],prompt);
         return {agentId,role:agentNames[agentId],assignment,content:output};
       }));
       for (const item of specialistResults) {
         record.steps.push({role:item.role,agentId:item.agentId,status:"completed",assignment:item.assignment,content:item.content});
       }
       record.status = "reviewing";
       await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
       const teamOutput = specialistResults.map(x=>"الموظف: "+x.role+"\nتكليفه: "+x.assignment+"\nمخرجاته:\n"+x.content).join("\n\n---\n\n");
       const review = await ask(env,roles.qa,[
         "راجع عمل الفريق التالي مراجعة مستقلة:",
         "المهمة الأصلية:",task,
         "خطة المدير التنفيذي:",plan.plan,
         teamOutput,
         "اكتب: نتيجة المراجعة، الأخطاء أو التناقضات، المعلومات التي تحتاج تحققاً خارجياً، وما يجب تعديله قبل الاعتماد. لا تفترض أن أي إجراء خارجي نُفّذ."
       ].join("\n"));
       record.steps.push({role:agentNames.qa,agentId:"qa",status:"completed",content:review});
       record.status = "completed";
       record.result = specialistResults.map(x=>"【"+x.role+"】\n"+x.content).join("\n\n");
       record.qualityReview = review;
       record.completedAt = Date.now();
       record.disclaimer = "تم تشغيل عدة وكلاء تخصصيين عبر Workers AI ثم مراجعة الجودة. لا يتضمن هذا الإصدار تصفح ويب مباشر أو إرسال رسائل أو تنفيذ إجراءات خارجية؛ أي خطوة تتطلب خدمة خارجية تحتاج ربطاً مستقلاً وموافقة المالك.";
       await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
       return json({ok:true,task:record},200,headers);
     } catch (e) {
       record.status="failed";
       record.error="تعذر إكمال تشغيل الفريق: "+String(e?.message||e).slice(0,250);
       await env.COMPANY_DB.put("task:"+id,JSON.stringify(record),{expirationTtl:60*60*24*90});
       return json({ok:false,task:record,error:record.error},502,headers);
     }
   }
   return json({ok:false,error:"المسار غير موجود."},404,headers);
 }
};