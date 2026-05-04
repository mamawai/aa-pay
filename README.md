# aa-pay

实时协作的费用分摊小工具。多人加入同一房间记录费用，自动算出**最短转账路径**。

## 仓库结构

```
aa-pay/
├── apps/
│   ├── server/          # Node + Socket.io 后端（独立服务）
│   └── web/             # Next.js 14 + Tailwind 前端
└── packages/
    └── shared/          # 前后端共享的类型定义（零 build）
```

## 本地开发

需要 Node 20+。

```bash
# 一次安装所有 workspace 依赖
pnpm install

# 终端 1：启动后端（监听 :4000）
pnpm -F @aa-pay/server dev

# 终端 2：启动前端（监听 :3000）
pnpm -F @aa-pay/web dev
```

打开 http://localhost:3000 →「创建房间」→ 把 URL 中的 roomId 分享给另一个浏览器/手机进入同一房间即可看到实时同步。

## 验证脚本

```bash
# 后端：算法单元测试
pnpm -F @aa-pay/server test

# 类型检查
pnpm -F @aa-pay/server typecheck
pnpm -F @aa-pay/web typecheck
```

## 部署

- 前端：[apps/web/README.md](./apps/web/README.md)
- 后端：[apps/server/README.md](./apps/server/README.md)
