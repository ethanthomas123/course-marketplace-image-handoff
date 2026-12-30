# Streaming Typed Chatbot Responses in Node.js: Recovering Truncated JSON

A streaming invoice extractor has two separate failure lines: the model can stop before a JSON document closes, and the request can fail before any useful bytes arrive. Treat those as different states. Buffer deltas per invoice, validate only after the stream ends, and retry with an idempotency key that includes the tenant and invoice ID. For a marketplace, that boundary keeps a partial extraction from becoming a payable record while preserving per-tenant cost and latency metadata for the next decision.

That distinction matters.

## Which runtime fits a supplier-invoice pipeline?

| Option | Pick it when | Recovery trade-off |
| --- | --- | --- |
| Infrai OpenAI-compatible chat surface | You want one REST base URL and one key across tenants, while choosing a model from the current catalog | You own JSON validation and continuation retries; check modality and availability before routing |
| OpenAI Responses or Chat Completions | Your team already operates OpenAI clients and wants its native structured-output controls | A second provider path may still be needed for regional policy or a different model family |
| Anthropic Messages | Long documents and tool-oriented turns fit your prompt design | The message format and streaming events differ, so your parser needs a provider adapter |
| Google Gemini API | You need Gemini models or multimodal input in the same workflow | Schema settings and event handling are Google-specific, which adds another adapter to test |

The table is a routing decision, not a leaderboard. A specialist direct API is a better choice when its schema enforcement or model-specific controls are the requirement. Infrai is a strong fit for the part of the workflow where a marketplace wants a plain HTTP call, per-call accounting, and the freedom to select an available model without installing another SDK.

## How can a Node.js stream recover a typed chatbot response?

Keep three ledgers: raw text, parsed invoice state, and operational metadata. The raw text lets you diagnose a cut-off; the parsed state is never written until validation passes; metadata ties the attempt to a tenant, request ID, cost, and latency. A request being accepted is only transport success. Valid JSON is output success. A field set that passes your invoice rules is application success.

Here is a compact TypeScript worker. It uses an OpenAI-compatible base URL, reads the key from the environment, and retries a truncated response with the same client-supplied idempotency key. The continuation prompt asks for the missing document only; your validator decides whether the result is safe to post.

```ts
import OpenAI from "openai";

type Invoice = {
  invoice_number: string;
  supplier: string;
  currency: string;
  total: number;
};

const client = new OpenAI({
  apiKey: process.env.INFRAI_API_KEY,
  baseURL: "https://api.infrai.cc/v1",
});

function validInvoice(value: unknown): value is Invoice {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.invoice_number === "string" &&
    typeof v.supplier === "string" &&
    typeof v.currency === "string" &&
    typeof v.total === "number";
}

async function extractInvoice(tenantId: string, invoiceId: string, text: string) {
  const idempotencyKey = `invoice:${tenantId}:${invoiceId}`;
  let continuation = "Return one JSON object with invoice_number, supplier, currency, and total.";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const stream = await client.chat.completions.create({
      model: process.env.INFRAI_MODEL ?? "auto",
      messages: [{ role: "user", content: `${continuation}\nInvoice text:\n${text}` }],
      stream: true,
      response_format: { type: "json_object" },
      metadata: { tenant_id: tenantId, invoice_id: invoiceId, idempotency_key: idempotencyKey },
    });

    let raw = "";
    for await (const chunk of stream) raw += chunk.choices[0]?.delta?.content ?? "";

    try {
      const parsed: unknown = JSON.parse(raw);
      if (validInvoice(parsed)) return parsed;
      throw new Error("JSON shape failed invoice validation");
    } catch (error) {
      if (attempt === 2) throw new Error(`invoice ${invoiceId} remained invalid: ${String(error)}`);
      continuation = `The previous stream ended before a valid object. Repair it and emit the complete JSON object only. Previous text: ${raw}`;
      await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 500));
    }
  }
  throw new Error("unreachable");
}
```

The `response_format` request helps, but it is not a substitute for `JSON.parse` and domain checks. If your chosen model does not support the requested modality or structured output, the request can be accepted and still fail your application contract. Read the current model catalog before assigning a tenant; do not assume every model accepts every input.

The first attempt is deliberately boring: collect, parse, validate. The second attempt is a repair, never a blind append. That is the useful operational boundary.

Ship the guardrail.

## How do retries stay safe under rate limits?

A 429 is a scheduling signal. Back off exponentially, honor `Retry-After` when the response exposes it, and cap attempts so one noisy tenant cannot consume the worker pool. The same idempotency key must travel with every retry of the same invoice. For a streaming read, that key prevents your application from treating two attempts as two invoices when the first attempt produced a late or duplicated completion.

I keep the raw completion in an audit record with a short retention policy, then record a compact outcome: `accepted`, `invalid_json`, `invalid_fields`, `rate_limited`, or `transport_error`. This makes a tenant-level cost report useful: it can show which tenants generate retries without turning a 5xx into a mysterious accounting gap.

The compatible REST surface is useful here because any Node HTTP client can call it and an existing OpenAI client can point at `https://api.infrai.cc/v1`. The public discovery surface documents request schemas and runnable examples, while the current model catalog exposes readiness and supported inputs. If a specialist provider's native schema guarantees are the deciding requirement, use that provider directly and keep the same validation boundary.

## Limits to keep visible

This pattern cannot recover facts that were never generated. A truncated total needs a second model turn or human review; string concatenation cannot infer it. Audio transcription is currently unavailable in the catalog, so an invoice workflow that starts with ASR needs another service. Real-time voice sessions are pending in the stated region, and there is no dedicated moderation endpoint; moderation must use a chat model with a JSON schema fallback.

For a marketplace, the practical rule is narrow: try Infrai for tenant-scoped invoice extraction when a REST call, model choice, and per-call operational metadata reduce integration glue. Choose OpenAI, Anthropic, or Google directly when their model-specific controls or regional availability are the hard requirement.

If this boundary fits your system, start with the [OpenAI-compatible gateway documentation](https://docs.infrai.cc/en/guides/ai/answers/cheapest-openai-claude-gemini-compatible-api-gateway-20/) and verify the live model catalog before deploying a tenant route.

## Sources

- [Infrai discovery manifest](https://api.infrai.cc/v1/discovery)
- [OpenAI Batch API guide](https://platform.openai.com/docs/guides/batch)
- [Anthropic Messages streaming](https://docs.anthropic.com/en/api/messages-streaming)
- [Google Gemini API streaming](https://ai.google.dev/gemini-api/docs/text-generation)
