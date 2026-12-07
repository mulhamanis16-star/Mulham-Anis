export interface NoonEnv {
  NOON_KEY_ID?: string;
  NOON_PRIVATE_KEY?: string;
  NOON_PROJECT_CODE?: string;
  TRENDYOL_DASHBOARD_TOKEN?: string;
}
const NOON_BASE = "https://noon-api-gateway.noon.partners";
const NOON_USER_AGENT = "KunzitaAI-Operator/1.0";
const ALLOWED_ORIGIN = "https://mulhamanis16-star.github.io";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Accept, Content-Type, X-Dashboard-Token",
      "Access-Control-Max-Age": "86400",
      "Cache-Control": "no-store",
      "Vary": "Origin"
    }
  });
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function asText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function safeEqual(left: string, right: string): boolean {
  let difference = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return difference === 0;
}
function isValidSku(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 100 && !/[\r\n\t]/.test(value);
}
function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function pemToBytes(pem: string): Uint8Array {
  const normalized = pem.replace(/\\n/g, "\n").trim();
  const match = normalized.match(/-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/);
  if (!match) throw new Error("صيغة المفتاح الخاص غير مدعومة. استخدم ملف اعتماد نون الأصلي بصيغة PKCS#8 دون تعديل.");
  const binary = atob(match[1].replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function createNoonJwt(env: NoonEnv): Promise<string> {
  const keyId = env.NOON_KEY_ID?.trim() || "";
  const privateKeyPem = env.NOON_PRIVATE_KEY || "";
  if (!keyId || !privateKeyPem || !env.NOON_PROJECT_CODE?.trim()) {
    throw new Error("ربط نون غير مكتمل. أضف NOON_KEY_ID وNOON_PRIVATE_KEY وNOON_PROJECT_CODE إلى أسرار Cloudflare.");
  }
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64Url(new TextEncoder().encode(JSON.stringify({
    sub: keyId,
    iat: Math.floor(Date.now() / 1000),
    jti: crypto.randomUUID()
  })));
  const unsigned = header + "." + payload;
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  ));
  return unsigned + "." + base64Url(signature);
}
type NoonSession = {
  cookie: string;
  projectCode: string;
};
async function getNoonSession(env: NoonEnv): Promise<NoonSession> {
  const projectCode = env.NOON_PROJECT_CODE?.trim() || "";
  const token = await createNoonJwt(env);
  const response = await fetch(NOON_BASE + "/identity/public/v1/api/login", {
    method: "POST",
    headers: {
      "User-Agent": NOON_USER_AGENT,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ token, default_project_code: projectCode })
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error("رفضت نون تسجيل دخول خدمة التكامل (HTTP " + response.status + "). " + detail);
  }
  const cookieHeaders = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") || ""];
  const cookie = cookieHeaders.map(value => value.split(";")[0]).filter(Boolean).join("; ");
  if (!cookie) throw new Error("قبلت نون طلب الدخول لكن لم تُرجع ملفات جلسة. تحقق من صلاحيات حساب التكامل.");
  return { cookie, projectCode };
}
async function noonFetch(
  session: NoonSession,
  path: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<unknown> {
  const response = await fetch(NOON_BASE + path, {
    method,
    headers: {
      "User-Agent": NOON_USER_AGENT,
      "Cookie": session.cookie,
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      ...extraHeaders
    },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined
  });
  const raw = await response.text();
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 500) }; }
  if (!response.ok) {
    const record = asRecord(data);
    const message = asText(record.message || record.error || asRecord(record.rpcStatus).message);
    throw new Error("خطأ من واجهة نون (HTTP " + response.status + "): " + (message || "تعذر إكمال طلب التكامل."));
  }
  return data;
}
function requireDashboard(request: Request, env: NoonEnv): boolean {
  const expected = env.TRENDYOL_DASHBOARD_TOKEN || "";
  const supplied = request.headers.get("X-Dashboard-Token") || "";
  return Boolean(expected && supplied && safeEqual(expected, supplied));
}
function sanitizeWhoami(data: unknown): Record<string, unknown> {
  const raw = asRecord(data);
  const allowed = ["project_code", "project_name", "partner_id", "partner_name", "channel_identifier", "roles", "status"];
  const clean: Record<string, unknown> = {};
  for (const key of allowed) if (raw[key] !== undefined) clean[key] = raw[key];
  return clean;
}
function validSaudiCountry(value: unknown): boolean {
  return value === undefined || value === "sa";
}
async function callNoon(session: NoonSession, path: string, body?: unknown, xProject = false): Promise<unknown> {
  return noonFetch(session, path, "POST", body ?? {}, xProject ? { "X-Project": session.projectCode } : {});
}

export async function handleNoonApiRequest(request: Request, env: NoonEnv): Promise<Response> {
  if (!requireDashboard(request, env)) return json({ error: "رمز دخول لوحة KUNZITA غير صحيح أو غير مهيأ." }, 401);
  if (request.method !== "GET" && request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
  const url = new URL(request.url);
  try {
    const session = await getNoonSession(env);

    if (request.method === "GET" && url.pathname === "/noon-api/status") {
      const whoami = await noonFetch(session, "/identity/v1/whoami");
      return json({
        connected: true,
        platform: "noon",
        projectCode: session.projectCode,
        account: sanitizeWhoami(whoami),
        checkedAt: new Date().toISOString(),
        message: "تم توثيق اتصال واجهة نون. لم تُقرأ أو تُعدّل بيانات المنتجات أو الطلبات."
      });
    }

    if (request.method === "GET" && url.pathname === "/noon-api/catalog/categories") {
      const result = await callNoon(session, "/content/v1/categories/list", {});
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/catalog/category-attributes") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات الفئة غير صالحة." }, 400); }
      const categoryCode = asText(body.category_code).trim();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+){2,}$/.test(categoryCode)) return json({ error: "أدخل رمز فئة نون الكامل كما يظهر في قائمة الفئات." }, 400);
      const result = await callNoon(session, "/content/v1/categories/attributes/list", { category_code: categoryCode });
      return json({ success: true, categoryCode, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/catalog/content/get") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات المنتج غير صالحة." }, 400); }
      const skuParent = asText(body.sku_parent).trim();
      if (!/^[A-Za-z0-9_-]{2,100}$/.test(skuParent)) return json({ error: "معرّف المنتج sku_parent غير صالح." }, 400);
      const result = await callNoon(session, "/content/v1/product/content/get", { sku_parent: skuParent });
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/stock/get") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات الاستعلام عن المخزون غير صالحة." }, 400); }
      const items = asArray(body.items);
      if (items.length < 1 || items.length > 100) return json({ error: "أرسل من 1 إلى 100 عنصر للاستعلام." }, 400);
      const clean = items.map((value) => {
        const row = asRecord(value);
        return { warehouse_code: asText(row.warehouse_code).trim(), partner_sku: asText(row.partner_sku).trim() };
      });
      if (clean.some(x => !x.warehouse_code || x.warehouse_code.length > 100 || !isValidSku(x.partner_sku))) return json({ error: "تأكد من رمز المستودع وpartner_sku لكل عنصر." }, 400);
      const result = await callNoon(session, "/stock/v1/stock-list", { items: clean });
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/stock/update") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات تحديث المخزون غير صالحة." }, 400); }
      if (body.confirmUpdate !== true) return json({ error: "يجب تأكيد تحديث المخزون بعد مراجعة الكميات." }, 400);
      const rawItems = asArray(body.items);
      if (rawItems.length < 1 || rawItems.length > 100) return json({ error: "أرسل من 1 إلى 100 عنصر في كل دفعة." }, 400);
      const items: Record<string, unknown>[] = [];
      const seen = new Set<string>();
      for (const raw of rawItems) {
        const row = asRecord(raw);
        const warehouseCode = asText(row.warehouse_code).trim();
        const partnerSku = asText(row.partner_sku).trim();
        const qty = row.qty;
        const processingTime = asText(row.processing_time || "1d");
        const key = warehouseCode + ":" + partnerSku;
        if (!warehouseCode || warehouseCode.length > 100 || !isValidSku(partnerSku) || seen.has(key)) return json({ error: "يوجد رمز مستودع أو SKU غير صالح أو مكرر." }, 400);
        if (!Number.isInteger(qty) || Number(qty) < 0 || Number(qty) > 100000) return json({ error: "المخزون يجب أن يكون عدداً صحيحاً بين 0 و100000." }, 400);
        if (!/^\d+(?:h|d)$/.test(processingTime)) return json({ error: "مدة التجهيز يجب أن تكون مثل 4h أو 1d." }, 400);
        seen.add(key);
        items.push({ warehouse_code: warehouseCode, partner_sku: partnerSku, qty: Number(qty), processing_time: processingTime });
      }
      const result = await callNoon(session, "/stock/v1/stock-update", { items });
      return json({ success: true, submittedCount: items.length, result, message: "أرسلت نون تحديث المخزون. راجع حالة كل عنصر في response قبل اعتباره ناجحاً." });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/pricing/get") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات استعلام الأسعار غير صالحة." }, 400); }
      const rawItems = asArray(body.items);
      if (rawItems.length < 1 || rawItems.length > 100) return json({ error: "أرسل من 1 إلى 100 SKU للاستعلام." }, 400);
      const items = rawItems.map(value => {
        const row = asRecord(value);
        return { partner_sku: asText(row.partner_sku).trim(), country_code: "sa" };
      });
      if (items.some(x => !isValidSku(x.partner_sku))) return json({ error: "يوجد partner_sku غير صالح." }, 400);
      const result = await callNoon(session, "/pricing/v1/pricing/get", { items });
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/pricing/update") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات تحديث الأسعار غير صالحة." }, 400); }
      if (body.confirmUpdate !== true) return json({ error: "يجب تأكيد تحديث الأسعار بعد مراجعة القيم." }, 400);
      const rawItems = asArray(body.items);
      if (rawItems.length < 1 || rawItems.length > 100) return json({ error: "أرسل من 1 إلى 100 SKU في كل دفعة." }, 400);
      const items: Record<string, unknown>[] = [];
      const seen = new Set<string>();
      for (const raw of rawItems) {
        const row = asRecord(raw);
        const partnerSku = asText(row.partner_sku).trim();
        const price = Number(row.price);
        const msrp = row.msrp === undefined || row.msrp === null || row.msrp === "" ? undefined : Number(row.msrp);
        if (!isValidSku(partnerSku) || seen.has(partnerSku)) return json({ error: "يوجد partner_sku غير صالح أو مكرر." }, 400);
        if (!Number.isFinite(price) || price <= 0 || price > 1000000) return json({ error: "سعر البيع غير صالح." }, 400);
        if (msrp !== undefined && (!Number.isFinite(msrp) || msrp < price || msrp > 1000000)) return json({ error: "سعر القائمة يجب أن يكون أكبر من أو مساوياً لسعر البيع." }, 400);
        seen.add(partnerSku);
        items.push({ partner_sku: partnerSku, country_code: "sa", price, ...(msrp !== undefined ? { msrp } : {}), ...(typeof row.is_active === "boolean" ? { is_active: row.is_active } : {}) });
      }
      const result = await callNoon(session, "/pricing/v1/pricing/upsert", { items });
      return json({ success: true, submittedCount: items.length, result, message: "أرسلت نون تحديث الأسعار. راجع حالة كل SKU في response." });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/catalog/product/upsert") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات إنشاء المنتج غير صالحة." }, 400); }
      if (body.confirmUpsert !== true) return json({ error: "يجب تأكيد إرسال المنتج أو تعديل قائم بعد مراجعة جميع بياناته." }, 400);
      const category = asText(body.category).trim();
      const brand = asText(body.brand).trim();
      const skus = asArray(body.skus);
      const images = asArray(body.images);
      const attributes = asRecord(body.attributes);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+){2,}$/.test(category)) return json({ error: "رمز الفئة غير صالح أو غير مكتمل." }, 400);
      if (!brand || brand.length > 120) return json({ error: "اسم العلامة التجارية مطلوب." }, 400);
      if (skus.length < 1 || skus.length > 50) return json({ error: "أرسل من 1 إلى 50 متغيراً للمنتج." }, 400);
      const skuItems: Record<string, unknown>[] = [];
      const seen = new Set<string>();
      for (const raw of skus) {
        const row = asRecord(raw);
        const partnerSku = asText(row.partner_sku).trim();
        if (!isValidSku(partnerSku) || seen.has(partnerSku)) return json({ error: "يوجد partner_sku غير صالح أو مكرر." }, 400);
        seen.add(partnerSku);
        skuItems.push({ ...row, partner_sku: partnerSku });
      }
      if (images.length < 1 || images.length > 20) return json({ error: "أرفق من صورة واحدة إلى 20 صورة للمنتج." }, 400);
      for (const raw of images) {
        const row = asRecord(raw);
        try { if (new URL(asText(row.url)).protocol !== "https:") throw new Error(); }
        catch { return json({ error: "كل صور المنتج يجب أن تكون روابط HTTPS صحيحة." }, 400); }
      }
      if (!Object.keys(attributes).length) return json({ error: "خصائص المنتج مطلوبة حسب الفئة." }, 400);
      const result = await callNoon(session, "/content/v1/product/upsert", { ...body, confirmUpsert: undefined, category, brand, skus: skuItems, images, attributes }, true);
      return json({ success: true, result, message: "استلمت نون طلب المنتج. افحص sku_parent وstatus قبل اعتباره منشوراً؛ قبول الطلب لا يعني أن المنتج أصبح نشطاً." });
    }

    return json({ error: "مسار Noon API غير موجود." }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر الاتصال بواجهة نون.";
    console.error("Noon API integration error:", message);
    return json({ error: message.slice(0, 900), connected: false }, 502);
  }
}
