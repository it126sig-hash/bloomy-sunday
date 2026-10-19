import { serve } from "bun";

const server = serve({
  port: 3000,
  async fetch(req) {
    const url = new URL(req.url);
    let filePath = `./dist${url.pathname === "/" ? "/index.html" : url.pathname}`;
    
    // Cek apakah file ada di folder dist, jika tidak arahkan ke index.html (untuk SPA routing)
    let file = Bun.file(filePath);
    if (!(await file.exists())) {
      file = Bun.file("./dist/index.html");
    }
    
    return new Response(file);
  },
});

console.log(`Server berjalan di http://localhost:${server.port}`);