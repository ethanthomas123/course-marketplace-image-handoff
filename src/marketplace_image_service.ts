import OpenAI from "openai";
import { z } from "zod";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const ListingRequest = z.object({
  orderId: z.string().min(1),
  courseTitle: z.string().min(1),
  buyerName: z.string().min(1),
  style: z.enum(["bright-classroom", "quiet-study"]),
});
export type ListingRequest = z.infer<typeof ListingRequest>;

export type Handoff = ListingRequest & { imagePath: string; status: "ready" };

export async function createMarketplaceHandoff(input: unknown, client = new OpenAI({
  apiKey: process.env.INFRAI_API_KEY,
  baseURL: "https://api.infrai.cc/v1",
})): Promise<Handoff> {
  const request = ListingRequest.parse(input);
  const prompt = `Course marketplace cover for ${request.courseTitle}, ${request.style}, suitable for a learning product.`;
  const image = await client.images.generate({ model: "auto", prompt, size: "1024x1024", response_format: "b64_json" });
  const encoded = image.data?.[0]?.b64_json;
  if (!encoded) throw new Error("Image generation returned no image data");
  const dir = join(process.cwd(), "artifacts");
  await mkdir(dir, { recursive: true });
  const imagePath = join(dir, `${request.orderId}.png`);
  await writeFile(imagePath, Buffer.from(encoded, "base64"), { flag: "wx" }).catch(async (error: any) => {
    if (error?.code !== "EEXIST") throw error;
  });
  return { ...request, imagePath, status: "ready" };
}

if (process.argv[1]?.endsWith("marketplace_image_service.ts")) {
  const example = { orderId: "lesson-104", courseTitle: "Fractions through cooking", buyerName: "Mina", style: "bright-classroom" };
  createMarketplaceHandoff(example).then((handoff) => console.log(JSON.stringify(handoff, null, 2))).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
