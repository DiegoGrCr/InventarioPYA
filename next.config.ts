import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '5mb',
    },
  },
  // Las fotos ya están reducidas en Supabase (ver src/lib/fotos.ts): no se usa
  // el optimizador de Vercel. Los anchos coinciden con las copias guardadas.
  images: {
    loader: 'custom',
    loaderFile: './src/lib/imageLoader.ts',
    imageSizes: [400],
    deviceSizes: [800, 1600],
  },
};

export default nextConfig;
