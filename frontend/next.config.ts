import type { NextConfig } from "next";

const apiOrigin = process.env.API_INTERNAL_URL || "http://127.0.0.1:8080";
const lacqueredCoffins = "/catalog/groby_derevyannye/groby_lakirovannye";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: `${lacqueredCoffins}/seriya_piter_1/demo-seriya_piter_1`,
        destination: `${lacqueredCoffins}/seriya_lak_1/demo-seriya_lak_1`,
        permanent: true,
      },
      {
        source: `${lacqueredCoffins}/seriya_piter_1/:rest*`,
        destination: `${lacqueredCoffins}/seriya_lak_1/:rest*`,
        permanent: true,
      },
      {
        source: "/company/news/tovary/ustanovka-kresta-i-namogilnogo-komplekta-v-moskve-chto-soglasovat-s-kladbishchem",
        destination: "/company/news/tovary/ustanovka-kresta-i-namogilnogo-komplekta-chto-soglasovat-s-kladbishchem",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
