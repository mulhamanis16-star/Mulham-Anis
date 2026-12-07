import { DurableObject } from "cloudflare:workers";

type InboxOrder = {
  order_nr: string;
  first_received_at: string;
  last_received_at: string;
  received_count: number;
  last_message_id: string;
  project_code: string;
  status: "new";
};

export class NoonOrderInbox extends DurableObject {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/enqueue") {
      let body: Record<string, unknown>;
      try {
        body = await request.json() as Record<string, unknown>;
      } catch {
        return Response.json({ error: "Invalid inbox payload." }, { status: 400 });
      }

      const orderNr = typeof body.order_nr === "string" ? body.order_nr.trim() : "";
      if (!/^[A-Za-z0-9_-]{3,120}$/.test(orderNr)) {
        return Response.json({ error: "Invalid order number." }, { status: 400 });
      }

      const messageId = typeof body.message_id === "string" ? body.message_id.trim().slice(0, 160) : "";
      const dedupeKey = messageId ? "message:" + messageId : "";
      if (dedupeKey) {
        const duplicate = await this.ctx.storage.get<string>(dedupeKey);
        if (duplicate) return Response.json({ success: true, duplicate: true, order_nr: orderNr });
      }

      const key = "order:" + orderNr;
      const existing = await this.ctx.storage.get<InboxOrder>(key);
      const now = new Date().toISOString();
      const record: InboxOrder = {
        order_nr: orderNr,
        first_received_at: existing?.first_received_at || now,
        last_received_at: now,
        received_count: (existing?.received_count || 0) + 1,
        last_message_id: messageId,
        project_code: typeof body.project_code === "string" ? body.project_code.slice(0, 80) : "",
        status: "new"
      };
      await this.ctx.storage.put(key, record);
      if (dedupeKey) await this.ctx.storage.put(dedupeKey, orderNr);
      return Response.json({ success: true, order_nr: orderNr });
    }

    if (request.method === "GET" && url.pathname === "/list") {
      const records = await this.ctx.storage.list<InboxOrder>({ prefix: "order:", limit: 200 });
      const orders = Array.from(records.values()).sort((a, b) => b.last_received_at.localeCompare(a.last_received_at));
      return Response.json({ success: true, orders, count: orders.length });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ status: "ok", storage: "durable-object-sqlite" });
    }

    return Response.json({ error: "Not found." }, { status: 404 });
  }
}
