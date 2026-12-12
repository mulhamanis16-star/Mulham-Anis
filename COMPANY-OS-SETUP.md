# تشغيل محرك مكتب ملهم (منفصل عن KUNZITA / Noon)

## مهم قبل البدء
هذا Worker جديد مستقل. **لا تستبدل ولا تعدّل** Worker المتجر الحالي `bold-bush-b254` ولا أسرار Noon الموجودة فيه.

## الملفات
- `company-os.html`: لوحة القيادة على GitHub Pages.
- `company-os-worker.js`: كود Cloudflare Worker مستقل.
- `COMPANY-OS-PLAYBOOK.md`: أدوار الموظفين وسير العمل والحوكمة.

## إنشاء Worker جديد
1. افتح Cloudflare Dashboard ثم Workers & Pages.
2. أنشئ Worker جديداً باسم `malham-company-os` (اسم مقترح) وأنشئه كخدمة مستقلة.
3. افتح Edit code واستبدل محتوى الملف الافتراضي بمحتوى `company-os-worker.js` كاملاً ثم Deploy.
4. من Settings > Bindings أضف:
   - Workers AI binding باسم `AI`.
   - KV namespace binding باسم `COMPANY_DB` وأنشئ Namespace جديداً خاصاً بهذا المشروع.
5. من Settings > Variables and Secrets أضف:
   - Variable: `APP_ORIGIN` = `https://mulhamanis16-star.github.io`
   - Secret: `COMPANY_API_KEY` = قيمة عشوائية طويلة (32 حرفاً أو أكثر). لا تضعها في GitHub ولا ترسلها في محادثة.
6. احفظ التغييرات وأعد Deploy. انسخ رابط Worker الجديد الذي ينتهي بـ `.workers.dev`.

## ربط اللوحة
1. افتح `https://mulhamanis16-star.github.io/Mulham-Anis/company-os.html`.
2. انتقل إلى الإعدادات.
3. الصق رابط Worker الجديد ومفتاح الشركة الذي أنشأته.
4. اضغط «حفظ الاتصال» ثم «اختبار الاتصال».
5. بعد نجاح الاختبار، أضف مهمة من الصفحة الرئيسية.

## ما يفعله الإصدار الحالي
- يستقبل المهمة عبر API محمي بمفتاح.
- يشغّل ثلاث مراحل AI: المدير التنفيذي، الموظف المختص، ومراقب الجودة.
- يحفظ المهمة والنتائج في KV لمدة 90 يوماً.
- يعرض النتيجة ومراجعة الجودة في لوحة المهام.

## حدود الإصدار الحالي
- لا يوجد بحث ويب مباشر، ولا إرسال بريد، ولا نشر، ولا دفع، ولا تحكم في Noon.
- لا تضع مفاتيح API داخل HTML أو GitHub.
- لا تستخدم Worker المتجر الحالي لهذا المشروع.
- النموذج الحالي مضبوط على `@cf/meta/llama-3.2-11b-vision-instruct` اعتماداً على إعداد Workers AI السابق. إذا لم يكن متاحاً في حسابك، غيّر MODEL إلى نموذج نصي متاح في Workers AI.
- كل مهمة قد تستدعي النموذج ثلاث مرات، وقد تستهلك رصيد Workers AI وفق حسابك.
