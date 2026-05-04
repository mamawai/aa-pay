/** @type {import('next').NextConfig} */
const nextConfig = {
  // 让 Next.js 编译 workspace 内的共享 TS 包（直接引用 src 源码）
  transpilePackages: ['@aa-pay/shared'],
}

export default nextConfig

