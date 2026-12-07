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
function derLength(length: number): Uint8Array {
  if (length < 128) return new Uint8Array([length]);
  const bytes: number[] = [];
  let remaining = length;
  while (remaining > 0) { bytes.unshift(remaining & 255); remaining >>>= 8; }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}
function derTlv(tag: number, value: Uint8Array): Uint8Array {
  const length = derLength(value.length);
  const output = new Uint8Array(1 + length.length + value.length);
  output[0] = tag;
  output.set(length, 1);
  output.set(value, 1 + length.length);
  return output;
}
function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
}
function pemToBytes(pem: string): Uint8Array {
  const normalized = pem.replace(/\\n/g, "\n").trim();
  const pkcs8 = normalized.match(/-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/);
  const pkcs1 = normalized.match(/-----BEGIN RSA PRIVATE KEY-----([\s\S]+?)-----END RSA PRIVATE KEY-----/);
  if (!pkcs8 && !pkcs1) throw new Error("صيغة المفتاح الخاص غير مدعومة. استخدم ملف اعتماد نون الأصلي.");
  const binary = atob((pkcs8?.[1] || pkcs1?.[1] || "").replace(/\s+/g, ""));
  const raw = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) raw[i] = binary.charCodeAt(i);
  if (pkcs8) return raw;
  // Wrap PKCS#1 RSA private key in the PKCS#8 PrivateKeyInfo envelope required by WebCrypto.
  const version = new Uint8Array([0x02, 0x01, 0x00]);
  const rsaEncryption = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
  const privateKeyOctets = derTlv(0x04, raw);
  return derTlv(0x30, concatBytes(version, rsaEncryption, privateKeyOctets));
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
      const result = await callNoon(session, "/content/v1/categories/list", {}, true);
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/catalog/category-attributes") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات الفئة غير صالحة." }, 400); }
      const categoryCode = asText(body.category_code).trim();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+){2,}$/.test(categoryCode)) return json({ error: "أدخل رمز فئة نون الكامل كما يظهر في قائمة الفئات." }, 400);
      const result = await callNoon(session, "/content/v1/categories/attributes/list", { category_code: categoryCode }, true);
      return json({ success: true, categoryCode, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/catalog/content/get") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات المنتج غير صالحة." }, 400); }
      const skuParent = asText(body.sku_parent).trim();
      if (!/^[A-Za-z0-9_-]{2,100}$/.test(skuParent)) return json({ error: "معرّف المنتج sku_parent غير صالح." }, 400);
      const result = await callNoon(session, "/content/v1/product/content/get", { sku_parent: skuParent }, true);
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
        const cleanSku: Record<string, unknown> = { partner_sku: partnerSku };
        if (row.size !== undefined) {
          const size = asText(row.size).trim();
          if (!size || size.length > 80 || /[\\r\\n\\t]/.test(size)) return json({ error: "قيمة المقاس لأحد المتغيرات غير صالحة." }, 400);
          cleanSku.size = size;
        }
        skuItems.push(cleanSku);
      }
      if (skuItems.length > 1 && skuItems.some(item => typeof item.size !== "string" || !item.size)) {
        return json({ error: "كل متغير في المنتج متعدد المقاسات يجب أن يحتوي على size." }, 400);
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


    if (request.method === "GET" && url.pathname.startsWith("/noon-api/offers/")) {
      const partnerSku = decodeURIComponent(url.pathname.slice("/noon-api/offers/".length)).trim();
      if (!isValidSku(partnerSku)) return json({ error: "رمز partner_sku غير صالح." }, 400);
      const result = await noonFetch(session, "/offer/v1/product/" + encodeURIComponent(partnerSku));
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/fbpi/orders/list") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات جلب الطلبات غير صالحة." }, 400); }
      const warehouseCode = asText(body.warehouse_code).trim();
      if (!warehouseCode || warehouseCode.length > 100) return json({ error: "أدخل رمز مستودع FBPI فعالاً." }, 400);
      const createdAfter = asText(body.created_after).trim();
      const createdBefore = asText(body.created_before).trim();
      for (const value of [createdAfter, createdBefore]) {
        if (value && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return json({ error: "صيغة التاريخ يجب أن تكون ISO UTC مثل 2026-12-07T00:00:00Z." }, 400);
      }
      const payload: Record<string, unknown> = { warehouse_code: warehouseCode };
      if (createdAfter) payload.created_after = createdAfter;
      if (createdBefore) payload.created_before = createdBefore;
      const nextToken = asText(body.next_token).trim();
      const query = nextToken ? "?next_token=" + encodeURIComponent(nextToken) : "";
      const result = await noonFetch(session, "/fbpi/v1/fbpi-orders/list" + query, "POST", payload);
      const raw = asRecord(result);
      const orders = asArray(raw.orders || raw.items || raw.data).map(value => {
        const row = asRecord(value);
        return {
          fbpi_order_nr: asText(row.fbpi_order_nr),
          mp_order_nr: asText(row.mp_order_nr),
          mp_code: asText(row.mp_code),
          mp_country_code: asText(row.mp_country_code),
          currency_code: asText(row.currency_code),
          warehouse_code: asText(row.warehouse_code),
          order_created_at: asText(row.order_created_at),
          item_count: asArray(row.items).length,
          statuses: asArray(row.items).map(item => {
            const itemRow = asRecord(item);
            return {
              partner_sku: asText(itemRow.partner_sku),
              mp_item_nr: asText(itemRow.mp_item_nr),
              mp_status: asText(itemRow.mp_status),
              integration_status: asText(itemRow.integration_status)
            };
          })
        };
      });
      return json({ success: true, warehouseCode, orders, next_token: asText(raw.next_token), hasMore: Boolean(raw.next_token), rawSummary: { total: typeof raw.total === "number" ? raw.total : null } });
    }

    const fbpiOrderGet = url.pathname.match(/^\/noon-api\/fbpi\/orders\/([A-Za-z0-9_-]{3,100})$/);
    if (request.method === "GET" && fbpiOrderGet) {
      const result = await noonFetch(session, "/fbpi/v1/fbpi-order/" + encodeURIComponent(fbpiOrderGet[1]) + "/get");
      const row = asRecord(result);
      const items = asArray(row.items).map(value => {
        const item = asRecord(value);
        return {
          mp_item_nr: asText(item.mp_item_nr),
          partner_sku: asText(item.partner_sku),
          mp_status: asText(item.mp_status),
          integration_status: asText(item.integration_status),
          delivered_invoice_price: typeof item.delivered_invoice_price === "number" ? item.delivered_invoice_price : null,
          cancellation_reason_code: asText(item.cancellation_reason_code)
        };
      });
      return json({ success: true, order: {
        fbpi_order_nr: asText(row.fbpi_order_nr),
        mp_code: asText(row.mp_code),
        mp_order_nr: asText(row.mp_order_nr),
        mp_country_code: asText(row.mp_country_code),
        customer_country_code: asText(row.customer_country_code),
        merchant_code: asText(row.merchant_code),
        currency_code: asText(row.currency_code),
        warehouse_code: asText(row.warehouse_code),
        order_created_at: asText(row.order_created_at),
        items
      }});
    }

    if (request.method === "POST" && url.pathname === "/noon-api/fbpi/orders/mark-out-of-stock") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات تعديل الطلب غير صالحة." }, 400); }
      if (body.confirmAction !== true) return json({ error: "يجب تأكيد وضع العناصر المحددة كغير متوفرة." }, 400);
      const orderNr = asText(body.fbpi_order_nr).trim();
      const rawItems = asArray(body.items);
      if (!/^[A-Za-z0-9_-]{3,100}$/.test(orderNr) || rawItems.length < 1 || rawItems.length > 50) return json({ error: "رقم الطلب أو قائمة العناصر غير صالحة." }, 400);
      const seen = new Set<string>();
      const items = rawItems.map(value => {
        const row = asRecord(value);
        return { mp_item_nr: asText(row.mp_item_nr).trim(), status: "UPDATE_ORDER_REQUEST_ITEM_STATUS_OUT_OF_STOCK" };
      });
      if (items.some(item => !/^[A-Za-z0-9_-]{3,120}$/.test(item.mp_item_nr) || seen.has(item.mp_item_nr) || !seen.add(item.mp_item_nr))) return json({ error: "معرّفات عناصر الطلب غير صالحة أو مكررة." }, 400);
      const result = await callNoon(session, "/fbpi/v1/fbpi-order/update", { fbpi_order_nr: orderNr, items });
      return json({ success: true, result, message: "أرسلت طلب تحديث العناصر غير المتوفرة. افحص الطلب مجدداً للتحقق من الحالة." });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/fbpi/shipments/create") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات الشحنة غير صالحة." }, 400); }
      if (body.confirmCreate !== true) return json({ error: "يجب تأكيد إنشاء الشحنة بعد مراجعة AWB والعناصر." }, 400);
      const warehouse_code = asText(body.warehouse_code).trim();
      const fbpi_order_nr = asText(body.fbpi_order_nr).trim();
      const integration_shipment_nr = asText(body.integration_shipment_nr).trim();
      const awbs = asArray(body.awbs).map(value => {
        const row = asRecord(value);
        return { courier: asText(row.courier).trim(), awb_nr: asText(row.awb_nr).trim() };
      });
      const items = asArray(body.items).map(value => ({ mp_item_nr: asText(asRecord(value).mp_item_nr).trim() }));
      if (!warehouse_code || !/^[A-Za-z0-9_-]{3,100}$/.test(fbpi_order_nr) || !/^[A-Za-z0-9_.-]{3,100}$/.test(integration_shipment_nr)) return json({ error: "رمز المستودع أو الطلب أو رقم الشحنة غير صالح." }, 400);
      if (!awbs.length || awbs.length > 20 || awbs.some(x => !x.courier || !x.awb_nr || x.awb_nr.length > 120)) return json({ error: "أدخل AWB صحيحاً واسم شركة الشحن لكل رقم." }, 400);
      if (!items.length || items.length > 100 || items.some(x => !/^[A-Za-z0-9_-]{3,120}$/.test(x.mp_item_nr))) return json({ error: "حدد عناصر صحيحة للشحنة." }, 400);
      const result = await callNoon(session, "/fbpi/v1/shipment/create", { warehouse_code, fbpi_order_nr, integration_shipment_nr, awbs, items });
      return json({ success: true, result, message: "أرسلت إنشاء الشحنة إلى نون. افحص حالة الشحنة والطلب قبل اعتبارها مكتملة." });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/fbpi/shipments/get") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات فحص الشحنة غير صالحة." }, 400); }
      const warehouse_code = asText(body.warehouse_code).trim();
      const integration_shipment_nr = asText(body.integration_shipment_nr).trim();
      if (!warehouse_code || !integration_shipment_nr) return json({ error: "رمز المستودع ورقم الشحنة مطلوبان." }, 400);
      const result = await callNoon(session, "/fbpi/v1/shipment/get", { warehouse_code, integration_shipment_nr });
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/returns/lookup") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات فحص المرتجع غير صالحة." }, 400); }
      const barcode = asText(body.barcode).trim();
      if (!barcode || barcode.length > 120 || /[\r\n\t]/.test(barcode)) return json({ error: "أدخل باركود مرتجع صحيحاً." }, 400);
      const merchantCodes = asArray(body.merchant_codes).map(asText).filter(value => value.length > 0).slice(0,200);
      const result = await callNoon(session, "/returns/v1/return-references/list", { barcode, ...(merchantCodes.length ? { merchant_codes: merchantCodes } : {}) });
      return json({ success: true, result });
    }


    if (request.method === "POST" && url.pathname === "/noon-api/catalog/groups/get") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات المجموعة غير صالحة." }, 400); }
      const partnerGroupRef = asText(body.partner_group_ref).trim();
      const skuParent = asText(body.sku_parent).trim();
      const nextToken = asText(body.next_token).trim();
      if ((!partnerGroupRef && !skuParent) || (partnerGroupRef && skuParent) || (partnerGroupRef && !/^[A-Za-z0-9_.-]{2,120}$/.test(partnerGroupRef)) || (skuParent && !/^[A-Za-z0-9_-]{2,100}$/.test(skuParent))) {
        return json({ error: "أدخل معرّفاً واحداً فقط: partner_group_ref أو sku_parent، وبصيغة صحيحة." }, 400);
      }
      if (nextToken.length > 4000 || /[\\r\\n]/.test(nextToken)) return json({ error: "مؤشر الصفحة التالية غير صالح." }, 400);
      const result = await callNoon(session, "/content/v1/product/group/get", {
        ...(partnerGroupRef ? { partner_group_ref: partnerGroupRef } : {}),
        ...(skuParent ? { sku_parent: skuParent } : {}),
        ...(nextToken ? { next_token: nextToken } : {})
      }, true);
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/catalog/groups/upsert") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات المجموعة غير صالحة." }, 400); }
      if (body.confirmUpdate !== true) return json({ error: "يلزم تأكيد تعديل المجموعة." }, 400);
      const partnerGroupRef = asText(body.partner_group_ref).trim();
      const attributeCodes = asArray(body.attribute_codes).map(asText).map(x => x.trim()).filter(Boolean);
      const skuParents = asArray(body.sku_parents).map(asText).map(x => x.trim()).filter(Boolean);
      const category = asText(body.category).trim();
      const brand = asText(body.brand).trim();
      if (!/^[A-Za-z0-9_.-]{2,120}$/.test(partnerGroupRef)) return json({ error: "partner_group_ref غير صالح." }, 400);
      if (body.attribute_codes !== undefined && !Array.isArray(body.attribute_codes)) return json({ error: "attribute_codes يجب أن تكون مصفوفة JSON." }, 400);
      if (body.sku_parents !== undefined && !Array.isArray(body.sku_parents)) return json({ error: "sku_parents يجب أن تكون مصفوفة JSON." }, 400);
      if (category && !/^[a-z0-9]+(?:-[a-z0-9]+){2,}$/.test(category)) return json({ error: "رمز category غير صالح." }, 400);
      if (brand.length > 120) return json({ error: "اسم brand طويل أكثر من المسموح." }, 400);
      if (attributeCodes.length > 30 || attributeCodes.some(x => !x || x.length > 100)) return json({ error: "أدخل attribute_codes صالحة (حتى 30 خاصية)." }, 400);
      if (skuParents.length > 100 || skuParents.some(x => !/^[A-Za-z0-9_-]{2,100}$/.test(x))) return json({ error: "أدخل sku_parents صالحة (حتى 100 منتج)." }, 400);
      if (category || brand) {
        if (!attributeCodes.length || !skuParents.length) return json({ error: "عند إنشاء مجموعة جديدة يلزم تحديد category أو brand، مع قائمة attribute_codes وقائمة sku_parents غير فارغتين." }, 400);
      } else if (!attributeCodes.length && !skuParents.length) {
        return json({ error: "لإنشاء مجموعة جديدة أدخل category أو brand مع الخصائص والمنتجات. ولتحديث مجموعة قائمة أرسل فقط قائمة واحدة على الأقل تريد استبدالها." }, 400);
      }
      const result = await callNoon(session, "/content/v1/product/group/upsert", {
        partner_group_ref: partnerGroupRef,
        ...(category ? { category } : {}),
        ...(brand ? { brand } : {}),
        attribute_codes: attributeCodes,
        sku_parents: skuParents
      }, true);
      return json({ success: true, partnerGroupRef, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/catalog/groups/delete") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات المجموعة غير صالحة." }, 400); }
      if (body.confirmDelete !== true) return json({ error: "يلزم تأكيد حذف المجموعة." }, 400);
      const partnerGroupRef = asText(body.partner_group_ref).trim();
      if (!/^[A-Za-z0-9_.-]{2,120}$/.test(partnerGroupRef)) return json({ error: "partner_group_ref غير صالح." }, 400);
      const result = await callNoon(session, "/content/v1/product/group/delete", { partner_group_ref: partnerGroupRef }, true);
      return json({ success: true, partnerGroupRef, result, message: "تم طلب حذف التجميع فقط؛ المنتجات نفسها لا تُحذف من نون." });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/warehouses/list") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات فحص المستودعات غير صالحة." }, 400); }
      const nextToken = asText(body.next_token).trim();
      if (nextToken.length > 4000 || /[\r\n]/.test(nextToken)) return json({ error: "مؤشر الصفحة التالية غير صالح." }, 400);
      const filters = asRecord(body.filters);
      const fulfillmentSystemCode = asText(filters.fulfillment_system_code).trim();
      if (fulfillmentSystemCode && !/^[A-Za-z0-9_-]{2,80}$/.test(fulfillmentSystemCode)) return json({ error: "رمز نظام تنفيذ المستودع غير صالح." }, 400);
      const payload = {
        ...(nextToken ? { next_token: nextToken } : {}),
        ...(fulfillmentSystemCode ? { filters: { fulfillment_system_code: fulfillmentSystemCode } } : {})
      };
      const result = await callNoon(session, "/warehouse-platform/v1/warehouses/list", payload);
      const raw = asRecord(result);
      const warehouses = asArray(raw.warehouses).map(value => {
        const row = asRecord(value);
        return {
          warehouse_code: asText(row.warehouse_code),
          display_name: asText(row.display_name),
          fulfillment_system_code: asText(row.fulfillment_system_code),
          is_active: row.is_active === true
        };
      });
      return json({ success: true, warehouses, next_token: asText(raw.next_token), hasMore: Boolean(raw.next_token) });
    }

    if (request.method === "GET" && url.pathname === "/noon-api/reports/categories") {
      const result = await noonFetch(session, "/impex/v1/export/category/list");
      return json({ success: true, result });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/reports/export/create") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات إنشاء التقرير غير صالحة." }, 400); }
      if (body.confirmCreate !== true) return json({ error: "يجب تأكيد إنشاء ملف التقرير." }, 400);
      const exportCategoryCode = asText(body.export_category_code).trim();
      const params = asRecord(body.params);
      if (!/^[A-Za-z0-9_.:-]{2,120}$/.test(exportCategoryCode)) return json({ error: "رمز نوع التقرير غير صالح." }, 400);
      if (!Object.keys(params).length || JSON.stringify(params).length > 10000) return json({ error: "أدخل معاملات التقرير المطلوبة من قائمة الفئة." }, 400);
      const result = await callNoon(session, "/impex/v1/export/create", { export_category_code: exportCategoryCode, params });
      const exportCode = asText(asRecord(result).export_code);
      return json({ success: true, export_code: exportCode, result, message: "أُرسل طلب إعداد التقرير. افحص الحالة حتى يصبح رابط التنزيل متاحاً." });
    }

    if (request.method === "POST" && url.pathname === "/noon-api/reports/export/status") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "بيانات فحص التقرير غير صالحة." }, 400); }
      const exportCode = asText(body.export_code).trim();
      if (!/^[A-Za-z0-9_.:-]{2,160}$/.test(exportCode)) return json({ error: "رمز التقرير غير صالح." }, 400);
      const result = await callNoon(session, "/impex/v1/export/status", { export_code: exportCode });
      return json({ success: true, result });
    }

    return json({ error: "مسار Noon API غير موجود." }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر الاتصال بواجهة نون.";
    console.error("Noon API integration error:", message);
    return json({ error: message.slice(0, 900), connected: false }, 502);
  }
}
