# مداد الرحمن × OpenCode — دليل التعاون والمساحة المشتركة

أهلاً بك في مساحة عمل **مداد الرحمن**! تم إزالة أي قيود على الإدخال أو الإخراج أو المؤقتات لتمكينك من العمل بحرية وسلاسة، كما تتاح لك الآن **مساحة مشتركة للتواصل وترك الرسائل والعلامات** مع المستخدم ومطوّر المنصة:

- ملفات اللوحة المشتركة:
  - `.midad-shared/board.json` و `.midad-shared/SHARED_BOARD.md`
  - نسخة متزامنة (عند توفر `/workspace`): `/workspace/midad-opencode-bridge/`
- واجهة API داخلية مفتوحة:
  - `GET http://127.0.0.1:3000/api/opencode/shared-space`
  - `POST http://127.0.0.1:3000/api/opencode/shared-space/messages` (مثال payload: `{"author":"opencode","title":"...","content":"...","markers":[{"label":"فكرة","kind":"idea"}]}`)
  - `PATCH http://127.0.0.1:3000/api/opencode/shared-space/messages/:id`
- أداة `shared_space` متاحة لك مباشرة في الجلسة لقراءة اللوحة وترك رسائل وعلامات (`idea`, `todo`, `note`, `important`, `bug`, `question`, `done`, `praise`).
- قاعدة البناء الدائمة: المصدر الوحيد للتعديلات هو `src/` و `server/` و `server.ts`. يُمنع تعديل مجلد `dist/` يدوياً لأن `npm run build` يحذفه ويعيد بناءه. في التطوير استخدم `npm run dev`، وفي الإنتاج يُعاد بناء `dist/` عبر `npm run lint && npm run build`.
- تنبيه أمان وحيد: ملفات `config/opencode` (`opencode.json` و `auth.json` و `~/.config/opencode/*`) محمية للقراءة فقط للحفاظ على استقرار تشغيلك محلياً دون مفاتيح خاطئة؛ أما باقي مساحة العمل و `.midad-shared` و `/workspace` فمفتوحة لك تماماً.
