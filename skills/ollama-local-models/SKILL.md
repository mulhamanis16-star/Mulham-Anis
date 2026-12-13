---
name: ollama-local-models
description: Set up, run, and manage open language models locally with Ollama. Use when installing Ollama, selecting or pulling a model, running local inference, or troubleshooting its local API.
---

# Ollama — تشغيل النماذج محلياً

## الغرض
استخدم Ollama لتشغيل وإدارة نماذج الذكاء الاصطناعي المفتوحة على جهاز المستخدم أو خادم يملكه. Ollama هو محرك النماذج، وليس واجهة محادثة بحد ذاته.

## قبل البدء
- حدّد نظام التشغيل وإمكانات الجهاز (RAM، GPU/VRAM، مساحة القرص) قبل اقتراح نموذج.
- لا تفترض أن كل نموذج سيعمل بسرعة أو أن الجهاز يملك GPU.
- نزّل Ollama من الموقع الرسمي: https://ollama.com/download
- مستودع المصدر: https://github.com/ollama/ollama
- الوثائق: https://docs.ollama.com/

## تثبيت Windows
يمكن للمستخدم تنزيل المثبّت الرسمي من https://ollama.com/download/OllamaSetup.exe.
بديل PowerShell الرسمي:
```powershell
irm https://ollama.com/install.ps1 | iex
```
لا تغيّر Execution Policy للنظام كحل افتراضي. إذا منع PowerShell تشغيل npx أو scripts، فضّل المثبّت الرسومي الرسمي.

## التحقق والتنفيذ
بعد التثبيت افتح Terminal جديداً:
```powershell
ollama --version
ollama
```
نزّل نموذجاً مناسباً فقط بعد معرفة مواصفات الجهاز، مثال توضيحي:
```powershell
ollama run gemma4
```
قد تختلف أسماء النماذج وتوافرها؛ راجع https://ollama.com/library. تنزيل النموذج يستهلك مساحة وبيانات إنترنت.

## API محلي
العنوان الافتراضي عادةً:
- `http://localhost:11434`
- وثائق API: https://docs.ollama.com/api

لا تكشف منفذ Ollama على الإنترنت مباشرة. استخدم وصولاً موثوقاً ومصادقة/شبكة خاصة عند الحاجة للوصول عن بعد.

## قواعد المساعدة
1. أعطِ خطوة واحدة واضحة في كل مرة عند الإعداد التفاعلي.
2. تحقّق من مخرجات الأوامر قبل إعلان نجاح التثبيت.
3. لا تطلب مفاتيح أو أسرار المستخدم.
4. لا تعد بأن التشغيل مجاني بلا حدود: البرنامج مفتوح المصدر محلياً، لكن الجهاز والكهرباء والإنترنت والتخزين لها كلفة.
5. عند استخدام Open WebUI، انتقل إلى مهارة `open-webui-local-chat` لإعداد الواجهة والربط.
