import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.FILIAL_PRUEBAS_LOCAL === "1" ? { distDir: ".next-pruebas" } : {}),
  webpack(config, { isServer }) {
    if (isServer) {
      config.externals.push({ 'next/dist/compiled/node-html-parser': 'commonjs next/dist/compiled/node-html-parser' });
    }
    return config;
  },
  turbopack: {},
  outputFileTracingIncludes: {
    '/api/racing': ['./node_modules/next/dist/compiled/node-html-parser/**/*'],
  },
  allowedDevOrigins: ['192.168.0.14', 'localhost'],
};

export default nextConfig;
