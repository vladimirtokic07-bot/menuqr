/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      // 2 MB upload + multipart overhead; Vercel caps request bodies at 4.5 MB.
      // Keep in sync with IMAGE_MAX_BYTES in lib/image-upload.ts (2 MB).
      bodySizeLimit: "3mb",
    },
  },
}

export default nextConfig
