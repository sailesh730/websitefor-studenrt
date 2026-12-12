import { Readable } from "node:stream";

import serverEntry from "../dist/server/server.js";

export default async function handler(request, response) {
  try {
    const incomingUrl = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    const requestPath = incomingUrl.searchParams.get("__study_path");
    if (!requestPath || !requestPath.startsWith("/") || requestPath.startsWith("//")) {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      response.end("Invalid request path");
      return;
    }

    const targetUrl = new URL(requestPath, `http://${request.headers.host || "localhost"}`);
    const query = new URLSearchParams(incomingUrl.searchParams);
    query.delete("__study_path");
    targetUrl.search = query.toString();

    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    }

    const method = request.method || "GET";
    const body = ["GET", "HEAD"].includes(method) ? undefined : Readable.toWeb(request);
    const webRequest = new Request(targetUrl, {
      method,
      headers,
      body,
      duplex: "half",
    });
    const webResponse = await serverEntry.fetch(webRequest, {}, {});
    response.writeHead(webResponse.status, Object.fromEntries(webResponse.headers.entries()));
    if (webResponse.body) Readable.fromWeb(webResponse.body).pipe(response);
    else response.end();
  } catch (error) {
    console.error("Vercel SSR request failed.", error);
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end("Internal Server Error");
  }
}
