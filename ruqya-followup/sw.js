/* عامل خدمة بالحدّ الأدنى لتمكين «تثبيت الصفحة» على الهاتف فقط: لا يخزّن شيئاً ولا يعترض الطلبات، فلا تُحفَظ بيانات المريض خارج الخادم. */
self.addEventListener("install", function(){ self.skipWaiting(); });
self.addEventListener("activate", function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function(){});
