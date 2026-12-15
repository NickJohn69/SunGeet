/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: {
    appIsrStatus: false,
    buildActivity: false,
  },
  serverExternalPackages: ['youtubei.js', '@distube/ytdl-core', 'youtube-dl-exec'],
  // The yt-dlp binary is run by path, so file tracing can't discover it on its own.
  outputFileTracingIncludes: {
    '/api/stream': ['./node_modules/youtube-dl-exec/bin/**/*'],
    '/api/stream-proxy': ['./node_modules/youtube-dl-exec/bin/**/*'],
  },
  // Allow other devices on the network to access the dev server
  allowedDevOrigins: ['10.10.28.82', '192.168.56.1', '10.10.28.*', '10.10.20.*'],
};

export default nextConfig;
