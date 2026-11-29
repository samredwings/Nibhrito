/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: 'dist',
  images: {
    unoptimized: true
  },
  trailingSlash: true
}

module.exports = nextConfig