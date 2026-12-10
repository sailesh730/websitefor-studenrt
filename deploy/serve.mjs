import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { Readable } from "node:stream";

import serverEntry from "../dist/server/server.js";

const port = Number(process.env.PORT || 3000);
const clientDirectory = join(process.cwd(), "dist", "client");
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

async function staticFile(pathname) {
  const relativePath = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, "");
  if (relativePath.includes("..")) return null;
  const filePath = join(clientDirectory, relativePath);
  try {
    const fileStats = await stat(filePath);
    return fileStats.isFile() ? filePath : null;
  } catch {
    return null;
  }
}

async function toWebRequest(request) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  const body = ["GET", "HEAD"].includes(request.method) ? undefined : Readable.toWeb(request);
  return new Request(url, {
    method: request.method,
    headers,
    body,
    duplex: "half",
  });
}

createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const filePath = await staticFile(pathname);
    if (filePath) {
      response.writeHead(200, {
        "content-type": contentTypes[extname(filePath)] || "application/octet-stream",
      });
      createReadStream(filePath).pipe(response);
      return;
    }

    const webResponse = await serverEntry.fetch(await toWebRequest(request), {}, {});
    response.writeHead(webResponse.status, Object.fromEntries(webResponse.headers.entries()));
    if (webResponse.body) {
      Readable.fromWeb(webResponse.body).pipe(response);
    } else {
      response.end();
    }
  } catch (error) {
    console.error(error);
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end("Internal Server Error");
  }
}).listen(port, "0.0.0.0", () => {
  console.log(`StudyMind frontend listening on port ${port}`);
});
