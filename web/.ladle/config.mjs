/** @type {import('@ladle/react').UserConfig} */
export default {
  viteConfig: `${process.cwd()}/vite.ladle.config.ts`,
  stories: [
    "src/shared/ui/primitives/**/*.stories.{tsx,ts,jsx,js}",
    ".ladle/**/*.stories.{tsx,ts,jsx,js}",
  ],
};
