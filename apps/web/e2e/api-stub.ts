import { createServer, type IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { getResponse } from "msw";
import { createApiHandlers } from "@/test/msw/api-handlers";

// Stands in for the API during the journeys. Server Components call API_URL
// directly (src/lib/server-api.ts), out of reach of the browser's MSW
// routes, so this server answers them from the same fixtures. A path without
// a handler gets a 501 and fails the run when the stub stops.

function toRequest(req: IncomingMessage, origin: string): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(name, value);
    else if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  return new Request(new URL(req.url ?? "/", origin), {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
    // Required by Node's fetch for a streamed body.
    ...(hasBody && { duplex: "half" }),
  });
}

/** Starts the stub on `port` and returns a function that stops it. */
export async function startApiStub(port: number): Promise<() => Promise<void>> {
  const handlers = createApiHandlers();
  const unhandled: string[] = [];
  const origin = `http://localhost:${port}`;

  const server = createServer(async (req, res) => {
    try {
      const request = toRequest(req, origin);
      const response = await getResponse(handlers, request);
      if (!response) {
        unhandled.push(`${req.method} ${new URL(request.url).pathname}`);
        res.writeHead(501, { "content-type": "application/problem+json" });
        res.end(JSON.stringify({ status: 501, title: "No e2e API stub handler", code: "INTERNAL_ERROR" }));
        return;
      }
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (err) {
      res.writeHead(500).end(String(err));
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, resolve);
  });

  return async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (unhandled.length > 0) {
      throw new Error(
        `API requests without an e2e stub handler (add them to src/test/msw/api-handlers.ts):\n  ${unhandled.join("\n  ")}`,
      );
    }
  };
}
