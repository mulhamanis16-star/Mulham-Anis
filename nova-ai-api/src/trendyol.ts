export interface TrendyolEnv {
  TRENDYOL_API_KEY?: string;
  TRENDYOL_API_SECRET?: string;
  TRENDYOL_DASHBOARD_TOKEN?: string;
}

const SELLER_ID = "1173055";
const STORE_FRONT_CODE = "SA";
const ALLOWED_ORIGIN = "https://mulhamanis16-star.github.io";
const API_BASE = "https://apigw.trendyol.com";

const PRODUCT_STATUSES = new Set(["onSale", "notOnSale", "archived", "blacklisted", "locked"]);
const ORDER_STATUSES = new Set([
  "Created", "Picking", "Invoiced", "Shipped", "Cancelled", "Delivered",
  "UnDelivered", "Returned", "AtCollectionPoint", "UnSupplied", "Awaiting",
  "Verified", "UnPacked"
]);

function responseJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Accept, Content-Type, X-Dashboard-Token",
      "Access-Control-Max-Age": "86400",
      "Cache-Control": "no-store",
      "Vary": "Origin"
    }
  });
}

function safeEqual(left: string, right: string): boolean {
  let difference = left.length ^ right.length;
  const maxLength = Math.max(left.length, right.length);
  for (let index = 0; index < maxLength; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

function boundedInteger(value: string | null, fallback: number, minimum: number, maximum: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function attributeSummaries(value: unknown): Record<string, unknown>[] {
  return asArray(value).map((rawAttribute) => {
    const attribute = asRecord(rawAttribute);
    return {
      attributeId: typeof attribute.attributeId === "number" ? attribute.attributeId : null,
      attributeName: asText(attribute.attributeName),
      attributeValueId: typeof attribute.attributeValueId === "number" ? attribute.attributeValueId : null,
      attributeValue: asText(attribute.attributeValue),
      customAttributeValue: asText(attribute.customAttributeValue)
    };
  }).filter((attribute) =>
    Boolean(attribute.attributeName || attribute.attributeValue || attribute.customAttributeValue)
  );
}

function productSummary(value: unknown): Record<string, unknown> {
  const product = asRecord(value);
  const brand = asRecord(product.brand);
  const category = asRecord(product.category);
  const variants = asArray(product.variants).map((rawVariant) => {
    const variant = asRecord(rawVariant);
    const stock = asRecord(variant.stock);
    const price = asRecord(variant.price);
    const deliveryOption = asRecord(variant.deliveryOption);
    return {
      barcode: asText(variant.barcode),
      stockCode: asText(variant.stockCode),
      sellerCreatedDate: typeof variant.sellerCreatedDate === "number" ? variant.sellerCreatedDate : null,
      sellerModifiedDate: typeof variant.sellerModifiedDate === "number" ? variant.sellerModifiedDate : null,
      onSale: variant.onSale === true,
      quantity: typeof stock.quantity === "number" ? stock.quantity : null,
      salePrice: typeof price.salePrice === "number" ? price.salePrice : null,
      listPrice: typeof price.listPrice === "number" ? price.listPrice : null,
      commission: typeof variant.commission === "number" ? variant.commission : null,
      locked: variant.locked === true,
      archived: variant.archived === true,
      blacklisted: variant.blacklisted === true,
      attributes: attributeSummaries(variant.attributes),
      deliveryDuration: typeof deliveryOption.deliveryDuration === "number" ? deliveryOption.deliveryDuration : null
    };
  });
  return {
    contentId: product.contentId ?? null,
    productMainId: asText(product.productMainId),
    brandId: typeof brand.id === "number" ? brand.id : null,
    categoryId: typeof category.id === "number" ? category.id : null,
    creationDate: typeof product.creationDate === "number" ? product.creationDate : null,
    lastModifiedDate: typeof product.lastModifiedDate === "number" ? product.lastModifiedDate : null,
    title: asText(product.title),
    description: asText(product.description),
    brand: asText(brand.name),
    category: asText(category.name),
    images: asArray(product.images).map((image) => asText(asRecord(image).url)).filter(Boolean).slice(0, 5),
    attributes: attributeSummaries(product.attributes),
    variants
  };
}

function orderSummary(value: unknown): Record<string, unknown> {
  const order = asRecord(value);
  const lines = asArray(order.lines).map((rawLine) => {
    const line = asRecord(rawLine);
    return {
      productName: asText(line.productName),
      barcode: asText(line.barcode),
      stockCode: asText(line.stockCode),
      quantity: typeof line.quantity === "number" ? line.quantity : null,
      unitPrice: typeof line.lineUnitPrice === "number" ? line.lineUnitPrice : null,
      status: asText(line.orderLineItemStatusName),
      lineId: typeof line.lineId === "number" ? line.lineId : null
    };
  });
  // Deliberately omit customer names, phone numbers, email, addresses, identity data,
  // OTPs, invoice addresses, and tracking links from the dashboard response.
  return {
    shipmentPackageId: order.shipmentPackageId ?? order.id ?? null,
    orderNumber: asText(order.orderNumber),
    status: asText(order.shipmentPackageStatus || order.status),
    orderDate: typeof order.orderDate === "number" ? order.orderDate : null,
    lastModifiedDate: typeof order.lastModifiedDate === "number" ? order.lastModifiedDate : null,
    totalAmount: typeof order.packageTotalPrice === "number" ? order.packageTotalPrice : null,
    grossAmount: typeof order.packageGrossAmount === "number" ? order.packageGrossAmount : null,
    currencyCode: asText(order.currencyCode),
    cargoProviderName: asText(order.cargoProviderName),
    itemCount: lines.reduce((sum, line) => sum + (typeof line.quantity === "number" ? line.quantity : 0), 0),
    lines
  };
}

async function getShipmentPackageById(packageId: string, env: TrendyolEnv): Promise<Record<string, unknown> | null> {
  const query = new URLSearchParams({ supplierId: SELLER_ID, shipmentPackageIds: packageId, page: "0", size: "10" });
  const data = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/v2/orders", query, env);
  const packages = asArray(data.content).map(asRecord);
  return packages.find((item) => asText(item.shipmentPackageId || item.id) === packageId) || null;
}

async function getGulfClaimById(claimId: string, env: TrendyolEnv): Promise<Record<string, unknown> | null> {
  const data = await callTrendyol(
    "/integration/order/sellers/" + SELLER_ID + "/claims-gulf",
    new URLSearchParams({ claimIds: claimId }),
    env
  );
  const claims = asArray(data.content).map(asRecord);
  return claims.find((claim) => asText(claim.id || claim.claimId) === claimId) || claims[0] || null;
}

function flattenGulfClaimItems(claim: Record<string, unknown>): Record<string, unknown>[] {
  const result: Record<string, unknown>[] = [];
  for (const rawGroup of asArray(claim.items)) {
    const group = asRecord(rawGroup);
    const orderLine = asRecord(group.orderLine);
    for (const rawClaimItem of asArray(group.claimItems)) {
      const claimItem = asRecord(rawClaimItem);
      const itemStatus = asRecord(claimItem.claimItemStatus);
      const customerReason = asRecord(claimItem.customerClaimItemReason);
      result.push({
        id: asText(claimItem.id),
        barcode: asText(orderLine.barcode),
        productName: asText(orderLine.productName),
        quantity: typeof claimItem.quantity === "number" ? claimItem.quantity : null,
        status: asText(itemStatus.name),
        reason: asText(customerReason.name),
        reasonId: customerReason.externalReasonId ?? null
      });
    }
  }
  return result;
}

async function callTrendyol(
  path: string,
  query: URLSearchParams,
  env: TrendyolEnv,
  options: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown } = {}
): Promise<Record<string, unknown>> {
  const apiKey = env.TRENDYOL_API_KEY?.trim() || "";
  const apiSecret = env.TRENDYOL_API_SECRET?.trim() || "";
  if (!apiKey || !apiSecret) {
    throw new Error("لم تُضف مفاتيح ترنديول السرية إلى إعدادات Cloudflare بعد.");
  }

  const authorization = "Basic " + btoa(apiKey + ":" + apiSecret);
  const url = API_BASE + path + (query.toString() ? "?" + query.toString() : "");
  const method = options.method || "GET";
  const headers: Record<string, string> = {
    "Accept": "application/json",
    "Authorization": authorization,
    "User-Agent": SELLER_ID + " - SelfIntegration",
    "storeFrontCode": STORE_FRONT_CODE,
    "Accept-Language": "ar"
  };
  if (method === "POST" || method === "PUT" || method === "DELETE") headers["Content-Type"] = "application/json";
  const upstream = await fetch(url, {
    method,
    headers,
    body: method === "POST" || method === "PUT" || method === "DELETE" ? JSON.stringify(options.body ?? {}) : undefined,
    cache: "no-store"
  });

  if (!upstream.ok) {
    const rawError = await upstream.text().catch(() => "");
    let exception = "";
    let detail = "";
    try {
      const parsed = JSON.parse(rawError) as Record<string, unknown>;
      exception = asText(parsed.exception || parsed.errorCode || parsed.code).slice(0, 120);
      detail = asText(parsed.message || parsed.error || parsed.description).slice(0, 240);
    } catch {
      // Never return an unstructured upstream body to the browser.
    }
    const error = new Error(
      upstream.status === 401
        ? "رفضت ترنديول المصادقة (401). يجب أن يكون API Key وAPI Secret زوجاً صحيحاً من صفحة تفاصيل التكامل الخاصة بالبائع 1173055 وفي بيئة الإنتاج، وليس بيانات الاختبار أو الرمز المميز أو الرمز المرجعي."
        : upstream.status === 403
          ? "رفضت ترنديول الطلب (403). تحقّق من تعريف نظام التكامل واسم User-Agent وصلاحياته."
          : upstream.status === 429
            ? "ترنديول طلبت تخفيف عدد الطلبات (429). انتظر قليلاً ثم أعد المحاولة."
            : "تعذر جلب البيانات من ترنديول (رمز الاستجابة " + upstream.status + ")."
    ) as Error & { status?: number; exception?: string; detail?: string };
    error.status = upstream.status;
    error.exception = exception;
    error.detail = detail;
    throw error;
  }

  const data: unknown = await upstream.json();
  return asRecord(data);
}

function extractProductBarcodes(data: Record<string, unknown>): string[] {
  const result: string[] = [];
  for (const rawProduct of asArray(data.content)) {
    const product = asRecord(rawProduct);
    if (asText(product.barcode)) result.push(asText(product.barcode));
    for (const rawVariant of asArray(product.variants)) {
      const barcode = asText(asRecord(rawVariant).barcode);
      if (barcode) result.push(barcode);
    }
  }
  return result;
}

function validateCreateItems(rawItems: unknown): { items: Record<string, unknown>[]; errors: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 1000) {
    return { items: [], errors: ["يجب إرسال 1 إلى 1000 متغير منتج في الطلب الواحد."] };
  }
  const allowed = [
    "barcode", "title", "productMainId", "brandId", "categoryId", "quantity",
    "stockCode", "dimensionalWeight", "origin", "description", "listPrice",
    "salePrice", "deliveryDuration", "deliveryOption", "images", "vatRate",
    "lotNumber", "shipmentAddressId", "returningAddressId", "attributes", "cargoProviders"
  ];
  const items: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  rawItems.forEach((raw, index) => {
    const row = asRecord(raw);
    const prefix = "المتغير " + (index + 1) + ": ";
    const barcode = asText(row.barcode).trim();
    const title = asText(row.title).trim();
    const productMainId = asText(row.productMainId).trim();
    const description = asText(row.description).trim();
    if (!barcode || barcode.length > 40 || /[\r\n\t]/.test(barcode)) errors.push(prefix + "الباركود مفقود أو غير صالح.");
    if (barcode && seen.has(barcode)) errors.push(prefix + "الباركود مكرر ضمن الطلب.");
    if (barcode) seen.add(barcode);
    if (!title || title.length > 100) errors.push(prefix + "العنوان مطلوب وبحد أقصى 100 حرف.");
    if (!productMainId || productMainId.length > 40) errors.push(prefix + "كود الموديل productMainId مطلوب وبحد أقصى 40 حرفاً.");
    if (!(Number.isInteger(row.brandId) && Number(row.brandId) > 0)) errors.push(prefix + "brandId مطلوب.");
    if (!(Number.isInteger(row.categoryId) && Number(row.categoryId) > 0)) errors.push(prefix + "categoryId مطلوب.");
    if (!(Number.isInteger(row.quantity) && Number(row.quantity) >= 0)) errors.push(prefix + "المخزون يجب أن يكون عدداً صحيحاً غير سالب.");
    if (!description || description.length > 30000) errors.push(prefix + "الوصف مطلوب وبحد أقصى 30,000 حرف.");
    const listPrice = Number(row.listPrice);
    const salePrice = Number(row.salePrice);
    if (!Number.isFinite(listPrice) || listPrice <= 0 || !Number.isFinite(salePrice) || salePrice <= 0 || listPrice < salePrice) {
      errors.push(prefix + "يجب تحديد سعر بيع وسعر قائمة صحيحين، وسعر القائمة لا يقل عن سعر البيع.");
    }
    if (!(Number.isInteger(row.vatRate) && Number(row.vatRate) >= 0)) errors.push(prefix + "vatRate مطلوب كعدد صحيح.");
    if (!Array.isArray(row.images) || row.images.length < 1 || row.images.length > 8 ||
        row.images.some((image) => {
          const url = asText(asRecord(image).url);
          try { return !url || new URL(url).protocol !== "https:"; } catch { return true; }
        })) {
      errors.push(prefix + "يجب توفير 1 إلى 8 روابط صور HTTPS صالحة.");
    }
    if (!Array.isArray(row.attributes) || row.attributes.length < 1 ||
        row.attributes.some((attribute) => {
          const a = asRecord(attribute);
          return !(Number.isInteger(a.attributeId) && Number(a.attributeId) > 0) ||
            !(Number.isInteger(a.attributeValueId) && Number(a.attributeValueId) > 0 ||
              (typeof a.customAttributeValue === "string" && a.customAttributeValue.trim().length > 0) ||
              (Array.isArray(a.attributeValueIds) && a.attributeValueIds.length > 0));
        })) {
      errors.push(prefix + "خصائص الفئة مطلوبة ويجب أن تتضمن معرفات خصائص وقيم صالحة.");
    }
    const clean: Record<string, unknown> = {};
    for (const key of allowed) if (row[key] !== undefined) clean[key] = row[key];
    items.push(clean);
  });
  return { items, errors };
}

export async function handleTrendyolRequest(request: Request, env: TrendyolEnv): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST" && request.method !== "PUT") {
    return responseJson({ error: "الطريقة غير مدعومة." }, 405);
  }

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== API_BASE && request.headers.get("Origin") !== ALLOWED_ORIGIN) {
    return responseJson({ error: "المصدر غير مسموح." }, 403);
  }

  const expectedToken = env.TRENDYOL_DASHBOARD_TOKEN || "";
  const suppliedToken = request.headers.get("X-Dashboard-Token") || "";
  if (!expectedToken) {
    return responseJson({ error: "إعداد رمز لوحة التحكم لم يكتمل في Cloudflare." }, 503);
  }
  if (!suppliedToken || !safeEqual(suppliedToken, expectedToken)) {
    return responseJson({ error: "رمز الدخول غير صحيح." }, 401);
  }

  if (requestUrl.pathname === "/trendyol/connection") {
    try {
      const query = new URLSearchParams({ page: "0", size: "1", status: "onSale" });
      const data = await callTrendyol(
        "/integration/product/sellers/" + SELLER_ID + "/products/approved",
        query,
        env
      );
      return responseJson({
        connected: true,
        sellerId: SELLER_ID,
        storeFrontCode: STORE_FRONT_CODE,
        approvedProductCount: typeof data.totalElements === "number" ? data.totalElements : null,
        credentialConfiguration: {
          apiKeyConfigured: Boolean(env.TRENDYOL_API_KEY?.trim()),
          apiSecretConfigured: Boolean(env.TRENDYOL_API_SECRET?.trim())
        }
      });
    } catch (error) {
      const apiError = error as Error & { status?: number; exception?: string; detail?: string };
      return responseJson({
        connected: false,
        error: error instanceof Error ? error.message : "تعذر فحص الاتصال.",
        httpStatus: apiError.status ?? null,
        exception: apiError.exception ?? null,
        detail: apiError.detail ?? null,
        credentialConfiguration: {
          apiKeyConfigured: Boolean(env.TRENDYOL_API_KEY?.trim()),
          apiSecretConfigured: Boolean(env.TRENDYOL_API_SECRET?.trim())
        },
        expectedUserAgent: SELLER_ID + " - SelfIntegration",
        storeFrontCode: STORE_FRONT_CODE
      }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/latest-barcode") {
    try {
      const statuses = ["onSale", "notOnSale", "locked", "blacklisted", "archived"];
      let latest: { barcode: string; title: string; sellerCreatedDate: number; status: string; stockCode: string } | null = null;
      const checked: string[] = [];
      for (const status of statuses) {
        const query = new URLSearchParams({ page: "0", size: "100", status, orderByDirection: "DESC" });
        const data = await callTrendyol(
          "/integration/product/sellers/" + SELLER_ID + "/products/approved",
          query,
          env
        );
        checked.push(status);
        for (const rawProduct of asArray(data.content)) {
          const product = asRecord(rawProduct);
          for (const rawVariant of asArray(product.variants)) {
            const variant = asRecord(rawVariant);
            const sellerCreatedDate = typeof variant.sellerCreatedDate === "number" ? variant.sellerCreatedDate : null;
            const barcode = asText(variant.barcode);
            if (!barcode || sellerCreatedDate === null) continue;
            if (!latest || sellerCreatedDate > latest.sellerCreatedDate) {
              latest = {
                barcode,
                title: asText(product.title) || "اسم المنتج غير متاح",
                sellerCreatedDate,
                status,
                stockCode: asText(variant.stockCode)
              };
            }
          }
        }
      }
      return responseJson({ latest, checkedStatuses: checked, basis: "SellerCreatedDate" });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تحديد آخر باركود." }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/catalog/brands") {
    try {
      const data = await callTrendyol("/integration/product/brands", new URLSearchParams({ page: "0", size: "1000" }), env);
      return responseJson(data);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب العلامات." }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/catalog/categories") {
    try {
      const data = await callTrendyol("/integration/product/product-categories", new URLSearchParams(), env);
      return responseJson(data);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب الفئات." }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/catalog/addresses") {
    try {
      const data = await callTrendyol("/integration/sellers/" + SELLER_ID + "/addresses", new URLSearchParams(), env);
      return responseJson(data);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب عناوين الشحن والإرجاع." }, 502);
    }
  }

  const attributeMatch = request.method === "GET"
    ? requestUrl.pathname.match(/^\/trendyol\/catalog\/categories\/([0-9]+)\/attributes$/)
    : null;
  if (attributeMatch) {
    try {
      const categoryId = attributeMatch[1];
      const data = await callTrendyol("/integration/product/categories/" + categoryId + "/attributes", new URLSearchParams(), env);
      return responseJson(data);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب خصائص الفئة." }, 502);
    }
  }

  const attributeValuesMatch = request.method === "GET"
    ? requestUrl.pathname.match(/^\/trendyol\/catalog\/categories\/([0-9]+)\/attributes\/([0-9]+)\/values$/)
    : null;
  if (attributeValuesMatch) {
    try {
      const query = new URLSearchParams({ page: "0", size: "1000" });
      const data = await callTrendyol(
        "/integration/product/categories/" + attributeValuesMatch[1] + "/attributes/" + attributeValuesMatch[2] + "/values",
        query,
        env
      );
      return responseJson(data);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب قيم الخصائص." }, 502);
    }
  }

  const batchMatch = request.method === "GET"
    ? requestUrl.pathname.match(/^\/trendyol\/batches\/([A-Za-z0-9-]{8,100})$/)
    : null;
  if (batchMatch) {
    try {
      const data = await callTrendyol(
        "/integration/product/sellers/" + SELLER_ID + "/products/batch-requests/" + batchMatch[1],
        new URLSearchParams(),
        env
      );
      return responseJson(data);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر فحص نتيجة النشر." }, 502);
    }
  }

  if (requestUrl.pathname === "/trendyol/products") {
    const status = requestUrl.searchParams.get("status") || "onSale";
    if (!PRODUCT_STATUSES.has(status)) return responseJson({ error: "حالة المنتجات المطلوبة غير معروفة." }, 400);
    const page = boundedInteger(requestUrl.searchParams.get("page"), 0, 0, 99);
    const size = boundedInteger(requestUrl.searchParams.get("size"), 100, 1, 100);
    const orderByDirection = (requestUrl.searchParams.get("orderByDirection") || "DESC").toUpperCase();
    if (orderByDirection !== "ASC" && orderByDirection !== "DESC") {
      return responseJson({ error: "اتجاه ترتيب المنتجات غير صالح." }, 400);
    }
    const query = new URLSearchParams({ page: String(page), size: String(size), status, orderByDirection });
    const barcodesParam = requestUrl.searchParams.get("barcodes");
    if (barcodesParam) {
      const barcodes = [...new Set(barcodesParam.split(",").map((value) => value.trim()).filter(Boolean))];
      if (barcodes.length < 1 || barcodes.length > 100 || barcodes.some((barcode) => barcode.length > 40 || /[\r\n\t]/.test(barcode))) {
        return responseJson({ error: "قائمة الباركودات غير صالحة؛ الحد الأقصى 100 باركود." }, 400);
      }
      query.set("barcodes", barcodes.join(","));
    }
    const nextPageToken = requestUrl.searchParams.get("nextPageToken");
    if (nextPageToken) query.set("nextPageToken", nextPageToken.slice(0, 2000));
    try {
      const data = await callTrendyol(
        "/integration/product/sellers/" + SELLER_ID + "/products/approved",
        query,
        env
      );
      return responseJson({
        totalElements: typeof data.totalElements === "number" ? data.totalElements : null,
        totalPages: typeof data.totalPages === "number" ? data.totalPages : null,
        page: typeof data.page === "number" ? data.page : page,
        size: typeof data.size === "number" ? data.size : size,
        nextPageToken: asText(data.nextPageToken),
        content: asArray(data.content).map(productSummary)
      });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب المنتجات." }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/products/create") {
    let body: Record<string, unknown>;
    try {
      body = asRecord(await request.json());
    } catch {
      return responseJson({ error: "بيانات الطلب غير صالحة." }, 400);
    }
    if (body.confirmCreate !== true) {
      return responseJson({ error: "لم يتم تأكيد إنشاء المنتج. أرسل confirmCreate=true بعد مراجعة كل البيانات." }, 400);
    }
    const validation = validateCreateItems(body.items);
    if (validation.errors.length) return responseJson({ error: "تعذر الإرسال بسبب بيانات ناقصة أو غير صالحة.", validationErrors: validation.errors }, 400);

    try {
      const barcodes = validation.items.map((item) => asText(item.barcode));
      // Trendyol product filters accept up to 100 barcodes per lookup.
      // Chunk the preflight check so a valid Product V2 batch can contain up to 1,000 variants.
      const existing = new Set<string>();
      for (let offset = 0; offset < barcodes.length; offset += 100) {
        const group = barcodes.slice(offset, offset + 100);
        const barcodeQuery = new URLSearchParams({ barcodes: group.join(","), size: "100", page: "0" });
        const [approved, unapproved] = await Promise.all([
          callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/approved", barcodeQuery, env),
          callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/unapproved", barcodeQuery, env)
        ]);
        for (const existingBarcode of [...extractProductBarcodes(approved), ...extractProductBarcodes(unapproved)]) {
          existing.add(existingBarcode);
        }
      }
      const duplicates = barcodes.filter((barcode) => existing.has(barcode));
      if (duplicates.length) {
        return responseJson({ error: "بعض الباركودات مستخدمة مسبقاً في منتجات معتمدة أو قيد المراجعة.", duplicateBarcodes: duplicates }, 409);
      }

      const result = await callTrendyol(
        "/integration/product/sellers/" + SELLER_ID + "/v2/products",
        new URLSearchParams(),
        env,
        { method: "POST", body: { items: validation.items } }
      );
      const batchRequestId = asText(result.batchRequestId);
      if (!batchRequestId) return responseJson({ accepted: true, warning: "استقبلت ترنديول الطلب دون إرجاع batchRequestId واضح.", result }, 202);
      return responseJson({
        accepted: true,
        batchRequestId,
        status: asText(result.status) || "QUEUED",
        itemCount: validation.items.length,
        message: "تم إرسال المنتج إلى طابور ترنديول. هذا لا يعني أنه أصبح منشوراً بعد؛ افحص نتيجة الدفعة وحالة الموافقة."
      }, 202);
    } catch (error) {
      const apiError = error as Error & { status?: number; exception?: string; detail?: string };
      return responseJson({
        error: error instanceof Error ? error.message : "تعذر إرسال المنتج إلى ترنديول.",
        httpStatus: apiError.status ?? null,
        exception: apiError.exception ?? null,
        detail: apiError.detail ?? null
      }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/finance/payment-orders") {
    const page = boundedInteger(requestUrl.searchParams.get("page"), 0, 0, 199);
    const query = new URLSearchParams({ page: String(page), size: "10" });
    try {
      const data = await callTrendyol("/integration/finance/che/sellers/" + SELLER_ID + "/payment-order", query, env);
      const content = asArray(data.content).map((raw) => {
        const item = asRecord(raw);
        return {
          id: asText(item.id),
          status: asText(item.status),
          amount: typeof item.amount === "number" ? item.amount : null,
          payoutDate: typeof item.payoutDate === "number" ? item.payoutDate : null,
          paymentType: asText(item.paymentType),
          regionName: asText(item.regionName),
          regionCode: asText(item.regionCode)
        };
      });
      return responseJson({
        page,
        size: 10,
        totalElements: typeof data.totalElements === "number" ? data.totalElements : null,
        totalPages: typeof data.totalPages === "number" ? data.totalPages : null,
        content
      });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب أوامر الدفع." }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/finance") {
    const service = requestUrl.searchParams.get("service") || "settlements";
    if (service !== "settlements" && service !== "otherfinancials") return responseJson({ error: "نوع التقرير المالي غير معروف." }, 400);
    const transactionType = requestUrl.searchParams.get("transactionType") || "";
    const settlementTypes = new Set([
      "Sale", "Return", "Discount", "DiscountCancel", "Coupon", "CouponCancel",
      "ProvisionPositive", "ProvisionNegative", "ManualRefund", "ManualRefundCancel",
      "TyDiscount", "TyDiscountCancel", "TyCoupon", "TyCouponCancel",
      "SellerRevenuePositive", "SellerRevenueNegative", "CommissionPositive", "CommissionNegative",
      "SellerRevenuePositiveCancel", "SellerRevenueNegativeCancel", "CommissionPositiveCancel",
      "CommissionNegativeCancel", "DeliveryFee", "DeliveryFeeCancel", "PayByLink"
    ]);
    const otherTypes = new Set([
      "Stoppage", "CashAdvance", "WireTransfer", "IncomingTransfer", "ReturnInvoice",
      "CommissionAgreementInvoice", "PaymentOrder", "DeductionInvoices", "FinancialItem"
    ]);
    if (!(service === "settlements" ? settlementTypes : otherTypes).has(transactionType)) return responseJson({ error: "نوع الحركة المالية غير مدعوم." }, 400);
    const paymentOrderId = requestUrl.searchParams.get("paymentOrderId") || "";
    const paymentDate = requestUrl.searchParams.get("paymentDate") || "";
    if (paymentOrderId && (!/^\d{1,30}$/.test(paymentOrderId) || Number(paymentOrderId) <= 0)) return responseJson({ error: "رقم أمر الدفع غير صالح." }, 400);
    if (paymentOrderId && paymentDate) return responseJson({ error: "اختر أمر دفع أو تاريخ استحقاق، وليس الاثنين معاً." }, 400);
    if (paymentDate && !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) return responseJson({ error: "صيغة تاريخ الدفع يجب أن تكون YYYY-MM-DD." }, 400);
    const now = Date.now();
    const defaultStart = now - 7 * 24 * 60 * 60 * 1000;
    const startDate = boundedInteger(requestUrl.searchParams.get("startDate"), defaultStart, 0, now);
    const endDate = boundedInteger(requestUrl.searchParams.get("endDate"), now, startDate, now);
    if (!paymentOrderId && !paymentDate && endDate - startDate > 15 * 24 * 60 * 60 * 1000) return responseJson({ error: "الفترة المالية يجب ألا تتجاوز 15 يوماً." }, 400);
    const page = boundedInteger(requestUrl.searchParams.get("page"), 0, 0, 199);
    const sizeParam = requestUrl.searchParams.get("size") || "500";
    if (sizeParam !== "500" && sizeParam !== "1000") return responseJson({ error: "حجم الصفحة المالية يجب أن يكون 500 أو 1000." }, 400);
    const size = Number(sizeParam);
    const query = new URLSearchParams({ transactionType, page: String(page), size: String(size), supplierId: SELLER_ID });
    if (paymentOrderId) query.set("paymentOrderId", paymentOrderId);
    else if (paymentDate) query.set("paymentDate", paymentDate);
    else {
      query.set("startDate", String(startDate));
      query.set("endDate", String(endDate));
    }
    if (service === "otherfinancials" && requestUrl.searchParams.get("transactionSubType") === "PlatformServiceFee") {
      if (transactionType !== "DeductionInvoices") return responseJson({ error: "تصفية رسوم المنصة متاحة فقط ضمن فواتير الخصومات." }, 400);
      query.set("transactionSubType", "PlatformServiceFee");
    }
    try {
      const data = await callTrendyol("/integration/finance/che/sellers/" + SELLER_ID + "/" + service, query, env);
      const content = asArray(data.content).map((raw) => {
        const row = asRecord(raw);
        const keep = (key: string) => row[key] === undefined || row[key] === null ? null : row[key];
        return {
          id: asText(row.id || row.transactionId || row.paymentOrderId),
          transactionDate: typeof row.transactionDate === "number" ? row.transactionDate : null,
          paymentDate: typeof row.paymentDate === "number" ? row.paymentDate : null,
          transactionType: asText(row.transactionType || transactionType),
          description: asText(row.description),
          orderNumber: asText(row.orderNumber),
          shipmentPackageId: asText(row.shipmentPackageId),
          barcode: asText(row.barcode),
          receiptId: asText(row.receiptId),
          paymentOrderId: asText(row.paymentOrderId),
          paymentPeriod: keep("paymentPeriod"),
          debt: typeof row.debt === "number" ? row.debt : null,
          credit: typeof row.credit === "number" ? row.credit : null,
          sellerRevenue: typeof row.sellerRevenue === "number" ? row.sellerRevenue : null,
          commissionAmount: typeof row.commissionAmount === "number" ? row.commissionAmount : null,
          commissionRate: typeof row.commissionRate === "number" ? row.commissionRate : null,
          currencyCode: asText(row.currencyCode || row.currency),
          invoiceNumber: asText(row.invoiceNumber || row.commissionInvoiceSerialNumber),
          country: asText(row.country)
        };
      });
      return responseJson({ service, transactionType, paymentOrderId: paymentOrderId || null, paymentDate: paymentDate || null, page, size, startDate: paymentOrderId || paymentDate ? null : startDate, endDate: paymentOrderId || paymentDate ? null : endDate, totalElements: typeof data.totalElements === "number" ? data.totalElements : null, totalPages: typeof data.totalPages === "number" ? data.totalPages : null, content });
    } catch (error) {
      const apiError = error as Error & { status?: number; exception?: string; detail?: string };
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب التقرير المالي.", httpStatus: apiError.status ?? null, exception: apiError.exception ?? null, detail: apiError.detail ?? null }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/products/archive-state") {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات الأرشفة غير صالحة." }, 400); }
    if (body.confirmArchive !== true) return responseJson({ error: "يجب تأكيد أرشفة المنتجات أو إعادتها من الأرشيف." }, 400);
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 1000) return responseJson({ error: "يجب إرسال 1 إلى 1000 باركود." }, 400);
    const seen = new Set<string>();
    const errors: string[] = [];
    const items = body.items.map((raw, index) => {
      const row = asRecord(raw);
      const barcode = asText(row.barcode).trim();
      if (!barcode || barcode.length > 40 || /[\r\n\t]/.test(barcode) || seen.has(barcode)) errors.push("السطر " + (index + 1) + ": باركود مفقود أو غير صالح أو مكرر.");
      if (barcode) seen.add(barcode);
      if (typeof row.archived !== "boolean") errors.push("السطر " + (index + 1) + ": حالة الأرشفة يجب أن تكون true أو false.");
      return { barcode, archived: row.archived };
    });
    if (errors.length) return responseJson({ error: "تعذر تنفيذ الأرشفة.", validationErrors: errors }, 400);
    try {
      const result = await callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/archive-state", new URLSearchParams(), env, { method: "PUT", body: { items } });
      return responseJson({ accepted: true, batchRequestId: asText(result.batchRequestId), itemCount: items.length, message: "استلمت ترنديول طلب الأرشفة. افحص نتيجة الدفعة." }, 202);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذرت أرشفة المنتجات." }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/products/delete") {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات الحذف غير صالحة." }, 400); }
    if (body.confirmDelete !== true) return responseJson({ error: "يجب تأكيد حذف المنتجات صراحةً." }, 400);
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 1000) return responseJson({ error: "يجب إرسال 1 إلى 1000 باركود." }, 400);
    const seen = new Set<string>();
    const items = body.items.map((raw, index) => {
      const barcode = asText(asRecord(raw).barcode).trim();
      if (!barcode || barcode.length > 40 || /[\r\n\t]/.test(barcode) || seen.has(barcode)) return null;
      seen.add(barcode);
      return { barcode };
    });
    if (items.some((item) => item === null)) return responseJson({ error: "توجد باركودات مفقودة أو غير صالحة أو مكررة." }, 400);
    try {
      const requestedBarcodes = items.map((item) => (item as { barcode: string }).barcode);
      const eligible = new Set<string>();
      for (let offset = 0; offset < requestedBarcodes.length; offset += 100) {
        const group = requestedBarcodes.slice(offset, offset + 100);
        const query = new URLSearchParams({ barcodes: group.join(","), page: "0", size: "100" });
        const [archived, unapproved] = await Promise.all([
          callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/approved", new URLSearchParams({ ...Object.fromEntries(query), status: "archived" }), env),
          callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/unapproved", query, env)
        ]);
        for (const barcode of [...extractProductBarcodes(archived), ...extractProductBarcodes(unapproved)]) eligible.add(barcode);
      }
      const blockedBarcodes = requestedBarcodes.filter((barcode) => !eligible.has(barcode));
      if (blockedBarcodes.length) {
        return responseJson({
          error: "منع الخادم الحذف لأن بعض المنتجات ليست مؤرشفة أو غير معتمدة. أرشف المنتج المعتمد أولاً وانتظر المدة التي تشترطها ترنديول.",
          blockedBarcodes
        }, 409);
      }
      const result = await callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products", new URLSearchParams(), env, { method: "DELETE", body: { items } });
      return responseJson({ accepted: true, batchRequestId: asText(result.batchRequestId), itemCount: items.length, message: "استلمت ترنديول طلب الحذف. تحقق من نتيجة الدفعة؛ لا يمكن حذف المنتجات المعتمدة إلا بعد استيفاء شروط الأرشفة." }, 202);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر حذف المنتجات." }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/products/content-update") {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات التحديث غير صالحة." }, 400); }
    if (body.confirmUpdate !== true) return responseJson({ error: "يجب تأكيد تحديث محتوى المنتجات صراحةً." }, 400);
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 1000) return responseJson({ error: "يجب إرسال 1 إلى 1000 منتج في الدفعة الواحدة." }, 400);
    const errors: string[] = [];
    const items: Record<string, unknown>[] = [];
    const seen = new Set<number>();
    body.items.forEach((raw, index) => {
      const row = asRecord(raw);
      const contentId = Number(row.contentId);
      const prefix = "المنتج " + (index + 1) + ": ";
      if (!Number.isSafeInteger(contentId) || contentId <= 0) errors.push(prefix + "معرّف المحتوى غير صالح.");
      if (seen.has(contentId)) errors.push(prefix + "معرّف المحتوى مكرر.");
      if (Number.isSafeInteger(contentId)) seen.add(contentId);
      const clean: Record<string, unknown> = { contentId };
      let hasUpdate = false;
      if (row.title !== undefined) {
        const title = asText(row.title).trim();
        if (!title || title.length > 100) errors.push(prefix + "العنوان يجب أن يكون من 1 إلى 100 حرف.");
        else { clean.title = title; hasUpdate = true; }
      }
      if (row.description !== undefined) {
        const description = asText(row.description).trim();
        if (!description || description.length > 30000) errors.push(prefix + "الوصف يجب أن يكون من 1 إلى 30000 حرف.");
        else { clean.description = description; hasUpdate = true; }
      }
      if (row.images !== undefined) {
        if (!Array.isArray(row.images) || row.images.length < 1 || row.images.length > 8 ||
            row.images.some((image) => {
              const url = asText(asRecord(image).url);
              try { return !url || new URL(url).protocol !== "https:"; } catch { return true; }
            })) errors.push(prefix + "قائمة الصور يجب أن تحتوي 1 إلى 8 روابط HTTPS.");
        else { clean.images = row.images.map((image) => ({ url: asText(asRecord(image).url) })); hasUpdate = true; }
      }
      if (!hasUpdate) errors.push(prefix + "أدخل العنوان أو الوصف أو الصور المراد تحديثها.");
      items.push(clean);
    });
    if (errors.length) return responseJson({ error: "تعذر تحديث المحتوى بسبب بيانات غير صالحة.", validationErrors: errors }, 400);
    try {
      const result = await callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/content-bulk-update", new URLSearchParams(), env, { method: "POST", body: { items } });
      return responseJson({ accepted: true, batchRequestId: asText(result.batchRequestId), itemCount: items.length, message: "استلمت ترنديول تحديث محتوى المنتجات. افحص نتيجة الدفعة قبل اعتبار التعديلات مكتملة." }, 202);
    } catch (error) {
      const apiError = error as Error & { status?: number; exception?: string; detail?: string };
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تحديث محتوى المنتجات.", httpStatus: apiError.status ?? null, exception: apiError.exception ?? null, detail: apiError.detail ?? null }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/products/variant-update") {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات التحديث غير صالحة." }, 400); }
    if (body.confirmUpdate !== true) return responseJson({ error: "يجب تأكيد تحديث بيانات المتغيرات صراحةً." }, 400);
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 1000) return responseJson({ error: "يجب إرسال 1 إلى 1000 متغير في الدفعة الواحدة." }, 400);
    const errors: string[] = [];
    const items: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    body.items.forEach((raw, index) => {
      const row = asRecord(raw);
      const barcode = asText(row.barcode).trim();
      const prefix = "المتغير " + (index + 1) + ": ";
      if (!barcode || barcode.length > 40 || /[\r\n\t]/.test(barcode)) errors.push(prefix + "الباركود مفقود أو غير صالح.");
      if (seen.has(barcode)) errors.push(prefix + "الباركود مكرر.");
      if (barcode) seen.add(barcode);
      const clean: Record<string, unknown> = { barcode };
      let hasUpdate = false;
      if (row.stockCode !== undefined) {
        const value = asText(row.stockCode).trim();
        if (!value || value.length > 100) errors.push(prefix + "رمز المخزون الداخلي غير صالح.");
        else { clean.stockCode = value; hasUpdate = true; }
      }
      if (row.origin !== undefined) {
        const value = asText(row.origin).trim().toUpperCase();
        if (!/^[A-Z]{2}$/.test(value)) errors.push(prefix + "بلد المنشأ يجب أن يكون رمزاً من حرفين.");
        else { clean.origin = value; hasUpdate = true; }
      }
      if (row.vatRate !== undefined) {
        if (!Number.isInteger(row.vatRate) || Number(row.vatRate) < 0) errors.push(prefix + "نسبة الضريبة يجب أن تكون عدداً صحيحاً غير سالب.");
        else { clean.vatRate = Number(row.vatRate); hasUpdate = true; }
      }
      if (row.dimensionalWeight !== undefined) {
        const value = Number(row.dimensionalWeight);
        if (!Number.isFinite(value) || value <= 0) errors.push(prefix + "الوزن الحجمي يجب أن يكون أكبر من صفر.");
        else { clean.dimensionalWeight = value; hasUpdate = true; }
      }
      if (row.shipmentAddressId !== undefined) {
        if (!Number.isInteger(row.shipmentAddressId) || Number(row.shipmentAddressId) <= 0) errors.push(prefix + "معرّف عنوان الشحن غير صالح.");
        else { clean.shipmentAddressId = Number(row.shipmentAddressId); hasUpdate = true; }
      }
      if (row.returningAddressId !== undefined) {
        if (!Number.isInteger(row.returningAddressId) || Number(row.returningAddressId) <= 0) errors.push(prefix + "معرّف عنوان الإرجاع غير صالح.");
        else { clean.returningAddressId = Number(row.returningAddressId); hasUpdate = true; }
      }
      if (!hasUpdate) errors.push(prefix + "لا توجد بيانات لتحديثها.");
      items.push(clean);
    });
    if (errors.length) return responseJson({ error: "تعذر تحديث بيانات المتغيرات.", validationErrors: errors }, 400);
    try {
      const result = await callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/variant-bulk-update", new URLSearchParams(), env, { method: "POST", body: { items } });
      return responseJson({ accepted: true, batchRequestId: asText(result.batchRequestId), itemCount: items.length, message: "استلمت ترنديول تحديث بيانات المتغيرات. افحص نتيجة الدفعة قبل اعتماد النتيجة." }, 202);
    } catch (error) {
      const apiError = error as Error & { status?: number; exception?: string; detail?: string };
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تحديث بيانات المتغيرات.", httpStatus: apiError.status ?? null, exception: apiError.exception ?? null, detail: apiError.detail ?? null }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/products/delivery-update") {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات الشحن غير صالحة." }, 400); }
    if (body.confirmUpdate !== true) return responseJson({ error: "يجب تأكيد تحديث مدة الشحن صراحةً." }, 400);
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 1000) return responseJson({ error: "يجب إرسال 1 إلى 1000 متغير." }, 400);
    const errors: string[] = [];
    const items: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    body.items.forEach((raw, index) => {
      const row = asRecord(raw);
      const barcode = asText(row.barcode).trim();
      if (!barcode || barcode.length > 40 || seen.has(barcode)) errors.push("السطر " + (index + 1) + ": الباركود مفقود أو مكرر أو غير صالح.");
      if (barcode) seen.add(barcode);
      if (row.deliveryDuration !== 0 && row.deliveryDuration !== 1) errors.push("السطر " + (index + 1) + ": مدة الشحن يجب أن تكون 0 أو 1.");
      items.push({ barcode, deliveryOptions: { deliveryDuration: row.deliveryDuration } });
    });
    if (errors.length) return responseJson({ error: "تعذر تحديث مدة الشحن.", validationErrors: errors }, 400);
    try {
      const result = await callTrendyol("/integration/product/sellers/" + SELLER_ID + "/products/delivery-info-bulk-update", new URLSearchParams(), env, { method: "POST", body: { items } });
      return responseJson({ accepted: true, batchRequestId: asText(result.batchRequestId), itemCount: items.length, message: "استلمت ترنديول تحديث مدة الشحن. افحص نتيجة الدفعة قبل اعتماد النتيجة." }, 202);
    } catch (error) {
      const apiError = error as Error & { status?: number; exception?: string; detail?: string };
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تحديث مدة الشحن.", httpStatus: apiError.status ?? null, exception: apiError.exception ?? null, detail: apiError.detail ?? null }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/products/price-inventory") {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); }
    catch { return responseJson({ error: "بيانات الطلب غير صالحة." }, 400); }
    if (body.confirmUpdate !== true) return responseJson({ error: "لم يتم تأكيد التعديل. أرسل confirmUpdate=true بعد مراجعة السعر والمخزون." }, 400);
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 1000) return responseJson({ error: "يجب إرسال 1 إلى 1000 متغير في الدفعة الواحدة." }, 400);
    const seen = new Set<string>();
    const errors: string[] = [];
    const items: Record<string, unknown>[] = [];
    body.items.forEach((raw, index) => {
      const row = asRecord(raw);
      const barcode = asText(row.barcode).trim();
      const prefix = "المتغير " + (index + 1) + ": ";
      if (!barcode || barcode.length > 40 || /[\r\n\t]/.test(barcode)) errors.push(prefix + "الباركود مفقود أو غير صالح.");
      if (barcode && seen.has(barcode)) errors.push(prefix + "الباركود مكرر ضمن الدفعة.");
      if (barcode) seen.add(barcode);
      const clean: Record<string, unknown> = { barcode };
      let hasUpdate = false;
      if (row.quantity !== undefined) {
        if (!Number.isInteger(row.quantity) || Number(row.quantity) < 0 || Number(row.quantity) > 20000) errors.push(prefix + "المخزون يجب أن يكون عدداً صحيحاً بين 0 و20000.");
        else { clean.quantity = Number(row.quantity); hasUpdate = true; }
      }
      for (const key of ["salePrice", "listPrice"] as const) {
        if (row[key] !== undefined) {
          const value = Number(row[key]);
          if (!Number.isFinite(value) || value <= 0) errors.push(prefix + (key === "salePrice" ? "سعر البيع" : "سعر القائمة") + " يجب أن يكون أكبر من صفر.");
          else { clean[key] = value; hasUpdate = true; }
        }
      }
      if (row.salePrice !== undefined && row.listPrice !== undefined &&
          Number.isFinite(Number(row.salePrice)) && Number.isFinite(Number(row.listPrice)) &&
          Number(row.listPrice) < Number(row.salePrice)) errors.push(prefix + "سعر القائمة لا يجوز أن يكون أقل من سعر البيع.");
      if (!hasUpdate) errors.push(prefix + "أدخل قيمة واحدة على الأقل لتحديثها: المخزون أو سعر البيع أو سعر القائمة.");
      items.push(clean);
    });
    if (errors.length) return responseJson({ error: "تعذر الإرسال بسبب بيانات غير صالحة.", validationErrors: errors }, 400);
    try {
      const result = await callTrendyol("/integration/inventory/sellers/" + SELLER_ID + "/products/price-and-inventory", new URLSearchParams(), env, { method: "POST", body: { items } });
      return responseJson({ accepted: true, batchRequestId: asText(result.batchRequestId), itemCount: items.length, message: "استلمت ترنديول طلب تحديث السعر والمخزون. افحص نتيجة الدفعة؛ قبول الطلب لا يعني اكتمال التحديث." }, 202);
    } catch (error) {
      const apiError = error as Error & { status?: number; exception?: string; detail?: string };
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تحديث السعر والمخزون.", httpStatus: apiError.status ?? null, exception: apiError.exception ?? null, detail: apiError.detail ?? null }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/orders/stream") {
    const status = requestUrl.searchParams.get("status") || "";
    if (status && !ORDER_STATUSES.has(status)) return responseJson({ error: "حالة الطلبات المطلوبة غير معروفة." }, 400);
    const now = Date.now();
    const defaultStart = now - 7 * 24 * 60 * 60 * 1000;
    const startDate = boundedInteger(requestUrl.searchParams.get("lastModifiedStartDate"), defaultStart, 0, now);
    const endDate = boundedInteger(requestUrl.searchParams.get("lastModifiedEndDate"), now, startDate, now);
    if (endDate - startDate > 14 * 24 * 60 * 60 * 1000) return responseJson({ error: "نطاق مزامنة الطلبات يجب ألا يتجاوز 14 يوماً في كل مرة." }, 400);
    const size = boundedInteger(requestUrl.searchParams.get("size"), 100, 1, 200);
    const query = new URLSearchParams({ supplierId: SELLER_ID, lastModifiedStartDate: String(startDate), lastModifiedEndDate: String(endDate), size: String(size) });
    if (status) query.set("packageItemStatuses", status);
    const cursor = requestUrl.searchParams.get("nextCursor");
    if (cursor) {
      if (cursor.length > 4000 || /[\r\n]/.test(cursor)) return responseJson({ error: "مؤشر متابعة الطلبات غير صالح." }, 400);
      query.set("nextCursor", cursor);
    }
    try {
      const data = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/orders/stream", query, env);
      return responseJson({ hasMore: data.hasMore === true, nextCursor: asText(data.nextCursor), size: typeof data.size === "number" ? data.size : size, startDate, endDate, content: asArray(data.content).map(orderSummary) });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذرت مزامنة الطلبات." }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/returns") {
    const status = requestUrl.searchParams.get("status") || "Created";
    const allowedStatuses = new Set(["Created", "WaitingInAction", "Accepted", "Cancelled", "Rejected", "Unresolved", "InAnalysis"]);
    if (!allowedStatuses.has(status)) return responseJson({ error: "حالة المرتجع غير معروفة." }, 400);
    const now = Date.now();
    const startDate = boundedInteger(requestUrl.searchParams.get("startDate"), now - 7 * 24 * 60 * 60 * 1000, 0, now);
    const endDate = boundedInteger(requestUrl.searchParams.get("endDate"), now, startDate, now);
    if (endDate - startDate > 14 * 24 * 60 * 60 * 1000) return responseJson({ error: "فترة البحث عن المرتجعات يجب ألا تتجاوز 14 يوماً." }, 400);
    const page = boundedInteger(requestUrl.searchParams.get("page"), 0, 0, 199);
    const size = boundedInteger(requestUrl.searchParams.get("size"), 50, 1, 50);
    const query = new URLSearchParams({ claimItemStatus: status, startDate: String(startDate), endDate: String(endDate), page: String(page), size: String(size) });
    const orderNumber = requestUrl.searchParams.get("orderNumber");
    if (orderNumber) query.set("orderNumber", orderNumber.slice(0, 40));
    try {
      const data = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/claims-gulf", query, env);
      const content = asArray(data.content).map((raw) => {
        const claim = asRecord(raw);
        return {
          id: asText(claim.id || claim.claimId),
          orderNumber: asText(claim.orderNumber),
          orderShipmentPackageId: asText(claim.orderShipmentPackageId),
          claimDate: typeof claim.claimDate === "number" ? claim.claimDate : null,
          lastModifiedDate: typeof claim.lastModifiedDate === "number" ? claim.lastModifiedDate : null,
          items: flattenGulfClaimItems(claim)
        };
      });
      return responseJson({ totalElements: typeof data.totalElements === "number" ? data.totalElements : null, totalPages: typeof data.totalPages === "number" ? data.totalPages : null, page, size, content });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب المرتجعات." }, 502);
    }
  }

  if (request.method === "GET" && requestUrl.pathname === "/trendyol/returns/reasons") {
    try {
      const data = await callTrendyol("/integration/order/claim-issue-reasons-gulf", new URLSearchParams(), env);
      return responseJson(data);
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب أسباب الاعتراض على المرتجع." }, 502);
    }
  }

  const returnApproveMatch = requestUrl.pathname.match(/^\/trendyol\/returns\/([A-Za-z0-9-]{1,80})\/approve$/);
  if (request.method === "POST" && returnApproveMatch) {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات اعتماد المرتجع غير صالحة." }, 400); }
    if (body.confirmApprove !== true) return responseJson({ error: "يجب تأكيد اعتماد المرتجع صراحةً." }, 400);
    if (!Array.isArray(body.claimLineItemIdList) || body.claimLineItemIdList.length < 1 || body.claimLineItemIdList.length > 50) return responseJson({ error: "حدد من 1 إلى 50 عنصراً لاعتمادها." }, 400);
    const ids = body.claimLineItemIdList.map((id) => asText(id).trim());
    if (ids.some((id) => !id || id.length > 100) || new Set(ids).size !== ids.length) return responseJson({ error: "معرّفات عناصر المرتجع غير صالحة أو مكررة." }, 400);
    try {
      const claim = await getGulfClaimById(returnApproveMatch[1], env);
      if (!claim) return responseJson({ error: "لم نعثر على المرتجع في ترنديول." }, 404);
      const availableItems = flattenGulfClaimItems(claim);
      const selectedItems = ids.map((id) => availableItems.find((item) => item.id === id));
      if (selectedItems.some((item) => !item)) return responseJson({ error: "بعض معرّفات العناصر لا تتبع لهذا المرتجع." }, 400);
      if (selectedItems.some((item) => item.status !== "WaitingInAction")) return responseJson({ error: "لا يمكن اعتماد إلا عناصر المرتجع بحالة «بانتظار الإجراء»." }, 409);
      const result = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/claims/" + returnApproveMatch[1] + "/items/approve-gulf", new URLSearchParams(), env, { method: "PUT", body: { claimLineItemIdList: ids } });
      return responseJson({ success: true, message: "تم إرسال اعتماد عناصر المرتجع إلى ترنديول.", result });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر اعتماد المرتجع." }, 502);
    }
  }

  const returnRejectMatch = requestUrl.pathname.match(/^\/trendyol\/returns\/([A-Za-z0-9-]{1,80})\/reject$/);
  if (request.method === "POST" && returnRejectMatch) {
    let form: FormData;
    try { form = await request.formData(); }
    catch { return responseJson({ error: "بيانات الاعتراض غير صالحة." }, 400); }
    if (asText(form.get("confirmReject")) !== "true") return responseJson({ error: "يجب تأكيد إرسال اعتراض المرتجع صراحةً." }, 400);
    const reasonId = Number(form.get("claimIssueReasonId"));
    const itemIds = asText(form.get("claimItemIdList")).split(",").map((id) => id.trim()).filter(Boolean);
    const description = asText(form.get("description")).trim();
    if (!Number.isSafeInteger(reasonId) || reasonId <= 0) return responseJson({ error: "اختر سبب اعتراض صحيحاً من قائمة ترنديول." }, 400);
    if (!itemIds.length || itemIds.length > 50 || itemIds.some((id) => id.length > 100) || new Set(itemIds).size !== itemIds.length) return responseJson({ error: "معرّفات عناصر المرتجع غير صالحة أو مكررة." }, 400);
    if (!description || description.length > 500) return responseJson({ error: "سبب الاعتراض التفصيلي مطلوب وبحد أقصى 500 حرف." }, 400);
    const files = form.getAll("files").filter((value): value is File => value instanceof File && value.size > 0);
    if (files.length > 10 || files.some((file) => file.size > 5 * 1024 * 1024)) return responseJson({ error: "يسمح بحد أقصى 10 مرفقات، وبحجم 5 ميغابايت لكل ملف." }, 400);
    if (!files.length && ![1651, 451, 2101].includes(reasonId)) return responseJson({ error: "هذا السبب يتطلب إرفاق صورة أو مستند داعم. لا يُسمح بدون مرفق إلا للأسباب 1651 و451 و2101." }, 400);
    try {
      const claim = await getGulfClaimById(returnRejectMatch[1], env);
      if (!claim) return responseJson({ error: "لم نعثر على المرتجع في ترنديول." }, 404);
      const availableItems = flattenGulfClaimItems(claim);
      const selectedItems = itemIds.map((id) => availableItems.find((item) => item.id === id));
      if (selectedItems.some((item) => !item)) return responseJson({ error: "بعض معرّفات العناصر لا تتبع لهذا المرتجع." }, 400);
      if (selectedItems.some((item) => item.status !== "WaitingInAction")) return responseJson({ error: "لا يمكن الاعتراض إلا على عناصر المرتجع بحالة «بانتظار الإجراء»." }, 409);
      const apiKey = env.TRENDYOL_API_KEY?.trim() || "";
      const apiSecret = env.TRENDYOL_API_SECRET?.trim() || "";
      if (!apiKey || !apiSecret) return responseJson({ error: "مفاتيح ربط ترنديول غير مكتملة على الخادم." }, 503);
      const upstreamForm = new FormData();
      upstreamForm.append("claimIssueReasonId", String(reasonId));
      upstreamForm.append("claimItemIdList", itemIds.join(","));
      upstreamForm.append("description", description);
      files.forEach((file) => upstreamForm.append("files", file, file.name));
      const upstream = await fetch(API_BASE + "/integration/order/sellers/" + SELLER_ID + "/claims/" + returnRejectMatch[1] + "/issue-gulf", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Authorization": "Basic " + btoa(apiKey + ":" + apiSecret),
          "User-Agent": SELLER_ID + " - SelfIntegration",
          "storeFrontCode": STORE_FRONT_CODE,
          "Accept-Language": "ar"
        },
        body: upstreamForm,
        cache: "no-store"
      });
      if (!upstream.ok) {
        const errorText = await upstream.text().catch(() => "");
        let detail = "";
        try {
          const parsed = JSON.parse(errorText) as Record<string, unknown>;
          detail = asText(parsed.message || parsed.error || parsed.description).slice(0, 240);
        } catch {}
        return responseJson({ error: "رفضت ترنديول طلب الاعتراض (HTTP " + upstream.status + ").", httpStatus: upstream.status, detail }, 502);
      }
      const responseText = await upstream.text().catch(() => "");
      let result: unknown = null;
      try { result = responseText ? JSON.parse(responseText) : { accepted: true }; } catch { result = { accepted: true }; }
      return responseJson({ success: true, message: "تم إرسال اعتراض المرتجع إلى ترنديول.", result });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر إرسال اعتراض المرتجع." }, 502);
    }
  }

  if (request.method === "POST" && requestUrl.pathname === "/trendyol/invoices/upload") {
    let form: FormData;
    try { form = await request.formData(); }
    catch { return responseJson({ error: "تعذر قراءة ملف الفاتورة." }, 400); }
    const packageId = asText(form.get("shipmentPackageId")).trim();
    const invoiceFile = form.get("file");
    if (!/^\d{1,30}$/.test(packageId)) return responseJson({ error: "رقم حزمة الطلب غير صالح." }, 400);
    if (!(invoiceFile instanceof File)) return responseJson({ error: "اختر ملف الفاتورة أولاً." }, 400);
    if (invoiceFile.size < 1 || invoiceFile.size > 10 * 1024 * 1024) return responseJson({ error: "يجب أن يكون حجم الفاتورة أكبر من صفر ولا يتجاوز 10 ميغابايت." }, 400);
    const filename = invoiceFile.name.toLowerCase();
    const extensionAllowed = /\.(pdf|jpe?g|png)$/.test(filename);
    const mimeAllowed = ["application/pdf", "image/jpeg", "image/png"].includes(invoiceFile.type);
    if (!extensionAllowed || !mimeAllowed) return responseJson({ error: "صيغة الفاتورة يجب أن تكون PDF أو JPG أو PNG." }, 400);
    const apiKey = env.TRENDYOL_API_KEY?.trim() || "";
    const apiSecret = env.TRENDYOL_API_SECRET?.trim() || "";
    if (!apiKey || !apiSecret) return responseJson({ error: "مفاتيح ربط ترنديول غير مكتملة على الخادم." }, 503);
    const upstreamForm = new FormData();
    upstreamForm.append("shipmentPackageId", packageId);
    upstreamForm.append("file", invoiceFile, invoiceFile.name);
    try {
      const upstream = await fetch(API_BASE + "/integration/sellers/" + SELLER_ID + "/seller-invoice-file", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Authorization": "Basic " + btoa(apiKey + ":" + apiSecret),
          "User-Agent": SELLER_ID + " - SelfIntegration",
          "storeFrontCode": STORE_FRONT_CODE,
          "Accept-Language": "ar"
        },
        body: upstreamForm,
        cache: "no-store"
      });
      if (!upstream.ok) {
        return responseJson({ error: upstream.status === 409 ? "الفاتورة مسجلة مسبقاً لهذه الحزمة." : "رفضت ترنديول رفع الفاتورة (HTTP " + upstream.status + ").", httpStatus: upstream.status }, 502);
      }
      const responseText = await upstream.text().catch(() => "");
      let upstreamResult: unknown = null;
      try { upstreamResult = responseText ? JSON.parse(responseText) : { uploaded: true }; } catch { upstreamResult = { uploaded: true }; }
      return responseJson({ success: true, shipmentPackageId: packageId, fileName: invoiceFile.name, size: invoiceFile.size, message: "تم رفع ملف الفاتورة إلى ترنديول بنجاح.", result: upstreamResult }, 201);
    } catch {
      return responseJson({ error: "تعذر الاتصال بخدمة رفع الفواتير في ترنديول." }, 502);
    }
  }

  const trackingMatch = requestUrl.pathname.match(/^\/trendyol\/orders\/([0-9]{1,30})\/tracking$/);
  if (request.method === "POST" && trackingMatch) {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات الشحن غير صالحة." }, 400); }
    if (body.confirmTracking !== true) return responseJson({ error: "يجب تأكيد تسجيل رقم الشحنة صراحةً." }, 400);
    const cargoSenderNumber = asText(body.cargoSenderNumber).trim();
    const providerCode = asText(body.providerCode).trim();
    if (!cargoSenderNumber || cargoSenderNumber.length > 100 || /[\r\n]/.test(cargoSenderNumber)) return responseJson({ error: "رقم تتبع الشحنة غير صالح." }, 400);
    if (!providerCode || providerCode.length > 50 || !/^[A-Za-z0-9_-]+$/.test(providerCode)) return responseJson({ error: "رمز شركة الشحن غير صالح." }, 400);
    try {
      const packageData = await getShipmentPackageById(trackingMatch[1], env);
      if (!packageData) return responseJson({ error: "لم نعثر على حزمة الطلب في ترنديول." }, 404);
      const currentStatus = asText(packageData.shipmentPackageStatus || packageData.status);
      if (currentStatus !== "Picking") return responseJson({ error: "يجب أن تكون الحزمة بحالة «قيد التجهيز» قبل تسجيل رقم التتبع." }, 409);
      const result = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/shipment-packages/" + trackingMatch[1] + "/tracking-details", new URLSearchParams(), env, { method: "PUT", body: { cargoSenderNumber, providerCode } });
      return responseJson({ success: true, message: "تم إرسال بيانات التتبع إلى ترنديول.", result });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تسجيل رقم الشحنة." }, 502);
    }
  }

  const cancelMatch = requestUrl.pathname.match(/^\/trendyol\/orders\/([0-9]{1,30})\/cancel-items$/);
  if (request.method === "POST" && cancelMatch) {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات الإلغاء غير صالحة." }, 400); }
    if (body.confirmCancel !== true) return responseJson({ error: "يجب تأكيد إلغاء الكميات المختارة صراحةً." }, 400);
    const reasonId = Number(body.reasonId);
    if (![500, 501, 502, 504, 505, 506].includes(reasonId)) return responseJson({ error: "سبب الإلغاء غير معروف." }, 400);
    if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 100) return responseJson({ error: "حدد سطراً واحداً على الأقل للإلغاء." }, 400);
    const seen = new Set<number>();
    const lines: { lineId: number; quantity: number }[] = [];
    for (let index = 0; index < body.lines.length; index += 1) {
      const row = asRecord(body.lines[index]);
      const lineId = Number(row.lineId);
      const quantity = Number(row.quantity);
      if (!Number.isSafeInteger(lineId) || lineId <= 0 || !Number.isInteger(quantity) || quantity <= 0 || seen.has(lineId)) {
        return responseJson({ error: "بيانات السطر " + (index + 1) + " غير صالحة أو مكررة." }, 400);
      }
      seen.add(lineId);
      lines.push({ lineId, quantity });
    }
    try {
      const packageData = await getShipmentPackageById(cancelMatch[1], env);
      if (!packageData) return responseJson({ error: "لم نعثر على حزمة الطلب في ترنديول." }, 404);
      const packageLines = asArray(packageData.lines).map(asRecord);
      for (const line of lines) {
        const found = packageLines.find((item) => Number(item.lineId) === line.lineId);
        if (!found) return responseJson({ error: "معرّف السطر " + line.lineId + " لا يتبع لهذه الحزمة." }, 400);
        if (line.quantity > Number(found.quantity || 0)) return responseJson({ error: "كمية الإلغاء أكبر من الكمية الموجودة في السطر " + line.lineId + "." }, 400);
      }
      const cancelPayload: Record<string, unknown> = { lines, reasonId };
      if (body.shouldKeepPreviousStatus === true) cancelPayload.shouldKeepPreviousStatus = true;
      const result = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/shipment-packages/" + cancelMatch[1] + "/items/unsupplied", new URLSearchParams(), env, { method: "PUT", body: cancelPayload });
      return responseJson({ success: true, message: "تم إرسال طلب إلغاء الكميات المحددة. قد تنشئ ترنديول معرّف حزمة جديداً بعد الإلغاء.", result });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر إرسال طلب الإلغاء." }, 502);
    }
  }

  const splitMatch = requestUrl.pathname.match(/^\/trendyol\/orders\/([0-9]{1,30})\/split$/);
  if (request.method === "POST" && splitMatch) {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); } catch { return responseJson({ error: "بيانات تقسيم الطلب غير صالحة." }, 400); }
    if (body.confirmSplit !== true) return responseJson({ error: "يجب تأكيد تقسيم الحزمة صراحةً." }, 400);
    if (!Array.isArray(body.orderLineIds) || body.orderLineIds.length < 1 || body.orderLineIds.length > 100) return responseJson({ error: "حدد سطراً واحداً على الأقل لتقسيمه." }, 400);
    const ids = body.orderLineIds.map(Number);
    if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0) || new Set(ids).size !== ids.length) return responseJson({ error: "معرّفات أسطر الطلب غير صالحة أو مكررة." }, 400);
    try {
      const packageData = await getShipmentPackageById(splitMatch[1], env);
      if (!packageData) return responseJson({ error: "لم نعثر على حزمة الطلب في ترنديول." }, 404);
      const currentStatus = asText(packageData.shipmentPackageStatus || packageData.status);
      if (!["Created", "Picking", "Invoiced"].includes(currentStatus)) return responseJson({ error: "لا يمكن تقسيم الحزمة في حالتها الحالية. الحالات المسموحة: جديد، قيد التجهيز، تمت الفوترة." }, 409);
      const packageLineIds = new Set(asArray(packageData.lines).map((raw) => Number(asRecord(raw).lineId)));
      if (ids.some((id) => !packageLineIds.has(id))) return responseJson({ error: "يوجد معرّف سطر لا يتبع لهذه الحزمة." }, 400);
      const splitPayload: Record<string, unknown> = { orderLineIds: ids };
      if (body.shouldKeepPreviousStatus === true) splitPayload.shouldKeepPreviousStatus = true;
      const result = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/shipment-packages/" + splitMatch[1] + "/split", new URLSearchParams(), env, { method: "POST", body: splitPayload });
      return responseJson({ success: true, message: "تم إرسال طلب تقسيم الحزمة. ستنشئ ترنديول معرّفات حزم جديدة.", result });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تقسيم الحزمة." }, 502);
    }
  }

  const orderStatusMatch = requestUrl.pathname.match(/^\/trendyol\/orders\/([0-9]{1,30})\/status$/);
  if (request.method === "POST" && orderStatusMatch) {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); }
    catch { return responseJson({ error: "بيانات الطلب غير صالحة." }, 400); }
    if (body.confirmAction !== true) return responseJson({ error: "يجب تأكيد تحديث حالة الطلب صراحةً." }, 400);
    const status = asText(body.status);
    if (status !== "Picking" && status !== "Invoiced") return responseJson({ error: "يمكن إرسال حالة قيد التجهيز أو تمت الفوترة فقط." }, 400);
    const params: Record<string, unknown> = {};
    if (status === "Invoiced" && body.invoiceNumber !== undefined) {
      const invoiceNumber = asText(body.invoiceNumber).trim();
      if (!invoiceNumber || invoiceNumber.length > 100) return responseJson({ error: "رقم الفاتورة غير صالح." }, 400);
      params.invoiceNumber = invoiceNumber;
    }
    const payload: Record<string, unknown> = { status };
    if (status === "Invoiced" && Object.keys(params).length) payload.params = params;
    if (Array.isArray(body.lines)) {
      if (body.lines.length > 100) return responseJson({ error: "عدد أسطر الطلب غير صالح." }, 400);
      const lines = body.lines.map((raw) => {
        const row = asRecord(raw);
        return { lineId: Number(row.lineId), quantity: Number(row.quantity) };
      });
      if (lines.some((line) => !Number.isInteger(line.lineId) || line.lineId <= 0 || !Number.isInteger(line.quantity) || line.quantity <= 0)) {
        return responseJson({ error: "بيانات أسطر الطلب غير صالحة." }, 400);
      }
      payload.lines = lines;
    }
    try {
      const packageData = await getShipmentPackageById(orderStatusMatch[1], env);
      if (!packageData) return responseJson({ error: "لم نعثر على حزمة الطلب في ترنديول." }, 404);
      const currentStatus = asText(packageData.shipmentPackageStatus || packageData.status);
      if (status === "Picking" && currentStatus !== "Created") return responseJson({ error: "يمكن بدء التجهيز فقط عندما تكون الحزمة بحالة «جديد»." }, 409);
      if (status === "Invoiced" && currentStatus !== "Picking") return responseJson({ error: "يجب نقل الحزمة إلى «قيد التجهيز» قبل تأكيد الفاتورة." }, 409);
      const result = await callTrendyol("/integration/order/sellers/" + SELLER_ID + "/shipment-packages/" + orderStatusMatch[1], new URLSearchParams(), env, { method: "PUT", body: payload });
      return responseJson({ success: true, message: "تم إرسال تحديث حالة الحزمة إلى ترنديول.", result });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر تحديث حالة الطلب." }, 502);
    }
  }

  const questionsPath = requestUrl.pathname === "/trendyol/questions";
  if (request.method === "GET" && questionsPath) {
    const status = requestUrl.searchParams.get("status") || "WAITING_FOR_ANSWER";
    const allowedQuestionStatuses = new Set(["WAITING_FOR_ANSWER", "ANSWERED", "REJECTED", "REPORTED", "UNANSWERED"]);
    if (!allowedQuestionStatuses.has(status)) return responseJson({ error: "حالة الأسئلة غير صالحة." }, 400);
    const now = Date.now();
    const startDate = boundedInteger(requestUrl.searchParams.get("startDate"), now - 7 * 24 * 60 * 60 * 1000, 0, now);
    const endDate = boundedInteger(requestUrl.searchParams.get("endDate"), now, startDate, now);
    if (endDate - startDate > 14 * 24 * 60 * 60 * 1000) return responseJson({ error: "نطاق الأسئلة يجب ألا يتجاوز 14 يوماً." }, 400);
    const page = boundedInteger(requestUrl.searchParams.get("page"), 0, 0, 199);
    const size = boundedInteger(requestUrl.searchParams.get("size"), 50, 1, 50);
    const query = new URLSearchParams({ supplierId: SELLER_ID, status, startDate: String(startDate), endDate: String(endDate), page: String(page), size: String(size), orderByField: "CreatedDate", orderByDirection: "DESC" });
    try {
      const data = await callTrendyol("/integration/qna/sellers/" + SELLER_ID + "/questions/filter", query, env);
      const content = asArray(data.content).map((raw) => {
        const item = asRecord(raw);
        const answer = asRecord(item.answer);
        return {
          id: item.id ?? null,
          text: asText(item.text),
          productName: asText(item.productName),
          status: asText(item.status),
          creationDate: typeof item.creationDate === "number" ? item.creationDate : null,
          answerText: asText(answer.text),
          answerStatus: asText(answer.status)
        };
      });
      return responseJson({ totalElements: typeof data.totalElements === "number" ? data.totalElements : null, totalPages: typeof data.totalPages === "number" ? data.totalPages : null, page, size, content });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب أسئلة العملاء." }, 502);
    }
  }

  const answerMatch = requestUrl.pathname.match(/^\/trendyol\/questions\/([0-9]{1,30})\/answer$/);
  if (request.method === "POST" && answerMatch) {
    let body: Record<string, unknown>;
    try { body = asRecord(await request.json()); }
    catch { return responseJson({ error: "بيانات الرد غير صالحة." }, 400); }
    if (body.confirmAnswer !== true) return responseJson({ error: "يجب تأكيد إرسال الرد صراحةً." }, 400);
    const answer = asText(body.text).trim();
    if (answer.length < 10 || answer.length > 2000) return responseJson({ error: "يجب أن يكون الرد بين 10 و2000 حرف." }, 400);
    try {
      const result = await callTrendyol("/integration/qna/sellers/" + SELLER_ID + "/questions/" + answerMatch[1] + "/answers", new URLSearchParams(), env, { method: "POST", body: { text: answer } });
      return responseJson({ success: true, message: "أُرسل الرد إلى ترنديول للمراجعة والنشر.", result });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر إرسال الرد." }, 502);
    }
  }

  if (requestUrl.pathname === "/trendyol/orders") {
    const status = requestUrl.searchParams.get("status") || "";
    if (status && !ORDER_STATUSES.has(status)) return responseJson({ error: "حالة الطلبات المطلوبة غير معروفة." }, 400);

    const now = Date.now();
    const defaultStart = now - 7 * 24 * 60 * 60 * 1000;
    const startDate = boundedInteger(requestUrl.searchParams.get("startDate"), defaultStart, 0, now);
    const endDate = boundedInteger(requestUrl.searchParams.get("endDate"), now, startDate, now);
    if (endDate - startDate > 14 * 24 * 60 * 60 * 1000) {
      return responseJson({ error: "نطاق البحث عن الطلبات يجب ألا يتجاوز 14 يوماً." }, 400);
    }

    const page = boundedInteger(requestUrl.searchParams.get("page"), 0, 0, 199);
    const size = boundedInteger(requestUrl.searchParams.get("size"), 50, 1, 200);
    if (page * size >= 10000) return responseJson({ error: "تجاوزت صفحة الطلبات حد السجلات المسموح به للاستعلام الواحد." }, 400);

    const query = new URLSearchParams({
      supplierId: SELLER_ID,
      startDate: String(startDate),
      endDate: String(endDate),
      page: String(page),
      size: String(size),
      orderByField: "PackageLastModifiedDate",
      orderByDirection: "DESC"
    });
    if (status) query.set("status", status);

    try {
      const data = await callTrendyol(
        "/integration/order/sellers/" + SELLER_ID + "/v2/orders",
        query,
        env
      );
      return responseJson({
        totalElements: typeof data.totalElements === "number" ? data.totalElements : null,
        totalPages: typeof data.totalPages === "number" ? data.totalPages : null,
        page: typeof data.page === "number" ? data.page : page,
        size: typeof data.size === "number" ? data.size : size,
        startDate,
        endDate,
        content: asArray(data.content).map(orderSummary)
      });
    } catch (error) {
      return responseJson({ error: error instanceof Error ? error.message : "تعذر جلب الطلبات." }, 502);
    }
  }

  return responseJson({ error: "المسار المطلوب غير موجود." }, 404);
}