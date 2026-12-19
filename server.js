import express from "express";
import session from "express-session";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.set("trust proxy", 1);
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

const SITE_PASSWORD = process.env.SITE_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;

app.get("/healthz", (_req, res) => res.status(200).send("ok"));

if (!SITE_PASSWORD || !SESSION_SECRET) {
  app.use((_req, res) => res.status(503).send("Private game setup required. Set SITE_PASSWORD and SESSION_SECRET in Render Environment, then redeploy."));
} else {
  app.use(session({
    name: "sanctuary.sid",
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: "auto", sameSite: "strict", maxAge: 7 * 24 * 60 * 60 * 1000 }
  }));

  const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });
  const loginPage = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>浮空秘境 · 私人入口</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#273b62,#090f20 70%);color:white;font-family:system-ui}.box{width:min(86vw,360px);padding:28px;border:1px solid #ffffff35;border-radius:22px;background:#111d35dd;box-shadow:0 20px 80px #0008}h1{font-size:24px}p{opacity:.75}input,button{width:100%;box-sizing:border-box;padding:14px;margin-top:12px;border-radius:12px;font-size:16px}input{background:#0b1427;color:white;border:1px solid #ffffff55}button{background:#d4a85d;color:#171323;border:0;font-weight:700}</style><div class="box"><h1>✦ 浮空秘境</h1><p>这是私人游戏入口，请输入访问密码。</p><form method="post" action="/login"><input name="password" type="password" autocomplete="current-password" placeholder="访问密码" required><button>进入秘境</button></form></div></html>`;
  app.get("/login", (req, res) => req.session.authenticated ? res.redirect("/") : res.type("html").send(loginPage));
  app.post("/login", loginLimiter, (req, res) => {
    const a = Buffer.from(String(req.body.password ?? ""));
    const b = Buffer.from(SITE_PASSWORD);
    const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!ok) return res.status(401).type("html").send(loginPage.replace("这是私人游戏入口，请输入访问密码。", "密码不正确，请重试。"));
    req.session.regenerate(err => {
      if (err) return res.status(500).send("Session error");
      req.session.authenticated = true;
      res.redirect("/");
    });
  });
  app.post("/logout", (req, res) => req.session.destroy(() => res.redirect("/login")));
  app.get("/", (req, res) => req.session.authenticated ? res.sendFile(path.join(__dirname, "index.html")) : res.redirect("/login"));
  app.use((req, res) => req.session.authenticated ? res.status(404).send("Not found") : res.redirect("/login"));
}

const port = Number(process.env.PORT || 3000);
app.listen(port, "0.0.0.0", () => console.log(`Private sanctuary server listening on ${port}`));
