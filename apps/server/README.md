# @aa-pay/server

Node 20 + TypeScript + Socket.io 服务端。

## 环境变量

复制 `.env.example` 为 `.env`：

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `4000` | HTTP 监听端口 |
| `DATA_DIR` | `./data` | 房间 JSON 落盘目录 |
| `CORS_ORIGIN` | `http://localhost:3000` | 允许的前端来源，多个用逗号 |
| `ROOM_IDLE_MS` | `300000` | 房间内存闲置卸载时间（ms），默认 5 分钟 |

## 本地启动

```bash
pnpm install
pnpm -F @aa-pay/server dev    # tsx watch，文件改动即热重启
```

健康检查：`curl http://localhost:4000/health`

## 部署到 VPS（推荐配置）

### 1. 装 pnpm + clone 代码

```bash
# 装 Node 20+ 和 pnpm（用 corepack 最干净）
corepack enable
corepack prepare pnpm@latest --activate

git clone <repo-url> aa-pay
cd aa-pay
pnpm install --frozen-lockfile
```

### 2. 配置环境

```bash
cp apps/server/.env.example apps/server/.env
# 编辑 .env，把 CORS_ORIGIN 改成 https://your-frontend.vercel.app
```

### 3. 用 pm2 守护

```bash
pnpm add -g pm2
cd apps/server
pm2 start "pnpm start" --name aa-pay-server
pm2 save
pm2 startup    # 跟着提示设开机自启
```

### 4. Nginx 反向代理（关键：WebSocket 长连接超时配长）

```nginx
server {
    listen 443 ssl http2;
    server_name your-server.com;

    ssl_certificate     /etc/letsencrypt/live/your-server.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-server.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 关键：WebSocket 长连接默认 60s 会被切，这里放到 1 小时
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

用 [certbot](https://certbot.eff.org/) 申请 Let's Encrypt 证书：

```bash
certbot --nginx -d your-server.com
```

### 5. 验证

```bash
curl https://your-server.com/health
# {"ok":true,"ts":...}
```

前端把 `NEXT_PUBLIC_WS_URL` 设为 `wss://your-server.com`。

## 数据目录

每个房间一个 JSON 文件，路径 `${DATA_DIR}/${roomId}.json`。debounce 1s 写盘。
进程退出时（SIGINT/SIGTERM）会 flush 所有 pending 写盘。

定期备份建议：crontab 每天 `tar` 一次 `${DATA_DIR}` 即可。
