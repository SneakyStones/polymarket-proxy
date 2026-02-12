const http = require("http");
const https = require("https");

const CLOB_HOST = "clob.polymarket.com";
const AUTH_SECRET = process.env.PROXY_SECRET || "k9x7m2pq4v8r";

const HEADER_CASING = {
  "content-type": "Content-Type",
  "content-length": "Content-Length",
  "accept": "Accept",
  "user-agent": "User-Agent",
  "poly_address": "POLY_ADDRESS",
  "poly_signature": "POLY_SIGNATURE",
  "poly_timestamp": "POLY_TIMESTAMP",
  "poly_nonce": "POLY_NONCE",
  "poly_api_key": "POLY_API_KEY",
  "poly_passphrase": "POLY_PASSPHRASE",
};

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }

  if (req.headers["x-proxy-secret"] !== AUTH_SECRET) {
    res.writeHead(401);
    res.end("Unauthorized");
    return;
  }

  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const bodyBuf = Buffer.concat(chunks);

    const forwardHeaders = {};
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (["host", "connection", "x-proxy-secret", "transfer-encoding", "accept-encoding"].includes(lower)) continue;
      const properName = HEADER_CASING[lower] || key;
      forwardHeaders[properName] = value;
    }

    if (bodyBuf.length > 0) {
      forwardHeaders["Content-Length"] = bodyBuf.length;
    }

    const options = {
      hostname: CLOB_HOST,
      port: 443,
      path: req.url,
      method: req.method,
      headers: forwardHeaders,
    };

    const proxyReq = https.request(options, (proxyRes) => {
      const resChunks = [];
      proxyRes.on("data", (c) => resChunks.push(c));
      proxyRes.on("end", () => {
        const resBody = Buffer.concat(resChunks);
        res.writeHead(proxyRes.statusCode, {
          "Content-Type": proxyRes.headers["content-type"] || "application/json",
        });
        res.end(resBody);
      });
    });

    proxyReq.on("error", (err) => {
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
    });

    if (bodyBuf.length > 0) {
      proxyReq.write(bodyBuf);
    }
    proxyReq.end();
  });
});

const PORT = process.env.PORT || 10000;
server.listen(PORT, () => console.log(`Proxy on port ${PORT}`));
