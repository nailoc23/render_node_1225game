const express = require("express");
const app = express();

const PORT = process.env.PORT || 3000;

app.get("/", (req, res) => {
  res.send(`
    <h1>Render 무료 웹서버 샘플 작동 중!</h1>
    <p>현재 시각: ${new Date().toISOString()}</p>
    <p><a href="/health">/health 상태 확인</a></p>
  `);
});

app.get("/health", (req, res) => {
  res.status(200).json({ ok: true, service: "render-node-sample" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on port ${PORT}`);
});