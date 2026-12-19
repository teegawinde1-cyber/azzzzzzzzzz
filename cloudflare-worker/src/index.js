const MAX_FILE_SIZE = 200 * 1024 * 1024;
const MAX_PART_SIZE = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
]);

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extraHeaders }
  });
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400"
  };
}

function responseWithCors(response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(corsHeaders())) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}

function safeFilename(name) {
  return String(name || "manga.pdf")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 100) || "manga.pdf";
}

function authorized(request, env) {
  const expected = env.UPLOAD_TOKEN;
  const supplied = request.headers.get("Authorization") || "";
  return Boolean(expected && supplied === `Bearer ${expected}`);
}

function validKey(key) {
  return /^sources\/[0-9a-f-]{36}\/[a-zA-Z0-9._-]{1,100}$/.test(key);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (!authorized(request, env)) {
      return responseWithCors(json({ error: "Accès non autorisé." }, 401));
    }

    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);

    try {
      if (url.pathname === "/api/uploads" && request.method === "POST") {
        const body = await request.json();
        const size = Number(body.size);
        const contentType = String(body.contentType || "").toLowerCase();
        if (!Number.isSafeInteger(size) || size < 1 || size > MAX_FILE_SIZE) {
          return responseWithCors(json({ error: "Taille invalide. Maximum actuel : 200 Mo." }, 413));
        }
        if (!ALLOWED_TYPES.has(contentType)) {
          return responseWithCors(json({ error: "Format de fichier non autorisé." }, 415));
        }
        const id = crypto.randomUUID();
        const key = `sources/${id}/${safeFilename(body.filename)}`;
        const upload = await env.MANGA_BUCKET.createMultipartUpload(key, {
          httpMetadata: { contentType },
          customMetadata: { originalName: safeFilename(body.filename), expectedSize: String(size) }
        });
        return responseWithCors(json({
          key: upload.key,
          uploadId: upload.uploadId,
          partSize: MAX_PART_SIZE,
          totalParts: Math.ceil(size / MAX_PART_SIZE)
        }, 201));
      }

      if (parts[0] !== "api" || parts[1] !== "uploads" || parts.length < 3) {
        return responseWithCors(json({ error: "Route inconnue." }, 404));
      }

      const key = decodeURIComponent(parts.slice(2, parts[3] === "parts" ? 3 : 4).join("/"));
      if (!validKey(key)) return responseWithCors(json({ error: "Identifiant de fichier invalide." }, 400));
      const uploadId = url.searchParams.get("uploadId");
      if (!uploadId) return responseWithCors(json({ error: "Identifiant de transfert manquant." }, 400));
      const upload = env.MANGA_BUCKET.resumeMultipartUpload(key, uploadId);

      if (parts[3] === "parts" && parts.length === 5 && request.method === "PUT") {
        const partNumber = Number(parts[4]);
        const lengthHeader = request.headers.get("Content-Length");
        const length = lengthHeader === null ? null : Number(lengthHeader);
        if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
          return responseWithCors(json({ error: "Numéro de bloc invalide." }, 400));
        }
        if (!request.body || (length !== null && (!Number.isFinite(length) || length < 1 || length > MAX_PART_SIZE))) {
          return responseWithCors(json({ error: "Bloc vide ou trop volumineux." }, 413));
        }
        const result = await upload.uploadPart(partNumber, request.body);
        return responseWithCors(json({ partNumber: result.partNumber, etag: result.etag }));
      }

      if (parts[3] === "complete" && parts.length === 4 && request.method === "POST") {
        const body = await request.json();
        if (!Array.isArray(body.parts) || body.parts.length < 1 || body.parts.length > 10000) {
          return responseWithCors(json({ error: "Liste de blocs invalide." }, 400));
        }
        const ordered = [...body.parts].sort((a, b) => Number(a.partNumber) - Number(b.partNumber));
        const contiguous = ordered.every((part, index) =>
          Number(part.partNumber) === index + 1 && typeof part.etag === "string"
        );
        if (!contiguous) return responseWithCors(json({ error: "Les blocs sont incomplets ou invalides." }, 400));
        const object = await upload.complete(ordered);
        return responseWithCors(json({ key, etag: object.httpEtag, status: "uploaded" }));
      }

      if (parts[3] === "abort" && parts.length === 4 && request.method === "DELETE") {
        await upload.abort();
        return responseWithCors(new Response(null, { status: 204 }));
      }

      return responseWithCors(json({ error: "Action inconnue." }, 404));
    } catch (error) {
      return responseWithCors(json({
        error: "Le transfert n'a pas pu être traité.",
        detail: String(error && error.message || error).slice(0, 240)
      }, 400));
    }
  }
};      const url = new URL(request.url);
      const route = url.pathname;

      if (route === "/api/uploads" && request.method === "POST") {
        const body = await request.json();
        const size = Number(body.size);
        const contentType = String(body.contentType || "").toLowerCase();
        if (!Number.isSafeInteger(size) || size < 1 || size > MAX_FILE_SIZE) {
          return responseWithCors(json({ error: "Taille invalide. Maximum actuel : 200 Mo." }, 413));
        }
        if (!ALLOWED_TYPES.has(contentType)) {
          return responseWithCors(json({ error: "Format de fichier non autorisé." }, 415));
        }
        const id = crypto.randomUUID();
        const key = `sources/${id}/${safeFilename(body.filename)}`;
        const upload = await env.MANGA_BUCKET.createMultipartUpload(key, {
          httpMetadata: { contentType },
          customMetadata: { originalName: safeFilename(body.filename), expectedSize: String(size) }
        });
        return responseWithCors(json({
          key: upload.key,
          uploadId: upload.uploadId,
          partSize: MAX_PART_SIZE,
          totalParts: Math.ceil(size / MAX_PART_SIZE)
        }, 201));
      }

      const action = route.split("/").filter(Boolean)[2];
      if (!["part", "complete", "abort"].includes(action)) {
        return responseWithCors(json({ error: "Route inconnue." }, 404));
      }
      const key = url.searchParams.get("key") || "";
      const uploadId = url.searchParams.get("uploadId");
      if (!validKey(key)) return responseWithCors(json({ error: "Identifiant de fichier invalide." }, 400));
      if (!uploadId) return responseWithCors(json({ error: "Identifiant de transfert manquant." }, 400));
      const upload = env.MANGA_BUCKET.resumeMultipartUpload(key, uploadId);

      if (action === "part" && request.method === "PUT") {
        const partNumber = Number(url.searchParams.get("partNumber"));
        const length = Number(request.headers.get("Content-Length") || 0);
        if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
          return responseWithCors(json({ error: "Numéro de bloc invalide." }, 400));
        }
        if (!request.body || length < 1 || length > MAX_PART_SIZE) {
          return responseWithCors(json({ error: "Bloc vide ou trop volumineux." }, 413));
        }
        const result = await upload.uploadPart(partNumber, request.body);
        return responseWithCors(json({ partNumber: result.partNumber, etag: result.etag }));
      }

      if (action === "complete" && request.method === "POST") {
        const body = await request.json();
        if (!Array.isArray(body.parts) || body.parts.length < 1 || body.parts.length > 10000) {
          return responseWithCors(json({ error: "Liste de blocs invalide." }, 400));
        }
        const ordered = [...body.parts].sort((a, b) => Number(a.partNumber) - Number(b.partNumber));
        const contiguous = ordered.every((part, index) =>
          Number(part.partNumber) === index + 1 && typeof part.etag === "string"
        );
        if (!contiguous) return responseWithCors(json({ error: "Les blocs sont incomplets ou invalides." }, 400));
        const object = await upload.complete(ordered);
        return responseWithCors(json({ key, etag: object.httpEtag, status: "uploaded" }));
      }

      if (action === "abort" && request.method === "DELETE") {
        await upload.abort();
        return responseWithCors(new Response(null, { status: 204 }));
      }

      return responseWithCors(json({ error: "Méthode non autorisée." }, 405));
    } catch (error) {
      return responseWithCors(json({
        error: "Le transfert n'a pas pu être traité.",
        detail: String(error && error.message || error).slice(0, 240)
      }, 400));
    }
  }
};
