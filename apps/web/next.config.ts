import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@gbf/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
