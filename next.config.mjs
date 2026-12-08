/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverComponentsExternalPackages: ["pg", "bcryptjs", "jsonwebtoken", "bullmq", "ioredis"]
  }
};

export default nextConfig;
