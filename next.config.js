
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    if (isServer) {
      // pdfjs-dist (used by unpdf) optionally links to canvas for image
      // rendering. We don't need that — stub it out so the build doesn't fail
      // trying to resolve native modules that aren't installed.
      config.resolve.alias = {
        ...config.resolve.alias,
        canvas: false,
      };
    }
    return config;
  },
};

module.exports = nextConfig;
