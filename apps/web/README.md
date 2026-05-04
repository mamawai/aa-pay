# @aa-pay/web

Next.js 14 (App Router) 前端。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `NEXT_PUBLIC_WS_URL` | `http://localhost:4000` | 后端 Socket.io 地址，部署到生产时改成 `wss://your-server.com` |

本地开发不需要配置，代码默认连 `localhost:4000`。

## 部署到 Vercel

1. 在 Vercel 导入 GitHub 仓库
2. **Root Directory** 选 `apps/web`
3. **Build Command** 留空（Vercel 自动识别 Next.js）
4. **Install Command** 改成 `pnpm install --frozen-lockfile`
5. **Environment Variables** 新增：
   ```
   NEXT_PUBLIC_WS_URL = wss://your-server.com
   ```
6. 部署

## 部署到其他平台

```bash
pnpm install --frozen-lockfile
pnpm -F @aa-pay/web build
pnpm -F @aa-pay/web start
```

注意 `NEXT_PUBLIC_*` 必须在 build 之前注入（构建时被烤进静态产物）。
