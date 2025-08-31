const express = require("express");
const axios = require("axios");

const app = express();
const FLARESOLVERR_URL = process.env.FLARESOLVERR_URL || "http://flaresolverr:8191/v1";

// Use query param: ?url={target}
app.get("/", async (req, res) => {
  const targetUrl = req.query.url;

  if (!targetUrl || (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://"))) {
    return res.status(400).send("Invalid URL. Use format: /?url=https://target-url.com");
  }

  try {
    console.log(`Proxying request to: ${targetUrl}`);

    const resp = await axios.post(
      FLARESOLVERR_URL,
      {
        cmd: "request.get",
        url: targetUrl,
        maxTimeout: 60000,
      },
      { headers: { "Content-Type": "application/json" } }
    );

    const data = resp.data;

    if (data.status !== "ok") {
      console.error("FlareSolverr error:", data.message || "Unknown error");
      return res.status(502).send(`FlareSolverr failed: ${data.message || "Unknown error"}`);
    }

    const solution = data.solution;

    // Set headers from FlareSolverr response
    if (solution.headers) {
      Object.keys(solution.headers).forEach((header) => {
        if (header.toLowerCase() !== "content-encoding" && header.toLowerCase() !== "transfer-encoding") {
          res.set(header, solution.headers[header]);
        }
      });
    }

    // Default content type
    res.set("Content-Type", solution.headers?.["content-type"] || "text/html; charset=UTF-8");

    res.send(solution.response || "");
  } catch (err) {
    console.error("Proxy error:", err);
    res.status(500).send("Internal proxy error");
  }
});

const server = app.listen(8080, () => {
  console.log("Proxy shim running on port 8080");
  console.log("Use format: http://host:8080/?url=https://target-url.com");
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("Received SIGTERM, shutting down...");
  server.close(() => {
    console.log("Server closed gracefully");
    process.exit(0);
  });

  // Force exit after 5s if connections hang
  setTimeout(() => {
    console.error("Forcing shutdown");
    process.exit(1);
  }, 5000);
});