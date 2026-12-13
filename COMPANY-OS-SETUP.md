# تشغيل محرك مكتب ملهم — نشر آلي عبر GitHub Actions

## العزل والأمان
هذا Worker جديد مستقل باسم `malham-company-os`. لا تستبدل ولا تعدّل Worker المتجر الحالي `bold-bush-b254` ولا أسرار Noon الموجودة فيه.

## المطلوب مرة واحدة

### 1) إنشاء Cloudflare API Token
من Cloudflare افتح My Profile → API Tokens → Create Token.
استخدم قالب **Edit Cloudflare Workers** إن كان متاحاً، وقيّد Account إلى حسابك فقط. تأكد أن الصلاحيات تشمل:
- Workers Scripts: Edit (إنشاء ونشر Worker جديد؛ قد يتطلب دور Admin على مستوى Workers حسب إعدادات الحساب).
- Workers KV Storage: Edit.
- Account Settings: Read.
- Workers AI: Read إذا ظهر ضمن الصلاحيات المتاحة.

لا تستخدم Global API Key. لا ترسل التوكن في المحادثة.

### 2) معرفة Account ID
من Cloudflare Dashboard افتح أي Worker ضمن حسابك ثم انسخ Account ID من صفحة Overview أو من عنوان صفحة الحساب.

### 3) إضافة ثلاثة GitHub Actions Secrets
افتح المستودع:
`https://github.com/mulhamanis16-star/Mulham-Anis`
ثم Settings → Secrets and variables → Actions → New repository secret.

أضف هذه الأسماء بالضبط:
- `CLOUDFLARE_API_TOKEN` = التوكن الذي أنشأته.
- `CLOUDFLARE_ACCOUNT_ID` = Account ID.
- `COMPANY_API_KEY` = مفتاح عشوائي طويل من 64 خانة على الأقل (ولّده من مدير كلمات المرور لديك). هذا مفتاح دخول لوحة المكتب، وليس Cloudflare API Token.

لا تضع أي قيمة سرية داخل ملفات المستودع أو ترسلها في المحادثة.

## تشغيل النشر
1. افتح تبويب Actions في المستودع.
2. اختر **Deploy Malham Company OS Worker**.
3. اضغط **Run workflow** ثم أكّد التشغيل.
4. افتح تشغيل Workflow وانتظر حتى تنتهي كل الخطوات بنجاح.

الـ Workflow ينشئ أو يعيد استخدام KV namespace مستقلاً باسم `MALHAM_COMPANY_OS_DB`، وينشر Worker مستقلاً ويربط Workers AI وKV، ثم يضع `COMPANY_API_KEY` كـ Cloudflare Secret ويفحص نقطة الصحة.

## بعد نجاح النشر
رابط المحرك المتوقع:
`https://malham-company-os.<workers-subdomain>.workers.dev`

افتح صفحة المكتب:
`https://mulhamanis16-star.github.io/Mulham-Anis/company-os.html`

في الإعدادات أدخل رابط Worker الفعلي ومفتاح `COMPANY_API_KEY` الذي أنشأته، ثم احفظ الاتصال واختبره.

## ما يفعله الإصدار الحالي
- يستقبل المهام عبر API محمي بمفتاح.
- يشغّل ثلاث مراحل AI: المدير التنفيذي، الموظف المختص، ومراقب الجودة.
- يحفظ سجل المهام في KV لمدة 90 يوماً.
- يعرض النتائج ومراجعة الجودة في لوحة المكتب.

## حدود الإصدار الحالي
- لا يوجد بحث ويب مباشر أو إرسال بريد أو نشر أو دفع أو تحكم في Noon.
- كل مهمة تستدعي النموذج حتى ثلاث مرات وقد تستهلك رصيد Workers AI وفق حسابك.
- النموذج مضبوط حالياً على `@cf/meta/llama-3.2-11b-vision-instruct`. إذا لم يكن متاحاً في حسابك، سنغيّره إلى نموذج نصي متاح.
- لا تستخدم Worker المتجر الحالي لهذا المشروع.
