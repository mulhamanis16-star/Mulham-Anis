---
name: open-webui-local-chat
description: Install and configure Open WebUI as a self-hosted chat interface, especially when connecting it to a local Ollama server.
---

# Open WebUI — واجهة محادثة محلية

## الغرض
Open WebUI واجهة محادثة ذاتية الاستضافة. يمكنها الاتصال بـ Ollama لتقديم تجربة شبيهة بواجهات ChatGPT، وإدارة المحادثات والنماذج والميزات المتاحة في الإصدار المستخدم.

## المتطلبات
- Ollama مثبت ويعمل إذا كان المطلوب استخدام نماذج محلية.
- Docker موصى به للمسار السهل، أو Python 3.12 للمسار المباشر.
- مساحة قرص وذاكرة كافيتان. Docker Desktop على Windows يحتاج إعداداً مناسباً.
- لا تعتبر نشر واجهة على GitHub Pages بديلاً عن تشغيل خادم Open WebUI.

المصادر الرسمية:
- GitHub: https://github.com/open-webui/open-webui
- الوثائق: https://docs.openwebui.com/
- دليل التشغيل السريع: https://docs.openwebui.com/getting-started/quick-start/

## تشغيل Docker
الأمر الرسمي الأساسي:
```powershell
docker run -d -p 3000:8080 --add-host=host.docker.internal:host-gateway -v open-webui:/app/backend/data --name open-webui --restart always ghcr.io/open-webui/open-webui:main
```
ثم افتح:
`http://localhost:3000`

هذا الأمر ينشئ حاوية دائمة وVolume لحفظ بيانات التطبيق. لا تحذف الـ Volume عند إعادة التشغيل إذا كان المستخدم يريد الاحتفاظ بالمحادثات والإعدادات.

## الربط مع Ollama
- إذا كان Ollama يعمل على نفس جهاز Windows وOpen WebUI داخل Docker، تحقق من عنوان المضيف الذي توصي به وثائق Open WebUI لإصدار Docker الحالي.
- يمكن ضبط متغير البيئة `OLLAMA_BASE_URL` لعنوان خادم Ollama الصحيح.
- لا تفترض أن `localhost` داخل الحاوية يشير إلى جهاز المضيف.
- اختبر ظهور النماذج في واجهة Open WebUI قبل إعلان نجاح الربط.

## التشغيل دون Docker
تذكر الوثائق الرسمية مسار Python 3.12:
```bash
pip install open-webui
open-webui serve
```
ثم افتح `http://localhost:8080`. راجع الوثائق للتبعيات والإصدارات المدعومة قبل التنفيذ.

## الأمان والخصوصية
1. لا تعرض المنفذ للعامة دون HTTPS ومصادقة وضبط وصول مناسب.
2. لا تضع كلمات مرور أو مفاتيح API في ملفات عامة أو مستودعات GitHub.
3. افهم إعدادات التسجيل والمستخدمين والاحتفاظ بالبيانات قبل فتح الخدمة لأشخاص آخرين.
4. التشغيل محلياً لا يعني أن كل إضافة أو تكامل أو نموذج خارجي يعمل دون اتصال.

## قواعد المساعدة
- اسأل عن نظام التشغيل فقط إذا لم يكن معروفاً.
- أعطِ خطوة واحدة في كل مرة، وتحقق من Docker/Ollama قبل المتابعة.
- لا تنفذ حذف حاويات أو Volumes أو بيانات إلا بموافقة صريحة.
- استخدم مهارة `ollama-local-models` عند الحاجة لتثبيت المحرك أو تنزيل النماذج.
