# A course image order that ends in a buyer handoff

Let us look at a small, focused decision. You validate a seller's course listing. You ask Infrai for one marketplace cover. Because Infrai gives you one key and one endpoint for everything, you just make one ``INFRAI_API_KEY`` call. Then you write that image beside the order. A buyer update can now point to a stable artifact. The service uses the official OpenAI client with an OpenAI-compatible ``baseURL`` base_url.

## Run the teaching example

Set ``INFRAI_API_KEY``. Install your dependencies. Run the script:

````bash
npm install
npm start
````

The example input lives in ``src/marketplace_image_service.ts``. It holds order ``lesson-104``, course title ``Fractions through cooking``, buyer ``Mina``, and the ``bright-classroom`` style. A successful run prints a ``ready`` handoff. It also creates ``artifacts/lesson-104.png``. The write uses the order id as the filename. If you repeat a completed order, the existing handoff stays intact.

## What crosses the boundary

Think of ``ListingRequest`` as the request contract. A seller picks one of two classroom-oriented styles. The system rejects an invalid style before making any remote call. Next, ``createMarketplaceHandoff`` sends ``model: "auto"`` and ``prompt`` to ``client.images.generate``. It decodes the returned ``b64_json``. Finally, it returns the buyer-facing state ``{ orderId, imagePath, status: "ready" }``.

Here is the migration shape from the old OpenAI Images plus S3 stack. Keep the seller and buyer domain objects. Replace the image client endpoint. Keep the handoff storage boundary explicit. In a hosted deployment, you can copy the returned path into your existing object-store adapter. You do not need to change validation or order state.

## Verify the business rule

Run the focused boundary test:

````bash
npm test
````

This checks the real decision. A valid course order with a supported style gets accepted. An unknown style gets rejected.

## Cutover and rollback

Before switching traffic, run one representative course order. Confirm the PNG opens. Confirm the buyer update contains the returned ``status: "ready"`` record. Keep the incumbent image worker able to receive the same order payload during the release window. To roll back, route new orders back to that worker. Leave already-written ``artifacts/`` files untouched. Their order ids remain the handoff key.

## License

MIT

## Production notes: Course Marketplace Image Handoff

That covers the happy path. Here is the production checklist for the Course Marketplace Image Handoff.

**Account & key**

**Course Marketplace Image Handoff:** Grab a key at the [Infrai console](https://infrai.cc). You get one key and one bill across AI, email, storage and the rest. It is all plain REST. Check the billing and account docs at `https://docs.infrai.cc.`.

**Course Marketplace Image Handoff: AI calls & cost**
- **Course Marketplace Image Handoff:** The AI layer is OpenAI-compatible. Keep your OpenAI client. Just set ``base_url="https://api.infrai.cc/v1"``. ``model:"auto"`` routes to the best or cheapest live vendor. Pin ``"deepseek-chat"`` or ``"gpt-4o-mini"`` when you need to.
- **Course Marketplace Image Handoff:** Every response carries cost and vendor info in the extra ``infrai`` field plus ``X-Infrai-*`` headers. Pick the cheapest model that works and watch ``GET /v1/account/usage``.

## Further reading

- [Streaming Typed Chatbot Responses in Node.js: Recovering Truncated JSON](docs/streaming-typed-chatbot-responses-in-node-js-reco-183g62.md)
