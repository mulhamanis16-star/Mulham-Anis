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
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Accept, X-Dashboard-Token",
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
      onSale: variant.onSale === true,
      quantity: typeof stock.quantity === "number" ? stock.quantity : null,
      salePrice: typeof price.salePrice === "number" ? price.salePrice : null,
      listPrice: typeof price.listPrice === "number" ? price.listPrice : null,
      commission: typeof variant.commission === "number" ? variant.commission : null,
      locked: variant.locked === true,
      archived: variant.archived === true,
      blacklisted: variant.blacklisted === true,
      deliveryDuration: typeof deliveryOption.deliveryDuration === "number" ? deliveryOption.deliveryDuration : null
    };
  });
  return {
    contentId: product.contentId ?? null,
    productMainId: asText(product.productMainId),
    title: asText(product.title),
    description: asText(product.description),
    brand: asText(brand.name),
    category: asText(category.name),
    images: asArray(product.images).map((image) => asText(asRecord(image).url)).filter(Boolean).slice(0, 5),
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
      status: asText(line.orderLineItemStatusName)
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

async function callTrendyol(
  path: string,
  query: URLSearchParams,
  env: TrendyolEnv
): Promise<Record<string, unknown>> {
  const apiKey = env.TRENDYOL_API_KEY?.trim() || "";
  const apiSecret = env.TRENDYOL_API_SECRET?.trim() || "";
  if (!apiKey || !apiSecret) {
    throw new Error("لم تُضف مفاتيح ترنديول السرية إلى إعدادات Cloudflare بعد.");
  }

  const authorization = "Basic " + btoa(apiKey + ":" + apiSecret);
  const url = API_BASE + path + (query.toString() ? "?" + query.toString() : "");
  const upstream = await fetch(url, {
    method: "GET",
    headers: {
      "Accept": "application/json",
      "Authorization": authorization,
      "User-Agent": SELLER_ID + " - SelfIntegration",
      "storeFrontCode": STORE_FRONT_CODE,
      "Accept-Language": "ar"
    },
    cache: "no-store"
  });

  if (!upstream.ok) {
    if (upstream.status === 401) throw new Error("رفضت ترنديول بيانات المصادقة. تأكد من مفتاح API والسر المسجلين في Cloudflare.");
    if (upstream.status === 403) throw new Error("رفضت ترنديول الطلب. قد تكون بيانات User-Agent أو صلاحيات الربط بحاجة إلى مراجعة.");
    if (upstream.status === 429) throw new Error("ترنديول طلبت تخفيف عدد الطلبات. انتظر قليلاً ثم أعد المحاولة.");
    throw new Error("تعذر جلب البيانات من ترنديول (رمز الاستجابة " + upstream.status + ").");
  }

  const data: unknown = await upstream.json();
  return asRecord(data);
}

export async function handleTrendyolRequest(request: Request, env: TrendyolEnv): Promise<Response> {
  if (request.method !== "GET") return responseJson({ error: "هذه الواجهة للقراءة فقط." }, 405);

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
        approvedProductCount: typeof data.totalElements === "number" ? data.totalElements : null
      });
    } catch (error) {
      return responseJson({ connected: false, error: error instanceof Error ? error.message : "تعذر فحص الاتصال." }, 502);
    }
  }

  if (requestUrl.pathname === "/trendyol/products") {
    const status = requestUrl.searchParams.get("status") || "onSale";
    if (!PRODUCT_STATUSES.has(status)) return responseJson({ error: "حالة المنتجات المطلوبة غير معروفة." }, 400);
    const page = boundedInteger(requestUrl.searchParams.get("page"), 0, 0, 99);
    const size = boundedInteger(requestUrl.searchParams.get("size"), 100, 1, 100);
    const query = new URLSearchParams({ page: String(page), size: String(size), status });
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
